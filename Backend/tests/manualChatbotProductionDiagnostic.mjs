// Manual post-deployment diagnostic. It uses the deployed Backend/.env,
// executes only SELECT statements through the catalogue service, and prints
// product facts only (never credentials or configuration values).
import pool, { query } from '../config/db.js';
import { createChatbotCatalogue } from '../services/chatbotCatalogue.js';

const catalogue = createChatbotCatalogue({ query });
const requests = [
  '\u0AAE\u0ABE\u0AB0\u0AC7 1200 mm \u0AA8\u0ACB \u0AAA\u0A82\u0A96\u0ACB \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7.',
  '\u0AAE\u0ABE\u0AB0\u0AC7 \u0A97\u0ACD\u0AB0\u0AC7\u0A9F\u0AB5\u0ACD\u0AB9\u0ABE\u0A87\u0A9F\u0AA8\u0AC0 100 \u0AB8\u0ACD\u0AB5\u0AC0\u0A9A \u0A9C\u0ACB\u0A87\u0A8F \u0A9B\u0AC7. Copy',
];

try {
  for (const request of requests) {
    const products = await catalogue.find(request);
    console.log(JSON.stringify({
      request,
      count: products.length,
      products: products.map(({ id, sku, name, brand, category, size, image }) => ({
        id, sku, name, brand, category, size, hasImage: Boolean(image),
      })),
    }, null, 2));
  }
} finally {
  await pool.end();
}
