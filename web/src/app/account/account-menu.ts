import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import { FirebaseSession } from './firebase-session';

@Component({
  selector: 'app-account-menu',
  templateUrl: './account-menu.html',
  styleUrl: './account-menu.css',
})
export class AccountMenu {
  protected readonly session = inject(FirebaseSession);
  protected readonly role = computed(() => {
    if (!this.session.ready()) return 'Provjera prijave…';
    if (!this.session.user()) return 'Gost';
    return this.session.isAdmin() ? 'Admin' : 'Korisnik';
  });

  protected readonly busy = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly error = signal('');
  protected readonly accountError = signal('');
  protected readonly signedIn = signal(false);
  private feedbackTimer?: ReturnType<typeof setTimeout>;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.feedbackTimer));
  }

  protected open(): void {
    this.accountError.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected cancel(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected reset(form: HTMLFormElement): void {
    form.reset();
    this.error.set('');
    this.showPassword.set(false);
  }

  protected async login(event: SubmitEvent, email: string, password: string): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;

    this.error.set('');
    this.busy.set(true);
    try {
      await this.session.login(email.trim(), password);
      this.close();
      this.signedIn.set(true);
      this.feedbackTimer = setTimeout(() => this.dismissSuccess(), 5_000);
    } catch {
      this.error.set('Prijava nije uspjela. Provjeri email i lozinku pa pokušaj ponovo.');
    } finally {
      this.busy.set(false);
    }
  }

  protected dismissSuccess(): void {
    clearTimeout(this.feedbackTimer);
    this.signedIn.set(false);
  }

  protected async logout(): Promise<void> {
    if (this.busy()) return;

    this.accountError.set('');
    this.busy.set(true);
    try {
      await this.session.logout();
      this.dismissSuccess();
    } catch {
      this.accountError.set('Odjava nije uspjela. Pokušaj ponovo.');
    } finally {
      this.busy.set(false);
    }
  }
}
