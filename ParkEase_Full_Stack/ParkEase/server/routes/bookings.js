const path = require('path');
const fs = require('fs');
const express = require('express');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const { requireAuth, requireRole } = require('../middleware/auth');
const { LEVELS, getSpot, getSpots } = require('../config/spots');
const {
  BUSY_OCCUPANCY_THRESHOLD,
  BUSY_GATE_SURCHARGE,
  isBusy,
  getPricePerHour,
} = require('../config/pricing');
const { upload, UPLOAD_DIR, MAX_SIZE, MIME_BY_EXT, looksLikeImage, removeFile } = require('../config/upload');

const router = express.Router();
router.use(requireAuth);

const normalizeVehicle = (v) => String(v || '').replace(/[\s-]/g, '').toUpperCase();

// What a viewer is allowed to see. Other drivers only get the time slot;
// the owner and admins get the full booking.
function present(b, viewer) {
  const mine = String(b.user) === String(viewer.id);
  const out = {
    id: b._id,
    level: b.level,
    spotNumber: b.spotNumber,
    startTime: b.startTime.getTime(),
    endTime: b.endTime.getTime(),
    mine,
  };
  if (mine || viewer.role === 'admin') {
    Object.assign(out, {
      name: b.name,
      email: b.email,
      vehicleNumber: b.vehicleDisplay || b.vehicleNumber,
      category: b.category,
      hasPhoto: !!b.vehiclePhoto,
      duration: b.duration,
      amount: b.amount,
      paymentStatus: b.paymentStatus || 'unpaid',
      paymentMethod: b.paymentMethod || null,
      paidAt: b.paidAt ? b.paidAt.getTime() : null,
      bookedAt: b.createdAt.getTime(),
    });
  }
  return out;
}

// GET /api/bookings — every currently active booking (all basements)
router.get('/', async (req, res, next) => {
  try {
    await Booking.expireOld();
    const active = await Booking.find({ status: 'active' }).sort({ level: 1, spotNumber: 1 });
    res.json(active.map((b) => present(b, req.user)));
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings/pricing — occupancy and current spot prices for each basement
router.get('/pricing', async (req, res, next) => {
  try {
    await Booking.expireOld();
    const active = await Booking.find({ status: 'active' }).select('level spotNumber');
    const totalSpots = getSpots().length;
    const levels = {};

    LEVELS.forEach((level) => {
      const bookedCount = active.filter((booking) => booking.level === level).length;
      const busy = isBusy(bookedCount, totalSpots);
      levels[level] = {
        bookedCount,
        totalSpots,
        occupancyPercent: Math.round((bookedCount / totalSpots) * 100),
        busy,
        prices: Object.fromEntries(
          getSpots().map((spot) => [spot.spotNumber, getPricePerHour(spot, level, busy)])
        ),
      };
    });

    res.json({
      busyThresholdPercent: BUSY_OCCUPANCY_THRESHOLD * 100,
      busyGateSurcharge: BUSY_GATE_SURCHARGE,
      levels,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/bookings — reserve a spot (multipart form: fields + the vehicle photo)
function receivePhoto(req, res, next) {
  upload.single('vehiclePhoto')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `Photo is too large (max ${MAX_SIZE / 1024 / 1024} MB).` });
    }
    if (err.code === 'BAD_FILE_TYPE') return res.status(400).json({ error: err.message });
    if (err.name === 'MulterError') return res.status(400).json({ error: 'Could not read the uploaded photo.' });
    next(err);
  });
}

router.post('/', receivePhoto, async (req, res, next) => {
  let saved = false; // if the booking is not saved, the uploaded file is deleted again
  try {
    const { level, spotNumber, vehicleNumber, duration, name } = req.body || {};

    const lvl = Number(level);
    const spot = getSpot(String(spotNumber || ''));
    const vehicle = normalizeVehicle(vehicleNumber);
    const hours = Number(duration);
    const driverName = String(name || '').trim() || req.user.name;

    if (!LEVELS.includes(lvl) || !spot) return res.status(400).json({ error: 'That parking spot does not exist.' });
    if (!/^[A-Z0-9]{2,15}$/.test(vehicle)) {
      return res.status(400).json({ error: 'Enter a valid car number (letters and digits only).' });
    }
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
      return res.status(400).json({ error: 'Duration must be between 1 and 24 hours.' });
    }
    if (driverName.length > 80) return res.status(400).json({ error: 'Name is too long.' });

    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a photo of the vehicle with the car number visible.' });
    }
    if (!looksLikeImage(req.file.path)) {
      return res.status(400).json({ error: 'That file is not a valid JPG, PNG or WEBP image.' });
    }

    await Booking.expireOld();

    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + hours * 60 * 60 * 1000);
    const bookedCount = await Booking.countDocuments({ level: lvl, status: 'active' });
    const busy = isBusy(bookedCount, getSpots().length);
    const pricePerHour = getPricePerHour(spot, lvl, busy);

    try {
      const booking = await Booking.create({
        level: lvl,
        spotNumber: spot.spotNumber,
        category: spot.category,
        pricePerHour,
        user: req.user.id,
        name: driverName,
        email: req.user.email,
        vehicleNumber: vehicle,
        vehicleDisplay: String(vehicleNumber).trim().toUpperCase(),
        vehiclePhoto: req.file.filename,
        duration: hours,
        amount: pricePerHour * hours,
        startTime,
        endTime,
      });
      saved = true;
      return res.status(201).json(present(booking, req.user));
    } catch (err) {
      if (err.code !== 11000) throw err;

      // The unique indexes rejected it — find out which rule was broken
      if (err.keyPattern && err.keyPattern.vehicleNumber) {
        const other = await Booking.findOne({ status: 'active', vehicleNumber: vehicle });
        return res.status(409).json({
          code: 'CAR_EXISTS',
          error: `Car number ${String(vehicleNumber).trim().toUpperCase()} already exists — it is already registered in an active slot.`,
          endTime: other ? other.endTime.getTime() : null,
          level: other ? other.level : null,
        });
      }
      return res.status(409).json({
        code: 'SPOT_TAKEN',
        error: 'Sorry, that spot was just booked by someone else. Please pick another one.',
      });
    }
  } catch (err) {
    next(err);
  } finally {
    if (!saved && req.file) removeFile(req.file.path);
  }
});

