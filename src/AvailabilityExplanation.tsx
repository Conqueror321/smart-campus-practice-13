import { useEffect, useRef, useState } from 'react';
import {
  EXPLANATION_PATH, EXPLANATIONS, isExplanationOutput, type ExplanationInput,
} from '@/lib/explanation';

const REQUEST_TIMEOUT_MS = 1200;

type Feedback = {
  kind: 'mock' | 'fallback';
  text: string;
};

export default function AvailabilityExplanation({ context }: { context: ExplanationInput }) {
  const [feedback, setFeedback] = useState<Feedback>();
  const [loading, setLoading] = useState(false);

  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => {
    const request = activeRequest.current;
    activeRequest.current = null;
    request?.abort();
  }, []);

  async function explain() {
    const request = new AbortController();
    activeRequest.current = request;
    const timeout = setTimeout(() => request.abort(), REQUEST_TIMEOUT_MS);
    setFeedback(undefined);
    setLoading(true);
    try {
      const response = await fetch(EXPLANATION_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(context),
        signal: request.signal,
      });
      if (!response.ok) throw new Error('Explanation unavailable');
      const output: unknown = await response.json();
      request.signal.throwIfAborted();
      if (!isExplanationOutput(output, context.reasonCode)) throw new Error('Invalid explanation response');
      setFeedback({ kind: 'mock', text: output.explanation });
    } catch {
      if (activeRequest.current === request) {
        setFeedback({ kind: 'fallback', text: EXPLANATIONS[context.reasonCode] });
      }
    } finally {
      clearTimeout(timeout);
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      <button
        type="button"
        disabled={loading}
        onClick={explain}
        className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-60"
      >
        Explain availability
      </button>
      <div aria-live="polite">
        {loading && <p className="mt-3 text-sm text-slate-600">Preparing explanation…</p>}
        {feedback && (
          <div className="mt-3 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">
            <p className="font-semibold">
              {feedback.kind === 'mock' ? 'Generated explanation (mock)' : 'Fallback explanation'}
            </p>
            {feedback.kind === 'fallback' && <p className="mt-1">The explanation service is unavailable.</p>}
            <p className="mt-1">{feedback.text}</p>
          </div>
        )}
      </div>
    </div>
  );
}
