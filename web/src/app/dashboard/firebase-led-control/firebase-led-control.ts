import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { getDatabase, onValue, ref, set } from 'firebase/database';

import { FirebaseSession } from '../../account/firebase-session';
import { firebaseApp } from '../../readings/firebase-app';
import type { LedMode } from '../../readings/led';
import { LedControl } from '../led-control/led-control';

const COMMAND_TIMEOUT_MS = 15_000;

interface LedState {
  appliedCommandId: string;
  mode: LedMode;
  ledOn: boolean;
}

@Component({
  selector: 'app-firebase-led-control',
  imports: [LedControl],
  templateUrl: './firebase-led-control.html',
  styleUrl: './firebase-led-control.css',
})
export class FirebaseLedControl {
  readonly isDemo = input.required<boolean>();
  readonly ledOn = input.required<boolean | null>();

  private readonly session = inject(FirebaseSession);
  private readonly db = getDatabase(firebaseApp);
  private readonly state = signal<LedState | null>(null);
  private readonly online = signal(false);
  private offset = 0;
  private timeoutId?: ReturnType<typeof setTimeout>;
  private activeCommandId?: string;

  protected readonly pending = signal<LedMode | null>(null);
  protected readonly message = signal('');
  protected readonly canControl = computed(
    () => this.isDemo() && this.session.isAdmin() && this.online(),
  );
  protected readonly mode = computed(() => (this.isDemo() ? this.state()?.mode : null) ?? 'auto');
  protected readonly unavailableNote = computed(() => {
    if (!this.isDemo()) return 'Kontrole će biti dostupne kad povežemo ESP32.';
    if (!this.session.ready()) return 'Provjeravam prijavu…';
    if (!this.session.user()) return 'Za LED kontrole prijavi se preko zaglavlja.';
    if (!this.session.isAdmin()) return 'LED diodom može upravljati samo admin.';
    return 'Veza s Firebaseom trenutno nije dostupna.';
  });

  constructor() {
    const dispose = [
      onValue(ref(this.db, '.info/connected'), (snapshot) =>
        this.online.set(snapshot.val() === true),
      ),
      onValue(ref(this.db, '.info/serverTimeOffset'), (snapshot) => {
        const offset: unknown = snapshot.val();
        this.offset = typeof offset === 'number' ? offset : 0;
      }),
      onValue(ref(this.db, 'devices/demo/ledState'), (snapshot) => {
        const state = snapshot.val() as LedState | null;
        this.state.set(state);
        if (this.activeCommandId && state?.appliedCommandId === this.activeCommandId) {
          this.finishCommand('Demo uređaj je potvrdio komandu.');
        }
      }),
    ];
    inject(DestroyRef).onDestroy(() => {
      dispose.forEach((unsubscribe) => unsubscribe());
      clearTimeout(this.timeoutId);
    });
  }

  protected async requestMode(mode: LedMode): Promise<void> {
    if (!this.canControl() || this.activeCommandId) return;

    const id = crypto.randomUUID();
    this.activeCommandId = id;
    this.pending.set(mode);
    this.message.set('');
    this.timeoutId = setTimeout(
      () =>
        this.finishCommand('Uređaj nije potvrdio komandu. Provjeri simulator i pokušaj ponovo.'),
      COMMAND_TIMEOUT_MS,
    );

    try {
      await set(ref(this.db, 'devices/demo/ledCommand'), {
        id,
        mode,
        issuedAt: Math.round(Date.now() + this.offset),
      });
    } catch {
      if (this.activeCommandId === id) {
        this.finishCommand('Komanda nije spremljena u Firebase. Provjeri vezu i pravila pristupa.');
      }
    }
  }

  private finishCommand(message: string): void {
    clearTimeout(this.timeoutId);
    this.activeCommandId = undefined;
    this.pending.set(null);
    this.message.set(message);
  }
}
