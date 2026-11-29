import mongoose from 'mongoose';

export const MAX_TURNS = 20;
export const CONVERSATION_TTL_MS = 24 * 60 * 60 * 1000;

const turnSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    text: String,
    intent: String,
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

// Short memory of one voice chat, so "open the second one" knows which list was shown.
const conversationSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true },
    user: String,
    language: { type: String, default: 'en' },
    state: { type: mongoose.Schema.Types.Mixed, default: {} },
    turns: { type: [turnSchema], default: [] },
    expiresAt: { type: Date, default: () => new Date(Date.now() + CONVERSATION_TTL_MS) },
  },
  { timestamps: true, minimize: false },
);

// MongoDB deletes old chats by itself once expiresAt has passed.
conversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Conversation = mongoose.model('Conversation', conversationSchema);
