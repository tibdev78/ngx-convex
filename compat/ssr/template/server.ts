import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { requestContext } from './request-context';

const app = express();
const angularApp = new AngularNodeAppEngine({ allowedHosts: ['localhost'] });

app.use(express.static(join(import.meta.dirname, '../browser'), { index: false, redirect: false }));

app.use((req, _res, next) => {
  const token = /(?:^|; )token=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  requestContext.run({ token }, next);
});

app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url)) {
  app.listen(Number(process.env['PORT']), () => console.log('ready'));
}

export const reqHandler = createNodeRequestHandler(app);
