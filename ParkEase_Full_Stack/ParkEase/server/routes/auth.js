const express = require('express');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Used so a wrong email takes as long as a wrong password (no account guessing by timing)
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function publicUser(u) {
  return { name: u.name, email: u.email, role: u.role };
}

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, role, adminCode } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const pw = String(password || '');

    if (!cleanName || !cleanEmail || !pw) return res.status(400).json({ error: 'All fields are required.' });
    if (!EMAIL_RE.test(cleanEmail)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (pw.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    if (pw.length > 72) return res.status(400).json({ error: 'Password is too long (max 72 characters).' });
    if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
    if (role === 'admin' && adminCode !== process.env.ADMIN_ACCESS_CODE) {
      return res.status(403).json({ error: 'Invalid admin access code.' });
    }

    if (await User.exists({ email: cleanEmail })) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    await User.create({
      name: cleanName,
      email: cleanEmail,
      role,
      passwordHash: await bcrypt.hash(pw, 10),
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password, role } = req.body || {};
    const fail = () => res.status(401).json({ error: 'Incorrect email or password.' });

    const user = await User.findOne({ email: String(email || '').trim().toLowerCase(), role });
    const ok = await bcrypt.compare(String(password || ''), user ? user.passwordHash : DUMMY_HASH);
    if (!user || !ok) return fail();

    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me — who am I?
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: { name: req.user.name, email: req.user.email, role: req.user.role } });
});

module.exports = router;
