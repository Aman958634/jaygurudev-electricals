import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalAvailability, productCardLabels, professionalProductCardLabels, safeChatbotResponse, toSafeChatbotText, usableChatbotImagePath } from './chatbotResponse.js';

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
