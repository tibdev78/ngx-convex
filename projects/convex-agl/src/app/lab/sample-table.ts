import { JsonPipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { injectMutation, injectQuery, injectQueryFromOptions } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { labSamples } from './lab-samples';

@Component({
  selector: 'app-sample-table',
  imports: [ErrorMessage, JsonPipe],
  template: `
    <div class="scroll" tabindex="0" role="region" aria-label="Samples">
      <table>
        <thead>
          <tr>
            @for (column of columns; track column) {
              <th scope="col">{{ column }}</th>
            }
          </tr>
        </thead>
        <tbody data-testid="lab-rows">
          @for (row of rows(); track row.doc._id) {
            <tr data-testid="lab-row" [attr.data-id]="row.doc._id">
              <td>{{ row.doc.label }}</td>
              <td>{{ row.doc.counts | json }}</td>
              <td>{{ row.doc.payload.byteLength }} B “{{ row.text }}”</td>
              <td data-testid="lab-big-cell">{{ row.doc.big }}n ({{ typeof row.doc.big }})</td>
              <td>{{ row.doc.extra | json }}</td>
              <td>{{ row.doc.note ?? 'null' }}</td>
              <td data-testid="lab-revision">{{ row.doc.revision }}</td>
              <td data-testid="lab-commit">{{ row.doc.committedAt === undefined ? '—' : typeof row.doc.committedAt }}</td>
              <td>{{ row.size }} B</td>
              <td>
                <button class="ghost" type="button" (click)="replace({ id: row.doc._id, label: row.doc.label + ' (replaced)' })" data-testid="lab-replace">Replace</button>
                <button class="ghost" type="button" (click)="bumpLater({ id: row.doc._id })" data-testid="lab-bump">+10 via handle</button>
                <button class="ghost" type="button" (click)="remove({ id: row.doc._id })" data-testid="lab-delete">Delete</button>
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
    <app-error-message [error]="error()" />
    @if (bumpLater.data(); as handle) {
      <p class="muted" data-testid="lab-handle">Scheduled function handle: <code>{{ handle }}</code></p>
    }
    <ul class="muted" data-testid="lab-scheduled">
      @for (job of scheduled(); track job._id) {
        <li>{{ job.name }} · {{ job.state }}</li>
      }
    </ul>
  `,
  styles: `.scroll { overflow-x: auto; }`,
})
export class SampleTable {
  protected readonly columns = ['Label', 'Record', 'Bytes', 'int64', 'Any', 'Nullable', 'Revision', 'commitTs', 'Size', 'Actions'];
  private readonly samples = injectQueryFromOptions(labSamples);
  protected readonly rows = computed(() => this.samples()?.map((row) => ({ ...row, text: new TextDecoder().decode(row.doc.payload) })));
  protected readonly scheduled = injectQuery(api.lab.scheduledBumps);
  protected readonly replace = injectMutation(api.lab.replace);
  protected readonly remove = injectMutation(api.lab.remove);
  protected readonly bumpLater = injectMutation(api.lab.bumpLater);
  protected readonly error = computed(
    () => this.samples.error() ?? this.replace.error() ?? this.remove.error() ?? this.bumpLater.error(),
  );
}
