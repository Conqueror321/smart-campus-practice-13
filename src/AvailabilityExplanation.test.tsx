import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { EXPLANATION_PATH, EXPLANATIONS } from './lib/explanation';

let host: HTMLDivElement;
let root: Root;
const fetchExplanation = vi.fn<typeof fetch>();

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  vi.stubGlobal('fetch', fetchExplanation);
  act(() => root.render(<App />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  fetchExplanation.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const decision = () => host.querySelector('[role="status"]')?.textContent;
const explainButton = () => host.querySelector<HTMLButtonElement>('button[type="button"]');

function check() {
  act(() => host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
}

function changeTime(index: number, value: string) {
  const input = host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]')[index];
  act(() => {
    input.value = value;
    Simulate.change(input);
  });
}

function response(explanation: string) {
  return new Response(JSON.stringify({ explanation }), { status: 200 });
}

function waitUntilAborted(signal?: AbortSignal | null): Promise<never> {
  return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason), { once: true }));
}

describe('optional explanation panel', () => {
  it('shows mock output separately and sends only the five agreed fields', async () => {
    fetchExplanation.mockResolvedValue(response(EXPLANATIONS.available));
    const bookings = host.querySelector('ul')?.textContent;
    expect(explainButton()).toBeNull();
    check();
    expect(fetchExplanation).not.toHaveBeenCalled();
    await act(async () => explainButton()!.click());
    expect(decision()).toContain('Available');
    expect(host.textContent).toContain('Generated explanation (mock)');
    expect(host.textContent).toContain(EXPLANATIONS.available);
    expect(host.querySelector('ul')?.textContent).toBe(bookings);
    expect(fetchExplanation).toHaveBeenCalledTimes(1);
    const [url, options] = fetchExplanation.mock.calls[0];
    expect(url).toBe(EXPLANATION_PATH);
    expect(JSON.parse(String(options?.body))).toEqual({
      roomLabel: 'Library Study Room A',
      start: '2026-10-27T10:30',
      end: '2026-10-27T11:00',
      isAvailable: true,
      reasonCode: 'available',
    });
  });

  it('keeps the checker status and falls back on a contradictory response', async () => {
    changeTime(0, '2026-10-27T11:00');
    changeTime(1, '2026-10-27T11:15');
    check();
    fetchExplanation.mockResolvedValue(response(EXPLANATIONS.available));
    await act(async () => explainButton()!.click());
    expect(decision()).toContain('Unavailable');
    expect(host.textContent).toContain('Fallback explanation');
    expect(host.textContent).toContain(EXPLANATIONS.overlap);
    expect(host.textContent).not.toContain(EXPLANATIONS.available);
  });

  it('falls back on an HTTP error while retaining the confirmed decision', async () => {
    fetchExplanation.mockResolvedValue(new Response(null, { status: 503 }));
    check();
    await act(async () => explainButton()!.click());
    expect(decision()).toContain('Available');
    expect(host.textContent).toContain('Fallback explanation');
    expect(host.textContent).toContain(EXPLANATIONS.available);
  });

  it('falls back and enables retry when HTTP never responds', async () => {
    vi.useFakeTimers();
    fetchExplanation.mockImplementation((_url, options) => waitUntilAborted(options?.signal));
    check();
    act(() => explainButton()!.click());
    expect(explainButton()?.disabled).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(1600));
    expect(host.textContent).toContain('Fallback explanation');
    expect(explainButton()?.disabled).toBe(false);
    expect(decision()).toContain('Available');
  });

  it('applies the same deadline to a stalled response body', async () => {
    vi.useFakeTimers();
    fetchExplanation.mockImplementation(async (_url, options) => {
      const reply = new Response();
      vi.spyOn(reply, 'json').mockImplementation(() => waitUntilAborted(options?.signal));
      return reply;
    });
    check();
    act(() => explainButton()!.click());
    await act(async () => vi.advanceTimersByTimeAsync(1600));
    expect(host.textContent).toContain('Fallback explanation');
  });

  it('clears and cancels the pending explanation when a date changes', async () => {
    fetchExplanation.mockImplementation((_url, options) => waitUntilAborted(options?.signal));
    check();
    act(() => explainButton()!.click());
    const signal = fetchExplanation.mock.calls[0][1]?.signal;
    await act(async () => changeTime(0, '2026-10-27T10:45'));
    expect(signal?.aborted).toBe(true);
    expect(explainButton()).toBeNull();
    expect(decision()).toBeUndefined();
    expect(host.textContent).not.toContain('Fallback explanation');
  });

  it('does not offer an explanation for missing time fields', () => {
    changeTime(0, '');
    check();
    expect(decision()).toContain('End time must be after the start time.');
    expect(explainButton()).toBeNull();
    expect(fetchExplanation).not.toHaveBeenCalled();
  });
});
