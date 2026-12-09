import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap, timeout } from 'rxjs';

import { FirebaseReadingsSource } from '../readings/firebase-readings-source';
import type { DeviceId, Reading } from '../readings/reading';
import { createMockHistory } from '../statistics/mock-history';
import { Statistics } from '../statistics/statistics';
import { DashboardHeader } from './dashboard-header/dashboard-header';
import { FirebaseLedControl } from './firebase-led-control/firebase-led-control';
import { ReadingCards } from './reading-cards/reading-cards';
import { ReadingStatus } from './reading-status/reading-status';

type ReadingView = { status: 'loading' | 'error' } | { status: 'ready'; reading: Reading | null };

const LOADING: ReadingView = { status: 'loading' };

@Component({
  selector: 'app-dashboard',
  imports: [DashboardHeader, FirebaseLedControl, ReadingCards, ReadingStatus, Statistics],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private readonly demoHistory = createMockHistory();
  private readonly readingsSource = inject(FirebaseReadingsSource);

  protected readonly selectedDevice = signal<DeviceId>('demo');
  protected readonly isDemo = computed(() => this.selectedDevice() === 'demo');
  protected readonly history = computed<readonly Reading[]>(() =>
    this.isDemo() ? this.demoHistory : [],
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
