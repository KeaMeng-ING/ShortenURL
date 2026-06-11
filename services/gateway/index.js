const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const { createProxyMiddleware } = require("http-proxy-middleware");

const app = express();
app.use(cors());

// Configuration
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-in-production";
const SHORTENER_SERVICE_URL =
  process.env.SHORTENER_URL || "http://localhost:3000";
const REDIRECT_SERVICE_URL =
  process.env.REDIRECT_URL || "http://localhost:3001";
const ANALYTICS_SERVICE_URL =
  process.env.ANALYTICS_URL || "http://localhost:3002";
const AUTH_SERVICE_URL = process.env.AUTH_URL || "http://localhost:3003";

// Metrics
const metrics = {
  totalRequests: 0,
  authorizedRequests: 0,
  unauthorizedRequests: 0,
  rateLimited: 0,
  proxyErrors: 0,
};

app.use((req, res, next) => {
  metrics.totalRequests++;
  next();
});

/**
 * GET /health
 * Health check for load balancer
 */
app.get("/health", (req, res) => {
  res.json({ status: "healthy", service: "API Gateway" });
});

/**
 * GET /stats
 * Gateway metrics
 */
app.get("/stats", (req, res) => {
  res.json({
    service: "API Gateway",
    metrics,
    uptime: process.uptime(),
  });
});

// Rate limiting - protect downstream services from abuse
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX) || 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    metrics.rateLimited++;
    res
      .status(429)
      .json({ error: "Too many requests, please try again later" });
  },
});
app.use(limiter);

/**
 * JWT auth middleware - validates Bearer tokens locally (stateless)
 */
function requireAuth(req, res, next) {
  const authHeader = req.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    metrics.unauthorizedRequests++;
    return res.status(401).json({ error: "Missing bearer token" });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    metrics.authorizedRequests++;
    next();
  } catch (error) {
    metrics.unauthorizedRequests++;
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

/**
 * Build a proxy middleware to a downstream service
 */
function proxy(target, pathRewrite) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite,
    on: {
      error: (err, req, res) => {
        metrics.proxyErrors++;
        res.status(502).json({ error: "Bad gateway", target });
      },
    },
  });
}

// Public: Auth routes (register/login)
app.use("/api/auth", proxy(AUTH_SERVICE_URL, { "^/api/auth": "/auth" }));

// Public: Redirect (heavy traffic, main short-link endpoint)
app.use("/r", proxy(REDIRECT_SERVICE_URL, { "^/r": "" }));

// Protected: Shortener (create/manage short URLs)
app.use(
  "/api/shorten",
  requireAuth,
  proxy(SHORTENER_SERVICE_URL, { "^/api/shorten": "/shorten" }),
);
app.use(
  "/api/urls",
  requireAuth,
  proxy(SHORTENER_SERVICE_URL, { "^/api/urls": "/urls" }),
);

// Protected: Analytics
app.use(
  "/api/analytics",
  requireAuth,
  proxy(ANALYTICS_SERVICE_URL, { "^/api/analytics": "/analytics" }),
);

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`✓ API Gateway running on http://localhost:${PORT}`);
  console.log(`  POST /api/auth/register - Register a new user (public)`);
  console.log(`  POST /api/auth/login - Login and receive a JWT (public)`);
  console.log(`  GET /r/:shortCode - Redirect to long URL (public)`);
  console.log(`  POST /api/shorten - Create a short URL (auth required)`);
  console.log(`  GET /api/urls/:shortCode - Get URL details (auth required)`);
  console.log(`  GET /api/analytics/* - Analytics endpoints (auth required)`);
  console.log(`  GET /health - Health check`);
  console.log(`  GET /stats - Gateway metrics`);
});
