import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const route = await readFile(new URL('../routes/products.js', import.meta.url), 'utf8');

test('product replacement switches only the primary reference in a transaction and retains gallery records', () => {
  assert.match(route, /await connection\.beginTransaction\(\)/);
  assert.match(route, /UPDATE product_images SET is_primary = 0 WHERE product_id = \?/);
  assert.match(route, /INSERT INTO product_images \(product_id, image_path, is_primary, display_order\)/);
  assert.match(route, /UPDATE products SET image = \? WHERE id = \?/);
  assert.match(route, /await connection\.rollback\(\)\.catch/);
  assert.doesNotMatch(route, /DELETE FROM product_images WHERE product_id = \?/);
});

test('admin image detail endpoint is protected and public product responses resolve primary images first', () => {
  assert.match(route, /router\.get\('\/admin\/:id', requireAuth/);
  assert.match(route, /ORDER BY is_primary DESC, display_order ASC, id ASC/);
});
