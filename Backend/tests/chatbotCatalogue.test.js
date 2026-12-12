import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveCatalogueIntent, productMatchesCatalogueIntent, rankCatalogueProducts } from '../services/chatbotCatalogue.js';

const catalogue = [
  { id: 1, name: 'GreatWhite 6A Switch', sku: 'GW-SW-6A', brand: 'GreatWhite', category: 'Switches', stock_status: 'in_stock', image: '/uploads/switch.jpg' },
  { id: 2, name: 'GreatWhite 6A Socket', sku: 'GW-SO-6A', brand: 'GreatWhite', category: 'Switches', stock_status: 'in_stock', image: '/uploads/socket.jpg' },
  { id: 3, name: 'LED Panel Light 12W', sku: 'LED-12W', brand: 'Lumina', category: 'Lighting', stock_status: 'in_stock', image: '/uploads/panel.jpg' },
  { id: 4, name: 'Smart LED Television 43 inch', sku: 'TV-43', brand: 'Vision', category: 'Television', stock_status: 'in_stock', image: '/uploads/tv.jpg' },
  { id: 5, name: 'Polycab FR Wire 1.5 sq mm', sku: 'POLY-FR-15', brand: 'Polycab', category: 'Wires', stock_status: 'limited', image: '/uploads/wire.jpg' },
  { id: 6, name: 'Ceiling Fan 1200 mm', sku: 'FAN-1200', brand: 'Breeze', category: 'Fans', stock_status: 'in_stock', image: null },
  { id: 9, name: 'Fan Regulator', sku: 'REG-5S', brand: 'Breeze', category: 'Accessories', stock_status: 'in_stock', image: '/uploads/regulator.jpg' },
  { id: 10, name: 'Fan Dimmer', sku: 'DIM-4S', brand: 'Breeze', category: 'Accessories', stock_status: 'in_stock', image: '/uploads/dimmer.jpg' },
  { id: 11, name: 'LED Indicator Switch', sku: 'LED-SW', brand: 'GreatWhite', category: 'Switches', stock_status: 'in_stock', image: '/uploads/indicator.jpg' },
  { id: 7, name: 'Miniature Circuit Breaker 16A', sku: 'MCB-16A', brand: 'Safe', category: 'Protection', stock_status: 'in_stock', image: '/uploads/mcb.jpg' },
  { id: 8, name: 'Distribution Board 8 Way', sku: 'DB-8W', brand: 'Safe', category: 'Distribution Boards', stock_status: 'in_stock', image: '/uploads/db.jpg' },
];

function results(question) {
  const intent = deriveCatalogueIntent(question);
  return rankCatalogueProducts(catalogue, intent);
}

test('GreatWhite switch intent excludes unrelated sockets', () => {
  const found = results('Show me Great White switches');
  assert.ok(found.some((product) => product.sku === 'GW-SW-6A'));
  assert.ok(found.every((product) => !/socket|outlet/i.test(product.name)));
});

test('LED lighting excludes televisions, switches and indicator hardware', () => {
  assert.deepEqual(results('I need LED lights').map((product) => product.sku), ['LED-12W']);
  assert.deepEqual(results('મારે LED લાઇટ જોઈએ છે.').map((product) => product.sku), ['LED-12W']);
  assert.deepEqual(results('Show LED TV').map((product) => product.sku), ['TV-43']);
});

test('MCB, distribution board, wire, fan, SKU and missing images retain verified records', () => {
  assert.deepEqual(results('MCB products').map((product) => product.sku), ['MCB-16A']);
  assert.deepEqual(results('distribution board').map((product) => product.sku), ['DB-8W']);
  assert.deepEqual(results('Polycab wires').map((product) => product.sku), ['POLY-FR-15']);
  assert.deepEqual(results('ceiling fans').map((product) => product.sku), ['FAN-1200']);
  assert.deepEqual(results('fan').map((product) => product.sku), ['FAN-1200']);
  assert.equal(results('FAN-1200')[0].image, null);
  assert.deepEqual(results('GW-SW-6A').map((product) => product.sku), ['GW-SW-6A']);
});

test('Gujarati, Hindi, Roman Gujarati and Hinglish product wording map to the same product family', () => {
  assert.equal(deriveCatalogueIntent('મારે LED લાઇટ જોઈએ છે.').type, 'lighting');
  assert.equal(deriveCatalogueIntent('मुझे एमसीबी चाहिए').type, 'mcb');
  assert.equal(deriveCatalogueIntent('mare ghar mate fan joie chhe').type, 'fan');
  assert.equal(deriveCatalogueIntent('mujhe wire chahiye').type, 'wire');
});

test('ordinary greetings do not trigger catalogue matching and no match remains empty', () => {
  assert.equal(deriveCatalogueIntent('Hello, how can you help?').shouldSearch, false);
  assert.deepEqual(results('industrial transformer').map((product) => product.sku), []);
  assert.equal(productMatchesCatalogueIntent(catalogue[0], deriveCatalogueIntent('switch')), true);
});
