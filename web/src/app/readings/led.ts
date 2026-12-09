export type LedMode = 'auto' | 'on' | 'off';

export interface LedEvent {
  readonly id: string | number;
  readonly ledOn: boolean;
  readonly source: 'automatic' | 'manual';
  readonly timestamp: number;
}
