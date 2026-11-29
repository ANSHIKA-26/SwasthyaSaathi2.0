import mongoose from 'mongoose';

const departmentSchema = new mongoose.Schema(
  {
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true },
    specialty: { type: String, required: true },
    // Where to go inside the hospital, e.g. "Block A, Ground floor, Room 12".
    location: String,
    notes: String,
  },
  { timestamps: true },
);

departmentSchema.index({ hospital: 1, specialty: 1 }, { unique: true });

export const Department = mongoose.model('Department', departmentSchema);
