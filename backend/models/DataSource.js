import mongoose from 'mongoose';

// Where hospital information comes from, so the app can show it honestly.
const dataSourceSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    description: String,
    url: String,
    license: String,
    attribution: String,
    status: { type: String, enum: ['active', 'planned'], default: 'active' },
  },
  { timestamps: true },
);

export const DataSource = mongoose.model('DataSource', dataSourceSchema);
