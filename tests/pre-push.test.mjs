import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../.githooks/pre-push', import.meta.url));
const ZERO = '0'.repeat(40);
// Git sets GIT_DIR and friends when this suite runs inside the hook; drop them for the temp repo.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

// A temp repo with two commits and a bin/ci that exits with ciExit.
function repo(t, ciExit) {
  const dir = mkdtempSync(join(tmpdir(), 'adpeek-hook-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, env, encoding: 'utf8' }).trim();
  git('init', '-q');
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin/ci'), `#!/bin/sh\necho ci-ran\nexit ${ciExit}\n`);
  chmodSync(join(dir, 'bin/ci'), 0o755);
  copyFileSync(HOOK, join(dir, 'pre-push'));
  git('add', 'bin/ci', 'pre-push');
  git('commit', '-qm', 'one');
  git('commit', '-qm', 'two', '--allow-empty');
  const push = (oid) => spawnSync('bash', ['pre-push'], { cwd: dir, env, encoding: 'utf8', input: `refs/heads/x ${oid} refs/heads/x ${ZERO}\n` });
  return { dir, git, push };
}

test('pre-push: runs the checks on HEAD and returns their result', (t) => {
  const ok = repo(t, 0);
  const pass = ok.push(ok.git('rev-parse', 'HEAD'));
  assert.equal(pass.status, 0);
  assert.match(pass.stdout, /ci-ran/);
  const bad = repo(t, 3);
  assert.equal(bad.push(bad.git('rev-parse', 'HEAD')).status, 3);
});

test('pre-push: refuses a commit that is not HEAD, and a dirty tree', (t) => {
  const { dir, git, push } = repo(t, 0);
  assert.equal(push(git('rev-parse', 'HEAD~1')).status, 1);
  writeFileSync(join(dir, 'stray.txt'), 'x');
  assert.equal(push(git('rev-parse', 'HEAD')).status, 1);
});

test('pre-push: deleting a remote branch skips the checks', (t) => {
  const r = repo(t, 1).push(ZERO);
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /ci-ran/);
});
