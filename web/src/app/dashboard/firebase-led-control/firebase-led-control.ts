import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';
import { getDatabase, onValue, ref, set } from 'firebase/database';

import { FirebaseSession } from '../../account/firebase-session';
import { firebaseApp } from '../../readings/firebase-app';
import type { DeviceId } from '../../readings/reading';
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
  readonly deviceId = input.required<DeviceId>();
  readonly updatedAt = input.required<number | null>();
  readonly ledOn = input.required<boolean | null>();

  private readonly session = inject(FirebaseSession);
  private readonly db = getDatabase(firebaseApp);
  private readonly state = signal<LedState | null>(null);
  private readonly online = signal(false);
  private offset = 0;
  private readonly now = toSignal(interval(1000).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });
  private readonly deviceAvailable = computed(() => {
    const updatedAt = this.updatedAt();
    return this.deviceId() === 'demo' || (updatedAt !== null && this.now() - updatedAt < 30_000);
  });
  private timeoutId?: ReturnType<typeof setTimeout>;
  private activeCommandId?: string;

  protected readonly pending = signal<LedMode | null>(null);
  protected readonly message = signal('');
  protected readonly canControl = computed(
    () => this.deviceAvailable() && this.session.isAdmin() && this.online(),
  );
  protected readonly mode = computed(() => this.state()?.mode ?? 'auto');
  protected readonly unavailableNote = computed(() => {
    if (!this.session.ready()) return 'Provjeravam prijavu…';
    if (!this.session.user()) return 'Za LED kontrole prijavi se preko zaglavlja.';
    if (!this.session.isAdmin()) return 'LED diodom može upravljati samo admin.';
    if (!this.online()) return 'Veza s Firebaseom trenutno nije dostupna.';
    return 'Čekamo svježe očitanje s ESP32 uređaja.';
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
    ];
    effect((onCleanup) => {
      const device = this.deviceId();
      this.state.set(null);
      this.finishCommand('');
      const unsubscribe = onValue(ref(this.db, `devices/${device}/ledState`), (snapshot) => {
        if (this.deviceId() !== device) return;
        const state = snapshot.val() as LedState | null;
        this.state.set(state);
        if (this.activeCommandId && state?.appliedCommandId === this.activeCommandId) {
          this.finishCommand('Uređaj je potvrdio komandu.');
        }
      }, () => this.state.set(null));
      onCleanup(unsubscribe);
    });
    inject(DestroyRef).onDestroy(() => {
      dispose.forEach((unsubscribe) => unsubscribe());
      clearTimeout(this.timeoutId);
    });
  }

  protected async requestMode(mode: LedMode): Promise<void> {
    if (!this.canControl() || this.activeCommandId) return;

    const device = this.deviceId();
    const id = crypto.randomUUID();
    this.activeCommandId = id;
    this.pending.set(mode);
    this.message.set('');
    this.timeoutId = setTimeout(
      () =>
        this.finishCommand(device === 'demo'
          ? 'Simulator nije potvrdio komandu. Provjeri simulator i pokušaj ponovo.'
          : 'ESP32 nije potvrdio komandu. Provjeri napajanje i Wi-Fi.'),
      COMMAND_TIMEOUT_MS,
    );

    try {
      await set(ref(this.db, `devices/${device}/ledCommand`), {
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
