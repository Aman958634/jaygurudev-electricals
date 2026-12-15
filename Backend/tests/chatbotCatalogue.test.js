import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatbotCatalogue, deriveCatalogueIntent, productMatchesCatalogueIntent, rankCatalogueProducts } from '../services/chatbotCatalogue.js';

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
  { id: 12, name: 'Industrial Transfer Switch', sku: 'TRANSFER-63A', brand: 'Industrial', category: 'Switches', stock_status: 'in_stock', image: '/uploads/transfer.jpg' },
  { id: 2544, name: 'V-Guard INSIGHT-G Choco Gold Wood 1200 mm', sku: 'VG-INSIGHT-G', brand: 'V-Guard', category: 'Fans', size: '1200 mm', stock_status: 'in_stock', image: '/uploads/vguard-insight.jpg' },
  { id: 2564, name: 'V-Guard VG-HUSHER BLDC Riband Blue Matte 1300 mm', sku: 'VG-HUSHER', brand: 'V-Guard', category: 'Fans', size: '1300 mm', stock_status: 'in_stock', image: '/uploads/vguard-husher.jpg' },
  { id: 2568, name: 'V-Guard ROMANZA ART BLDC Elegance Brown Matte Floral Art 1200 mm', sku: 'VG-ROMANZA', brand: 'V-Guard', category: 'Fans', size: '1200 mm', stock_status: 'in_stock', image: '/uploads/vguard-romanza.jpg' },
  { id: 2575, name: 'V-Guard AIRWIZ PLUS Matte Brown 1200 mm', sku: 'VG-AIRWIZ', brand: 'V-Guard', category: 'Fans', size: '1200 mm', stock_status: 'in_stock', image: '/uploads/vguard-airwiz.jpg' },
  { id: 347, name: 'FIANA 30A Time Delay Switch (Electronic)', sku: '20308-WH', brand: 'GreatWhite', category: 'Switches', stock_status: 'in_stock', image: '/uploads/20308.jpg' },
  { id: 336, name: 'FIANA Down Light 2M (White Light)', sku: '20309-WH', brand: 'GreatWhite', category: 'Lighting', stock_status: 'in_stock', image: '/uploads/20309.jpg' },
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
  const lighting = results('I need LED lights');
  assert.ok(lighting.some((product) => product.sku === 'LED-12W'));
  assert.ok(lighting.every((product) => !/television|switch|socket|indicator/i.test(product.name)));
  assert.ok(results('મારે LED લાઇટ જોઈએ છે.').some((product) => product.sku === 'LED-12W'));
  assert.deepEqual(results('Show LED TV').map((product) => product.sku), ['TV-43']);
});

test('MCB, distribution board, wire, fan, SKU and missing images retain verified records', () => {
  assert.deepEqual(results('MCB products').map((product) => product.sku), ['MCB-16A']);
  assert.deepEqual(results('distribution board').map((product) => product.sku), ['DB-8W']);
  assert.deepEqual(results('Polycab wires').map((product) => product.sku), ['POLY-FR-15']);
  assert.ok(results('ceiling fans').some((product) => product.sku === 'FAN-1200'));
  assert.ok(results('fan').some((product) => product.sku === 'FAN-1200'));
  assert.equal(results('FAN-1200')[0].image, null);
  assert.deepEqual(results('GW-SW-6A').map((product) => product.sku), ['GW-SW-6A']);
});

test('category-aware ceiling fan matching includes verified models without fan in their names', () => {
  const found = results('Show me V-Guard ceiling fans');
  const skus = found.map((product) => product.sku);
  assert.ok(skus.includes('VG-INSIGHT-G'));
  assert.ok(skus.includes('VG-HUSHER'));
  assert.ok(skus.includes('VG-ROMANZA'));
  assert.ok(skus.includes('VG-AIRWIZ'));
  assert.ok(found.every((product) => !/regulator|dimmer/i.test(product.name)));
});

test('exact SKU is extracted from surrounding words and normalized punctuation without category override', () => {
  assert.deepEqual(results('Show me 20308-WH').map((product) => product.sku), ['20308-WH']);
  assert.deepEqual(results('Please show 20309 WH').map((product) => product.sku), ['20309-WH']);
  assert.equal(deriveCatalogueIntent('Show me 20308-WH').sku, '20308WH');
  assert.equal(deriveCatalogueIntent('Show me 20308-WH').quantity, null);
});

