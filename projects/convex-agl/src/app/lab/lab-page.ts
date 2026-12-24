import { Component } from '@angular/core';
import { AuthenticatedClient } from './authenticated-client';
import { CronRuns } from './cron-runs';
import { HttpRoute } from './http-route';
import { NodeDigest } from './node-digest';
import { NormalizeId } from './normalize-id';
import { PlatformProbes } from './platform-probes';
import { QueryErrors } from './query-errors';
import { QueryHelpers } from './query-helpers';
import { SampleForm } from './sample-form';
import { SampleTable } from './sample-table';
import { ServerMutations } from './server-mutations';

@Component({
  selector: 'app-lab-page',
  imports: [
    SampleForm,
    SampleTable,
    QueryHelpers,
    NormalizeId,
    ServerMutations,
    NodeDigest,
    HttpRoute,
    AuthenticatedClient,
    QueryErrors,
    PlatformProbes,
    CronRuns,
  ],
  template: `
    <h1>Lab</h1>
    <p class="muted">
      Server primitives not used elsewhere: every value type, <code>db.replace</code>, <code>normalizeId</code>, function handles, nested
      queries, the Node runtime, storage from actions and HTTP routes.
    </p>
    <section class="card">
      <h2>Every value type (<code>v.record · v.bytes · v.int64 · v.any · v.nullable · v.commitTs · v.function</code>)</h2>
      <app-sample-form />
      <app-sample-table />
    </section>
    <section class="card"><app-query-helpers /></section>
    <section class="card"><app-normalize-id /></section>
    <section class="card"><app-server-mutations /></section>
    <section class="card"><app-node-digest /></section>
    <section class="card"><app-http-route /></section>
    <section class="card"><app-authenticated-client /></section>
    <section class="card"><app-query-errors /></section>
    <section class="card"><app-platform-probes /></section>
    <section class="card"><app-cron-runs /></section>
  `,
})
export class LabPage {}
