import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

await mkdir('D:/Projects/JayGuruDev/artifacts', { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const testUrl = process.env.CHATBOT_TEST_URL || 'http://127.0.0.1:5173';
const errors = [];
let messageCalls = 0;
page.on('pageerror', (error) => errors.push(error.message));
await page.route('**/api/chatbot/**', async (route) => {
  const url = route.request().url();
  if (url.endsWith('/config')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: { enabled: true, displayName: 'Jay GuruDev AI Assistant', providerConfigured: true } }) });
  if (url.endsWith('/session')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: { id: '11111111-1111-4111-8111-111111111111', accessToken: 'x'.repeat(64) } }) });
  if (url.endsWith('/message')) {
    messageCalls += 1;
    if (messageCalls >= 3) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Chat service temporarily unavailable.' }) });
    const data = messageCalls === 1
      ? { answer: 'Hello! How can I help?', products: [{ id: 154, name: '0A SPC Series', sku: '50432-RX-BK', brand: 'GreatWhite', category: 'Switches & Sockets' }] }
      : { answer: 'Malformed products were safely ignored.', products: { bad: true } };
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  }
  return route.continue();
});
await page.goto(testUrl, { waitUntil: 'domcontentloaded' });
await page.getByLabel('Open Jay Gurudev AI Assistant').click();
await page.getByLabel('Chat message').fill('Hello, aap meri kya help kar sakte ho?');
await page.getByLabel('Chat message').press('Enter');
await page.waitForTimeout(400);
const enter = { panel: await page.locator('.chatbot-panel').count(), root: await page.locator('#root').count(), url: page.url(), messageText: await page.locator('.chatbot-messages').innerText() };
await page.screenshot({ path: 'D:/Projects/JayGuruDev/artifacts/chatbot-mock-success.png' });
await page.getByLabel('Chat message').fill('Show me GreatWhite switches');
await page.getByLabel('Send').click();
await page.waitForTimeout(300);
const send = { panel: await page.locator('.chatbot-panel').count(), root: await page.locator('#root').count(), url: page.url(), scrollY: await page.evaluate(() => window.scrollY), input: await page.getByLabel('Chat message').inputValue() };
await page.getByLabel('Chat message').fill('Mane ghar mate LED light joie chhe.');
await page.getByLabel('Send').click();
await page.waitForTimeout(300);
const failed = { panel: await page.locator('.chatbot-panel').count(), root: await page.locator('#root').count(), retry: await page.getByText('Retry').count(), input: await page.getByLabel('Chat message').inputValue(), url: page.url() };
console.log(JSON.stringify({ enter, send, failed, messageCalls, errors }));
await browser.close();
