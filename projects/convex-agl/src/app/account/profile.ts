import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { Router } from '@angular/router';
import type { FunctionReturnType } from 'convex/server';
import { injectMutation } from 'ngx-convex';
import { injectAuthActions } from 'ngx-convex/convex-auth';
import { api } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

type CurrentUser = NonNullable<FunctionReturnType<typeof api.users.me>>;

@Component({
  selector: 'app-profile',
  imports: [FormField, FormRoot, FormError],
  template: `
    <div class="row">
      @if (user().avatarUrl; as url) {
        <img [src]="url" alt="" />
      }
      <div class="grow">
        <strong data-testid="account-name">{{ user().name }}</strong>
        <div class="muted">
          <span class="badge" data-testid="account-method">{{ user().method }}</span>
          @if (user().username; as username) {
            · &#64;{{ username }}
          }
          @if (user().email; as email) {
            · <span data-testid="account-email">{{ email }}</span>
          }
          · <code data-testid="account-id">{{ user()._id }}</code>
        </div>
      </div>
      <button type="button" class="ghost" (click)="signOut()" data-testid="sign-out">Sign out</button>
    </div>
    <form class="row" [formRoot]="form">
      <label class="field grow">Display name <input [formField]="form.name" autocomplete="nickname" data-testid="rename-input" /></label>
      <button type="submit" [disabled]="form().submitting()" data-testid="rename-save">Rename</button>
    </form>
    <app-form-error [form]="form" data-testid="rename-error" />
    @if (notice()) {
      <p class="notice" role="status" data-testid="account-message">{{ notice() }}</p>
    }
  `,
  styles: `
    img { width: var(--avatar-size); height: var(--avatar-size); border-radius: var(--radius-pill); }
    form { margin-top: var(--space-2); }
  `,
})
export class Profile {
  readonly user = input.required<CurrentUser>();

  private readonly router = inject(Router);
  private readonly actions = injectAuthActions();
  private readonly rename = injectMutation(api.users.rename);
  private readonly model = linkedSignal(() => ({ name: this.user().name }));
  protected readonly form = form(this.model, { submission: { action: () => this.saveName() } });
  protected readonly notice = signal('');

  protected async signOut(): Promise<void> {
    await this.actions.signOut();
    await this.router.navigateByUrl('/login');
  }

  private async saveName() {
    this.notice.set('');
    const error = await submitCall(this.rename(this.model()));
    if (!error) this.notice.set('Name saved.');
    return error;
  }
}
