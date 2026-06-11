const express = require("express");
const cors = require("cors");

const app = express();
app.use(express.json());
app.use(cors());

// In-memory database (use Redis in production)
const urlDatabase = new Map();

// Helper: Generate short code
function generateShortCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Helper: Validate URL
function isValidUrl(urlString) {
  try {
    new URL(urlString);
    return true;
  } catch {
    return false;
  }
}

// Metrics
const metrics = {
  shortenRequests: 0,
  successfulShortens: 0,
  errors: 0,
};

/**
 * POST /shorten
 * Request body: { longUrl: "https://example.com/very/long/path" }
 * Response: { shortCode: "ABC123", shortUrl: "http://localhost:3000/ABC123", longUrl: "..." }
 */
app.post("/shorten", (req, res) => {
  metrics.shortenRequests++;

  const { longUrl } = req.body;

  // Validation
  if (!longUrl) {
    metrics.errors++;
    return res.status(400).json({ error: "longUrl is required" });
  }

  if (!isValidUrl(longUrl)) {
    metrics.errors++;
    return res.status(400).json({ error: "Invalid URL format" });
  }

  try {
    // Check if URL already exists
    for (const [code, data] of urlDatabase.entries()) {
      if (data.longUrl === longUrl) {
        return res.status(200).json({
          shortCode: code,
          shortUrl: `http://localhost:8080/r/${code}`,
          longUrl,
          isNew: false,
        });
      }
    }

    // Generate unique short code
    let shortCode;
    let attempts = 0;
    do {
      shortCode = generateShortCode();
      attempts++;
    } while (urlDatabase.has(shortCode) && attempts < 100);

    if (attempts >= 100) {
      metrics.errors++;
      return res
        .status(500)
        .json({ error: "Could not generate unique short code" });
    }

    // Store in database
    urlDatabase.set(shortCode, {
      longUrl,
      createdAt: new Date(),
      clicks: 0,
    });

    metrics.successfulShortens++;

    res.status(201).json({
      shortCode,
      shortUrl: `http://localhost:8080/r/${shortCode}`,
      longUrl,
      isNew: true,
    });
  } catch (error) {
    metrics.errors++;
    res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * GET /urls/:shortCode
 * Returns URL details without incrementing analytics
 */
app.get("/urls/:shortCode", (req, res) => {
  const { shortCode } = req.params;
  const urlData = urlDatabase.get(shortCode);

  if (!urlData) {
    return res.status(404).json({ error: "Short code not found" });
  }

  res.json({
    shortCode,
    longUrl: urlData.longUrl,
    createdAt: urlData.createdAt,
    clicks: urlData.clicks,
  });
});

/**
 * GET /stats
 * Service metrics
 */
app.get("/stats", (req, res) => {
  res.json({
    service: "Shortener Service",
    metrics,
    totalUrls: urlDatabase.size,
    uptime: process.uptime(),
  });
});

/**
 * POST /analytics/increment
 * Called by Redirect Service when a link is clicked
 */
app.post("/analytics/increment", (req, res) => {
  const { shortCode } = req.body;

  if (!shortCode) {
    return res.status(400).json({ error: "shortCode is required" });
  }

  const urlData = urlDatabase.get(shortCode);
  if (urlData) {
    urlData.clicks++;
  }

  res.json({ success: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✓ Shortener Service running on http://localhost:${PORT}`);
  console.log(`  POST /shorten - Create a short URL`);
  console.log(`  GET /urls/:shortCode - Get URL details`);
  console.log(`  GET /stats - Service metrics`);
});
