import test from 'node:test';
import assert from 'node:assert/strict';
import { productCardLabels, safeChatbotResponse, toSafeChatbotText } from './chatbotResponse.js';

test('chatbot response normalizer tolerates malformed API data', () => {
  assert.deepEqual(safeChatbotResponse(null).products, []);
  assert.deepEqual(safeChatbotResponse({ data: { answer: 4, products: {} } }).products, []);
  assert.equal(safeChatbotResponse({ data: {} }).answer, 'I could not prepare a response. Please try again.');
});

test('chatbot response normalizer retains only renderable product cards', () => {
  const result = safeChatbotResponse({ data: { answer: 'Available.', products: [{ id: 7, name: 'Real product' }, null, { name: 'Missing id' }] } });
  assert.equal(result.answer, 'Available.');
  assert.deepEqual(result.products, [{ id: 7, name: 'Real product' }]);
});

test('chatbot response text removes raw markdown without rendering HTML', () => {
  assert.equal(toSafeChatbotText('**GreatWhite**\n- [View](https://example.com)\n`<img src=x>`'), 'GreatWhite\n• View\n<img src=x>');
  assert.equal(safeChatbotResponse({ data: { answer: '## **Available**', products: [] } }).answer, 'Available');
});

test('product cards keep unknown stock and price as distinct verified labels', () => {
  assert.deepEqual(productCardLabels({}), { availability: 'Confirm availability', price: 'Price on request' });
  assert.deepEqual(productCardLabels({ stock_status: 'in_stock', price: 549 }), { availability: 'In stock', price: '₹549' });
});
