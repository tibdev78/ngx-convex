// Tests of scripts/ci-backend.sh with a fake `npx` on the PATH: no backend runs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./ci-backend.sh', import.meta.url));
let root;

/** Runs the script; `dev` is the shell body of `convex dev`, `env` of `convex env …`. */
function run({ dev, env }) {
  const npx = join(root, 'npx');
  writeFileSync(npx, `#!/usr/bin/env bash\nif [ "$2" = dev ]; then\necho $$ > "${root}/pid"\n${dev}\nelse\n${env}\nfi\n`);
  chmodSync(npx, 0o755);
  return spawnSync('bash', [script], {
    env: { ...process.env, PATH: `${root}:${process.env.PATH}`, CONVEX_LOG: join(root, 'dev.log') },
    encoding: 'utf8',
    timeout: 20_000,
  });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ci-backend-'));
});
afterEach(() => {
  const pid = existsSync(join(root, 'pid')) ? Number(readFileSync(join(root, 'pid'), 'utf8')) : 0;
  try {
    if (pid) process.kill(pid);
  } catch {
    // Already gone.
  }
  rmSync(root, { recursive: true });
});

test('returns once the functions are live', () => {
  const result = run({ dev: 'echo "Convex functions ready"; exec sleep 60', env: 'exit 0' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Convex backend ready/);
});

test('fails at once, with the log, when the backend never starts', () => {
  const result = run({ dev: 'echo "Bad schema"; exit 3', env: 'exit 1' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /convex dev exited with status 3/);
  assert.match(result.stderr, /Bad schema/);
});

test('fails at once when the push fails after the variables are set', () => {
  const result = run({ dev: 'sleep 1; echo "Unable to push"; exit 1', env: 'exit 0' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /convex dev exited with status 1/);
  assert.match(result.stderr, /Unable to push/);
});
