import type { IncomingMessage, ServerResponse } from 'node:http';
import { ROOM_NAME } from '../src/data/campus';
import {
  EXPLANATION_PATH, EXPLANATIONS, isLocalMinute, type ExplanationInput,
} from '../src/lib/explanation';
import { createMockAdapter, generateExplanation, type DemoMode } from './adapter';

const MAX_BODY_BYTES = 512;

function isExplanationInput(value: unknown): value is ExplanationInput {
  if (typeof value !== 'object' || value === null || Object.keys(value).length !== 5) return false;
  const data = value as Record<string, unknown>;
  if (data.roomLabel !== ROOM_NAME || !isLocalMinute(data.start) || !isLocalMinute(data.end)) return false;
  if (typeof data.reasonCode !== 'string' || !Object.hasOwn(EXPLANATIONS, data.reasonCode)) return false;
  return data.isAvailable === (data.reasonCode === 'available');
}

export function createExplanationRoute(mode: DemoMode) {
  const adapter = createMockAdapter(mode);

  return async (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    if (request.url?.split('?', 1)[0] !== EXPLANATION_PATH) {
      next();
      return;
    }

    function reply(status: number, payload: unknown) {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(payload));
    }

    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      reply(405, { error: 'Use POST for this endpoint.' });
      return;
    }
    if (request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      reply(415, { error: 'Use application/json.' });
      return;
    }

    let raw = '';
    try {
      request.setEncoding('utf8');
      for await (const chunk of request) {
        raw += chunk;
        if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
          reply(413, { error: 'Explanation request is too large.' });
          return;
        }
      }
    } catch {
      return;
    }

    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      reply(400, { error: 'Invalid JSON.' });
      return;
    }
    if (!isExplanationInput(input)) {
      reply(400, { error: 'Invalid explanation input.' });
      return;
    }
    if (mode === 'unconfigured') {
      reply(503, { error: 'Explanation adapter unavailable.' });
      return;
    }
    try {
      reply(200, await generateExplanation(input, adapter));
    } catch {
      reply(503, { error: 'Explanation adapter unavailable.' });
    }
  };
}

export function explanationMode(value: string | undefined): DemoMode {
  if (value === undefined || value === 'mock') return 'mock';
  if (value === 'timeout' || value === 'error') return value;
  return 'unconfigured';
}
