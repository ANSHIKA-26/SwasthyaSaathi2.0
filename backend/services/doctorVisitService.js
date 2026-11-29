import { createHash } from 'node:crypto';
import { DoctorVisit } from '../models/DoctorVisit.js';
import { config } from '../config/env.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { decryptVisit, encryptVisit, visitKey } from '../utils/visitPrivacy.js';
import { decodeWav, encodeWav, findSpeech, SAMPLE_RATE } from '../utils/wav.js';
import { visitSummary } from './doctorVisitAnswers.js';
import { answerVisitWithAi } from './doctorVisitAi.js';
import { localizeVisitAnswer } from './doctorVisitTranslation.js';
import { transcribe } from './voice/speechToTextService.js';

export const VISIT_MAX_SECONDS = 180;
const CHUNK_SECONDS = 25;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const LEASE_MS = 15 * 60 * 1000;
export const visitOwnerHash = (token) => createHash('sha256').update(token).digest('hex');

export function createDoctorVisitService({ recognize = transcribe, key = visitKey, ai, aiEnabled = config.doctorVisits.aiEnabled } = {}) {
  const getKey = () => typeof key === 'function' ? key() : key;
  const scope = (ownerHash, id) => ({ ...(id ? { _id: id } : {}), ownerHash, expiresAt: { $gt: new Date() } });
  const pack = async (visit, value, field = 'content') => encryptVisit(
    field === 'audio' ? value : Buffer.from(JSON.stringify(value)), await getKey(), `${visit.id}:${field}`,
  );
  const unpack = async (visit, field = 'content') => {
    const bytes = decryptVisit(visit[field], await getKey(), `${visit.id}:${field}`);
    return field === 'audio' ? bytes : JSON.parse(bytes.toString('utf8'));
  };
  const load = async (ownerHash, id, audio = false) => {
    const visit = await DoctorVisit.findOne(scope(ownerHash, id)).select(`+content${audio ? ' +audio' : ''}`);
    if (!visit) throw notFound('This doctor visit was not found or has expired.');
    return visit;
  };
  const present = async (visit, details = true) => {
    const content = await unpack(visit);
    return {
      id: visit.id, doctorName: content.doctorName, language: content.language,
      createdAt: visit.createdAt, expiresAt: visit.expiresAt, status: visit.status,
      interrupted: visit.interrupted, durationSeconds: visit.durationSeconds,
      demoOnly: visit.demoOnly,
      ...(details ? {
        segments: content.segments, medications: content.medications,
        transcriptLanguages: [...new Set(content.segments.map((segment) => segment.language ?? content.language))],
        summary: visitSummary(content.segments),
        timestampKind: 'recording_sections', transcriptVerified: false,
      } : {}),
    };
  };

  return {
    async create(ownerHash, { audio, doctorName, language, interrupted, demoOnly }) {
      if (demoOnly !== true) throw badRequest('This feature accepts fictional demo recordings only.', 'VISIT_DEMO_ONLY');
      const samples = decodeWav(Buffer.from(audio, 'base64'), { maxSeconds: VISIT_MAX_SECONDS });
      if (!findSpeech(samples)) throw badRequest('No clear speech was found. Please record the doctor again.', 'VISIT_NO_SPEECH');
      const visit = new DoctorVisit({
        ownerHash, durationSeconds: samples.length / SAMPLE_RATE, interrupted,
        demoOnly: true, demoDeclaredAt: new Date(), expiresAt: new Date(Date.now() + RETENTION_MS),
      });
      visit.audio = await pack(visit, encodeWav(samples), 'audio');
      visit.content = await pack(visit, { doctorName, language, segments: [], medications: [] });
      await visit.save();
      return present(visit);
    },
    async list(ownerHash) {
      const visits = await DoctorVisit.find(scope(ownerHash)).select('+content').sort({ createdAt: -1 }).limit(100);
      return { visits: await Promise.all(visits.map((visit) => present(visit, false))) };
    },
    async get(ownerHash, id) {
      return present(await load(ownerHash, id));
    },
    async audio(ownerHash, id) {
      return unpack(await load(ownerHash, id, true), 'audio');
    },
    async remove(ownerHash, id) {
      const result = await DoctorVisit.deleteOne(scope(ownerHash, id));
      if (!result.deletedCount) throw notFound('This doctor visit was not found or has expired.');
      return { deleted: true };
    },
    async transcribe(ownerHash, id) {
      const visit = await DoctorVisit.findOneAndUpdate({
        ...scope(ownerHash, id),
        $or: [
          { status: { $in: ['recorded', 'failed'] } },
          { status: 'transcribing', transcriptionStartedAt: { $lt: new Date(Date.now() - LEASE_MS) } },
        ],
      }, { status: 'transcribing', transcriptionStartedAt: new Date() }, { returnDocument: 'after' }).select('+content +audio');
      if (!visit) {
        const existing = await load(ownerHash, id);
        if (existing.status === 'ready') return present(existing);
        throw conflict('The transcript is already being prepared. Please wait.', 'VISIT_BUSY');
      }
      try {
        const content = await unpack(visit);
        const samples = decodeWav(await unpack(visit, 'audio'), { maxSeconds: VISIT_MAX_SECONDS });
        const segments = [];
        for (let start = 0; start < samples.length; start += CHUNK_SECONDS * SAMPLE_RATE) {
          const end = Math.min(start + CHUNK_SECONDS * SAMPLE_RATE, samples.length);
          const chunk = samples.subarray(start, end);
          if (!findSpeech(chunk)) continue;
          const result = await recognize({ audio: encodeWav(chunk).toString('base64'), language: content.language, maxTokens: 400 });
          const text = result.text?.trim();
          if (!text || result.truncated) throw badRequest('A spoken part could not be fully transcribed. Listen to the recording and retry.', 'VISIT_UNCLEAR');
          segments.push({
            id: segments.length + 1, start: start / SAMPLE_RATE, end: end / SAMPLE_RATE, text,
            language: result.language ?? content.language,
          });
        }
        if (!segments.length) throw badRequest('No clear words were found in the recording.', 'VISIT_UNCLEAR');
        const encrypted = await pack(visit, { ...content, segments, medications: [] });
        const saved = await DoctorVisit.findOneAndUpdate({
          ...scope(ownerHash, id), status: 'transcribing', transcriptionStartedAt: visit.transcriptionStartedAt,
        }, { content: encrypted, status: 'ready' }, { returnDocument: 'after' }).select('+content');
        if (!saved) throw notFound('This visit was deleted or expired while the transcript was being prepared.');
        return present(saved);
      } catch (err) {
        await DoctorVisit.updateOne({
          ...scope(ownerHash, id), status: 'transcribing', transcriptionStartedAt: visit.transcriptionStartedAt,
        }, { status: 'failed' });
        throw err;
      }
    },
    async review(ownerHash, id, { medications, confirmed }) {
      if (!confirmed) throw badRequest('Confirm these instructions with the doctor or prescription first.', 'VISIT_REVIEW_REQUIRED');
      const visit = await load(ownerHash, id);
      if (visit.status !== 'ready' || visit.interrupted) {
        throw conflict('An incomplete visit cannot provide trusted medication instructions.', 'VISIT_INCOMPLETE');
      }
      const names = medications.map((medicine) => medicine.name.normalize('NFKC').toLowerCase());
      if (new Set(names).size !== names.length) throw badRequest('List each medicine only once.', 'VISIT_DUPLICATE_MEDICINE');
      const content = await unpack(visit);
      content.medications = medications.map((medicine) => ({ ...medicine, checkedAt: new Date().toISOString() }));
      visit.content = await pack(visit, content);
      // Do not recreate a visit if it was deleted while the review was being saved.
      const saved = await DoctorVisit.findOneAndUpdate(scope(ownerHash, id), { content: visit.content }, { returnDocument: 'after' }).select('+content');
      if (!saved) throw notFound();
      return present(saved);
    },
    async ask(ownerHash, id, { question, language }) {
      const visit = await present(await load(ownerHash, id));
      const answer = await answerVisitWithAi(visit, question, language, { ai, enabled: aiEnabled });
      const sourceLanguages = [...new Set(answer.passages.map((segment) => segment.language ?? visit.language))];
      const sourceLanguage = answer.medication ? 'unknown'
        : sourceLanguages.length === 1 ? sourceLanguages[0]
        : sourceLanguages.length > 1 ? 'mixed'
        : ['en', 'hi'].includes(language) ? language : 'en';
      return localizeVisitAnswer(answer, sourceLanguage, {
        ai: aiEnabled && visit.demoOnly ? ai : { enabled: false },
      });
    },
  };
}
