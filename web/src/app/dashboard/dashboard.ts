import { Component, computed, inject, signal } from '@angular/core';

import { Alerts } from '../alerts/alerts';
import { DemoDevice } from '../readings/demo-device';
import type { DeviceId, Reading } from '../readings/reading';
import { createMockHistory } from '../statistics/mock-history';
import { Statistics } from '../statistics/statistics';
import { DashboardHeader } from './dashboard-header/dashboard-header';
import { LedControl } from './led-control/led-control';
import { ReadingCards } from './reading-cards/reading-cards';
import { ReadingStatus } from './reading-status/reading-status';

@Component({
  selector: 'app-dashboard',
  imports: [Alerts, DashboardHeader, LedControl, ReadingCards, ReadingStatus, Statistics],
  providers: [DemoDevice],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  private readonly demoHistory = createMockHistory();

  protected readonly demoDevice = inject(DemoDevice);
  protected readonly selectedDevice = signal<DeviceId>('demo');
  protected readonly isDemo = computed(() => this.selectedDevice() === 'demo');
  protected readonly history = computed<readonly Reading[]>(() =>
    this.isDemo() ? this.demoHistory : [],
  );
  protected readonly latestReading = computed(() =>
    this.isDemo() ? this.demoDevice.reading() : null,
  );
}
