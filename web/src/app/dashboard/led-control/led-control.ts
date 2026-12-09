import { Component, input, output } from '@angular/core';

import type { LedMode } from '../../readings/led';

@Component({
  selector: 'app-led-control',
  templateUrl: './led-control.html',
  styleUrl: './led-control.css',
})
export class LedControl {
  readonly mode = input.required<LedMode>();
  readonly pending = input.required<LedMode | null>();
  readonly connected = input.required<boolean>();
  readonly ledOn = input.required<boolean | null>();
  readonly unavailableNote = input('Kontrole će biti dostupne kad povežemo ESP32.');
  readonly modeChange = output<LedMode>();

  protected readonly options: readonly { value: LedMode; label: string }[] = [
    { value: 'auto', label: 'Auto' },
    { value: 'on', label: 'Uključi' },
    { value: 'off', label: 'Isključi' },
  ];
}
