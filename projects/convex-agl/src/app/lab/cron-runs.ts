import { Component } from '@angular/core';
import { injectQuery } from 'ngx-convex';
import { api } from '../convex';

@Component({
  selector: 'app-cron-runs',
  template: `
    <h2>Crons: <code>cron</code> expression, <code>hourly</code>, <code>daily</code>, <code>weekly</code>, <code>monthly</code></h2>
    <ul data-testid="lab-crons">
      @for (cron of crons(); track cron.name) {
        <li>{{ cron.name }}: {{ cron.value }} run(s)</li>
      } @empty {
        <li class="muted">No run yet (the expression cron fires every 2 minutes).</li>
      }
    </ul>
  `,
})
export class CronRuns {
  protected readonly crons = injectQuery(api.lab.cronStats);
}
