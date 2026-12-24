import { JsonPipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { injectMutation } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-server-mutations',
  imports: [ErrorMessage, JsonPipe],
  template: `
    <h2>Nested queries: <code>transactionLimits</code> and <code>useStaleSnapshot</code></h2>
    <button type="button" (click)="nested()" data-testid="lab-nested">Run nested queries</button>
    <pre data-testid="lab-nested-result">{{ nested.data() | json }}</pre>
    <h2><code>ctx.db.table(name)</code>: insert, patch, get, query, delete on one table</h2>
    <button type="button" (click)="viaTable()" data-testid="lab-via-table">Run on one table</button>
    <pre data-testid="lab-via-table-result">{{ viaTable.data() | json }}</pre>
    <app-error-message [error]="error()" />
  `,
})
export class ServerMutations {
  protected readonly nested = injectMutation(api.lab.nested);
  protected readonly viaTable = injectMutation(api.lab.viaTable);
  protected readonly error = computed(() => this.nested.error() ?? this.viaTable.error());
}