// POST /api/bookings/:id/demo-payment — record the explicitly simulated payment
router.post('/:id/demo-payment', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid booking id.' });

    const method = String((req.body || {}).method || '');
    if (!['demo-qr', 'demo-counter'].includes(method)) {
      return res.status(400).json({ error: 'Choose a supported demo payment method.' });
    }

    await Booking.expireOld();
    const booking = await Booking.findOne({ _id: req.params.id, status: 'active' });
    if (!booking) return res.status(404).json({ error: 'Active booking not found.' });
    if (String(booking.user) !== String(req.user.id)) {
      return res.status(403).json({ error: 'You can only pay for your own booking.' });
    }
    if (booking.paymentStatus !== 'demo-paid') {
      booking.paymentStatus = 'demo-paid';
      booking.paymentMethod = method;
      booking.paidAt = new Date();
      await booking.save();
    }

    res.json(present(booking, req.user));
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings/:id/photo — the uploaded vehicle photo (owner or admin only)
router.get('/:id/photo', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid booking id.' });

    const booking = await Booking.findById(req.params.id);
    if (!booking || !booking.vehiclePhoto) return res.status(404).json({ error: 'No photo for this booking.' });

    const isOwner = String(booking.user) === String(req.user.id);
    if (!isOwner && req.user.role !== 'admin') return res.status(403).json({ error: 'Not allowed.' });

    const file = path.join(UPLOAD_DIR, path.basename(booking.vehiclePhoto)); // basename: no path tricks
    const type = MIME_BY_EXT[path.extname(file).toLowerCase()];
    if (!type || !fs.existsSync(file)) return res.status(404).json({ error: 'Photo file is missing.' });

    res.set({ 'Content-Type': type, 'Cache-Control': 'private, max-age=3600' });
    res.sendFile(file);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/bookings/:id — admin release
router.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid booking id.' });

    const booking = await Booking.findOne({ _id: req.params.id, status: 'active' });
    if (!booking) return res.status(404).json({ error: 'Booking not found (it may have already ended).' });

    booking.status = 'released';
    booking.releasedAt = new Date();
    await booking.save();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
