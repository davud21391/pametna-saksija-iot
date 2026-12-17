export type DeviceId = 'demo' | 'pot-01';

export interface Reading {
  readonly moisturePct?: number;
  readonly lightPct: number;
  readonly isDark?: boolean;
  readonly needsWater?: boolean;
  readonly ledOn: boolean;
  /** Server timestamp in milliseconds since the Unix epoch. */
  readonly updatedAt: number;
}
