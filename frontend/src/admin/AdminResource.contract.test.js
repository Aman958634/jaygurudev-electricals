import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('./AdminResource.jsx', import.meta.url), 'utf8');

test('admin products use debounced server-side pagination, filters, and request cancellation', () => {
  assert.match(source, /setTimeout\(\(\) => setDebouncedSearch\(search\.trim\(\)\), 300\)/);
  assert.match(source, /params\.set\("limit", String\(pageSize\)\)/);
  assert.match(source, /new AbortController\(\)/);
  assert.match(source, /Filter products by brand/);
  assert.match(source, /25 \/ page/);
  assert.match(source, /100 \/ page/);
  assert.doesNotMatch(source, /Object\.values\(row\).*includes\(term\)/);
});

test('admin product edits load full details only on demand and keep the saved row current', () => {
  assert.match(source, /\/products\/admin\/\$\{row\.id\}/);
  assert.match(source, /setRows\(\(currentRows\) => currentRows\.map/);
  assert.match(source, /loading="lazy"/);
  assert.match(source, /admin-table-skeleton/);
});
