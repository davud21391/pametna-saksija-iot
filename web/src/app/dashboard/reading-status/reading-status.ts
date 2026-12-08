import { Component, computed, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';

import type { Reading } from '../../readings/reading';

const STALE_AFTER_MS = 30_000;
const timestampFormatter = new Intl.DateTimeFormat('bs-BA', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

@Component({
  selector: 'app-reading-status',
  templateUrl: './reading-status.html',
  styleUrl: './reading-status.css',
})
export class ReadingStatus {
  readonly reading = input.required<Reading | null>();

  private readonly now = toSignal(interval(1_000).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });

  protected readonly isStale = computed(() => {
    const reading = this.reading();
    return reading !== null && this.now() - reading.updatedAt >= STALE_AFTER_MS;
  });

  protected readonly lastUpdated = computed(() => {
    const reading = this.reading();
    if (!reading) return null;

    const date = new Date(reading.updatedAt);
    return {
      label: timestampFormatter.format(date),
      iso: date.toISOString(),
    };
  });
}
