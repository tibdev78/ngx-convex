import { RenderMode, type ServerRoute } from '@angular/ssr';

/** Every request is rendered on the server: nothing is prerendered at build time. */
export const serverRoutes: ServerRoute[] = [{ path: '**', renderMode: RenderMode.Server }];