test('1200mm fan dimensions match verified names/specifications across Hinglish and Hindi wording', () => {
  const hinglish = results('Mujhe ghar ke liye 1200mm fan chahiye').map((product) => product.sku);
  const hindi = results('मुझे घर के लिए 1200 mm fan चाहिए').map((product) => product.sku);
  assert.ok(hinglish.includes('FAN-1200'));
  assert.ok(hinglish.includes('VG-INSIGHT-G'));
  assert.deepEqual(hindi, hinglish);
});

test('Gujarati 1200 mm fan query reaches category-aware candidate retrieval and rejects regulators', async () => {
  const calls = [];
  const retriever = createChatbotCatalogue({
    query: async (sql, params = []) => {
      calls.push({ sql, params });
      if (sql.includes('FROM brands')) return [{ id: 1, name: 'V-Guard' }];
      if (sql.includes('FROM categories')) return [{ id: 9, name: 'Fans' }, { id: 10, name: 'Fan Regulators & Dimmers' }];
      if (sql.includes('FROM products')) return [catalogue.find((product) => product.sku === 'VG-INSIGHT-G')];
      if (sql.includes('FROM product_specifications')) return [{ product_id: 2544, name: 'Sweep', value: '1200 mm' }];
      return [];
    },
  });
  const found = await retriever.find('મારે 1200 mm નો પંખો જોઈએ છે.');
  assert.deepEqual(found.map((product) => product.sku), ['VG-INSIGHT-G']);
  const productQuery = calls.find((call) => call.sql.includes('FROM products'));
  assert.match(productQuery.sql, /p\.category_id IN/u);
  assert.ok(productQuery.params.includes(9));
  assert.ok(!productQuery.params.includes(10));
});

test('regular wholesale switch request excludes unrelated industrial transfer switches', () => {
  const found = results('I need a wholesale quotation for 100 switches');
  assert.ok(found.some((product) => product.sku === 'GW-SW-6A'));
  assert.ok(found.every((product) => !/transfer switch/i.test(product.name)));
});

test('Gujarati brand, fan and trailing Copy text reach the same bounded SQL candidate filters', async () => {
  const guFan = '\u0AAE\u0ABE\u0AB0\u0AC7 1200 mm \u0AA8\u0ACB \u0AAA\u0A82\u0A96\u0ACB \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.';
  const guGreatWhite = '\u0AAE\u0ABE\u0AB0\u0AC7 \u0A97\u0ACD\u0AB0\u0AC7\u0A9F\u0AB5\u0ACD\u0AB9\u0ABE\u0A87\u0A9F\u0AA8\u0AC0 100 \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7. Copy';
  const calls = [];
  const query = async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql.includes('FROM brands')) return [{ id: 1, name: 'GreatWhite' }];
    if (sql.includes('FROM categories')) return [{ id: 9, name: 'Fans' }, { id: 10, name: 'Switches' }, { id: 11, name: 'Fan Regulators' }];
    if (sql.includes('FROM products')) return params.includes(9)
      ? [catalogue.find((product) => product.sku === 'VG-INSIGHT-G')]
      : [catalogue.find((product) => product.sku === 'GW-SW-6A')];
    if (sql.includes('FROM product_specifications')) return [];
    return [];
  };
  const retriever = createChatbotCatalogue({ query });
  const fanResults = await retriever.find(guFan);
  const switchResults = await retriever.find(guGreatWhite);
  assert.deepEqual(fanResults.map((product) => product.sku), ['VG-INSIGHT-G']);
  assert.deepEqual(switchResults.map((product) => product.sku), ['GW-SW-6A']);
  assert.equal(deriveCatalogueIntent(guGreatWhite).normalised.includes('greatwhite'), true);
  assert.equal(deriveCatalogueIntent(guGreatWhite).normalised.includes('copy'), false);
  const switchQuery = calls.filter((call) => call.sql.includes('FROM products')).at(-1);
  assert.match(switchQuery.sql, /p\.brand_id IN \(\?\)/u);
  assert.ok(switchQuery.params.includes(1));
});

test('Gujarati inflections and copied suffixes survive the complete dimension, brand, category and ranking pipeline', async () => {
  const question = '\u0AAE\u0ABE\u0AB0\u0AC7 1200mm \u0AA8\u0ACB \u0AAA\u0A82\u0A96\u0ABE\u0AA8\u0AC0 \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7. Copy';
  const intent = deriveCatalogueIntent(question);
  assert.equal(intent.type, 'fan');
  assert.equal(intent.dimension, 1200);
  assert.equal(intent.normalised.includes('copy'), false);
  assert.deepEqual(rankCatalogueProducts(catalogue, intent).map((product) => product.sku), ['FAN-1200', 'VG-AIRWIZ', 'VG-INSIGHT-G', 'VG-ROMANZA']);
});

