import { JsonPipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { injectAction, injectMutation, injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-platform-probes',
  imports: [ErrorMessage, JsonPipe],
  template: `
    <h2>Plan-dependent APIs: <code>log.audit</code>, <code>getServiceUrl</code>, <code>getServiceToken</code>, <code>storage.getMetadata</code></h2>
    <p class="muted">Each one is called for real; the page shows what this deployment answers.</p>
    <div class="row">
      <button type="button" (click)="audit()" data-testid="lab-audit">log.audit from a mutation</button>
      <button type="button" (click)="platform()" [disabled]="platform.isPending()" data-testid="lab-platform">Probe from an action</button>
    </div>
    <pre data-testid="lab-audit-result">{{ audit.data() | json }}</pre>
    <pre data-testid="lab-platform-result">{{ platform.data() | json }}</pre>
    <app-error-message [error]="error()" />
    <p class="muted">
      Convex keeps <code>log.audit</code> durably only on Enterprise, and refuses it inside actions: an action audits through
      <code>ctx.runMutation</code>. Every event is also written to the <code>auditEvents</code> table, read live here.
    </p>
    <ul data-testid="lab-audit-trail">
      @for (event of trail(); track event.id) {
        <li>{{ event.action }} · {{ event.source }}</li>
      } @empty {
        <li class="muted">No audit event yet.</li>
      }
    </ul>
  `,
})
export class PlatformProbes {
  protected readonly audit = injectMutation(api.audit.record);
  protected readonly platform = injectAction(api.platform.check);
  protected readonly trail = injectQuery(api.audit.trail);
  protected readonly error = computed(() => this.audit.error() ?? this.platform.error());
}
