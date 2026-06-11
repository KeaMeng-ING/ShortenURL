const express = require("express");
const cors = require("cors");

const app = express();
app.use(express.json());
app.use(cors());

// Analytics database
const analytics = {
  clicks: new Map(), // shortCode -> count
  clickDetails: new Map(), // shortCode -> [{ timestamp, ip, userAgent }]
  hourlyStats: new Map(), // hourly bucket -> count
};

// Service metrics
const metrics = {
  trackRequests: 0,
  analyticsErrors: 0,
  uniqueCodesTracked: 0,
};

/**
 * Get hour bucket for aggregation
 */
function getHourBucket(date = new Date()) {
  const d = new Date(date);
  d.setMinutes(0, 0, 0);
  return d.toISOString();
}

/**
 * POST /analytics/track
 * Receives click events from Redirect Service
 */
app.post("/analytics/track", (req, res) => {
  metrics.trackRequests++;

  const { shortCode, userAgent, ip, timestamp } = req.body;

  if (!shortCode) {
    return res.status(400).json({ error: "shortCode is required" });
  }

  try {
    // Track total clicks
    const currentClicks = analytics.clicks.get(shortCode) || 0;
    analytics.clicks.set(shortCode, currentClicks + 1);

    // Track detailed click info
    if (!analytics.clickDetails.has(shortCode)) {
      analytics.clickDetails.set(shortCode, []);
      metrics.uniqueCodesTracked++;
    }

    const details = analytics.clickDetails.get(shortCode);
    details.push({
      timestamp: timestamp || new Date(),
      ip,
      userAgent,
    });

    // Keep only last 1000 clicks per link for memory efficiency
    if (details.length > 1000) {
      details.shift();
    }

    // Track hourly stats
    const hourBucket = getHourBucket(new Date(timestamp));
    const hourlyCount = analytics.hourlyStats.get(hourBucket) || 0;
    analytics.hourlyStats.set(hourBucket, hourlyCount + 1);

    res.json({ success: true });
  } catch (error) {
    metrics.analyticsErrors++;
    console.error("Analytics tracking error:", error);
    res.status(500).json({ error: "Failed to track analytics" });
  }
});

/**
 * GET /analytics/top
 * Get top N most clicked links
 */
app.get("/analytics/top", (req, res) => {
  const { limit = 10 } = req.query;

  const sorted = Array.from(analytics.clicks.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, parseInt(limit))
    .map(([code, clicks]) => ({
      shortCode: code,
      clicks,
    }));

  res.json({
    topLinks: sorted,
    limit: parseInt(limit),
  });
});

/**
 * GET /analytics/hourly
 * Get hourly traffic stats
 */
app.get("/analytics/hourly", (req, res) => {
  const hourlyData = Array.from(analytics.hourlyStats.entries())
    .sort((a, b) => new Date(a[0]) - new Date(b[0]))
    .slice(-24) // Last 24 hours
    .map(([hour, count]) => ({
      hour,
      clicks: count,
    }));

  res.json({
    hourlyStats: hourlyData,
    totalClicks: Array.from(analytics.clicks.values()).reduce(
      (a, b) => a + b,
      0,
    ),
  });
});

/**
 * GET /analytics/geolocation-simulation/:shortCode
 * Simulated geolocation data (IP addresses)
 */
app.get("/analytics/geolocation-simulation/:shortCode", (req, res) => {
  const { shortCode } = req.params;
  const details = analytics.clickDetails.get(shortCode) || [];

  const ipBreakdown = {};
  details.forEach((click) => {
    const ip = click.ip || "unknown";
    ipBreakdown[ip] = (ipBreakdown[ip] || 0) + 1;
  });

  res.json({
    shortCode,
    totalClicks: details.length,
    uniqueIPs: Object.keys(ipBreakdown).length,
    ipBreakdown: Object.entries(ipBreakdown)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([ip, count]) => ({ ip, clicks: count })),
  });
});

/**
 * GET /analytics/:shortCode
 * Get analytics for a specific short code
 */
app.get("/analytics/:shortCode", (req, res) => {
  const { shortCode } = req.params;
  const { detailed } = req.query;

  const clicks = analytics.clicks.get(shortCode) || 0;
  const details = analytics.clickDetails.get(shortCode) || [];

  const response = {
    shortCode,
    totalClicks: clicks,
    recentClicks: detailed ? details.slice(-10) : details.length,
  };

  // If detailed, include breakdown by user agent
  if (detailed === "true") {
    const userAgentBreakdown = {};
    details.forEach((click) => {
      const ua = click.userAgent || "unknown";
      userAgentBreakdown[ua] = (userAgentBreakdown[ua] || 0) + 1;
    });
    response.userAgentBreakdown = userAgentBreakdown;
  }

  res.json(response);
});

/**
 * GET /stats
 * Analytics service metrics
 */
app.get("/stats", (req, res) => {
  const totalClicks = Array.from(analytics.clicks.values()).reduce(
    (a, b) => a + b,
    0,
  );

  res.json({
    service: "Analytics Service",
    metrics,
    data: {
      totalClicks,
      uniqueShortCodes: analytics.clicks.size,
      totalDetailRecords: Array.from(analytics.clickDetails.values()).reduce(
        (sum, arr) => sum + arr.length,
        0,
      ),
    },
    uptime: process.uptime(),
  });
});

/**
 * DELETE /analytics/:shortCode
 * Clean up analytics for a short code
 */
app.delete("/analytics/:shortCode", (req, res) => {
  const { shortCode } = req.params;

  analytics.clicks.delete(shortCode);
  analytics.clickDetails.delete(shortCode);

  res.json({ success: true, message: `Analytics deleted for ${shortCode}` });
});

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => {
  console.log(`✓ Analytics Service running on http://localhost:${PORT}`);
  console.log(`  POST /analytics/track - Track a click event`);
  console.log(`  GET /analytics/:shortCode - Get analytics for a link`);
  console.log(`  GET /analytics/top - Get top links`);
  console.log(`  GET /analytics/hourly - Get hourly traffic stats`);
  console.log(`  GET /stats - Service metrics`);
});
