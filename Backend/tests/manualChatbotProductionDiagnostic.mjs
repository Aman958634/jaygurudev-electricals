// Manual post-deployment diagnostic. It uses the deployed Backend/.env and
// the catalogue service's SELECT-only query path. It prints no credentials,
// session data, or customer data; all inputs below are fixed test queries.
import pool, { query } from '../config/db.js';
import { createChatbotCatalogue } from '../services/chatbotCatalogue.js';

const catalogue = createChatbotCatalogue({ query });
const requests = [
  '\u0AAE\u0ABE\u0AB0\u0AC7 1200 mm \u0AA8\u0ACB \u0AAA\u0A82\u0A96\u0ACB \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.',
  '\u0AAE\u0ABE\u0AB0\u0AC7 \u0A97\u0ACD\u0AB0\u0AC7\u0A9F\u0AB5\u0ACD\u0AB9\u0ABE\u0A87\u0A9F\u0AA8\u0AC0 100 \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7. Copy',
  '\u0AAE\u0ABE\u0AB0\u0AC7 \u0A98\u0AB0 \u0AAE\u0ABE\u0A9F\u0AC7 \u0A8F\u0AB2\u0A87\u0AA1\u0AC0 \u0AB2\u0ABE\u0A87\u0A9F \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.',
  '\u092E\u0941\u091D\u0947 1200 mm \u0915\u093E \u092A\u0902\u0916\u093E \u091A\u093E\u0939\u093F\u090F\u0964',
  'Mujhe ghar ke liye 1200mm fan chahiye.',
  'Mare 1200 mm no pankho joie chhe.',
  'Show me V-Guard ceiling fans.',
  'Show me Polycab wires.',
  'Show me MCB products.',
  'Show me product SKU 20308-WH.',
  'Show me product SKU 20309-WH.',
  'I need a wholesale quotation for 100 switches.',
];

try {
  for (const request of requests) {
    const result = await catalogue.findDetailed(request);
    console.log(JSON.stringify({
      request,
      intent: result.intent,
      products: result.products.map(({ id, sku, name, brand, category, size, image, specifications }) => ({
        id, sku, name, brand, category, size, hasImage: Boolean(image),
        specifications: Array.isArray(specifications) ? specifications.slice(0, 8) : [],
      })),
    }, null, 2));
  }
} finally {
  await pool.end();
}
