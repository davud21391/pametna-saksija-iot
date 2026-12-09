import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';

import { firebaseApp } from '../readings/firebase-app';

// Keep in sync with the owner UID used by the Realtime Database rules.
const OWNER_UID = 'GJWytiHMSBcLpkErV0KhlKEi6ZM2';

@Injectable({ providedIn: 'root' })
export class FirebaseSession {
  private readonly auth = getAuth(firebaseApp);
  private readonly currentUser = signal<User | null>(null);
  private readonly authReady = signal(false);

  readonly user = this.currentUser.asReadonly();
  readonly ready = this.authReady.asReadonly();
  readonly isAdmin = computed(() => this.user()?.uid === OWNER_UID);

  constructor() {
    const unsubscribe = onAuthStateChanged(this.auth, (user) => {
      this.currentUser.set(user);
      this.authReady.set(true);
    });
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  async login(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email, password);
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
  }
}
