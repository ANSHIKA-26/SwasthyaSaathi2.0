import {
  cancelAppointment,
  createAppointment,
  getAppointment,
  getSlotsForHospital,
  listUserAppointments,
} from '../services/appointmentService.js';

export async function slots(req, res) {
  res.json(await getSlotsForHospital(req.valid.query));
}

export async function create(req, res) {
  res.status(201).json(await createAppointment(req.valid.body));
}

export async function forUser(req, res) {
  res.json(await listUserAppointments(req.valid.params.userId, { lang: req.valid.query.lang }));
}

export async function details(req, res) {
  const { userId, lang } = req.valid.query;
  res.json(await getAppointment(req.valid.params.id, userId, { lang }));
}

export async function cancel(req, res) {
  const { userId, lang } = req.valid.query;
  res.json(await cancelAppointment(req.valid.params.id, userId, { lang }));
}
