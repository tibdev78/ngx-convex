import { Component, type ElementRef, input, signal, viewChild } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { injectFileUpload, injectMutation, injectQuery, insertAtTop } from 'ngx-convex';
import { api, type Id } from '../convex';
import { FormError } from '../ui/form-error';
import { submitCall } from '../ui/submit-call';

@Component({
  selector: 'app-message-form',
  imports: [FormField, FormRoot, FormError],
  template: `
    <form class="row" [formRoot]="form">
      <label class="field grow">
        Message to #{{ channel() }}
        <input [formField]="form.body" (input)="reportTyping(true)" data-testid="chat-input" />
      </label>
      <label class="field">
        Picture
        <input #picker type="file" accept="image/*" (change)="image.set(picker.files?.[0])" data-testid="chat-file" />
      </label>
      <button type="submit" [disabled]="(!form.body().value().trim() && !image()) || form().submitting()" data-testid="chat-send">Send</button>
    </form>
    @if (upload.isUploading()) {
      <p class="muted">Uploading {{ upload.progress() }}%</p>
    }
    <app-form-error [form]="form" data-testid="chat-error" />
  `,
})
export class MessageForm {
  readonly channel = input.required<string>();

  private readonly model = signal({ body: '' });
  protected readonly form = form(this.model, { submission: { action: () => submitCall(this.sendMessage()) } });
  private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');
  protected readonly image = signal<File | undefined>(undefined);
  protected readonly upload = injectFileUpload(api.files.generateUploadUrl);
  private readonly heartbeat = injectMutation(api.presence.heartbeat);
  private readonly me = injectQuery(api.users.me);

  // Text messages show at once, before the server confirms: insertAtTop puts
  // a placeholder on the first page (the list is newest first).
  private readonly send = injectMutation(api.messages.send).withOptimisticUpdate((localQueryStore, { channel, body, imageId }) => {
    if (imageId) return;
    const me = this.me();
    insertAtTop({
      paginatedQuery: api.messages.list,
      argsToMatch: { channel },
      localQueryStore,
      item: {
        _id: `optimistic:${crypto.randomUUID()}` as Id<'messages'>,
        _creationTime: Date.now(),
        channel,
        authorId: (me?._id ?? '') as Id<'users'>,
        body: body.trim(),
        author: { name: me?.name ?? 'me', avatarUrl: null },
        imageUrl: null,
      },
    });
  });

  protected reportTyping(typing: boolean): void {
    // Only a hint for the others: a missed one needs no message.
    this.heartbeat({ channel: this.channel(), typing }).catch(() => undefined);
  }

  private async sendMessage(): Promise<void> {
    const channel = this.channel();
    const image = this.image();
    const imageId = image && ((await this.upload.upload(image)) as Id<'_storage'>);
    await this.send({ channel, body: this.model().body, imageId });
    this.form().reset({ body: '' });
    this.image.set(undefined);
    this.picker().nativeElement.value = '';
    this.reportTyping(false);
  }
}
