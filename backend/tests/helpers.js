// Starts the real app with a throwaway in-memory MongoDB (never the one in .env).
import { once } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { connectDB, disconnectDB, markDbReady } from '../config/db.js';
import { ensureIndexes } from '../models/index.js';
import { seedAll } from '../services/seedService.js';

export async function startTestServer(options = {}) {
  const mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri('swasthya_test'));
  await ensureIndexes();
  await seedAll();
  markDbReady();

  const server = createApp(options).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, url, body) {
    const response = await fetch(base + url, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: response.status, body: json, text, headers: response.headers };
  }

  return {
    base,
    get: (url) => request('GET', url),
    post: (url, body = {}) => request('POST', url, body),
    patch: (url, body = {}) => request('PATCH', url, body),
    del: (url) => request('DELETE', url),
    async stop() {
      await new Promise((resolve) => server.close(resolve));
      await disconnectDB();
      await mongod.stop();
    },
  };
}

// A small voice "client" that remembers the session and what the screen would show,
// like the website does after each reply.
export function voiceClient(api, { userId = null, language = 'en' } = {}) {
  const client = {
    sessionId: null,
    language,
    screen: { name: 'home' },
    last: null,
    async say(text, extra = {}) {
      return client.send({ text, ...extra });
    },
    async event(event) {
      return client.send({ event });
    },
    async send(payload) {
      const res = await api.post('/api/voice/command', {
        sessionId: client.sessionId,
        userId,
        language: client.language,
        screen: client.screen,
        ...payload,
      });
      if (res.status !== 200) throw new Error(`voice command failed ${res.status}: ${res.text}`);
      const reply = res.body;
      client.sessionId = reply.sessionId;
      client.language = reply.language;
      client.last = reply;
      client.applyActions(reply);
      return reply;
    },
    // Does to the pretend screen what the website does with the actions.
    applyActions(reply) {
      for (const action of reply.actions) {
        if (action.type === 'NAVIGATE') client.screen = { name: action.screen };
        if (action.type === 'SHOW_HOSPITALS') client.screen = { name: 'results', resultIds: action.hospitalIds };
        if (action.type === 'OPEN_HOSPITAL') {
          client.screen = { name: 'hospital', hospitalId: action.hospitalId, specialty: action.specialty ?? undefined };
        }
        if (action.type === 'SHOW_OPD') client.screen = { name: 'opd', hospitalId: action.hospitalId };
        if (action.type === 'START_BOOKING') {
          client.screen = { name: 'booking', hospitalId: action.hospitalId, form: {} };
        }
        if (action.type === 'SHOW_APPOINTMENTS') client.screen = { name: 'appointments' };
        if (action.type === 'SHOW_GUIDANCE') client.screen = { name: 'guidance' };
        if (action.type === 'SHOW_EMERGENCY') client.screen = { name: 'emergency' };
      }
      if (reply.data?.booking && client.screen.name === 'booking') {
        const { step, form, options } = reply.data.booking;
        client.screen = {
          ...client.screen,
          step,
          form: Object.fromEntries(Object.entries(form).filter(([, value]) => value !== null)),
          options: options.length ? options : undefined,
          awaiting: reply.awaiting === 'confirm' ? 'confirm' : undefined,
        };
      }
    },
  };
  return client;
}
