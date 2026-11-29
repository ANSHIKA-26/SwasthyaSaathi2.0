import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { LANGUAGE_CODES } from '../data/languages.js';

// No login: the app makes an anonymous id and keeps it on the phone.
const userSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    name: { type: String, trim: true, maxlength: 80 },
    preferredLanguage: { type: String, enum: LANGUAGE_CODES, default: 'en' },
    accessibility: {
      fontScale: { type: Number, min: 1, max: 2, default: 1.25 },
      autoSpeak: { type: Boolean, default: true },
      highContrast: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
