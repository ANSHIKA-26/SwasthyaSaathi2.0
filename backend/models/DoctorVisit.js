import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    ownerHash: { type: String, required: true, index: true },
    audio: { type: Buffer, required: true, select: false },
    content: { type: Buffer, required: true, select: false },
    status: { type: String, enum: ['recorded', 'transcribing', 'ready', 'failed'], default: 'recorded' },
    interrupted: { type: Boolean, default: false },
    durationSeconds: { type: Number, required: true },
    transcriptionStartedAt: Date,
    demoOnly: { type: Boolean, required: true },
    demoDeclaredAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const DoctorVisit = mongoose.model('DoctorVisit', schema);
