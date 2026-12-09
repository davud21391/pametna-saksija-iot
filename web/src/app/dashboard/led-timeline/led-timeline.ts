import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, interval, map, of, startWith, switchMap, timeout } from 'rxjs';

import { FirebaseHistorySource } from '../../readings/firebase-history-source';
import type { LedEvent } from '../../readings/led';
import type { DeviceId } from '../../readings/reading';

const MINUTE = 60_000;
const HISTORY_LIMIT = 500;

@Component({
  selector: 'app-led-timeline',
  imports: [DatePipe],
  templateUrl: './led-timeline.html',
  styleUrl: './led-timeline.css',
})
export class LedTimeline {
  readonly deviceId = input.required<DeviceId>();
  readonly ledOn = input.required<boolean | null>();

  private readonly history = inject(FirebaseHistorySource);
  private readonly now = toSignal(interval(1_000).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });

  protected readonly periods = [
    { minutes: 15, label: '15 min' },
    { minutes: 60, label: '1 sat' },
    { minutes: 1440, label: '24 sata' },
  ];
  protected readonly period = signal(15);
  protected readonly result = toSignal(
    toObservable(this.deviceId).pipe(
      switchMap((deviceId) =>
        this.history.watchLedEvents(deviceId, HISTORY_LIMIT, null).pipe(
          timeout({ first: 12_000 }),
          map((events) => ({ status: 'ready' as const, events })),
          startWith({ status: 'loading' as const, events: [] }),
          catchError(() => of({ status: 'error' as const, events: [] })),
        ),
      ),
    ),
    { initialValue: { status: 'loading' as const, events: [] } },
  );

  protected readonly timeline = computed(() => {
    const events = [...this.result().events].sort((a, b) => a.timestamp - b.timestamp);
    const latest = events.at(-1);
    const end = Math.max(this.now(), latest?.timestamp ?? 0);
    const widthMs = this.period() * MINUTE;
    const start = end - widthMs;
    const baseline = events.filter((event) => event.timestamp <= start).at(-1);
    const inPeriod = events.filter((event) => event.timestamp > start);
    const visible: LedEvent[] = baseline ? [baseline, ...inPeriod] : inPeriod;

    const segments = visible.map((event, index) => {
      const leftTime = Math.max(start, event.timestamp);
      const rightTime = visible[index + 1]?.timestamp ?? end;
      return {
        ...event,
        left: ((leftTime - start) / widthMs) * 100,
        width: ((rightTime - leftTime) / widthMs) * 100,
        transition: event.timestamp > start && index > 0,
      };
    });

    return { start, end, latest, segments };
  });
}
