// Anonymous users: no login, no password. The phone keeps a random id.
import { User } from '../models/index.js';
import { notFound } from '../utils/errors.js';

const toView = (user) => ({
  id: user._id,
  name: user.name ?? null,
  preferredLanguage: user.preferredLanguage,
  accessibility: user.accessibility,
  createdAt: user.createdAt,
});

export async function registerUser({ name, preferredLanguage, accessibility } = {}) {
  const user = await User.create({ name, preferredLanguage, accessibility });
  return toView(user.toObject());
}

export async function getUser(id) {
  const user = await User.findById(id).lean();
  if (!user) throw notFound('We could not find this profile.');
  return toView(user);
}

export async function updatePreferences(id, { name, preferredLanguage, accessibility = {} }) {
  const set = {};
  if (name !== undefined) set.name = name;
  if (preferredLanguage) set.preferredLanguage = preferredLanguage;
  for (const [key, value] of Object.entries(accessibility)) {
    if (value !== undefined) set[`accessibility.${key}`] = value;
  }
  const user = await User.findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after', runValidators: true }).lean();
  if (!user) throw notFound('We could not find this profile.');
  return toView(user);
}
