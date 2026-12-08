const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    level: { type: Number, required: true, enum: [1, 2, 3] },
    spotNumber: { type: String, required: true },
    category: String,
    pricePerHour: Number,

    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true },

    vehicleNumber: { type: String, required: true }, // normalised: upper case, no spaces/dashes
    vehicleDisplay: String,                          // as the driver typed it

    vehiclePhoto: String,                            // saved file name in server/uploads/ (photo with the car number visible)

    duration: { type: Number, required: true },      // hours
    amount: { type: Number, required: true },        // ₹
    paymentStatus: { type: String, enum: ['unpaid', 'demo-paid'], default: 'unpaid' },
    paymentMethod: { type: String, enum: ['demo-qr', 'demo-counter'] },
    paidAt: Date,
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },

    // active    = currently reserved
    // completed = slot time ran out
    // released  = driver / admin checked out early
    status: { type: String, enum: ['active', 'completed', 'released'], default: 'active' },
    releasedAt: Date,
  },
  { timestamps: true }
);

// The database itself enforces the rules, so two people clicking at the same
// moment can never both get the same spot or the same car number.
// (Partial indexes: they only apply to bookings that are still 'active'.)
bookingSchema.index(
  { level: 1, spotNumber: 1 },
  { unique: true, partialFilterExpression: { status: 'active' }, name: 'one_active_booking_per_spot' }
);
bookingSchema.index(
  { vehicleNumber: 1 },
  { unique: true, partialFilterExpression: { status: 'active' }, name: 'one_active_booking_per_car' }
);
bookingSchema.index({ status: 1, endTime: 1 });

// Marks every booking whose time slot has ended as 'completed', freeing the spot & car number
bookingSchema.statics.expireOld = function () {
  return this.updateMany(
    { status: 'active', endTime: { $lte: new Date() } },
    { $set: { status: 'completed' } }
  );
};

module.exports = mongoose.model('Booking', bookingSchema);
