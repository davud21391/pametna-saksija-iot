import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, timer } from 'rxjs';

import type { LedEvent, LedMode } from './led';
import type { Reading } from './reading';

const DEMO_SAMPLES = [
  { moisturePct: 24, lightPct: 72, needsWater: true },
  { moisturePct: 25, lightPct: 12, needsWater: true },
  { moisturePct: 62, lightPct: 16, needsWater: false },
  { moisturePct: 60, lightPct: 75, needsWater: false },
] as const;

@Injectable()
export class DemoDevice {
  private sampleIndex = 0;
  private eventId = 0;
  private readonly currentMode = signal<LedMode>('auto');
  private readonly pendingMode = signal<LedMode | null>(null);
  private readonly currentReading = signal<Reading>({
    ...DEMO_SAMPLES[0],
    ledOn: false,
    updatedAt: Date.now(),
  });
  private readonly events = signal<readonly LedEvent[]>([]);
  private readonly destroyRef = inject(DestroyRef);

  readonly mode = this.currentMode.asReadonly();
  readonly pending = this.pendingMode.asReadonly();
  readonly reading = this.currentReading.asReadonly();
  readonly history = this.events.asReadonly();

  constructor() {
    interval(15_000).pipe(takeUntilDestroyed()).subscribe(() => {
      this.sampleIndex = (this.sampleIndex + 1) % DEMO_SAMPLES.length;
      this.applyReading();
    });
  }

  requestMode(mode: LedMode): void {
    if (this.pendingMode() !== null || mode === this.currentMode()) return;

    this.pendingMode.set(mode);
    timer(650).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.currentMode.set(mode);
      this.applyReading();
      this.pendingMode.set(null);
    });
  }

  private applyReading(): void {
    const previous = this.currentReading();
    const sample = DEMO_SAMPLES[this.sampleIndex];
    const mode = this.currentMode();
    const ledOn = mode === 'auto' ? sample.lightPct <= 20 : mode === 'on';
    const timestamp = Date.now();

    this.currentReading.set({ ...sample, ledOn, updatedAt: timestamp });
    if (ledOn !== previous.ledOn) {
      const event: LedEvent = {
        id: ++this.eventId,
        ledOn,
        source: mode === 'auto' ? 'automatic' : 'manual',
        timestamp,
      };
      this.events.update((history) => [event, ...history].slice(0, 20));
    }
  }
}
