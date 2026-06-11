const express = require("express");
const axios = require("axios");
const cors = require("cors");

const app = express();
app.use(express.json());
app.use(cors());

// Local cache to reduce calls to Shortener Service
const urlCache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Metrics
const metrics = {
  redirectRequests: 0,
  successfulRedirects: 0,
  notFound: 0,
  cacheHits: 0,
  cacheMisses: 0,
  analyticsErrors: 0,
  avgResponseTime: 0,
  responseTimes: [],
};

// Configuration
const SHORTENER_SERVICE_URL =
  process.env.SHORTENER_URL || "http://localhost:3000";
const ANALYTICS_SERVICE_URL =
  process.env.ANALYTICS_URL || "http://localhost:3002";

/**
 * Fetch URL from Shortener Service with caching
 */
async function resolveUrl(shortCode) {
  const cacheKey = `url:${shortCode}`;
  const cached = urlCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    metrics.cacheHits++;
    return cached.data;
  }

  metrics.cacheMisses++;

  try {
    const response = await axios.get(
      `${SHORTENER_SERVICE_URL}/urls/${shortCode}`,
      { timeout: 5000 },
    );

    const data = response.data;
    urlCache.set(cacheKey, { data, timestamp: Date.now() });

    return data;
  } catch (error) {
    return null;
  }
}

/**
 * Send analytics event (fire-and-forget with retry)
 */
async function sendAnalytics(shortCode, userAgent, ip) {
  try {
    await axios.post(
      `${ANALYTICS_SERVICE_URL}/analytics/track`,
      {
        shortCode,
        userAgent,
        ip,
        timestamp: new Date(),
      },
      { timeout: 3000 },
    );
  } catch (error) {
    metrics.analyticsErrors++;
    // Don't fail the redirect if analytics fails
    console.warn(`Analytics error for ${shortCode}:`, error.message);
  }
}

/**
 * GET /health
 * Health check for load balancer
 */
app.get("/health", (req, res) => {
  res.json({ status: "healthy", service: "Redirect Service" });
});

/**
 * GET /stats
 * Service metrics - shows why this service needs independent scaling
 */
app.get("/stats", (req, res) => {
  const successRate =
    metrics.redirectRequests > 0
      ? (
          (metrics.successfulRedirects / metrics.redirectRequests) *
          100
        ).toFixed(2)
      : 0;

  const cacheHitRate =
    metrics.cacheHits + metrics.cacheMisses > 0
      ? (
          (metrics.cacheHits / (metrics.cacheHits + metrics.cacheMisses)) *
          100
        ).toFixed(2)
      : 0;

  res.json({
    service: "Redirect Service",
    metrics: {
      ...metrics,
      successRate: `${successRate}%`,
      cacheHitRate: `${cacheHitRate}%`,
    },
    cache: {
      size: urlCache.size,
      ttl: `${CACHE_TTL / 1000}s`,
    },
    uptime: process.uptime(),
  });
});

/**
 * GET /:shortCode
 * Main redirect endpoint - will get 100x more traffic than shortener
 */
app.get("/:shortCode", async (req, res) => {
  const startTime = Date.now();
  metrics.redirectRequests++;

  const { shortCode } = req.params;

  // Validate short code format
  if (!shortCode || shortCode.length === 0 || shortCode.length > 10) {
    metrics.notFound++;
    return res.status(404).json({ error: "Invalid short code" });
  }

  try {
    // Resolve URL
    const urlData = await resolveUrl(shortCode);

    if (!urlData) {
      metrics.notFound++;
      return res.status(404).json({ error: "Short code not found" });
    }

    metrics.successfulRedirects++;

    // Send analytics asynchronously (don't wait)
    const userAgent = req.get("user-agent") || "unknown";
    const clientIp = req.ip || req.connection.remoteAddress || "unknown";
    sendAnalytics(shortCode, userAgent, clientIp);

    // Track response time
    const responseTime = Date.now() - startTime;
    metrics.responseTimes.push(responseTime);
    if (metrics.responseTimes.length > 1000) metrics.responseTimes.shift();
    metrics.avgResponseTime =
      metrics.responseTimes.reduce((a, b) => a + b, 0) /
      metrics.responseTimes.length;

    // Perform redirect
    res.redirect(301, urlData.longUrl);
  } catch (error) {
    metrics.notFound++;
    res.status(500).json({ error: "Internal server error" });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`✓ Redirect Service running on http://localhost:${PORT}`);
  console.log(`  GET /:shortCode - Redirect to long URL`);
  console.log(`  GET /health - Health check`);
  console.log(`  GET /stats - Service metrics`);
});
