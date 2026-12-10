import { Component, inject, input, output } from '@angular/core';

import { AccountMenu } from '../../account/account-menu';
import type { DeviceId } from '../../readings/reading';
import { DashboardTheme } from './dashboard-theme';

@Component({
  selector: 'app-dashboard-header',
  imports: [AccountMenu],
  templateUrl: './dashboard-header.html',
  styleUrl: './dashboard-header.css',
})
export class DashboardHeader {
  protected readonly theme = inject(DashboardTheme);

  readonly selectedDevice = input.required<DeviceId>();
  readonly deviceChange = output<DeviceId>();
}
