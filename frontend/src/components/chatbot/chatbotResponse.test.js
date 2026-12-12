import test from 'node:test';
import assert from 'node:assert/strict';
import { safeChatbotResponse } from './chatbotResponse.js';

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
