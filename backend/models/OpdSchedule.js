import mongoose from 'mongoose';

const hhmm = { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/, required: true };

// One row = one department's OPD on one day of the week (0 = Sunday).
const opdScheduleSchema = new mongoose.Schema(
  {
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true },
    specialty: { type: String, required: true },
    weekday: { type: Number, min: 0, max: 6, required: true },
    opensAt: hhmm,
    closesAt: hhmm,
    registrationFrom: hhmm,
    registrationUntil: hhmm,
    slotMinutes: { type: Number, default: 30 },
    capacityPerSlot: { type: Number, default: 4 },
  },
  { timestamps: true },
);

opdScheduleSchema.index({ hospital: 1, specialty: 1, weekday: 1 }, { unique: true });

export const OpdSchedule = mongoose.model('OpdSchedule', opdScheduleSchema);
