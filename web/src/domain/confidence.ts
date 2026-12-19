/*
 * What counts as a "low confidence" classification.
 *
 * Below this value the AI is unsure enough that a human should look closely.
 * It is a business rule, not a UI detail, so it lives in the domain folder and
 * every part of the app uses the same number.
 */
export const LOW_CONFIDENCE_THRESHOLD = 0.6;

export function isLowConfidence(confidence: number): boolean {
  return confidence < LOW_CONFIDENCE_THRESHOLD;
}
