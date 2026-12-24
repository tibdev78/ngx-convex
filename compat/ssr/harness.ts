import { ConvexHttpClient } from 'convex/browser';
import { makeFunctionReference } from 'convex/server';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

export const BACKEND = 'http://127.0.0.1:3210';

type SignUp = { status: string; tokens?: { token?: string; accessToken?: string } };
const signUpRef = makeFunctionReference<'mutation', { username: string; password: string }, SignUp>(
  'auth:signUpWithUsernamePassword',
);
const renameRef = makeFunctionReference<'mutation', { name: string }, null>('users:rename');

export interface User {
  token: string;
  rename(name: string): Promise<unknown>;
}

/** A fresh account on the demo backend, with the display name it chose. */
export async function createUser(name: string): Promise<User> {
  const http = new ConvexHttpClient(BACKEND);
  const username = `ssr${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const result = await http.mutation(signUpRef, { username, password: 'correct-horse-42' });
  const token = result.tokens?.accessToken ?? result.tokens?.token;
  if (!token) throw new Error(`Sign-up failed: ${JSON.stringify(result)}`);
  http.setAuth(token);
  const rename = (next: string) => http.mutation(renameRef, { name: next });
  await rename(name);
  return { token, rename };
}

export interface Proxy {
  url: string;
  /** Function paths queried over HTTP, in order. */
  queries: string[];
  close(): void;
}

/**
 * Sits between the server render and the backend, and records its queries.
 * With `together: n`, no query is answered before `n` have arrived: the
 * renders are then guaranteed to overlap. `Infinity` never answers.
 */
export async function startProxy(together = 1): Promise<Proxy> {
  const queries: string[] = [];
  const waiting: (() => void)[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString();
      queries.push((JSON.parse(body) as { path: string }).path);
      const { authorization } = req.headers;
      const forward = async () => {
        const reply = await fetch(BACKEND + req.url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...(authorization ? { authorization } : {}) },
          body,
        });
        res.writeHead(reply.status, { 'content-type': 'application/json' }).end(await reply.text());
      };
      waiting.push(() => void forward().catch((error: unknown) => res.writeHead(502).end(String(error))));
      if (queries.length >= together) waiting.splice(0).forEach((answer) => answer());
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const close = () => {
    server.close();
    server.closeAllConnections();
  };
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, queries, close };
}

export interface App {
  url: string;
  /** The HTML the server renders for this user. */
  render(user?: User): Promise<string>;
  close(): void;
}

const START_TIMEOUT_MS = 15_000;

/** Starts the production server of a built app on a free port. */
export async function startApp(dir: string, env: Record<string, string>): Promise<App> {
  const port = await freePort();
  const child = spawn(process.execPath, [join(dir, 'server', 'server.mjs')], {
    env: { ...process.env, PORT: String(port), ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    const deadline = setTimeout(() => {
      reject(new Error(`The server was not ready after ${START_TIMEOUT_MS}ms`));
      child.kill();
    }, START_TIMEOUT_MS);
    child.stdout.on('data', (data: Buffer) => {
      if (!data.toString().includes('ready')) return;
      clearTimeout(deadline);
      resolve();
    });
    child.once('exit', (code) => {
      clearTimeout(deadline);
      reject(new Error(`The server exited with code ${code}`));
    });
  });
  const url = `http://localhost:${port}/`;
  const render = async (user?: User) => {
    const response = await fetch(url, { headers: user ? { cookie: `token=${user.token}` } : {} });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
    return response.text();
  };
  return { url, render, close: () => void child.kill() };
}

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

/** The TransferState entries ngx-convex wrote in a rendered page. */
export function transferred(html: string): Record<string, unknown> {
  const json = /<script id="ng-state" type="application\/json">(.*?)<\/script>/s.exec(html)?.[1] ?? '{}';
  const state = JSON.parse(json) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(state).filter(([key]) => key.startsWith('convex:')));
}
