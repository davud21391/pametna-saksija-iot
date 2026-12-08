import type { Reading } from '../readings/reading';

const SAMPLE_INTERVAL_MS = 5 * 60_000;
const SAMPLE_COUNT = 24 * 12 + 1;

export function createMockHistory(referenceTime = Date.now()): readonly Reading[] {
  return Array.from({ length: SAMPLE_COUNT }, (_, index) => {
    const ageInSamples = SAMPLE_COUNT - 1 - index;
    const updatedAt = referenceTime - ageInSamples * SAMPLE_INTERVAL_MS;
    const hour = new Date(updatedAt).getHours() + new Date(updatedAt).getMinutes() / 60;
    const daylight = Math.max(0, Math.sin(((hour - 6) / 14) * Math.PI));
    const moisturePct = Math.round(65 - (index % 96) * 0.42 + Math.sin(index * 0.5) * 2);
    const lightPct = Math.round(12 + daylight * 67 + Math.sin(index * 0.35) * 3);

    return {
      moisturePct,
      lightPct,
      needsWater: moisturePct <= 30,
      ledOn: lightPct <= 20,
      updatedAt,
    };
  });
}
