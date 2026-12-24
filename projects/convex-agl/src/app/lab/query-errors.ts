import { Component, computed } from '@angular/core';
import { injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { errorText } from '../ui/error-text';

@Component({
  selector: 'app-query-errors',
  template: `
    <h2><code>throwOnError</code> (the <code>useQuery_experimental</code> behaviour)</h2>
    <p data-testid="lab-default-error">
      Default: status <b>{{ failing.status() }}</b>, value {{ failing() ?? 'undefined' }}, error() = {{ reason() || '—' }}
    </p>
    <p data-testid="lab-thrown">With throwOnError, reading the signal throws: <b>{{ thrown() }}</b></p>
  `,
})
export class QueryErrors {
  protected readonly failing = injectQuery(api.lab.boom, { code: 'LAB_FAILURE' });
  protected readonly reason = computed(() => errorText(this.failing.error()));

  private readonly throwing = injectQuery(api.lab.boom, { code: 'LAB_THROWN' }, { throwOnError: true });
  protected readonly thrown = computed(() => {
    try {
      return `no error yet (${String(this.throwing())})`;
    } catch (cause) {
      return `caught ${errorText(cause)}`;
    }
  });
}
