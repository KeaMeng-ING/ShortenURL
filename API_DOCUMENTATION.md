# API Documentation - URL Shortener Microservices

## Service A: Shortener Service (Port 3000)

### 1. Create a Short URL
**Endpoint:** `POST /shorten`

**Request:**
```bash
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{
    "longUrl": "https://github.com/facebook/react/blob/main/README.md"
  }'
```

**Response (201):**
```json
{
  "shortCode": "ABC123",
  "shortUrl": "http://localhost:3001/ABC123",
  "longUrl": "https://github.com/facebook/react/blob/main/README.md",
  "isNew": true
}
```

**Response (200 - Already Exists):**
```json
{
  "shortCode": "ABC123",
  "shortUrl": "http://localhost:3001/ABC123",
  "longUrl": "https://github.com/facebook/react/blob/main/README.md",
  "isNew": false
}
```

**Error Responses:**
```json
// 400 - Missing longUrl
{
  "error": "longUrl is required"
}

// 400 - Invalid URL
{
  "error": "Invalid URL format"
}
```

---

### 2. Get URL Details (Without Analytics)
**Endpoint:** `GET /urls/:shortCode`

**Request:**
```bash
curl http://localhost:3000/urls/ABC123
```

**Response (200):**
```json
{
  "shortCode": "ABC123",
  "longUrl": "https://github.com/facebook/react/blob/main/README.md",
  "createdAt": "2024-05-27T10:30:00Z",
  "clicks": 45
}
```

**Response (404):**
```json
{
  "error": "Short code not found"
}
```

---

### 3. Get Service Metrics
**Endpoint:** `GET /stats`

**Request:**
```bash
curl http://localhost:3000/stats | jq
```

**Response:**
```json
{
  "service": "Shortener Service",
  "metrics": {
    "shortenRequests": 150,
    "successfulShortens": 148,
    "errors": 2
  },
  "totalUrls": 42,
  "uptime": 3600.5
}
```

---

## Service B: Redirect Service (Port 3001)

### 1. Redirect to Long URL (Main Endpoint)
**Endpoint:** `GET /:shortCode`

**Request:**
```bash
curl -L http://localhost:3001/ABC123
# -L follows redirects
```

**Response (301):**
```
Location: https://github.com/facebook/react/blob/main/README.md
```

**Notes:**
- Returns 301 Moved Permanently
- Automatically sends click event to Analytics Service
- Uses caching to reduce load on Shortener Service
- Response time typically < 5ms on cache hits

**Response (404):**
```json
{
  "error": "Short code not found"
}
```

---

### 2. Health Check (For Load Balancer)
**Endpoint:** `GET /health`

**Request:**
```bash
curl http://localhost:3001/health
```

**Response (200):**
```json
{
  "status": "healthy",
  "service": "Redirect Service"
}
```

**Use Case:**
- Load balancers use this to verify service is running
- Deploy multiple instances behind load balancer
- Container orchestration systems (Kubernetes) use this

---

### 3. Get Service Metrics
**Endpoint:** `GET /stats`

**Request:**
```bash
curl http://localhost:3001/stats | jq
```

**Response:**
```json
{
  "service": "Redirect Service",
  "metrics": {
    "redirectRequests": 5234,
    "successfulRedirects": 5198,
    "notFound": 36,
    "cacheHits": 4787,
    "cacheMisses": 447,
    "analyticsErrors": 2,
    "avgResponseTime": 3.42,
    "successRate": "99.31%",
    "cacheHitRate": "91.49%"
  },
  "cache": {
    "size": 38,
    "ttl": "300s"
  },
  "uptime": 7200.5
}
```

