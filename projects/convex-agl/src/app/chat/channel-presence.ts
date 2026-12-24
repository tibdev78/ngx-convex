import { Component, computed, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { injectMutation, injectQuery } from 'ngx-convex';
import { switchMap, timer } from 'rxjs';
import { api } from '../convex';

const HEARTBEAT_MS = 10_000;
/** A user is "online" if their last heartbeat is more recent than this. */
const ONLINE_MS = 30_000;
/** Rounded, so the presence query re-subscribes only once per heartbeat. */
const onlineSince = () => Math.floor((Date.now() - ONLINE_MS) / HEARTBEAT_MS) * HEARTBEAT_MS;

/** Who is in the channel. It reports the current user too, as long as it is displayed. */
@Component({
  selector: 'app-channel-presence',
  template: `
    Online: {{ online() || '—' }}
    @if (typing(); as names) {
      · {{ names }} typing…
    }
  `,
  host: { class: 'muted', 'data-testid': 'presence' },
})
export class ChannelPresence {
  readonly channel = input.required<string>();

  private readonly since = signal(onlineSince());
  private readonly users = injectQuery(api.presence.list, () => ({ channel: this.channel(), since: this.since() }), { keepPreviousData: true });
  private readonly heartbeat = injectMutation(api.presence.heartbeat);

  protected readonly online = computed(() => this.users()?.map(({ name }) => name).join(', '));
  protected readonly typing = computed(() => this.users()?.filter((user) => user.typing).map(({ name }) => name).join(', '));

  constructor() {
    toObservable(this.channel)
      .pipe(
        switchMap(() => timer(0, HEARTBEAT_MS)),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.beat());
  }

  private beat(): void {
    this.since.set(onlineSince());
    // A missed heartbeat needs no message: the next one follows.
    this.heartbeat({ channel: this.channel(), typing: false }).catch(() => undefined);
  }
}
