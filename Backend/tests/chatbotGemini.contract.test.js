import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalAvailability,
  canonicalChatbotImage,
  canonicalChatbotProduct,
  catalogueProductFacts,
  productionGeminiAnswer,
} from '../routes/chatbot.js';

test('mocked Gemini contract keeps verified price and availability separate and removes greetings/Markdown', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  let requestBody;
  try {
    const result = await productionGeminiAnswer({
      message: 'Show me ceiling fans',
      history: [{ role: 'assistant', content: 'Earlier result.' }],
      products: [{ id: 2544, name: 'V-Guard INSIGHT-G Choco Gold Wood 1200 mm', sku: 'VG-INSIGHT-G', brand: 'V-Guard', category: 'Fans', stock_status: null, price: null, specifications: [{ name: 'Sweep', value: '1200 mm' }] }],
      language: 'en',
      settings: { model: 'gemini-test', max_output_tokens: 200 },
      fetchImpl: async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Hello! **No matching catalogue result**. For electrical compatibility, please confirm ratings with a qualified electrician or our showroom.' }] } }],
          usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 6 },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      },
    });
    assert.equal(result.answer, 'Matching catalogue products are shown below. Confirm availability.');
    const prompt = requestBody.contents.at(-1).parts[0].text;
    assert.match(prompt, /Do not greet or repeat the welcome message/u);
    assert.match(prompt, /Confirm availability/u);
    assert.match(prompt, /Price on request/u);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('canonical stock and commercial facts stay grounded across the AI response contract', async () => {
  assert.equal(canonicalAvailability('out_of_stock'), 'out_of_stock');
  assert.equal(canonicalAvailability(null), 'confirm_availability');
  assert.deepEqual(catalogueProductFacts({ id: 7, name: 'Verified MCB', sku: 'MCB-16A', price: 899, stock_status: 'out_of_stock' }), {
    id: 7, name: 'Verified MCB', sku: 'MCB-16A', brand: undefined, category: undefined, specifications: [],
    availability: 'out_of_stock', catalogue_mrp: 899, selling_price: null, selling_price_label: 'Price on request',
  });
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  try {
    const result = await productionGeminiAnswer({
      message: 'Show me MCB products', language: 'en', settings: { model: 'gemini-test' },
      products: [{ id: 7, name: 'Verified MCB', sku: 'MCB-16A', stock_status: 'out_of_stock', price: 899 }],
      fetchImpl: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'It is in stock for INR 899.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    assert.equal(result.answer, 'Matching catalogue products are shown below. Out of stock.');
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('SKU cards use the database availability and a safe canonical image path', async () => {
  assert.equal(canonicalChatbotImage('/uploads/20308-replacement.webp'), '/uploads/20308-replacement.webp');
  assert.equal(canonicalChatbotImage('javascript:alert(1)'), null);
  assert.equal(canonicalChatbotImage('/uploads/not valid.jpg'), null);
  assert.deepEqual(
    canonicalChatbotProduct({ id: 347, sku: '20308-WH', brand: 'GreatWhite', stock_status: 'out_of_stock', availability: 'confirm_availability', image: '/uploads/20308-replacement.webp' }),
    { id: 347, sku: '20308-WH', brand: 'GreatWhite', stock_status: 'out_of_stock', availability: 'out_of_stock', image: '/uploads/20308-replacement.webp' },
  );

  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  try {
    let prompt = '';
    const result = await productionGeminiAnswer({
      message: 'Show me product SKU 20308-WH',
      language: 'en',
      settings: { model: 'gemini-test' },
      products: [{ id: 347, name: 'FIANA 30A Time Delay Switch', sku: '20308-WH', brand: 'GreatWhite', stock_status: 'out_of_stock', image: '/uploads/20308-replacement.webp' }],
      fetchImpl: async (_url, options) => {
        prompt = JSON.parse(options.body).contents.at(-1).parts[0].text;
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Confirm availability. Please share your preferred brand.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      },
    });
    assert.equal(result.answer, 'Matching catalogue products are shown below. Out of stock.');
    assert.match(prompt, /do not ask for a preferred brand/iu);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('ordinary SKU searches do not request delivery details and quotation follow-ups retain quantity', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  let prompt = '';
  try {
    await productionGeminiAnswer({
      message: 'Show me product SKU 20308-WH', language: 'en', settings: { model: 'gemini-test' },
      products: [{ id: 347, name: 'FIANA 30A Time Delay Switch', sku: '20308-WH', brand: 'GreatWhite', stock_status: 'in_stock' }],
      fetchImpl: async (_url, options) => { prompt = JSON.parse(options.body).contents.at(-1).parts[0].text; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'FIANA 30A Time Delay Switch is shown below.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); },
    });
    assert.doesNotMatch(prompt, /For a wholesale\/dealer quotation/iu);
    assert.match(prompt, /Do not ask for delivery city unless this is a quotation/u);
    await productionGeminiAnswer({
      message: 'Yes, please continue.', language: 'en', settings: { model: 'gemini-test' },
      history: [{ role: 'user', content: 'I need a wholesale quotation for 100 GreatWhite switches.' }],
      products: [{ id: 1, name: 'GreatWhite 6A Switch', sku: 'GW-SW-6A', brand: 'GreatWhite', stock_status: 'in_stock' }],
      fetchImpl: async (_url, options) => { prompt = JSON.parse(options.body).contents.at(-1).parts[0].text; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Please share the switch model and delivery city.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }); },
    });
    assert.match(prompt, /including quantity \(100\), brand, product type, and model/u);
    assert.match(prompt, /GreatWhite/u);
    assert.match(prompt, /Do not submit an enquiry or WhatsApp message/u);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('mocked Gemini quotation contract asks for missing delivery details without submitting anything', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  let requestBody;
  try {
    await productionGeminiAnswer({
      message: 'I need a wholesale quotation for 100 switches', products: [], language: 'en', settings: { model: 'gemini-test' },
      fetchImpl: async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Please share delivery city.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
      },
    });
    const prompt = requestBody.contents.at(-1).parts[0].text;
    assert.match(prompt, /including quantity \(100\), brand, product type, and model/u);
    assert.match(prompt, /Do not suggest transfer\/changeover switches/u);
    assert.match(prompt, /Customer: I need a wholesale quotation for 100 switches/u);
    assert.match(prompt, /Do not submit an enquiry or WhatsApp message/u);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('Gujarati bulk switch request preserves quantity and returns a localized grounded response', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  try {
    const result = await productionGeminiAnswer({
      message: '\u0AAE\u0ABE\u0AB0\u0AC7 \u0A97\u0ACD\u0AB0\u0AC7\u0A9F\u0AB5\u0ACD\u0AB9\u0ABE\u0A87\u0A9F\u0AA8\u0AC0 100 \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7. Copy',
      products: [{ id: 1, name: 'GreatWhite 6A Switch', sku: 'GW-SW-6A', brand: 'GreatWhite', category: 'Switches' }],
      language: 'gu', settings: { model: 'gemini-test' },
      fetchImpl: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Altech switch is available.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    assert.match(result.answer, /100/u);
    assert.match(result.answer, /[\u0A80-\u0AFF]/u);
    assert.match(result.answer, /GreatWhite/u);
    assert.doesNotMatch(result.answer, /\u0AAA\u0AB8\u0A82\u0AA6\u0AC0\u0AA6\u0ABE \u0AAC\u0ACD\u0AB0\u0ABE\u0AA8\u0ACD\u0AA1/u);
    assert.match(result.answer, /enquiry|WhatsApp/u);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});

test('a Gemini SKU outside the canonical candidate set is rejected even when its language is correct', async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  try {
    const result = await productionGeminiAnswer({
      message: '\u0AAE\u0ABE\u0AB0\u0AC7 \u0A97\u0ACD\u0AB0\u0AC7\u0A9F\u0AB5\u0ACD\u0AB9\u0ABE\u0A87\u0A9F\u0AA8\u0AC0 100 \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.',
      products: [{ id: 1, name: 'GreatWhite 6A Switch', sku: 'GW-SW-6A', brand: 'GreatWhite', category: 'Switches' }],
      language: 'gu', settings: { model: 'gemini-test' },
      fetchImpl: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '\u0A85\u0AB2\u0ACD\u0A9F\u0AC7\u0A95 ALT-9A \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A89\u0AAA\u0AB2\u0AAC\u0ACD\u0AA7 \u0A9B\u0AC7.' }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    assert.doesNotMatch(result.answer, /ALT-9A/u);
    assert.match(result.answer, /100/u);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
