import { getUser, registerUser, updatePreferences } from '../services/userService.js';

export async function register(req, res) {
  res.status(201).json(await registerUser(req.valid.body));
}

export async function profile(req, res) {
  res.json(await getUser(req.valid.params.id));
}

export async function preferences(req, res) {
  res.json(await updatePreferences(req.valid.params.id, req.valid.body));
}
