import {
  getDepartments,
  getHospitalDetails,
  getOpd,
  listHospitals,
  searchHospitals,
} from '../services/hospitalService.js';

export async function list(req, res) {
  res.json(await listHospitals(req.valid.query));
}

export async function search(req, res) {
  const { type: _type, ...params } = req.valid.query;
  res.json(await searchHospitals(params));
}

export async function details(req, res) {
  res.json(await getHospitalDetails(req.valid.params.id, { lang: req.valid.query.lang }));
}

export async function departments(req, res) {
  res.json(await getDepartments(req.valid.params.id, { lang: req.valid.query.lang }));
}

export async function opd(req, res) {
  res.json(await getOpd(req.valid.params.id, req.valid.query));
}
