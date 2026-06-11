# URL Shortener with Analytics - Microservices Architecture

A metrics-focused microservices demonstration showing how independent services scale differently based on traffic patterns.

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT TRAFFIC                           │
└────────────────────────────┬────────────────────────────────────┘
                              │
                              ▼
                      ┌───────────────┐
                      │  API GATEWAY  │
                      │   Port 8080   │
                      │ - JWT auth    │
                      │ - Rate limit  │
                      │ - Routing     │
                      └───────┬───────┘
                              │
         ┌────────────────────┼───────────────────┬───────────────┐
         │                    │                   │               │
         ▼                    ▼                   ▼               ▼
    SERVICE A            SERVICE B           SERVICE C       SERVICE D
   (Shortener)          (Redirect)          (Analytics)       (Auth)
   Port 3000            Port 3001           Port 3002        Port 3003

   - Creates short    - Handles redirects   - Tracks clicks   - Register/Login
     codes            - HEAVY TRAFFIC       - Processes        - Issues JWTs
   - Stores URLs      - Caches URLs           analytics       - In-memory users
   - LOW traffic      - 100x more traffic   - Aggregates
                                               metrics
```

## 📊 Service Overview

### Service A: Shortener Service (Port 3000)

**Purpose:** Create short URLs and manage the URL database

**Endpoints:**

- `POST /shorten` - Create a short URL
- `GET /urls/:shortCode` - Get URL details
- `GET /stats` - Service metrics

**Traffic:** ⚠️ LOW - Only called when users create short links
**Scaling:** Don't need to scale this much

```bash
POST /shorten
{
  "longUrl": "https://example.com/very/long/path"
}

Response:
{
  "shortCode": "ABC123",
  "shortUrl": "http://localhost:3001/ABC123",
  "longUrl": "https://example.com/very/long/path",
  "isNew": true
}
```

### Service B: Redirect Service (Port 3001)

**Purpose:** Redirect short codes to long URLs with caching

**Endpoints:**

- `GET /:shortCode` - Redirect to long URL (MAIN ENDPOINT)
- `GET /health` - Health check
- `GET /stats` - Service metrics

**Traffic:** 🚀 HEAVY - Called 100x+ more than shortener
**Scaling:** **SCALE THIS INDEPENDENTLY** - Add multiple instances behind a load balancer

**Features:**

- URL caching (5-minute TTL) to reduce load on Shortener
- Fire-and-forget analytics to not block redirects
- Response time tracking
- Cache hit rate monitoring

```bash
# User clicks a short link
GET /ABC123
→ 301 Redirect to original URL

# Service metrics show:
{
  "service": "Redirect Service",
  "metrics": {
    "redirectRequests": 150,
    "successfulRedirects": 148,
    "successRate": "98.67%",
    "cacheHitRate": "92.11%",
    "avgResponseTime": "2.45ms"
  }
}
```

### Service C: Analytics Service (Port 3002)

**Purpose:** Track and aggregate click metrics

**Endpoints:**

- `POST /analytics/track` - Record a click event
- `GET /analytics/:shortCode` - Get stats for a link
- `GET /analytics/top` - Get top N links
- `GET /analytics/hourly` - Get hourly traffic
- `GET /stats` - Service metrics

**Traffic:** 📊 MEDIUM - Receives 1 event per redirect (but fire-and-forget)
**Scaling:** Can scale with Redirect Service, but independent if needed

**Features:**

- Click tracking with timestamps
- User agent breakdown
- Hourly traffic aggregation
- Top links ranking
- Memory-efficient (keeps last 1000 clicks per link)

### Service D: Auth Service (Port 3003)

**Purpose:** User registration, login, and JWT issuance

**Endpoints:**

- `POST /auth/register` - Register a new user
- `POST /auth/login` - Login and receive a JWT
- `GET /auth/me` - Get the current user from a bearer token
- `GET /stats` - Service metrics

**Traffic:** ⚠️ LOW - Only called on signup/login
**Storage:** In-memory user store with bcrypt-hashed passwords

```bash
POST /auth/register
{ "username": "alice", "password": "hunter12" }

