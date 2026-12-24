import { Component, signal } from '@angular/core';
import { injectMutation, injectPaginatedQuery, injectQuery } from 'ngx-convex';
import { api, type Doc } from '../convex';
import { ErrorMessage } from '../ui/error-message';

type Kind = Doc<'events'>['kind'];

@Component({
  selector: 'app-data-page',
  imports: [ErrorMessage],
  template: `
    <h1>Large dataset</h1>
    <section class="card">
      <div class="row">
        <span class="grow">Rows in <code>events</code>: <strong data-testid="event-count">{{ count() ?? '…' }}</strong></span>
        <button type="button" [disabled]="seed.isPending()" (click)="seed({ total: 1000 })" data-testid="seed">Seed 1,000 rows</button>
      </div>
      <app-error-message [error]="seed.error()" />
    </section>
    <section class="card">
      <div class="tabs" role="group" aria-label="Kind">
        <button type="button" [attr.aria-pressed]="kind() === undefined" (click)="kind.set(undefined)">all</button>
        @for (name of kinds; track name) {
          <button type="button" [attr.aria-pressed]="kind() === name" (click)="kind.set(name)" [attr.data-testid]="'kind-' + name">{{ name }}</button>
        }
      </div>
      <table>
        <thead>
          <tr><th scope="col">Message</th><th scope="col">Kind</th><th scope="col" class="number">Value</th></tr>
        </thead>
        <tbody data-testid="event-rows">
          @for (event of events.results(); track event._id) {
            <tr><td>{{ event.message }}</td><td>{{ event.kind }}</td><td class="number">{{ event.value }}</td></tr>
          }
        </tbody>
      </table>
      <div class="row">
        <span class="muted" data-testid="event-status">{{ events.status() }} · {{ events.results().length }} loaded</span>
        <button class="ghost" type="button" [disabled]="!events.canLoadMore()" (click)="events.loadMore(50)" data-testid="event-more">Load 50 more</button>
      </div>
      <app-error-message [error]="events.error()" />
    </section>
  `,
})
export class DataPage {
  protected readonly kinds: Kind[] = ['info', 'warning', 'error'];
  protected readonly kind = signal<Kind | undefined>(undefined);
  protected readonly count = injectQuery(api.events.count);
  protected readonly events = injectPaginatedQuery(api.events.list, () => ({ kind: this.kind() }), { initialNumItems: 25 });
  protected readonly seed = injectMutation(api.events.seed);
}
