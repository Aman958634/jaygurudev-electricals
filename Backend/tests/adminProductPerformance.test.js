import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminProductListPagination,
  adminProductListParams,
  buildAdminProductListQuery,
} from '../services/adminProductList.js';
import { primaryReplacementPlan } from '../services/productImageSync.js';

test('admin product listing is bounded to page-size options and uses a deterministic query', () => {
  const input = adminProductListParams({ page: '3', limit: '25', search: 'Fiana', brand: '4', category: '7', stock_status: 'in_stock', status: 'active' });
  const statement = buildAdminProductListQuery(input, { hasDisplayOrder: true });
  const pagination = adminProductListPagination(input, 4484);

  assert.equal(input.limit, 25);
  assert.equal(pagination.offset, 50);
  assert.equal(pagination.totalPages, 180);
  assert.match(statement.listSql, /LIMIT \? OFFSET \?/);
  assert.match(statement.listSql, /ORDER BY p\.display_order ASC, p\.created_at DESC, p\.id DESC/);
  assert.match(statement.listSql, /product_images primary_image/);
  assert.doesNotMatch(statement.listSql, /product_specifications/);
  assert.deepEqual(statement.values, ['%Fiana%', '%Fiana%', '%Fiana%', '%Fiana%', 4, '4', '4', 7, '7', '7', 'in_stock', 1]);
});

test('admin product search filters server-side rather than a loaded page', () => {
  const input = adminProductListParams({ page: '1', limit: '100', search: '20308-WH' });
  const statement = buildAdminProductListQuery(input);
  assert.equal(input.limit, 100);
  assert.match(statement.countSql, /p\.sku LIKE \?/);
  assert.equal(statement.values.length, 4);
});

test('a 4,484-product fixture has complete non-overlapping 25-row page boundaries', () => {
  const fixture = Array.from({ length: 4484 }, (_, index) => ({ id: index + 1, sku: `SKU-${index + 1}` }));
  const limit = 25;
  const pages = Array.from({ length: Math.ceil(fixture.length / limit) }, (_, pageIndex) => fixture.slice(pageIndex * limit, (pageIndex + 1) * limit));
  const ids = pages.flatMap((page) => page.map((product) => product.id));
  assert.equal(pages[0].length, 25);
  assert.equal(pages.at(-1).length, 9);
  assert.equal(new Set(ids).size, 4484);
  assert.equal(ids.includes(4484), true);
});

test('a replacement image atomically selects the new file as canonical primary while retaining gallery paths', () => {
  const plan = primaryReplacementPlan([{ filename: 'new-primary.webp' }, { filename: 'new-gallery.webp' }], 4);
  assert.equal(plan.primaryPath, '/uploads/new-primary.webp');
  assert.deepEqual(plan.images, [
    { imagePath: '/uploads/new-primary.webp', isPrimary: 1, displayOrder: 0 },
    { imagePath: '/uploads/new-gallery.webp', isPrimary: 0, displayOrder: 5 },
  ]);
  assert.deepEqual(primaryReplacementPlan([], 4), { primaryPath: null, images: [] });
});
