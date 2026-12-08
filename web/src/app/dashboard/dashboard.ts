import { Component, signal } from '@angular/core';

import { Alerts } from '../alerts/alerts';
import type { DeviceId } from '../readings/reading';
import { Statistics } from '../statistics/statistics';
import { DashboardHeader } from './dashboard-header/dashboard-header';
import { ReadingCards } from './reading-cards/reading-cards';

@Component({
  selector: 'app-dashboard',
  imports: [Alerts, DashboardHeader, ReadingCards, Statistics],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  protected readonly selectedDevice = signal<DeviceId>('demo');
}
