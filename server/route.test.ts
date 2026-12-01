// @vitest-environment node

import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { ROOM_NAME } from '../src/data/campus';
import { EXPLANATION_PATH, EXPLANATIONS, type ExplanationInput, type ExplanationReason } from '../src/lib/explanation';
import { generateExplanation, type DemoMode } from './adapter';
import { createExplanationRoute } from './route';

const available: ExplanationInput = {
  roomLabel: ROOM_NAME,
  start: '2026-10-27T10:30',
  end: '2026-10-27T11:00',
  isAvailable: true,
  reasonCode: 'available',
};

async function post(raw: string, mode: DemoMode = 'mock') {
  const request = Object.assign(Readable.from([Buffer.from(raw)]), {
    url: EXPLANATION_PATH,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  });
  const response = { writeHead: vi.fn(), end: vi.fn() };
  await createExplanationRoute(mode)(
    request as unknown as IncomingMessage,
    response as unknown as ServerResponse,
    () => { throw new Error('Expected the API route to handle this request'); },
  );
  return {
    status: response.writeHead.mock.calls[0]?.[0],
    body: JSON.parse(response.end.mock.calls[0]?.[0]),
  };
}

describe('explanation HTTP contract', () => {
  it.each<[ExplanationReason, string, string]>([
    ['available', '10:30', '11:00'],
    ['overlap', '11:00', '11:15'],
    ['room_blocked', '10:30', '11:00'],
    ['invalid_range', '11:00', '10:30'],
    ['in_past', '09:30', '10:30'],
    ['too_long', '12:00', '14:01'],
  ])('explains %s using the checker reason', async (reasonCode, start, end) => {
    const outcome = await post(JSON.stringify({
      ...available,
      start: `2026-10-27T${start}`,
      end: `2026-10-27T${end}`,
      isAvailable: reasonCode === 'available',
      reasonCode,
    }));
    expect(outcome).toEqual({ status: 200, body: { explanation: EXPLANATIONS[reasonCode] } });
  });

  it.each([
    ['empty body', ''],
    ['malformed JSON', '{'],
    ['missing room', JSON.stringify({ ...available, roomLabel: '' })],
    ['unrecognized room', JSON.stringify({ ...available, roomLabel: 'Study Room B' })],
    ['malformed time', JSON.stringify({ ...available, start: '10:30 tomorrow' })],
    ['invalid calendar day', JSON.stringify({ ...available, start: '2026-02-30T10:30' })],
    ['overlong time', JSON.stringify({ ...available, start: '1'.repeat(100) })],
    ['inconsistent status and reason', JSON.stringify({ ...available, reasonCode: 'overlap' })],
    ['extra field', JSON.stringify({ ...available, note: 'Demo note' })],
  ])('returns 400 for %s', async (_name, body) => {
    expect((await post(body)).status).toBe(400);
  });

  it('rejects an oversized body', async () => {
    expect((await post(JSON.stringify({ ...available, start: '1'.repeat(512) }))).status).toBe(413);
  });

  it.each<DemoMode>(['timeout', 'error', 'unconfigured'])('returns 503 in %s mode', async (mode) => {
    expect(await post(JSON.stringify(available), mode)).toEqual({
      status: 503, body: { error: 'Explanation adapter unavailable.' },
    });
  });

  it('respects the supplied checker verdict when wall-clock strings compare differently', async () => {
    const outcome = await post(JSON.stringify({
      ...available,
      start: '2027-03-14T02:45',
      end: '2027-03-14T03:15',
      isAvailable: false,
      reasonCode: 'invalid_range',
    }));
    expect(outcome).toEqual({ status: 200, body: { explanation: EXPLANATIONS.invalid_range } });
  });
});

describe('model boundary', () => {
  const overlap = { ...available, isAvailable: false, reasonCode: 'overlap' } as const;

  it.each([
    EXPLANATIONS.available,
    'A tutor reserved the room.',
    '<b>Invalid format</b>',
    'A'.repeat(161) + '.',
  ])('rejects unapproved wording %s', async explanation => {
    await expect(generateExplanation(overlap, async () => ({ explanation })))
      .rejects.toThrow('Invalid adapter response');
  });

  it('cancels the adapter on deadline', async () => {
    let signal: AbortSignal | undefined;
    await expect(generateExplanation(available, async (_instruction, _context, requestSignal) => {
      signal = requestSignal;
      return new Promise(() => {});
    }, 20)).rejects.toThrow('deadline exceeded');
    expect(signal?.aborted).toBe(true);
  });
});