test('Gujarati fan wording carries a ceiling-fan subtype and rejects table or pedestal variants', () => {
  const intent = deriveCatalogueIntent('\u0AAE\u0ABE\u0AB0\u0AC7 1200 mm \u0AA8\u0ACB \u0AAA\u0A82\u0A96\u0ACB \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.');
  assert.equal(intent.fanSubtype, 'ceiling');
  assert.equal(productMatchesCatalogueIntent({ name: 'Pedestal Fan 1200 mm', category: 'Fans' }, intent), false);
});

test('Gujarati, Hindi, Roman Gujarati and Hinglish product wording map to the same product family', () => {
  assert.equal(deriveCatalogueIntent('મારે LED લાઇટ જોઈએ છે.').type, 'lighting');
  assert.equal(deriveCatalogueIntent('मुझे एमसीबी चाहिए').type, 'mcb');
  assert.equal(deriveCatalogueIntent('mare ghar mate fan joie chhe').type, 'fan');
  assert.equal(deriveCatalogueIntent('mujhe wire chahiye').type, 'wire');
});

test('ordinary greetings do not trigger catalogue matching and no match remains empty', () => {
  assert.equal(deriveCatalogueIntent('Hello, how can you help?').shouldSearch, false);
  assert.equal(deriveCatalogueIntent('What are your showroom opening hours?').shouldSearch, false);
  assert.deepEqual(results('solar inverter').map((product) => product.sku), []);
  assert.equal(productMatchesCatalogueIntent(catalogue[0], deriveCatalogueIntent('switch')), true);
});

