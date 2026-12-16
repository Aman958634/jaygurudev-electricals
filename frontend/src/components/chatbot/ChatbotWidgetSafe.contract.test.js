import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const widgetPath = new URL('./ChatbotWidgetSafe.jsx', import.meta.url);

test('safe widget preserves keyboard send, retry, conversation controls, enquiry and WhatsApp actions', async () => {
  const source = await readFile(widgetPath, 'utf8');
  assert.match(source, /onSubmit=\{e=>\{e\.preventDefault\(\);send\(\)\}\}/u);
  assert.match(source, /aria-label="Start new conversation"/u);
  assert.match(source, /aria-label="Minimize chat"/u);
  assert.match(source, /aria-label="Close chat"/u);
  assert.match(source, /onClick=\{\(\)=>send\(m\.retry\)\}/u);
  assert.match(source, /Add to enquiry/u);
  assert.match(source, /WhatsApp/u);
  assert.match(source, /ChatbotProductCard/u);
  assert.match(source, /Sparkles/u);
  assert.match(source, /professionalProductCardLabels/u);
  assert.doesNotMatch(source, /error\.message\|\|'The assistant is temporarily unavailable'/u);
});

test('safe widget retains the non-overlapping mobile full-screen panel and bounded message input', async () => {
  const source = await readFile(widgetPath, 'utf8');
  assert.match(source, /maxLength="1200"|aria-label="Chat message"/u);
  assert.match(source, /window\.visualViewport/u);
  assert.match(source, /--chatbot-visual-height/u);
  const css = await readFile(new URL('../../styles/global.css', import.meta.url), 'utf8');
  assert.match(css, /@media\(max-width:600px\)\{\.chatbot[\s\S]*?\.chatbot-panel\{position:fixed;right:0;bottom:0;width:100vw;height:100dvh/u);
  const responsive = await readFile(new URL('../../styles/responsive.css', import.meta.url), 'utf8');
  assert.match(responsive, /--floating-action-gap: 16px/u);
  assert.match(responsive, /bottom:calc\(63px \+ env\(safe-area-inset-bottom\)\)/u);
  assert.match(responsive, /height:calc\(100dvh - 63px - env\(safe-area-inset-bottom\)\)/u);
  assert.match(responsive, /--assistant-panel-bottom/u);
  assert.match(responsive, /\.public-site \.chatbot-panel \{\s*position:fixed/u);
  assert.match(responsive, /height:min\(600px, calc\(var\(--chatbot-visual-height\)/u);
  assert.match(responsive, /top:max\(8px, env\(safe-area-inset-top\)\)/u);
  assert.match(source, /Your electrical shopping assistant/u);
});

test('public and private chatbot cards share an image fallback instead of rendering broken images', async () => {
  const image = await readFile(new URL('./ChatbotProductImage.jsx', import.meta.url), 'utf8');
  const admin = await readFile(new URL('../../admin/AdminChatbot.jsx', import.meta.url), 'utf8');
  assert.match(image, /usableChatbotImagePath/u);
  assert.match(image, /onError=\{\(\) => setFailed\(true\)\}/u);
  assert.match(admin, /ChatbotProductImage/u);
  assert.match(admin, /professionalProductCardLabels/u);
});
