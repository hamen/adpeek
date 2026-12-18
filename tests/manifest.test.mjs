import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL('../ext/manifest.json', import.meta.url)), 'utf8'));

test('manifest: Chrome service_worker and Firefox scripts point at the same background', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background?.service_worker, 'background.js');
  assert.deepEqual(manifest.background?.scripts, ['background.js']);
});

test('manifest: MAIN world content script and Firefox 128+ gecko gate', () => {
  const main = manifest.content_scripts?.find((c) => c.js?.includes('main.js'));
  assert.equal(main?.world, 'MAIN');
  const min = manifest.browser_specific_settings?.gecko?.strict_min_version;
  assert.ok(min, 'gecko.strict_min_version required');
  const major = Number.parseInt(String(min).split('.')[0], 10);
  assert.ok(major >= 128, `strict_min_version must be >= 128, got ${min}`);
  assert.ok(manifest.browser_specific_settings.gecko.id, 'gecko.id required');
});
