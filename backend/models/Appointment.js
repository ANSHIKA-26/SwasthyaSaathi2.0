import mongoose from 'mongoose';

// Demo bookings only. Nothing is sent to a real hospital.
const appointmentSchema = new mongoose.Schema(
  {
    referenceNumber: { type: String, required: true, unique: true },
    user: { type: String, required: true },
    hospital: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', required: true },
    specialty: { type: String, required: true },
    date: { type: String, required: true },
    time: { type: String, required: true },
    patient: {
      name: { type: String, required: true, trim: true, maxlength: 80 },
      age: { type: Number, required: true, min: 1, max: 120 },
      phone: { type: String, match: /^[6-9]\d{9}$/ },
    },
    language: { type: String, default: 'en' },
    status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed' },
    isDemo: { type: Boolean, default: true },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true },
);

appointmentSchema.index({ hospital: 1, specialty: 1, date: 1, time: 1, status: 1 });
appointmentSchema.index({ user: 1, date: 1 });
// One active booking per person, per department, per day.
appointmentSchema.index(
  { user: 1, hospital: 1, specialty: 1, date: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' }, name: 'one_active_booking_per_day' },
);

export const Appointment = mongoose.model('Appointment', appointmentSchema);
