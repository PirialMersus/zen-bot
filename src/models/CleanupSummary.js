// src/models/CleanupSummary.js
import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    _id: String,
    expiresAt: { type: Date, required: true, expires: 0 },
    users: Number,
    reminders: Number,
    activities: Number,
    sessions: Number
  },
  { versionKey: false }
);

export default mongoose.model('CleanupSummary', schema);
