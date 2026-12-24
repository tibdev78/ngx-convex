import { DatePipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { injectMutation, injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { JobForm } from './job-form';

@Component({
  selector: 'app-jobs-page',
  imports: [JobForm, ErrorMessage, DatePipe],
  template: `
    <h1>Scheduler & crons</h1>
    <section class="card">
      <app-job-form />
      <ul class="list" data-testid="job-list">
        @for (job of jobs(); track job._id) {
          <li data-testid="job-item">
            <span class="grow">{{ job.label }} <span class="muted">· runs {{ job.runAt | date: 'HH:mm:ss' }}</span></span>
            <span class="badge">{{ job.status }}</span>
            <span class="muted">system: {{ job.system ?? '—' }}</span>
            @if (job.status === 'scheduled') {
              <button class="danger" type="button" (click)="cancel({ id: job._id })" [attr.aria-label]="'Cancel ' + job.label">Cancel</button>
            }
          </li>
        }
      </ul>
      <app-error-message [error]="error()" />
    </section>
    <section class="card">
      <h2>Cron</h2>
      <p>
        The <code>heartbeat stat</code> cron ran <strong data-testid="cron-count">{{ cron()?.value ?? 0 }}</strong> times
        @if (cron(); as stat) {
          <span class="muted">(last {{ stat.updatedAt | date: 'HH:mm:ss' }})</span>
        }
      </p>
    </section>
  `,
})
export class JobsPage {
  protected readonly jobs = injectQuery(api.jobs.list);
  protected readonly cron = injectQuery(api.system.cronStat);
  protected readonly cancel = injectMutation(api.jobs.cancel);
  protected readonly error = computed(() => this.jobs.error() ?? this.cancel.error());
}
