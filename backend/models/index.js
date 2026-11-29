import { Appointment } from './Appointment.js';
import { Conversation } from './Conversation.js';
import { DataSource } from './DataSource.js';
import { Department } from './Department.js';
import { Hospital } from './Hospital.js';
import { HospitalArea } from './HospitalArea.js';
import { OpdSchedule } from './OpdSchedule.js';
import { User } from './User.js';
import { DoctorVisit } from './DoctorVisit.js';

export { Appointment, Conversation, DataSource, Department, Hospital, HospitalArea, OpdSchedule, User, DoctorVisit };

const ALL_MODELS = [Hospital, HospitalArea, Department, OpdSchedule, Appointment, User, Conversation, DataSource, DoctorVisit];

// Makes sure every index exists (the map search needs the 2dsphere index before the first query).
export async function ensureIndexes() {
  for (const model of ALL_MODELS) {
    await model.init();
    await model.syncIndexes();
  }
}
