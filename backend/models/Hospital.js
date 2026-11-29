import mongoose from 'mongoose';

const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    // GeoJSON order is [longitude, latitude].
    coordinates: { type: [Number], required: true },
  },
  { _id: false },
);

const textSchema = new mongoose.Schema({ en: String, hi: String }, { _id: false, strict: false });

const hospitalSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    names: { type: Map, of: String, default: {} },
    category: { type: String, enum: ['medical_college', 'district', 'general', 'chc', 'uphc'], required: true },
    ownership: { type: String, enum: ['government'], default: 'government' },
    address: {
      line: String,
      locality: String,
      localityKey: String,
      city: String,
      cityKey: String,
      state: String,
      pincode: String,
    },
    location: { type: pointSchema, required: true },
    phone: String,
    emergency24x7: { type: Boolean, default: false },
    specialties: { type: [String], default: [] },
    facilities: { type: [String], default: [] },
    notices: { type: [textSchema], default: [] },
    verification: {
      status: { type: String, enum: ['sample', 'unverified', 'verified'], default: 'unverified' },
      source: String,
      lastVerifiedAt: { type: Date, default: null },
    },
    isSample: { type: Boolean, default: false },
    // "sample" = made up for the demo, "openstreetmap" = a real hospital from the map.
    source: { type: String, enum: ['sample', 'openstreetmap'], default: 'sample' },
    // The place on OpenStreetMap, like "node/123".
    sourceRef: String,
    openingHours: String,
    website: String,
  },
  { timestamps: true },
);

hospitalSchema.index({ location: '2dsphere' });
hospitalSchema.index({ source: 1 });
hospitalSchema.index({ 'address.cityKey': 1, name: 1 });
hospitalSchema.index({ specialties: 1 });

export const Hospital = mongoose.model('Hospital', hospitalSchema);
