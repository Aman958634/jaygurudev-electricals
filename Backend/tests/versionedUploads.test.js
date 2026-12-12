import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, stat, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { versionedUploads } from '../middleware/versionedUploads.js';

async function request(middleware, { url = '/sample.png', version = '' } = {}) {
  const response = { headers: new Map(), status: null, location: null };
  const query = Object.fromEntries(new URL(url, 'http://localhost').searchParams);
  if (version) query.v = version;
  const req = {
    method: 'GET', path: '/sample.png', originalUrl: url,
    query,
  };
  const res = {
    set(name, value) { response.headers.set(name, value); return this; },
    redirect(status, location) { response.status = status; response.location = location; return this; },
  };
  let nextCalled = false;
  await middleware(req, res, () => { nextCalled = true; });
  return { ...response, nextCalled };
}

test('versioned uploads redirect to a content hash and keep unchanged files immutable', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'jaygurudev-media-'));
  const file = path.join(directory, 'sample.png');
  const firstBytes = 'first-image-bytes';
  const secondBytes = 'second-image-byte';
  assert.equal(Buffer.byteLength(secondBytes), Buffer.byteLength(firstBytes));
  await writeFile(file, firstBytes);
  const middleware = versionedUploads(directory);

  const initial = await request(middleware);
  assert.equal(initial.status, 302);
  assert.equal(initial.headers.get('Cache-Control'), 'no-store');
  const firstVersion = new URL(initial.location, 'http://localhost').searchParams.get('v');
  assert.match(firstVersion, /^[a-f0-9]{64}$/);

  const stableBootstrap = await request(middleware, { url: '/sample.png?media=1' });
  assert.equal(
    new URL(stableBootstrap.location, 'http://localhost').searchParams.get('v'),
    firstVersion,
  );

  const immutable = await request(middleware, { url: initial.location, version: firstVersion });
  assert.equal(immutable.nextCalled, true);
  assert.equal(immutable.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');

  const originalStat = await stat(file);
  await writeFile(file, secondBytes);
  await utimes(file, originalStat.atime, originalStat.mtime);
  const changed = await request(middleware);
  const secondVersion = new URL(changed.location, 'http://localhost').searchParams.get('v');
  assert.notEqual(secondVersion, firstVersion);
});