POST /auth/login
{ "username": "alice", "password": "hunter12" }

Response:
{ "token": "<jwt>", "tokenType": "Bearer", "expiresIn": "1h" }
```

### API Gateway (Port 8080)

**Purpose:** Single entry point - routes requests to the right service, validates JWTs, and rate-limits traffic

**Routes:**

- `POST /api/auth/register` / `POST /api/auth/login` - Proxied to Auth Service (public)
- `GET /r/:shortCode` - Proxied to Redirect Service (public, main traffic path)
- `POST /api/shorten`, `GET /api/urls/:shortCode` - Proxied to Shortener Service (**JWT required**)
- `GET /api/analytics/*` - Proxied to Analytics Service (**JWT required**)
- `GET /health` - Gateway health check
- `GET /stats` - Gateway metrics (requests, auth failures, rate limiting, proxy errors)

**Features:**

- Stateless JWT validation (shared `JWT_SECRET` with Auth Service - no extra network hop)
- Per-IP rate limiting (default 300 req/min, configurable via `RATE_LIMIT_MAX`)
- Path-based routing via `http-proxy-middleware`

```bash
# Get a token
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"alice","password":"hunter12"}'

# Use it to create a short URL
curl -X POST http://localhost:8080/api/shorten \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"longUrl":"https://example.com"}'

# Public redirect (no auth needed)
curl -L http://localhost:8080/r/ABC123
```

## 🚀 Getting Started

### Prerequisites

- Node.js 14+
- npm

### Installation

```bash
npm install
```

### Running the Services

**Option 1: Run all five services**

```bash
npm start
```

**Option 2: Run services individually in separate terminals**

```bash
# Terminal 1
npm run shortener

# Terminal 2
npm run redirect

# Terminal 3
npm run analytics

# Terminal 4
npm run auth

# Terminal 5
npm run gateway
```

### Testing

```bash
# Run comprehensive load test
npm test
```

The test will:

1. Create 5 short URLs
2. Simulate 100 redirects
3. Check analytics data
4. Display service metrics
5. Show why independent scaling matters

## 📈 Load Testing & Metrics

### Simulated Traffic Patterns

The load test demonstrates why you'd scale services differently:

```
Shortener Service:  10 requests/minute (low)
Redirect Service:  1000 requests/minute (100x higher!)
Analytics Service:  1000 requests/minute (but async, low latency)
```

### Key Metrics to Watch

**Redirect Service (the bottleneck):**

- **Cache Hit Rate** - Should improve with repeated traffic
- **Response Time** - Should be < 5ms on cache hits
- **Success Rate** - Should be > 99%

**Analytics Service:**

- **Track Requests** - Should match redirect requests
- **Unique Codes Tracked** - Number of different short links
- **Errors** - Should be minimal due to fire-and-forget pattern

## 🔧 Production Scaling Strategy

### Current Single-Instance Setup

```
1 × Shortener Service  (port 3000)
1 × Redirect Service   (port 3001)
1 × Analytics Service  (port 3002)
```

### Recommended Production Setup (10,000 requests/day)

```
1 × Shortener Service  (port 3000)  - Low traffic
5 × Redirect Service   (ports 3001-3005) - Behind load balancer
2 × Analytics Service  (ports 3002-3003) - Process async events
```

### For Ultra-Scale (1M requests/day)

```
2 × Shortener Service  (with read replicas)
50 × Redirect Service  (with advanced caching - Redis)
10 × Analytics Service (with Kafka for event streaming)
+ Database layer (PostgreSQL)
+ Cache layer (Redis)
+ Message queue (RabbitMQ/Kafka)
```

## 🎯 Why This Architecture Matters

### ✅ Advantages

1. **Independent Scaling**
   - Scale only what you need
   - Redirect service handles 100x+ traffic but uses minimal code

2. **Isolation**
   - Analytics failures don't break redirects
   - Shortener can go down without affecting existing links

3. **Technology Flexibility**
   - Each service can use different tech stacks
   - Easy to replace individual services

4. **Metrics-Focused**
   - Each service tracks its own performance
   - Easy to identify bottlenecks

5. **Demonstrates Real-World Patterns**
   - Async event handling (analytics)
   - Caching strategies (URL resolution)
   - Load-based service prioritization

### 🚨 Trade-offs

1. **Network Overhead**
   - Service-to-service calls add latency
   - Mitigated by caching in Redirect Service

2. **Operational Complexity**
   - More services to monitor
   - Distributed debugging harder

3. **Consistency**
   - Analytics might lag slightly
   - By design (fire-and-forget)

## 📝 Environment Variables

```bash
# Shortener Service
PORT=3000

# Redirect Service
PORT=3001
SHORTENER_URL=http://localhost:3000
ANALYTICS_URL=http://localhost:3002

# Analytics Service
PORT=3002

# Auth Service
PORT=3003
JWT_SECRET=dev-secret-change-in-production
JWT_EXPIRES_IN=1h

# API Gateway
PORT=8080
JWT_SECRET=dev-secret-change-in-production   # must match Auth Service
SHORTENER_URL=http://localhost:3000
REDIRECT_URL=http://localhost:3001
ANALYTICS_URL=http://localhost:3002
AUTH_URL=http://localhost:3003
RATE_LIMIT_MAX=300
```

## 🔍 Example Usage

### Create a short URL

```bash
curl -X POST http://localhost:3000/shorten \
  -H "Content-Type: application/json" \
  -d '{
    "longUrl": "https://github.com/facebook/react"
  }'
```

**Response:**

```json
{
  "shortCode": "XYZ789",
  "shortUrl": "http://localhost:3001/XYZ789",
  "longUrl": "https://github.com/facebook/react",
  "isNew": true
}
```

### Get redirect stats

```bash
curl http://localhost:3001/stats | jq .
```

### Get analytics for a link

```bash
curl http://localhost:3002/analytics/XYZ789?detailed=true | jq .
```

### Get top links

```bash
curl http://localhost:3002/analytics/top?limit=10 | jq .
```

## 📊 Metrics Available

### Per-Service Metrics

Each service exposes `/stats` endpoint showing:

- Request counts
- Error rates
- Success rates
- Response times
- Cache statistics (Redirect)
- Click counts (Analytics)

### Real-World Monitoring

In production, hook these into:

- Prometheus (metrics collection)
- Grafana (visualization)
- ELK Stack (logging)
- Jaeger (distributed tracing)

## 🛠️ Advanced Improvements

### To make it production-ready:

1. **Database Layer**
   - Replace in-memory storage with PostgreSQL
   - Add connection pooling

2. **Caching**
   - Replace URL cache with Redis
   - Improve hit rates

3. **Message Queue**
   - Use RabbitMQ/Kafka for analytics
   - Guarantee event delivery

4. **Monitoring**
   - Add Prometheus metrics
   - Health checks on all services

5. **Load Balancing**
   - Use Nginx/HAProxy
   - Distribute Redirect traffic

6. **Rate Limiting**
   - Prevent abuse
   - Fair usage policies

## 📚 Learning Outcomes

This project demonstrates:

- ✅ Microservices architecture principles
- ✅ Independent service scaling
- ✅ Async event handling (fire-and-forget)
- ✅ Caching strategies
- ✅ Metrics-driven design
- ✅ Service-to-service communication
- ✅ Load testing and bottleneck identification

## 📄 License

MIT

## 🤝 Contributing

Feel free to extend this example with:

- Database integration (PostgreSQL)
- Redis caching layer
- Docker containerization
- Kubernetes deployment
- Advanced analytics
- User authentication