**Key Metrics:**
- **successRate:** Should be > 99%
- **cacheHitRate:** Should improve over time (target: 90%+)
- **avgResponseTime:** Should be < 5ms
- **analyticsErrors:** Acceptable (doesn't break redirects)

---

## Service C: Analytics Service (Port 3002)

### 1. Track a Click Event (Called by Redirect Service)
**Endpoint:** `POST /analytics/track`

**Request:**
```bash
curl -X POST http://localhost:3002/analytics/track \
  -H "Content-Type: application/json" \
  -d '{
    "shortCode": "ABC123",
    "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    "ip": "192.168.1.100",
    "timestamp": "2024-05-27T10:30:00Z"
  }'
```

**Response (200):**
```json
{
  "success": true
}
```

**Notes:**
- Automatically called by Redirect Service
- Fire-and-forget pattern (doesn't block redirect)
- Timestamp is optional (uses current time if not provided)

---

### 2. Get Analytics for Specific Link
**Endpoint:** `GET /analytics/:shortCode?detailed=true`

**Request (Basic):**
```bash
curl http://localhost:3002/analytics/ABC123
```

**Response:**
```json
{
  "shortCode": "ABC123",
  "totalClicks": 245,
  "recentClicks": 10
}
```

**Request (Detailed):**
```bash
curl http://localhost:3002/analytics/ABC123?detailed=true
```

**Response (Detailed):**
```json
{
  "shortCode": "ABC123",
  "totalClicks": 245,
  "recentClicks": 10,
  "userAgentBreakdown": {
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64)": 120,
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0)": 85,
    "curl/7.68.0": 40
  }
}
```

---

### 3. Get Top Links
**Endpoint:** `GET /analytics/top?limit=10`

**Request:**
```bash
curl http://localhost:3002/analytics/top?limit=10 | jq
```

**Response:**
```json
{
  "topLinks": [
    {
      "shortCode": "ABC123",
      "clicks": 5234
    },
    {
      "shortCode": "XYZ789",
      "clicks": 3421
    },
    {
      "shortCode": "DEF456",
      "clicks": 2198
    }
  ],
  "limit": 10
}
```

**Query Parameters:**
- `limit` (optional, default: 10) - Number of top links to return

---

### 4. Get Hourly Traffic Stats
**Endpoint:** `GET /analytics/hourly`

**Request:**
```bash
curl http://localhost:3002/analytics/hourly | jq
```

**Response:**
```json
{
  "hourlyStats": [
    {
      "hour": "2024-05-27T00:00:00.000Z",
      "clicks": 342
    },
    {
      "hour": "2024-05-27T01:00:00.000Z",
      "clicks": 567
    },
    {
      "hour": "2024-05-27T02:00:00.000Z",
      "clicks": 234
    }
  ],
  "totalClicks": 15234
}
```

**Notes:**
- Returns last 24 hours of data
- Good for visualizing traffic patterns
- Useful for identifying peak hours

---

### 5. Get Geolocation Simulation (IP Breakdown)
**Endpoint:** `GET /analytics/geolocation-simulation/:shortCode`

**Request:**
```bash
curl http://localhost:3002/analytics/geolocation-simulation/ABC123 | jq
```

**Response:**
```json
{
  "shortCode": "ABC123",
  "totalClicks": 245,
  "uniqueIPs": 45,
  "ipBreakdown": [
    {
      "ip": "192.168.1.100",
      "clicks": 25
    },
    {
      "ip": "192.168.1.101",
      "clicks": 18
    },
    {
      "ip": "10.0.0.50",
      "clicks": 12
    }
  ]
}
```

**Notes:**
- Simulated geolocation (real world would use IP geolocation service)
- Shows traffic distribution across IPs
- Useful for detecting abuse/bot traffic

---

### 6. Get Service Metrics
**Endpoint:** `GET /stats`

**Request:**
```bash
curl http://localhost:3002/stats | jq
```

**Response:**
```json
{
  "service": "Analytics Service",
  "metrics": {
    "trackRequests": 5234,
    "analyticsErrors": 2,
    "uniqueCodesTracked": 38
  },
  "data": {
    "totalClicks": 15234,
    "uniqueShortCodes": 38,
    "totalDetailRecords": 38000
  },
  "uptime": 7200.5
}
```

---

### 7. Delete Analytics for a Link
**Endpoint:** `DELETE /analytics/:shortCode`

**Request:**
```bash
curl -X DELETE http://localhost:3002/analytics/ABC123
```

**Response (200):**
```json
{
  "success": true,
  "message": "Analytics deleted for ABC123"
}
```

**Notes:**
- Doesn't delete the short code itself (Shortener Service)
- Useful for privacy/GDPR compliance
- Removes all analytics history for the link

---

## Service D: Auth Service (Port 3003)

### 1. Register a User
**Endpoint:** `POST /auth/register`

**Request:**
```bash
curl -X POST http://localhost:3003/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username": "alice", "password": "hunter12"}'
```

**Response (201):**
```json
{ "id": 1, "username": "alice", "role": "user" }
```

**Error Responses:**
```json
// 400 - Invalid credentials
{ "error": "username (min 3 chars) and password (min 6 chars) are required" }

// 409 - Username taken
{ "error": "Username already exists" }
```

---

### 2. Login
**Endpoint:** `POST /auth/login`

**Request:**
```bash
curl -X POST http://localhost:3003/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "alice", "password": "hunter12"}'
```

**Response (200):**
```json
{ "token": "<jwt>", "tokenType": "Bearer", "expiresIn": "1h" }
```

**Response (401):**
```json
{ "error": "Invalid username or password" }
```

---

### 3. Get Current User
**Endpoint:** `GET /auth/me`

**Request:**
```bash
curl http://localhost:3003/auth/me -H "Authorization: Bearer <token>"
```

**Response (200):**
```json
{ "id": 1, "username": "alice", "role": "user" }
```

**Response (401):**
```json
{ "error": "Invalid or expired token" }
```

---

### 4. Get Service Metrics
**Endpoint:** `GET /stats`

**Request:**
```bash
curl http://localhost:3003/stats | jq
```

**Response:**
```json
{
  "service": "Auth Service",
  "metrics": {
    "registerRequests": 12,
    "loginRequests": 30,
    "successfulLogins": 28,
    "failedLogins": 2,
    "errors": 1
  },
  "totalUsers": 12,
  "uptime": 3600.5
}
```

---

## API Gateway (Port 8080)

The gateway is the single entry point for clients. It validates JWTs locally (shared `JWT_SECRET` with the Auth Service), applies per-IP rate limiting, and proxies to the underlying services.

| Gateway Route | Proxied To | Auth Required |
|----------------|------------|----------------|
| `POST /api/auth/register` | Auth `/auth/register` | No |
| `POST /api/auth/login` | Auth `/auth/login` | No |
| `GET /r/:shortCode` | Redirect `/:shortCode` | No |
| `POST /api/shorten` | Shortener `/shorten` | **Yes** |
| `GET /api/urls/:shortCode` | Shortener `/urls/:shortCode` | **Yes** |
| `GET /api/analytics/*` | Analytics `/analytics/*` | **Yes** |
| `GET /health` | Gateway health check | No |
| `GET /stats` | Gateway metrics | No |

### 1. Login via Gateway
```bash
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "alice", "password": "hunter12"}'
```

### 2. Create a Short URL (authenticated)
```bash
curl -X POST http://localhost:8080/api/shorten \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"longUrl": "https://example.com"}'
```

**Response (401, missing/invalid token):**
```json
{ "error": "Missing bearer token" }
```
```json
{ "error": "Invalid or expired token" }
```

### 3. Public Redirect via Gateway
```bash
curl -L http://localhost:8080/r/ABC123
```

### 4. Gateway Metrics
**Endpoint:** `GET /stats`

```json
{
  "service": "API Gateway",
  "metrics": {
    "totalRequests": 5234,
    "authorizedRequests": 1500,
    "unauthorizedRequests": 12,
    "rateLimited": 3,
    "proxyErrors": 0
  },
  "uptime": 7200.5
}
```

**Rate Limiting:**
- Default: 300 requests/minute per IP (`RATE_LIMIT_MAX`)
- Exceeding the limit returns `429`:
```json
{ "error": "Too many requests, please try again later" }
```

---

## Complete Usage Example

### Step 1: Create a short URL
```bash
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{
    "longUrl": "https://www.wikipedia.org/wiki/Microservices"
  }' | jq
```

**Output:**
```json
{
  "shortCode": "ABC123",
  "shortUrl": "http://localhost:3001/ABC123",
  "longUrl": "https://www.wikipedia.org/wiki/Microservices",
  "isNew": true
}
```

### Step 2: Simulate clicks (10 times)
```bash
for i in {1..10}; do
  curl -L http://localhost:3001/ABC123 > /dev/null 2>&1
  echo "Click $i sent"
  sleep 0.5
done
```

### Step 3: Check analytics
```bash
curl http://localhost:3002/analytics/ABC123?detailed=true | jq
```

**Output:**
```json
{
  "shortCode": "ABC123",
  "totalClicks": 10,
  "recentClicks": 10,
  "userAgentBreakdown": {
    "curl/7.68.0": 10
  }
}
```

### Step 4: Check service metrics
```bash
echo "=== Shortener Service ===" && curl http://localhost:3000/stats | jq .metrics
echo "=== Redirect Service ===" && curl http://localhost:3001/stats | jq .metrics
echo "=== Analytics Service ===" && curl http://localhost:3002/stats | jq .metrics
```

---

## Error Handling

### Common HTTP Status Codes

| Status | Meaning | Service |
|--------|---------|---------|
| 200 | Success | All |
| 201 | Created | Shortener |
| 301 | Permanent Redirect | Redirect |
| 400 | Bad Request | All |
| 404 | Not Found | All |
| 500 | Server Error | All |

### Example Error Responses

**Invalid Long URL:**
```bash
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{"longUrl": "not-a-url"}'
```

**Response:**
```json
{
  "error": "Invalid URL format"
}
```

**Short Code Not Found:**
```bash
curl http://localhost:3002/analytics/INVALID
```

**Response:**
```json
{
  "shortCode": "INVALID",
  "totalClicks": 0,
  "recentClicks": 0
}
```

---

## Performance Tips

### For Developers
1. Use short URLs for testing (easy to remember)
2. Monitor cache hit rate on Redirect Service
3. Check analytics errors - shouldn't block redirects

### For DevOps
1. Scale Redirect Service independently (10x other services)
2. Monitor response times (target: < 5ms)
3. Set up alerts on cache hit rate drop
4. Keep analytics service separate if high volume

### For Load Testing
1. Use the included `test-load.js` script
2. Focus traffic on Redirect Service
3. Monitor resource usage per service
4. Verify cache effectiveness

---

## Troubleshooting

### Redirect returns 404 but URL was created
**Cause:** Shortener and Redirect services not connected
**Solution:** Check SHORTENER_URL environment variable

### Analytics not showing clicks
**Cause:** Analytics service offline or not reachable
**Solution:** Check service is running, this doesn't break redirects

### High response times on Redirect Service
**Cause:** Cache misses, need to scale service
**Solution:** Add more instances behind load balancer

### Service won't start
**Cause:** Port already in use
**Solution:** Change PORT environment variable or kill process on port
