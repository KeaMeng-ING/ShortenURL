const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(express.json());
app.use(cors());

// In-memory user database (use a real database in production)
const users = new Map(); // username -> { id, username, passwordHash, role, createdAt }
let nextUserId = 1;

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

// Metrics
const metrics = {
  registerRequests: 0,
  loginRequests: 0,
  successfulLogins: 0,
  failedLogins: 0,
  errors: 0,
};

/**
 * Validate registration credentials
 */
function isValidCredentials(username, password) {
  return (
    typeof username === 'string' &&
    username.length >= 3 &&
    typeof password === 'string' &&
    password.length >= 6
  );
}

/**
 * POST /auth/register
 * Request body: { username, password }
 */
app.post('/auth/register', async (req, res) => {
  metrics.registerRequests++;

  const { username, password } = req.body;

  if (!isValidCredentials(username, password)) {
    metrics.errors++;
    return res.status(400).json({
      error: 'username (min 3 chars) and password (min 6 chars) are required',
    });
  }

  if (users.has(username)) {
    metrics.errors++;
    return res.status(409).json({ error: 'Username already exists' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    id: nextUserId++,
    username,
    passwordHash,
    role: 'user',
    createdAt: new Date(),
  };
  users.set(username, user);

  res.status(201).json({ id: user.id, username: user.username, role: user.role });
});

/**
 * POST /auth/login
 * Request body: { username, password }
 * Response: { token, tokenType, expiresIn }
 */
app.post('/auth/login', async (req, res) => {
  metrics.loginRequests++;

  const { username, password } = req.body;

  if (!username || !password) {
    metrics.errors++;
    return res.status(400).json({ error: 'username and password are required' });
  }

  const user = users.get(username);
  const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

  if (!user || !passwordMatches) {
    metrics.failedLogins++;
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const token = jwt.sign(
    { sub: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );

  metrics.successfulLogins++;
  res.json({ token, tokenType: 'Bearer', expiresIn: JWT_EXPIRES_IN });
});

/**
 * GET /auth/me
 * Returns the authenticated user's profile based on the bearer token
 */
app.get('/auth/me', (req, res) => {
  const authHeader = req.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    res.json({ id: payload.sub, username: payload.username, role: payload.role });
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
});

/**
 * GET /stats
 * Service metrics
 */
app.get('/stats', (req, res) => {
  res.json({
    service: 'Auth Service',
    metrics,
    totalUsers: users.size,
    uptime: process.uptime(),
  });
});

const PORT = process.env.PORT || 3003;
app.listen(PORT, () => {
  console.log(`✓ Auth Service running on http://localhost:${PORT}`);
  console.log(`  POST /auth/register - Register a new user`);
  console.log(`  POST /auth/login - Login and receive a JWT`);
  console.log(`  GET /auth/me - Get current user from token`);
  console.log(`  GET /stats - Service metrics`);
});
