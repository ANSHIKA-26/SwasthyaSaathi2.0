import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config/env.js';
import { unavailable } from './errors.js';

let keyPromise;

async function loadKey() {
  if (config.isTest) return randomBytes(32);
  if (config.doctorVisits.encryptionKey) {
    if (!/^[a-f\d]{64}$/i.test(config.doctorVisits.encryptionKey)) {
      throw unavailable('DOCTOR_VISIT_ENCRYPTION_KEY must contain 64 hexadecimal characters.', 'VISIT_KEY_ERROR');
    }
    return Buffer.from(config.doctorVisits.encryptionKey, 'hex');
  }
  const file = config.doctorVisits.keyFile;
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    await writeFile(file, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  }
  const saved = (await readFile(file, 'utf8')).trim();
  if (!/^[a-f\d]{64}$/i.test(saved)) {
    throw unavailable('The doctor visit encryption key cannot be read. Restore the original key.', 'VISIT_KEY_ERROR');
  }
  return Buffer.from(saved, 'hex');
}

export function visitKey() {
  keyPromise ??= loadKey().catch((err) => {
    keyPromise = null;
    throw err;
  });
  return keyPromise;
}

// Bind ciphertext to both the visit and its field so records cannot be swapped.
export function encryptVisit(bytes, key, context) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

export function decryptVisit(bytes, key, context) {
  const buffer = Buffer.from(bytes);
  const decipher = createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(buffer.subarray(12, 28));
  return Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]);
}