test('complete multilingual pipeline applies dynamic filters before ranking for every supported customer query', async () => {
  const products = [
    { id: 2544, name: 'V-Guard INSIGHT-G Choco Gold Wood 1200 mm', sku: 'VG-INSIGHT-G', brand: 'V-Guard', category: 'Fans', size: '1200 mm', stock_status: 'in_stock', image: '/uploads/vguard.jpg' },
    { id: 9, name: 'Fan Regulator', sku: 'REG-5S', brand: 'V-Guard', category: 'Fan Regulators & Dimmers', stock_status: 'in_stock', image: '/uploads/regulator.jpg' },
    { id: 1, name: 'GreatWhite 6A Switch', sku: 'GW-SW-6A', brand: 'GreatWhite', category: 'Switches', stock_status: 'in_stock', image: '/uploads/gw-switch.jpg' },
    { id: 2, name: 'Altech Industrial Transfer Switch', sku: 'ALT-63A', brand: 'Altech', category: 'Switches', stock_status: 'in_stock', image: '/uploads/altech.jpg' },
    { id: 3, name: 'LED Panel Light 12W', sku: 'LED-12W', brand: 'Lumina', category: 'Lighting', stock_status: 'in_stock', image: '/uploads/led.jpg' },
    { id: 5, name: 'Polycab FR Wire 1.5 sq mm', sku: 'POLY-FR-15', brand: 'Polycab', category: 'Wires', stock_status: 'limited', image: '/uploads/wire.jpg' },
    { id: 7, name: 'Altech MCB 16A', sku: 'MCB-16A', brand: 'Altech', category: 'Protection', stock_status: 'in_stock', image: '/uploads/mcb.jpg' },
    { id: 347, name: 'FIANA 30A Time Delay Switch (Electronic)', sku: '20308-WH', brand: 'GreatWhite', category: 'Switches', stock_status: 'in_stock', image: '/uploads/20308.jpg' },
    { id: 336, name: 'FIANA Down Light 2M (White Light)', sku: '20309-WH', brand: 'GreatWhite', category: 'Lighting', stock_status: 'in_stock', image: '/uploads/20309.jpg' },
  ];
  const calls = [];
  const query = async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql.includes('FROM brands')) return [{ id: 1, name: 'GreatWhite' }, { id: 2, name: 'V-Guard' }, { id: 3, name: 'Polycab' }, { id: 4, name: 'Altech' }];
    if (sql.includes('FROM categories')) return [{ id: 10, name: 'Fans' }, { id: 11, name: 'Switches' }, { id: 12, name: 'Lighting' }, { id: 13, name: 'Wires' }, { id: 14, name: 'Fan Regulators & Dimmers' }];
    if (sql.includes('FROM products')) {
      if (params.includes('20308WH')) return products.filter((product) => product.sku === '20308-WH');
      if (params.includes('20309WH')) return products.filter((product) => product.sku === '20309-WH');
      if (params.includes(10)) return products.filter((product) => ['VG-INSIGHT-G', 'REG-5S'].includes(product.sku));
      if (params.includes(1)) return products.filter((product) => ['GW-SW-6A', 'ALT-63A'].includes(product.sku));
      if (params.includes(11)) return products.filter((product) => product.sku === 'GW-SW-6A');
      if (params.includes(3)) return products.filter((product) => product.sku === 'POLY-FR-15');
      if (params.includes(12)) return products.filter((product) => product.sku === 'LED-12W');
      if (params.some((value) => String(value).includes('mcb'))) return products.filter((product) => product.sku === 'MCB-16A');
      return [];
    }
    if (sql.includes('FROM product_specifications')) return [];
    return [];
  };
  const retriever = createChatbotCatalogue({ query });
  const checks = [
    ['\u0AAE\u0ABE\u0AB0\u0AC7 1200 mm \u0AA8\u0ACB \u0AAA\u0A82\u0A96\u0ACB \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.', 'VG-INSIGHT-G', 'gu'],
    ['\u0AAE\u0ABE\u0AB0\u0AC7 \u0A97\u0ACD\u0AB0\u0AC7\u0A9F\u0AB5\u0ACD\u0AB9\u0ABE\u0A87\u0A9F\u0AA8\u0AC0 100 \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.', 'GW-SW-6A', 'gu'],
    ['\u0AAE\u0ABE\u0AB0\u0AC7 \u0A98\u0AB0 \u0AAE\u0ABE\u0A9F\u0AC7 \u0A8F\u0AB2\u0A87\u0AA1\u0AC0 \u0AB2\u0ABE\u0A87\u0A9F \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.', 'LED-12W', 'gu'],
    ['\u092E\u0941\u091D\u0947 1200 mm \u0915\u093E \u092A\u0902\u0916\u093E \u091A\u093E\u0939\u093F\u090F\u0964', 'VG-INSIGHT-G', 'hi'],
    ['Mujhe ghar ke liye 1200mm fan chahiye.', 'VG-INSIGHT-G', 'en'],
    ['Mare 1200 mm no pankho joie chhe.', 'VG-INSIGHT-G', 'en'],
    ['Show me V-Guard ceiling fans.', 'VG-INSIGHT-G', 'en'],
    ['Show me Polycab wires.', 'POLY-FR-15', 'en'],
    ['Show me MCB products.', 'MCB-16A', 'en'],
    ['Show me product SKU 20308-WH.', '20308-WH', 'en'],
    ['Show me product SKU 20309-WH.', '20309-WH', 'en'],
    ['I need a wholesale quotation for 100 switches.', 'GW-SW-6A', 'en'],
  ];
  for (const [question, expectedSku, language] of checks) {
    const detail = await retriever.findDetailed(question);
    assert.equal(detail.intent.language, language, question);
    assert.ok(detail.products.some((product) => product.sku === expectedSku), question);
    assert.equal(detail.intent.counts.finalMatches, detail.products.length, question);
  }
  const guFanIntent = deriveCatalogueIntent(checks[0][0]);
  assert.equal(guFanIntent.dimension, 1200);
  assert.equal(guFanIntent.type, 'fan');
  const guSwitchIntent = deriveCatalogueIntent(checks[1][0]);
  assert.equal(guSwitchIntent.quantity, 100);
  const lastBrandQuery = calls.filter((call) => call.sql.includes('FROM products')).find((call) => call.params.includes(1));
  assert.match(lastBrandQuery.sql, /p\.brand_id IN \(\?\)/u);
  assert.ok(lastBrandQuery.params.some((value) => String(value).includes('%switch%')));
  const fanQuery = calls.filter((call) => call.sql.includes('FROM products')).find((call) => call.params.includes(10));
  assert.match(fanQuery.sql, /p\.category_id IN \(\?\)/u);
  assert.ok(fanQuery.params.some((value) => String(value).includes('%1200mm%')));
  const skuQuery = calls.filter((call) => call.sql.includes('FROM products')).find((call) => call.params.includes('20308WH'));
  assert.match(skuQuery.sql, /COALESCE\(NULLIF\(primary_image\.image_path, ''\), NULLIF\(p\.image, ''\)\)/u);
  const guSwitch = await retriever.findDetailed(`${checks[1][0]} Copy`);
  assert.deepEqual(guSwitch.products.map((product) => product.brand), ['GreatWhite']);
});
