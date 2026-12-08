import { Component, input } from '@angular/core';

import type { Reading } from '../../readings/reading';

@Component({
  selector: 'app-reading-cards',
  templateUrl: './reading-cards.html',
  styleUrl: './reading-cards.css',
})
export class ReadingCards {
  readonly reading = input.required<Reading | null>();
}
