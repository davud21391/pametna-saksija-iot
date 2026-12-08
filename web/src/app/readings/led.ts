export type LedMode = 'auto' | 'on' | 'off';

export interface LedEvent {
  readonly id: number;
  readonly ledOn: boolean;
  readonly source: 'automatic' | 'manual';
  readonly timestamp: number;
}
