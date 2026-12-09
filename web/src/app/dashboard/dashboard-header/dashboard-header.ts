import { Component, input, output } from '@angular/core';

import { AccountMenu } from '../../account/account-menu';
import type { DeviceId } from '../../readings/reading';

@Component({
  selector: 'app-dashboard-header',
  imports: [AccountMenu],
  templateUrl: './dashboard-header.html',
  styleUrl: './dashboard-header.css',
})
export class DashboardHeader {
  readonly selectedDevice = input.required<DeviceId>();
  readonly deviceChange = output<DeviceId>();
}
