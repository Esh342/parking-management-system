const jwt = require('jsonwebtoken');
const User = require('../models/User');

function getSecret() {
  return process.env.JWT_SECRET;
}

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, getSecret(), { expiresIn: '12h' });
}

// Requires a valid "Authorization: Bearer <token>" header
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Please sign in.' });

    const payload = jwt.verify(token, getSecret());
    const user = await User.findById(payload.sub);
    if (!user) return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });

    req.user = { id: user._id, name: user.name, email: user.email, role: user.role };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'Not allowed.' });
    next();
  };
}

module.exports = { signToken, requireAuth, requireRole };
