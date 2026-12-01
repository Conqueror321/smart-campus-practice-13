import type { UnavailableReason } from './availability';

export type ExplanationReason = 'available' | UnavailableReason;

export type ExplanationInput = {
  roomLabel: string;
  start: string;
  end: string;
  isAvailable: boolean;
  reasonCode: ExplanationReason;
};

export type ExplanationOutput = { explanation: string };

export const EXPLANATION_PATH = '/api/explain-availability';

export const EXPLANATIONS: Record<ExplanationReason, string> = {
  available: 'The room is free for your selected time.',
  invalid_range: 'Choose an end time after your start time.',
  in_past: 'Your selected time starts in the past. Choose a later time.',
  too_long: 'Your selected time exceeds the two-hour limit. Choose a shorter slot.',
  room_blocked: 'The room is marked as blocked for booking.',
  overlap: 'Your selected time overlaps an existing booking.',
};

export function isLocalMinute(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const utc = new Date(value + ':00Z');
  return Number.isFinite(utc.getTime()) && utc.toISOString().slice(0, 16) === value;
}

export function isExplanationOutput(
  value: unknown, reason: ExplanationReason,
): value is ExplanationOutput {
  if (typeof value !== 'object' || value === null || Object.keys(value).length !== 1) return false;
  if (!('explanation' in value) || typeof value.explanation !== 'string') return false;
  return value.explanation === EXPLANATIONS[reason]
    && value.explanation.length <= 160 && /^[A-Z][A-Za-z0-9 -]*\.(?: [A-Z][A-Za-z0-9 -]*\.)?$/.test(value.explanation);
}
