import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, timeout } from 'rxjs';

import { FirebaseHistorySource } from '../readings/firebase-history-source';
import type { DeviceId } from '../readings/reading';

type HistoryFilter = 'all' | 'on' | 'off';
const PAGE_SIZE = 5;

@Component({
  selector: 'app-alerts',
  imports: [DatePipe],
  templateUrl: './alerts.html',
  styleUrl: './alerts.css',
})
export class Alerts {
  readonly deviceId = input.required<DeviceId>();

  private readonly history = inject(FirebaseHistorySource);
  private readonly visibleLimit = signal(PAGE_SIZE);
  protected readonly filter = signal<HistoryFilter>('all');
  protected readonly filters: readonly { value: HistoryFilter; label: string }[] = [
    { value: 'all', label: 'Sve' },
    { value: 'on', label: 'Uključena' },
    { value: 'off', label: 'Isključena' },
  ];

  private readonly request = computed(() => ({
    device: this.deviceId(),
    filter: this.filter(),
    limit: this.visibleLimit(),
  }));

  private readonly result = toSignal(
    toObservable(this.request).pipe(
      switchMap((request) =>
        this.history
          .watchLedEvents(
            request.device,
            request.limit + 1,
            request.filter === 'all' ? null : request.filter === 'on',
          )
          .pipe(
            timeout({ first: 12_000 }),
            map((events) => ({ request, events: [...events].reverse(), failed: false })),
            catchError(() => of({ request, events: [], failed: true })),
          ),
      ),
    ),
  );

  protected readonly current = computed(() => {
    const result = this.result();
    const request = this.request();
    return result?.request.device === request.device && result.request.filter === request.filter
      ? result
      : undefined;
  });

  protected readonly visibleEvents = computed(
    () => this.current()?.events.slice(0, this.visibleLimit()) ?? [],
  );
  protected readonly hasMore = computed(
    () => (this.current()?.events.length ?? 0) > this.visibleLimit(),
  );
  protected readonly loadingMore = computed(() => {
    const current = this.current();
    return !!current && current.request.limit < this.visibleLimit();
  });

  protected selectFilter(filter: HistoryFilter): void {
    if (filter === this.filter()) return;

    this.filter.set(filter);
    this.visibleLimit.set(PAGE_SIZE);
  }

  protected showMore(): void {
    if (this.hasMore()) this.visibleLimit.update((limit) => limit + PAGE_SIZE);
  }
}
