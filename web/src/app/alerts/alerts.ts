import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

import type { LedEvent } from '../readings/led';

type HistoryFilter = 'all' | 'on' | 'off';

@Component({
  selector: 'app-alerts',
  imports: [DatePipe],
  templateUrl: './alerts.html',
  styleUrl: './alerts.css',
})
export class Alerts {
  readonly events = input.required<readonly LedEvent[]>();

  protected readonly filter = signal<HistoryFilter>('all');
  protected readonly filters: readonly { value: HistoryFilter; label: string }[] = [
    { value: 'all', label: 'Sve' },
    { value: 'on', label: 'Uključena' },
    { value: 'off', label: 'Isključena' },
  ];

  protected readonly visibleEvents = computed(() => {
    const filter = this.filter();
    return this.events().filter((event) => filter === 'all' || event.ledOn === (filter === 'on'));
  });
}
