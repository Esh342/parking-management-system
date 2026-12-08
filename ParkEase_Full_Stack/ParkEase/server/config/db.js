const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/parkease';
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  } catch (err) {
    console.error('\n✖ Could not connect to MongoDB.');
    console.error(`  Tried: ${uri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@')}`);
    console.error('  • Local MongoDB: make sure the MongoDB service is running.');
    console.error('  • Atlas: put your connection string in MONGODB_URI inside server/.env');
    console.error(`  Details: ${err.message}\n`);
    process.exit(1);
  }
}

module.exports = connectDB;
