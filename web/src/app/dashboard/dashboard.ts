import { Component, signal } from '@angular/core';

import { Alerts } from '../alerts/alerts';
import type { DeviceId } from '../readings/reading';
import { Statistics } from '../statistics/statistics';

@Component({
  selector: 'app-dashboard',
  imports: [Alerts, Statistics],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  protected readonly selectedDevice = signal<DeviceId>('demo');

  protected selectDevice(value: string): void {
    if (value === 'demo' || value === 'pot-01') {
      this.selectedDevice.set(value);
    }
  }
}
