import test from 'node:test';
import assert from 'node:assert/strict';
import { productionGeminiAnswer } from '../routes/chatbot.js';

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
    assert.equal(result.answer, 'Matching catalogue products are shown below.');
    const prompt = requestBody.contents.at(-1).parts[0].text;
    assert.match(prompt, /Do not greet or repeat the welcome message/u);
    assert.match(prompt, /Confirm availability/u);
    assert.match(prompt, /Price on request/u);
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
    assert.match(prompt, /preserve and acknowledge any stated quantity and product type/u);
    assert.match(prompt, /Do not suggest transfer\/changeover switches/u);
    assert.match(prompt, /Customer: I need a wholesale quotation for 100 switches/u);
    assert.match(prompt, /Do not submit an enquiry or WhatsApp message/u);
  } finally {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
  }
});
