import { JsonPipe } from '@angular/common';
import { Component } from '@angular/core';
import { injectPaginatedQuery, injectQuery } from 'ngx-convex';
import { api } from '../convex';

@Component({
  selector: 'app-query-helpers',
  imports: [JsonPipe],
  template: `
    <h2>
      <code>.first()</code>, <code>for await</code>, <code>q.and</code> filter, <code>ctx.auth.getUserIdentity()</code>,
      <code>paginationResultValidator</code>
    </h2>
    <pre data-testid="lab-overview">{{ overview() | json }}</pre>
    <p data-testid="lab-page">Page of 2: {{ page.results().length }} loaded · {{ page.status() }}</p>
    <button class="ghost" type="button" (click)="page.loadMore(2)" [disabled]="!page.canLoadMore()" data-testid="lab-page-more">Load 2 more</button>
  `,
})
export class QueryHelpers {
  protected readonly overview = injectQuery(api.lab.overview);
  protected readonly page = injectPaginatedQuery(api.lab.page, {}, { initialNumItems: 2 });
}
