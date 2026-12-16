import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalAvailability, productCardLabels, professionalProductCardLabels, safeChatbotResponse, toSafeChatbotText, usableChatbotBrandLogoPath, usableChatbotImagePath } from './chatbotResponse.js';

test('chatbot response normalizer tolerates malformed API data', () => {
  assert.deepEqual(safeChatbotResponse(null).products, []);
  assert.deepEqual(safeChatbotResponse({ data: { answer: 4, products: {} } }).products, []);
  assert.equal(safeChatbotResponse({ data: {} }).answer, 'I could not prepare a response. Please try again.');
});

test('chatbot response normalizer retains only renderable product cards', () => {
  const result = safeChatbotResponse({ data: { answer: 'Available.', products: [{ id: 7, name: 'Real product' }, null, { name: 'Missing id' }] } });
  assert.equal(result.answer, 'Available.');
  assert.deepEqual(result.products, [{ id: 7, name: 'Real product', availability: 'confirm_availability', stock_status: 'confirm_availability', image: '' }]);
});

test('chatbot response text removes raw markdown without rendering HTML', () => {
  assert.equal(toSafeChatbotText('**GreatWhite**\n- [View](https://example.com)\n`<img src=x>`'), 'GreatWhite\n• View\n<img src=x>');
  assert.equal(safeChatbotResponse({ data: { answer: '## **Available**', products: [] } }).answer, 'Available');
});

test('product cards keep unknown stock and price as distinct verified labels', () => {
  assert.deepEqual(productCardLabels({}), { availability: 'Confirm availability', price: 'Price on request' });
  assert.deepEqual(productCardLabels({ stock_status: 'in_stock', price: 549 }), { availability: 'In stock', price: '₹549' });
});

test('professional product labels never turn catalogue MRP into a selling price', () => {
  assert.equal(canonicalAvailability('out_of_stock'), 'out_of_stock');
  assert.equal(canonicalAvailability('unexpected'), 'confirm_availability');
  assert.deepEqual(professionalProductCardLabels({ stock_status: 'out_of_stock', price: 899 }), {
    availability: 'Out of stock', catalogueMrp: 'Catalogue MRP: INR 899', price: 'Price on request',
  });
  const response = safeChatbotResponse({ data: { answer: 'Verified.', products: [{ id: 7, stock_status: 'out_of_stock', price: 899 }] } });
  assert.equal(response.products[0].availability, 'out_of_stock');
});

test('chatbot cards preserve canonical replacement URLs and suppress invalid image paths', () => {
  assert.equal(usableChatbotImagePath('/uploads/20308-replacement.webp'), '/uploads/20308-replacement.webp');
  assert.equal(usableChatbotImagePath('javascript:alert(1)'), '');
  const response = safeChatbotResponse({
    data: {
      answer: 'Product shown below.',
      products: [
        { id: 347, sku: '20308-WH', stock_status: 'out_of_stock', availability: 'confirm_availability', image: '/uploads/20308-replacement.webp' },
        { id: 348, sku: 'BAD-IMAGE', stock_status: 'in_stock', image: 'file:///untrusted.jpg' },
      ],
    },
  });
  assert.deepEqual(response.products.map((product) => ({ sku: product.sku, availability: product.availability, image: product.image })), [
    { sku: '20308-WH', availability: 'out_of_stock', image: '/uploads/20308-replacement.webp' },
    { sku: 'BAD-IMAGE', availability: 'in_stock', image: '' },
  ]);
});

test('brand discovery preserves existing upload, frontend and absolute logo paths', () => {
  assert.equal(usableChatbotBrandLogoPath('/uploads/legrand.png'), '/uploads/legrand.png');
  assert.equal(usableChatbotBrandLogoPath('/brand-assets/anchor.svg'), '/brand-assets/anchor.svg');
  assert.equal(usableChatbotBrandLogoPath('https://example.com/logo.webp'), 'https://example.com/logo.webp');
  assert.equal(usableChatbotBrandLogoPath('javascript:alert(1)'), '');
});

test('selected-brand pagination retains the structured brand context', () => {
  const response = safeChatbotResponse({ data: {
    answer: 'Products found.', query: 'Fan', selection: { brandId: 8, originalQuery: 'Fan' },
    pagination: { page: 1, pageSize: 6, total: 12, hasMore: true },
    products: [{ id: 91, name: 'Verified fan', brand: 'Crompton' }],
  } });
  assert.deepEqual(response.products[0]._pagination, { page: 1, pageSize: 6, total: 12, hasMore: true });
  assert.equal(response.products[0]._brandId, 8);
  assert.equal(response.products[0]._originalQuery, 'Fan');
});
