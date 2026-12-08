require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');

const connectDB = require('./config/db');
const User = require('./models/User');
const Booking = require('./models/Booking');

// ---- Config checks ----
if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('JWT_SECRET must be set in production.');
    process.exit(1);
  }
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('! JWT_SECRET not set — using a temporary one (everyone is signed out whenever the server restarts).');
}
process.env.ADMIN_ACCESS_CODE = process.env.ADMIN_ACCESS_CODE || 'PARK-ADMIN-2026';

const app = express();
app.use(helmet({ contentSecurityPolicy: { directives: { ...helmet.contentSecurityPolicy.getDefaultDirectives(), 'upgrade-insecure-requests': null, 'img-src': ["'self'", 'data:', 'blob:'] } } }));
app.use(express.json({ limit: '10kb' }));

// ---- API ----
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api/bookings', require('./routes/bookings'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---- Frontend (static files) ----
const reactAppEntry = path.join(__dirname, '..', 'public', 'react-app', 'index.html');
app.get(['/parking.html', '/admin.html'], (req, res, next) => {
  res.sendFile(reactAppEntry, (err) => {
    if (!err) return;
    if (err.code === 'ENOENT') {
      return res.status(503).send('React app build is missing. Run npm run build from the project root.');
    }
    next(err);
  });
});
app.use(express.static(path.join(__dirname, '..', 'public')));

// ---- Error handler ----
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

// Creates the default admin the first time the server runs
async function seedAdmin() {
  const email = (process.env.DEFAULT_ADMIN_EMAIL || 'admin@parkease.com').toLowerCase();
  if (await User.exists({ email })) return;
  const password = process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@123';
  await User.create({ name: 'Administrator', email, role: 'admin', passwordHash: await bcrypt.hash(password, 10) });
  console.log(`Default admin created: ${email}`);
}

async function start() {
  await connectDB();
  await Booking.init();   // make sure the unique indexes exist before taking requests
  await User.init();
  await seedAdmin();

  // Free spots whose slot has ended, every 30 seconds
  setInterval(() => Booking.expireOld().catch((e) => console.error(e)), 30 * 1000);

  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`ParkEase running → http://localhost:${port}`));
}

if (require.main === module) start();
module.exports = { app, start };
