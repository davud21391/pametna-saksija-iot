import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { child, getDatabase, onValue, push, ref, serverTimestamp, set } from 'firebase/database';
import { firebaseApp } from '../readings/firebase-app';
import { BLINK_FAST_COUNT, BLINK_SLOW_COUNT } from './blink.config';

@Component({
  selector: 'app-blink-control',
  template: `
    <section aria-label="Dodatna LED">
      <button type="button" [disabled]="!allowed() || !connected() || pending()" (click)="blink()">
        Pokreni treptanje LED
      </button>
      <p role="status">{{ status() }}</p>
    </section>
  `,
  styles: `
    :host { display: block; margin-block: 1rem; }
    section { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; }
    button {
      font: inherit; font-weight: 650; padding: .65rem .95rem; border: 1px solid currentColor;
      border-radius: .55rem; color: inherit; background: transparent; cursor: pointer;
    }
    button:disabled { opacity: .55; cursor: default; }
    p { margin: 0; }
    p:empty { display: none; }
  `,
})
export class BlinkControl {
  readonly allowed = input.required<boolean>();
  protected readonly connected = signal(false);
  protected readonly pending = signal(false);
  protected readonly status = signal('');
  private cleanup?: () => void;
  private readonly db = getDatabase(firebaseApp);
  private readonly requests = ref(this.db, 'devices/pot-01/blink/requests');

  constructor() {
    const stopConnection = onValue(ref(this.db, '.info/connected'), (snapshot) => {
      this.connected.set(snapshot.val() === true);
    });
    inject(DestroyRef).onDestroy(() => {
      stopConnection();
      this.cleanup?.();
    });
  }

  protected async blink(): Promise<void> {
    if (!this.allowed() || !this.connected() || this.pending()) return;
    const fast: number = BLINK_FAST_COUNT;
    const slow: number = BLINK_SLOW_COUNT;
    if (![fast, slow].every((count) => Number.isInteger(count) && count >= 0 && count <= 10) ||
        fast + slow === 0) {
      this.status.set('Brojevi treptaja moraju biti između 0 i 10, s barem jednim treptajem.');
      return;
    }

    const request = push(this.requests);
    this.pending.set(true);
    this.status.set('Čeka se potvrda s ESP32…');
    const finish = (message: string) => {
      if (this.cleanup !== cleanup) return;
      cleanup();
      this.cleanup = undefined;
      this.pending.set(false);
      this.status.set(message);
    };
    const timer = setTimeout(() => finish('ESP32 nije potvrdio treptanje. Provjeri skicu i Wi-Fi.'), 45_000);
    const stopResult = onValue(child(request, 'result'), (snapshot) => {
      if (typeof snapshot.child('finishedAt').val() === 'number') finish(`Završeno: ${fast} brzo, ${slow} sporo.`);
    }, () => finish('Potvrda nije dostupna. Provjeri Firebase pravila.'));
    const cleanup = () => {
      clearTimeout(timer);
      stopResult();
    };
    this.cleanup = cleanup;

    try {
      await set(request, { fast, slow, issuedAt: serverTimestamp() });
    } catch {
      finish('Komanda nije upisana. Provjeri Firebase pravila i prijavu.');
    }
  }
}
