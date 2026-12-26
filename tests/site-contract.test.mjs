import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('package exposes check and build contracts', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.ok(pkg.scripts.check);
  assert.ok(pkg.scripts.build);
});

test('core routes and content contracts exist', () => {
  for (const path of ['src/pages/index.astro','src/pages/projects/index.astro','src/content/profile.json','src/content/projects.json','SPEC.md']) {
    assert.ok(fs.existsSync(path), path);
  }
});
