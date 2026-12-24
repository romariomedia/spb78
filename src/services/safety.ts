import {unsafeMeetingSignals,UNSAFE_SUGGESTION_WARNING} from '../../shared/meeting-safety.js';

/** Advisory only; does not transmit messages, block sending or judge a person. */
export function checkMessageForUnsafeSuggestion(text: string): boolean {
  return unsafeMeetingSignals(text).length>0;
}
export function getMatchedUnsafeKeywords(text: string): string[] {
  return unsafeMeetingSignals(text);
}
export function getUnsafeWarningText(): string {
  return UNSAFE_SUGGESTION_WARNING;
}
export const SAFETY_BANNER_TIMEOUT_MS = 10_000;
