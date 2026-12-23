import { mergeApplicationConfig } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideConvex } from 'ngx-convex';
import { App } from './app/app';
import { appConfig } from './app/app.config';

const convex = provideConvex('http://127.0.0.1:3210');
bootstrapApplication(App, mergeApplicationConfig(appConfig, { providers: [convex] })).catch((err) =>
  console.error(err),
);
