import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

import type { LedEvent } from '../readings/led';

type HistoryFilter = 'all' | 'on' | 'off';

const PAGE_SIZE = 5;

@Component({
  selector: 'app-alerts',
  imports: [DatePipe],
  templateUrl: './alerts.html',
  styleUrl: './alerts.css',
})
export class Alerts {
  readonly events = input.required<readonly LedEvent[]>();

  private readonly visibleLimit = signal(PAGE_SIZE);

  protected readonly filter = signal<HistoryFilter>('all');
  protected readonly filters: readonly { value: HistoryFilter; label: string }[] = [
    { value: 'all', label: 'Sve' },
    { value: 'on', label: 'Uključena' },
    { value: 'off', label: 'Isključena' },
  ];

  protected readonly filteredEvents = computed(() => {
    const filter = this.filter();
    return this.events().filter((event) => filter === 'all' || event.ledOn === (filter === 'on'));
  });

  protected readonly visibleEvents = computed(() =>
    this.filteredEvents().slice(0, this.visibleLimit()),
  );

  protected selectFilter(filter: HistoryFilter): void {
    if (filter === this.filter()) return;

    this.filter.set(filter);
    this.visibleLimit.set(PAGE_SIZE);
  }

  protected showMore(): void {
    this.visibleLimit.update((limit) => limit + PAGE_SIZE);
  }
}
