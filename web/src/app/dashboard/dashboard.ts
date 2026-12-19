import { FirebaseSession } from '../account/firebase-session';
import { BlinkControl } from '../blink/blink-control';
import { BLINK_ENABLED } from '../blink/blink.config';
import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap, timeout } from 'rxjs';

import { Alerts } from '../alerts/alerts';
import { FirebaseHistorySource } from '../readings/firebase-history-source';
import { FirebaseReadingsSource } from '../readings/firebase-readings-source';
import type { DeviceId, Reading } from '../readings/reading';
import { Statistics } from '../statistics/statistics';
import { DashboardHeader } from './dashboard-header/dashboard-header';
import { FirebaseLedControl } from './firebase-led-control/firebase-led-control';
import { LedTimeline } from './led-timeline/led-timeline';
import { ReadingCards } from './reading-cards/reading-cards';
import { ReadingStatus } from './reading-status/reading-status';

type ReadingView = { status: 'loading' | 'error' } | { status: 'ready'; reading: Reading | null };

const LOADING: ReadingView = { status: 'loading' };

@Component({
  selector: 'app-dashboard',
  imports: [
    Alerts,
    BlinkControl,
    DashboardHeader,
    FirebaseLedControl,
    LedTimeline,
    ReadingCards,
    ReadingStatus,
    Statistics,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  protected readonly blinkEnabled = BLINK_ENABLED;
  protected readonly blinkSession = inject(FirebaseSession);
  private readonly historySource = inject(FirebaseHistorySource);
  private readonly readingsSource = inject(FirebaseReadingsSource);

  protected readonly selectedDevice = signal<DeviceId>('demo');
  protected readonly isDemo = computed(() => this.selectedDevice() === 'demo');
  protected readonly historyView = toSignal(
    toObservable(this.selectedDevice).pipe(
      switchMap((deviceId) =>
        this.historySource.watchReadings(deviceId).pipe(
          timeout({ first: 12_000 }),
          map((readings) => ({ status: 'ready' as const, readings })),
          startWith({ status: 'loading' as const, readings: [] }),
          catchError(() => of({ status: 'error' as const, readings: [] })),
        ),
      ),
    ),
    { initialValue: { status: 'loading' as const, readings: [] } },
  );

  protected readonly readingView = toSignal(
    toObservable(this.selectedDevice).pipe(
      switchMap((deviceId) =>
        this.readingsSource.watchLatest(deviceId).pipe(
          timeout({ first: 12_000 }),
          map((reading): ReadingView => ({ status: 'ready', reading })),
          startWith(LOADING),
          catchError(() => of<ReadingView>({ status: 'error' })),
        ),
      ),
    ),
    { initialValue: LOADING },
  );
}
