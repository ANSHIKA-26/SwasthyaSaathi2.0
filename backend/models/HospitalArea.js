import mongoose from 'mongoose';

// One square of the map (about 11 km wide) and when its real hospitals were last downloaded.
// The download covers the square plus one more square on every side.
const hospitalAreaSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    south: Number,
    west: Number,
    north: Number,
    east: Number,
    fetchedAt: { type: Date, default: null },
    found: { type: Number, default: 0 },
    failedAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true },
);

export const HospitalArea = mongoose.model('HospitalArea', hospitalAreaSchema);
