import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const routePath = new URL('../routes/chatbot.js', import.meta.url);

test('private preview remains authenticated super-admin-only and public chat checks its enabled setting', async () => {
  const source = await readFile(routePath, 'utf8');
  assert.match(source, /router\.post\('\/admin\/preview\/message',\s*requireAuth,\s*requireRole\('super_admin'\)/u);
  assert.match(source, /if\(!s\.enabled\)return res\.status\(503\)/u);
});

test('chatbot route uses the shared catalogue service instead of the legacy product query result', async () => {
  const source = await readFile(routePath, 'utf8');
  assert.match(source, /createChatbotCatalogue\(\{ query \}\)/u);
  assert.match(source, /async function productsFor\(text\) \{\s*return catalogue\.find\(text\);\s*\}/u);
});
