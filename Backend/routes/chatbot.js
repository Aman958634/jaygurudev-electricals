import { Router } from 'express';
import crypto from 'node:crypto';
import { body, validationResult } from 'express-validator';
import { query, queryOne } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createChatbotCatalogue, deriveCatalogueIntent } from '../services/chatbotCatalogue.js';

const router = Router();
const catalogue = createChatbotCatalogue({ query });
const hash = (value) => crypto.createHash('sha256').update(String(value || '')).digest('hex');
const token = () => crypto.randomBytes(32).toString('hex');
const limit = (value, fallback, max) => Math.max(1, Math.min(max, Number(value) || fallback));
const languageFor = (text, preferred) => {
  const value = String(text || '');
  if (/[\u0A80-\u0AFF]/u.test(value)) return 'gu';
  if (/[\u0900-\u097F]/u.test(value)) return 'hi';
  return preferred || 'en';
};const fallback = { en: 'I found matching catalogue results below. For electrical compatibility, please confirm ratings with a qualified electrician or our showroom.', hi: 'à¤¨à¥€à¤šà¥‡ à¤®à¤¿à¤²à¤¤à¥‡-à¤œà¥à¤²à¤¤à¥‡ à¤‰à¤¤à¥à¤ªà¤¾à¤¦ à¤¹à¥ˆà¤‚à¥¤ à¤µà¤¿à¤¦à¥à¤¯à¥à¤¤ à¤…à¤¨à¥à¤•à¥‚à¤²à¤¤à¤¾ à¤•à¥‡ à¤²à¤¿à¤ à¤¯à¥‹à¤—à¥à¤¯ à¤‡à¤²à¥‡à¤•à¥à¤Ÿà¥à¤°à¥€à¤¶à¤¿à¤¯à¤¨ à¤¯à¤¾ à¤¹à¤®à¤¾à¤°à¥‡ à¤¶à¥‹à¤°à¥‚à¤® à¤¸à¥‡ à¤°à¥‡à¤Ÿà¤¿à¤‚à¤— à¤•à¥€ à¤ªà¥à¤·à¥à¤Ÿà¤¿ à¤•à¤°à¥‡à¤‚à¥¤', gu: 'àª¨à«€àªšà«‡ àª®à«‡àª³ àª–àª¾àª¤àª¾ àª•à«‡àªŸàª²à«‹àª— àª‰àª¤à«àªªàª¾àª¦àª¨à«‹ àª›à«‡. àª‡àª²à«‡àª•à«àªŸà«àª°àª¿àª•àª² àª¸à«àª¸àª‚àª—àª¤àª¤àª¾ àª®àª¾àªŸà«‡ àª²àª¾àª¯àª• àª‡àª²à«‡àª•à«àªŸà«àª°àª¿àª¶àª¿àª¯àª¨ àª…àª¥àªµàª¾ àª¶à«‹àª°à«‚àª® àª¸àª¾àª¥à«‡ àª°à«‡àªŸàª¿àª‚àª—àª¨à«€ àªªà«àª·à«àªŸàª¿ àª•àª°à«‹.' };
// Keep deterministic fallbacks concise; a customer receives safety guidance only
// when the question or verified product context actually calls for it.
fallback.en = 'Here are the matching catalogue products.';
fallback.hi = 'à¤¯à¤¹à¤¾à¤ à¤®à¤¿à¤²à¤¤à¥‡-à¤œà¥à¤²à¤¤à¥‡ à¤•à¥ˆà¤Ÿà¤²à¥‰à¤— à¤‰à¤¤à¥à¤ªà¤¾à¤¦ à¤¹à¥ˆà¤‚à¥¤';
fallback.gu = 'àª…àª¹à«€àª‚ àª®à«‡àª³ àª–àª¾àª¤àª¾ àª•à«‡àªŸàª²à«‹àª— àªªà«àª°à«‹àª¡àª•à«àªŸà«àª¸ àª›à«‡.';
fallback.hi = '\u092E\u093F\u0932\u0924\u0947-\u091C\u0941\u0932\u0924\u0947 \u0915\u0948\u091F\u0932\u0949\u0917 \u0909\u0924\u094D\u092A\u093E\u0926 \u0928\u0940\u091A\u0947 \u0939\u0948\u0902\u0964';
fallback.gu = '\u0AAE\u0AC7\u0AB3 \u0A96\u0ABE\u0AA4\u0ABE \u0AAA\u0ACD\u0AB0\u0ACB\u0AA1\u0A95\u0ACD\u0A9F\u0ACD\u0AB8 \u0AA8\u0AC0\u0A9A\u0AC7 \u0A9B\u0AC7.';

async function settings(){ return (await queryOne('SELECT * FROM ai_chatbot_settings WHERE id=1')) || { enabled: 0, display_name: 'Jay Gurudev AI Assistant', default_language:'en', provider:'gemini', daily_limit:200, monthly_limit:3000, max_output_tokens:600 }; }
function authorized(req, session){ return session && crypto.timingSafeEqual(Buffer.from(session.access_token), Buffer.from(String(req.headers['x-chat-session-token'] || 'x'.repeat(64)))); }
function normaliseSearch(value){ return String(value||'').toLocaleLowerCase().replace(/great\s*white/g,'greatwhite').replace(/[\-_/.]+/g,' ').replace(/\s+/g,' ').trim(); }
function searchTerms(value){ const text=normaliseSearch(value).replace(/\b(switches|switch|à¤¸à¥à¤µà¤¿à¤š|à¤¸à¥à¤µà¤¿à¤šà¥‡à¤¸|àª¸à«àªµàª¿àªšà«‹?|switcho?)\b/gu,' switch ').replace(/\b(wires?|wire|à¤¤à¤¾à¤°|à¤µà¤¾à¤¯à¤°|àªµàª¾àª¯àª°|àª¤àª¾àª°)\b/gu,' wire ').replace(/\b(lights?|led|à¤²à¤¾à¤‡à¤Ÿ|à¤²à¤¾à¤‡à¤Ÿà¥à¤¸|àª²àª¾àª‡àªŸ)\b/gu,' light ').replace(/\b(fans?|à¤ªà¤‚à¤–à¤¾|à¤ªà¤‚à¤–à¥‡|àªªàª‚àª–à«‹)\b/gu,' fan ').replace(/\b(mcbs?|à¤à¤®à¤¸à¥€à¤¬à¥€|àªàª®àª¸à«€àª¬à«€)\b/gu,' mcb '); return [...new Set(text.split(/[^\p{L}\p{N}]+/u).filter(part=>part.length>1))].slice(0,10); }
async function legacyProductsFor(text){
  const raw=String(text||'').trim().slice(0,180); if(!raw) return [];
  const normalised=normaliseSearch(raw),terms=searchTerms(raw);
  // Sequential reads deliberately avoid opening simultaneous connections to the local XAMPP instance.
  const brands=await query('SELECT id,name FROM brands WHERE is_active=1 ORDER BY name LIMIT 500');
  const categories=await query('SELECT id,name FROM categories WHERE is_active=1 ORDER BY name LIMIT 500');
  const compact=normalised.replace(/\s/g,''); const brandIds=brands.filter(row=>{const name=normaliseSearch(row.name).replace(/\s/g,'');return name.length>2&&(compact.includes(name)||name.includes(compact));}).map(row=>row.id);
  const family={switch:['switch','socket'],wire:['wire','cable'],light:['light','led'],fan:['fan'],mcb:['mcb','safety','circuit']}; const familyWords=terms.flatMap(term=>family[term]||[]); const categoryIds=categories.filter(row=>{const name=normaliseSearch(row.name);return familyWords.some(word=>name.includes(word));}).map(row=>row.id);
  const ignored=new Set(['show','me','for','the','and','with','please','need','want','mujhe','mara','mare','ghar','liye','dikhao','joie','chhe','greatwhite','polycab',...Object.keys(family)]); const details=terms.filter(term=>!ignored.has(term)); const clauses=['p.is_active=1']; const params=[];
  if(brandIds.length){clauses.push(`p.brand_id IN (${brandIds.map(()=>'?').join(',')})`);params.push(...brandIds);} if(categoryIds.length){clauses.push(`p.category_id IN (${categoryIds.map(()=>'?').join(',')})`);params.push(...categoryIds);}
  const exactSku=raw.replace(/\s/g,'').toUpperCase(); const candidates=[raw,...details].filter((value,index,all)=>value&&all.indexOf(value)===index).slice(0,6); const matches=[];
  for(const candidate of candidates){const like=`%${candidate}%`;matches.push('(UPPER(p.sku)=? OR p.sku LIKE ? OR p.name LIKE ? OR p.description LIKE ? OR p.short_description LIKE ? OR EXISTS (SELECT 1 FROM product_specifications ps WHERE ps.product_id=p.id AND (ps.name LIKE ? OR ps.value LIKE ?)))');params.push(exactSku,like,like,like,like,like,like);}
  if(matches.length&&(!brandIds.length&&!categoryIds.length||details.length))clauses.push(`(${matches.join(' OR ')})`);
  return query(`SELECT p.id,p.name,p.sku,p.size,p.price,p.price_on_request,p.stock_status,p.image,c.name category,b.name brand FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN brands b ON b.id=p.brand_id WHERE ${clauses.join(' AND ')} ORDER BY (UPPER(p.sku)=?) DESC,p.name LIMIT 6`,[...params,exactSku]);
}
async function geminiAnswer({message,history,products,language,settings}){const key=process.env.GEMINI_API_KEY;if(!key)throw new Error('Gemini is not configured.');const model=settings.model||process.env.AI_MODEL||'gemini-2.5-flash';const context=products.map(p=>({name:p.name,sku:p.sku,brand:p.brand,category:p.category,size:p.size,price:p.price_on_request?'price on request':p.price,stock:p.stock_status}));const system='You are Jay GuruDev Electricals sales assistant. Respond in the customer language. Use only supplied catalogue facts; never invent pricing, stock, ratings, product details, discounts, or wiring advice. Ask for clarification where necessary. For electrical safety recommend qualified electrician confirmation.';const contents=[...history.map(x=>({role:x.role==='assistant'?'model':'user',parts:[{text:x.content}]})),{role:'user',parts:[{text:`${system}\nRelevant catalogue context: ${JSON.stringify(context)}\nCustomer: ${message}`}]}];const url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents,generationConfig:{maxOutputTokens:Math.min(600,Number(settings.max_output_tokens)||600),temperature:.3}}),signal:AbortSignal.timeout(Number(process.env.AI_REQUEST_TIMEOUT_MS)||30000)});const body=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(body?.error?.message||'Gemini request failed.'),{status:response.status});const answer=body?.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim();if(!answer)throw new Error('Gemini returned no usable text.');return {answer,model,usage:body.usageMetadata||{}};}
async function productsFor(text) {
  return catalogue.find(text);
}

export function sanitizeAssistantAnswer(value) {
  return String(value || '')
    .replace(/\r/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|`)/g, '')
    .replace(/^\s*(?:hello|hi|namaste|à¤¨à¤®à¤¸à¥à¤¤à¥‡|àª¨àª®àª¸à«àª¤à«‡)[!,.:\s-]*/i, '')
    .replace(/\bfor electrical compatibility, please confirm ratings with a qualified electrician or our showroom\.?/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function groundedCatalogueAnswer(language, products) {
  const labels = {
    hi: 'à¤®à¤¿à¤²à¤¤à¥‡-à¤œà¥à¤²à¤¤à¥‡ à¤•à¥ˆà¤Ÿà¤²à¥‰à¤— à¤‰à¤¤à¥à¤ªà¤¾à¤¦ à¤¨à¥€à¤šà¥‡ à¤¦à¤¿à¤–à¤¾à¤ à¤—à¤ à¤¹à¥ˆà¤‚à¥¤',
    gu: 'àª®à«‡àª³ àª–àª¾àª¤àª¾ àª•à«‡àªŸàª²à«‹àª— àªªà«àª°à«‹àª¡àª•à«àªŸà«àª¸ àª¨à«€àªšà«‡ àª¬àª¤àª¾àªµà«àª¯àª¾ àª›à«‡.',
    en: 'Matching catalogue products are shown below.',
  };
  labels.hi = '\u092E\u093F\u0932\u0924\u0947-\u091C\u0941\u0932\u0924\u0947 \u0915\u0948\u091F\u0932\u0949\u0917 \u0909\u0924\u094D\u092A\u093E\u0926 \u0928\u0940\u091A\u0947 \u0926\u093F\u0916\u093E\u090F \u0917\u090F \u0939\u0948\u0902\u0964';
  labels.gu = '\u0AAE\u0AC7\u0AB3 \u0A96\u0ABE\u0AA4\u0ABE \u0A95\u0AC7\u0A9F\u0AB2\u0ACB\u0A97 \u0AAA\u0ACD\u0AB0\u0ACB\u0AA1\u0A95\u0ACD\u0A9F\u0ACD\u0AB8 \u0AA8\u0AC0\u0A9A\u0AC7 \u0AAC\u0AA4\u0ABE\u0AB5\u0ACD\u0AAF\u0ABE \u0A9B\u0AC7.';
  return products.length ? (labels[language] || labels.en) : '';
}

function localizedNoMatchAnswer(language) {
  if (language === 'gu') return '\u0AAE\u0ABE\u0AAB \u0AAE\u0AC7\u0AB3\u0A96\u0ABE\u0AA4\u0ACB \u0A95\u0AC7\u0A9F\u0AB2\u0ACB\u0A97 \u0AAA\u0ACD\u0AB0\u0ACB\u0AA1\u0A95\u0ACD\u0A9F \u0AAE\u0AB3\u0ACD\u0AAF\u0ACB \u0AA8\u0AA5\u0AC0. \u0A95\u0AC3\u0AAA\u0ABE \u0A95\u0AB0\u0AC0\u0AA8\u0AC7 \u0AAC\u0ACD\u0AB0\u0ABE\u0AA8\u0ACD\u0AA1, SKU, \u0AB0\u0AC7\u0A9F\u0ABF\u0A82\u0A97 \u0A85\u0AA5\u0AB5\u0ABE \u0AAA\u0ACD\u0AB0\u0ACB\u0AA1\u0A95\u0ACD\u0A9F \u0AAA\u0ACD\u0AB0\u0A95\u0ABE\u0AB0 \u0A9C\u0AA3\u0ABE\u0AB5\u0ACB.';
  if (language === 'hi') return '\u092E\u093E\u092B \u0915\u0940\u091C\u093F\u090F, \u092E\u093F\u0932\u0924\u093E-\u091C\u0941\u0932\u0924\u093E \u0915\u0948\u091F\u0932\u0949\u0917 \u092A\u094D\u0930\u094B\u0921\u0915\u094D\u091F \u0928\u0939\u0940\u0902 \u092E\u093F\u0932\u093E. \u0915\u0943\u092A\u092F\u093E \u092C\u094D\u0930\u093E\u0902\u0921, SKU, \u0930\u0947\u091F\u093F\u0902\u0917 \u092F\u093E \u092A\u094D\u0930\u094B\u0921\u0915\u094D\u091F \u092A\u094D\u0930\u0915\u093E\u0930 \u092C\u0924\u093E\u090F\u0902.';
  return 'No matching catalogue product was found. Please share the brand, SKU, rating, or product type.';
}

function localizedQuotationAnswer(language, quantity, products = []) {
  const brands = [...new Set(products.map((product) => String(product.brand || '').trim()).filter(Boolean))];
  const knownBrand = brands.length === 1 ? brands[0] : null;
  const missingDetails = knownBrand ? 'switch model/type and delivery city' : 'preferred brand, switch model/type, and delivery city';
  if (language === 'gu') return `તમારી ${knownBrand ? `${knownBrand} ` : ''}${quantity || 'જણાવેલ જથ્થાની'} સ્વીચોની કોટેશન વિનંતી માટે કૃપા કરીને ${knownBrand ? 'સ્વીચ મોડેલ/પ્રકાર અને ડિલિવરી શહેર' : 'પસંદીદા બ્રાન્ડ, સ્વીચ મોડેલ/પ્રકાર અને ડિલિવરી શહેર'} જણાવો. તમારી પુષ્ટિ પછી જ enquiry અથવા WhatsApp આગળ વધારવામાં આવશે.`;
  if (language === 'hi') return `आपकी ${knownBrand ? `${knownBrand} ` : ''}${quantity || 'बताई गई मात्रा की'} स्विच की कोटेशन विनती के लिए कृपया ${knownBrand ? 'स्विच मॉडल/प्रकार और डिलीवरी शहर' : 'पसंदीदा ब्रांड, स्विच मॉडल/प्रकार और डिलीवरी शहर'} बताएं। आपकी पुष्टि के बाद ही enquiry या WhatsApp आगे बढ़ेगा।`;
  return `For your quotation request for ${knownBrand ? `${knownBrand} ` : ''}${quantity || 'the requested quantity'} switches, please share the ${missingDetails}. We will proceed with an enquiry or WhatsApp only after your confirmation.`;
}

function answerUsesExpectedLanguage(answer, language) {
  if (language === 'gu') return /[\u0A80-\u0AFF]/u.test(answer);
  if (language === 'hi') return /[\u0900-\u097F]/u.test(answer);
  return true;
}

function answerContradictsCandidates(answer, products) {
  if (!products.length) return false;
  const candidateSkus = new Set(products.map((product) => String(product.sku || '').replace(/[^a-z0-9]/gi, '').toUpperCase()).filter(Boolean));
  const mentionedSkus = String(answer || '').match(/\b[A-Za-z0-9]+(?:[-_/.][A-Za-z0-9]+)+\b/g) || [];
  return mentionedSkus.some((sku) => /\d/.test(sku) && !candidateSkus.has(sku.replace(/[^a-z0-9]/gi, '').toUpperCase()));
}

export function canonicalAvailability(value) {
  return ['in_stock', 'limited', 'out_of_stock'].includes(value) ? value : 'confirm_availability';
}

export function canonicalChatbotImage(value) {
  const image = String(value || '').trim();
  if (!image) return null;
  if (/^\/uploads\/[A-Za-z0-9._-]+(?:\?[A-Za-z0-9._~%=&-]+)?$/u.test(image)) return image;
  try {
    const url = new URL(image);
    return /^https?:$/u.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

// Brand records can use upload paths, absolute URLs, or static frontend
// assets. Product media remains constrained by canonicalChatbotImage.
export function canonicalChatbotBrandLogo(value) {
  const image = String(value || '').trim();
  if (!image) return null;
  if (/^\/[A-Za-z0-9][A-Za-z0-9._/-]*(?:\?[A-Za-z0-9._~%=&-]+)?$/u.test(image)) return image;
  try {
    const url = new URL(image);
    return /^https?:$/u.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function canonicalChatbotProduct(product = {}) {
  const availability = canonicalAvailability(product.stock_status || product.availability);
  return {
    ...product,
    stock_status: availability,
    availability,
    image: canonicalChatbotImage(product.image),
  };
}

export function canonicalChatbotProducts(products = []) {
  return Array.isArray(products) ? products.map(canonicalChatbotProduct) : [];
}

export function catalogueProductFacts(product = {}) {
  const canonical = canonicalChatbotProduct(product);
  const catalogueMrp = canonical.price_on_request || !Number(canonical.price) ? null : Number(canonical.price);
  return {
    id: canonical.id,
    name: canonical.name,
    sku: canonical.sku,
    brand: canonical.brand,
    category: canonical.category,
    specifications: Array.isArray(canonical.specifications) ? canonical.specifications.slice(0, 8) : [],
    availability: canonical.availability,
    // The schema has no separate selling-price field. Never present a stored
    // catalogue/MRP value as a confirmed selling price.
    catalogue_mrp: catalogueMrp,
    selling_price: null,
    selling_price_label: 'Price on request',
  };
}

function canonicalAvailabilityLabel(language, status) {
  const labels = {
    en: { in_stock: 'In stock', limited: 'Limited availability', out_of_stock: 'Out of stock', confirm_availability: 'Confirm availability' },
    hi: { in_stock: 'उपलब्ध', limited: 'सीमित उपलब्धता', out_of_stock: 'स्टॉक में नहीं', confirm_availability: 'उपलब्धता की पुष्टि करें' },
    gu: { in_stock: 'ઉપલબ્ધ', limited: 'મર્યાદિત ઉપલબ્ધતા', out_of_stock: 'સ્ટોકમાં નથી', confirm_availability: 'ઉપલબ્ધતાની પુષ્ટિ કરો' },
  };
  return (labels[language] || labels.en)[status];
}

function groundedProductAnswer(language, products) {
  const answer = groundedCatalogueAnswer(language, products);
  const availability = [...new Set(products.map((product) => canonicalAvailability(product.stock_status)))];
  return availability.length === 1 ? `${answer} ${canonicalAvailabilityLabel(language, availability[0])}.` : answer;
}

function answerContradictsAvailability(answer, products) {
  const text = String(answer || '').toLocaleLowerCase();
  const statuses = new Set(products.map((product) => canonicalAvailability(product.stock_status || product.availability)));
  return (statuses.has('out_of_stock') && /\b(?:in stock|available|confirm availability|check availability)\b/iu.test(text))
    || (statuses.size === 1 && statuses.has('in_stock') && /\bout of stock\b/iu.test(text));
}

function answerClaimsSellingPrice(answer) {
  return /(?:₹|\binr\b|\brs\.?\b)\s*\d/iu.test(String(answer || ''));
}

function answerAsksResolvedBrand(answer, products) {
  const resolvedBrands = new Set(products.map((product) => String(product.brand || '').trim()).filter(Boolean));
  if (!resolvedBrands.size) return false;
  return /\b(?:preferred\s+brand|which\s+brand|brand\s+preference)\b|\u0AAA\u0AB8\u0A82\u0AA6\u0AC0\u0AA6\u0ABE\s*\u0AAC\u0ACD\u0AB0\u0ABE\u0AA8\u0ACD\u0AA1|\u092A\u0938\u0902\u0926\u0940\u0926\u093E\s*\u092C\u094D\u0930\u093E\u0902\u0921/iu.test(String(answer || ''));
}

export async function productionGeminiAnswer({ message, history = [], products = [], language, settings: chatbotSettings, fetchImpl = fetch }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Gemini is not configured.');
  const model = chatbotSettings.model || process.env.AI_MODEL || 'gemini-3.5-flash-lite';
  const catalogueContext = products.map(catalogueProductFacts);
  const conversation = [...history.slice(-6).map((item) => item.content), message].join('\n');
  const requestedQuantity = [message, ...history.slice().reverse().map((item) => item.content)]
    .map((entry) => deriveCatalogueIntent(entry).quantity)
    .find(Boolean) || null;
  const quotationRequested = /\b(wholesale|dealer|quotation|quote|bulk)\b|\u0915\u094B\u091F\u0947\u0936\u0928|\u0AA5\u0ACB\u0A95|\u0A95\u0ACD\u0AB5\u0ACB\u0A9F\u0AC7\u0AB6\u0AA8/iu.test(conversation)
    || Number(requestedQuantity) >= 50;
  const instruction = [
    'You are Jay GuruDev Electricals sales assistant.',
    'Reply directly in the customer language. Do not greet or repeat the welcome message.',
    'Use concise plain text without Markdown.',
    'Mention only products and facts in the supplied catalogue context.',
    'Never invent names, brands, SKU/model, ratings, stock, price, discount, warranty, or specifications.',
    'Use the supplied canonical availability exactly: out_of_stock means "Out of stock"; missing status means "Confirm availability".',
    'Catalogue MRP is reference-only, never a confirmed selling price. The selling price is "Price on request" unless a separate verified selling price is supplied.',
    'When an exact SKU match or catalogue product already identifies a brand, do not ask for a preferred brand.',
    'Keep ordinary product and SKU replies short. Do not ask for delivery city unless this is a quotation, ordering, or delivery request.',
    'Do not add safety disclaimers unless the customer asks for installation or electrical-safety advice.',
    'If no catalogue result is supplied, say no matching catalogue result was found and ask for brand, SKU, rating, or product type.',
    ...(quotationRequested ? [`For a wholesale/dealer quotation, preserve all facts already supplied in this conversation, including quantity (${requestedQuantity || 'not stated'}), brand, product type, and model. Ask only for genuinely missing model/type, preferred type, and delivery city. Do not suggest transfer/changeover switches unless the customer explicitly asks for them. Do not submit an enquiry or WhatsApp message until the customer confirms.`] : []),
  ].join(' ');
  const contents = [
    ...history.slice(-6).map((item) => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: [{ text: item.content }] })),
    { role: 'user', parts: [{ text: `${instruction}\nCatalogue context: ${JSON.stringify(catalogueContext)}\nCustomer: ${message}` }] },
  ];
  const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents, generationConfig: { maxOutputTokens: Math.min(420, Number(chatbotSettings.max_output_tokens) || 420), temperature: 0.2 } }),
    signal: AbortSignal.timeout(Number(process.env.AI_REQUEST_TIMEOUT_MS) || 30_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(payload?.error?.message || 'Gemini request failed.'), { status: response.status });
  let answer = sanitizeAssistantAnswer(payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join(''));
  if (!answer) throw new Error('Gemini returned no usable text.');
  if (products.length && (/\b(no\s+(?:matching|catalogue)|could not find|not found)\b/i.test(answer) || answerContradictsCandidates(answer, products) || answerContradictsAvailability(answer, products) || answerClaimsSellingPrice(answer) || answerAsksResolvedBrand(answer, products))) {
    answer = quotationRequested ? localizedQuotationAnswer(language, requestedQuantity, products) : groundedProductAnswer(language, products);
  } else if (!answerUsesExpectedLanguage(answer, language)) {
    answer = quotationRequested ? localizedQuotationAnswer(language, requestedQuantity, products) : (products.length ? groundedProductAnswer(language, products) : localizedNoMatchAnswer(language));
  }
  return { answer, model, usage: payload.usageMetadata || {}, language };
}

// Preserve the existing call sites while replacing the former verbose provider prompt.
geminiAnswer = productionGeminiAnswer;

// Read-only brand discovery for broad catalogue searches. It deliberately
// shares the chatbot catalogue service and session authorisation, so neither
// the browser nor a separate chatbot product list can drift from public data.
router.post('/discovery', [body('sessionId').isUUID(), body('message').trim().isLength({ min: 1, max: 240 })], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, message: 'Search validation failed.' });
    const s = await settings();
    if (!s.enabled) return res.status(503).json({ success: false, message: 'Chatbot is currently disabled.' });
    const session = await queryOne('SELECT * FROM ai_chat_sessions WHERE id=?', [req.body.sessionId]);
    if (!authorized(req, session)) return res.status(403).json({ success: false, message: 'Invalid chat session.' });
    const page = Math.max(1, Number(req.body.page) || 1);
    const pageSize = Math.max(1, Math.min(6, Number(req.body.pageSize) || 6));
    const result = await catalogue.findDetailed(req.body.originalQuery || req.body.message.trim(), { page, pageSize, brandId: req.body.brandId });
    const discovery = result.discovery && {
      ...result.discovery,
      brands: result.discovery.brands.map((brand) => ({ ...brand, logo_url: canonicalChatbotBrandLogo(brand.logo_url) })),
    };
    return res.json({ success: true, data: {
      language: languageFor(req.body.message, req.body.language || session.language),
      products: canonicalChatbotProducts(result.products),
      discovery,
      pagination: result.pagination,
      query: req.body.message.trim(),
      selection: req.body.brandId ? {
        brandId: Number(req.body.brandId),
        originalQuery: String(req.body.originalQuery || req.body.message).trim(),
      } : null,
    } });
  } catch (error) { return next(error); }
});

router.post('/message',[body('sessionId').isUUID(),body('message').trim().isLength({min:1,max:1200})],async(req,res,next)=>{try{const errors=validationResult(req);if(!errors.isEmpty())return res.status(400).json({success:false,message:'Message validation failed.'});const s=await settings();if(!s.enabled)return res.status(503).json({success:false,message:'Chatbot is currently disabled.'});const session=await queryOne('SELECT * FROM ai_chat_sessions WHERE id=?',[req.body.sessionId]);if(!authorized(req,session))return res.status(403).json({success:false,message:'Invalid chat session.'});const [today,month]=await Promise.all([queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE(created_at)=CURDATE()'),queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE_FORMAT(created_at,"%Y-%m")=DATE_FORMAT(CURDATE(),"%Y-%m")')]);if(Number(today.count)>=s.daily_limit||Number(month.count)>=s.monthly_limit)return res.status(429).json({success:false,message:'Assistant usage limit reached. Please contact the showroom.'});const text=req.body.message.trim(),language=languageFor(text,req.body.language||session.language),products=canonicalChatbotProducts(await productsFor(text)),history=await query('SELECT role,content FROM ai_chat_messages WHERE session_id=? ORDER BY id DESC LIMIT 6',[session.id]);await query('INSERT INTO ai_chat_messages (session_id,role,content) VALUES (?,?,?)',[session.id,'user',text]);let answer,mode='gemini',model=null,usage={};try{const ai=await geminiAnswer({message:text,history:history.reverse(),products,language,settings:s});answer=ai.answer;model=ai.model;usage=ai.usage;}catch(error){answer=products.length?(fallback[language]||fallback.en):localizedNoMatchAnswer(language);mode='deterministic_fallback';}await query('INSERT INTO ai_chat_messages (session_id,role,content,products_json) VALUES (?,?,?,?)',[session.id,'assistant',answer,JSON.stringify(products)]);await query('INSERT INTO ai_chat_usage (session_id,provider,model,request_type,input_tokens,output_tokens,status) VALUES (?,?,?,?,?,?,?)',[session.id,mode==='gemini'?'gemini':'fallback',model,'message',usage.promptTokenCount||null,usage.candidatesTokenCount||null,mode]);await query('UPDATE ai_chat_sessions SET language=? WHERE id=?',[language,session.id]);res.json({success:true,data:{answer,language,products,mode,model}})}catch(e){next(e)}});
router.get('/config', async (_req,res,next)=>{try{const s=await settings();res.json({success:true,data:{enabled:Boolean(s.enabled),displayName:s.display_name,defaultLanguage:s.default_language,providerConfigured:Boolean(process.env.GEMINI_API_KEY||process.env.OPENAI_API_KEY)}})}catch(e){next(e)}});
router.post('/session', async (req,res,next)=>{try{const id=crypto.randomUUID(),access=token(),language=languageFor('',req.body?.language),ip=hash(req.ip);await query('INSERT INTO ai_chat_sessions (id,access_token,language,ip_hash) VALUES (?,?,?,?)',[id,access,language,ip]);res.status(201).json({success:true,data:{id,accessToken:access,language}})}catch(e){next(e)}});
router.post('/message',[body('sessionId').isUUID(),body('message').trim().isLength({min:1,max:1200})],async(req,res,next)=>{try{const errors=validationResult(req);if(!errors.isEmpty())return res.status(400).json({success:false,message:'Message validation failed.'});const s=await settings();if(!s.enabled)return res.status(503).json({success:false,message:'Chatbot is currently disabled.'});const session=await queryOne('SELECT * FROM ai_chat_sessions WHERE id=?',[req.body.sessionId]);if(!authorized(req,session))return res.status(403).json({success:false,message:'Invalid chat session.'});const today=await queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE(created_at)=CURDATE()');if(Number(today.count)>=s.daily_limit)return res.status(429).json({success:false,message:'Daily assistant limit reached. Please contact us on WhatsApp.'});const text=req.body.message.trim(),language=languageFor(text,req.body.language||session.language),products=await productsFor(text);await query('INSERT INTO ai_chat_messages (session_id,role,content) VALUES (?,?,?)',[session.id,'user',text]);let answer=products.length?fallback[language]||fallback.en:'I could not find an exact catalogue match. Please share the brand, SKU, rating, or product type.';const faq=await queryOne('SELECT answer FROM ai_chat_faqs WHERE is_active=1 AND question LIKE ? ORDER BY id DESC LIMIT 1',[`%${text.slice(0,80)}%`]);if(faq)answer=faq.answer;await query('INSERT INTO ai_chat_messages (session_id,role,content,products_json) VALUES (?,?,?,?)',[session.id,'assistant',answer,JSON.stringify(products)]);await query('INSERT INTO ai_chat_usage (session_id,provider,model,request_type,status) VALUES (?,?,?,?,?)',[session.id,'fallback',null,'message','fallback']);await query('UPDATE ai_chat_sessions SET language=? WHERE id=?',[language,session.id]);res.json({success:true,data:{answer,language,products,mode:'deterministic_fallback'}})}catch(e){next(e)}});
router.get('/admin/dashboard',requireAuth,async(_req,res,next)=>{try{const [sessions,today,messages,enquiries,usage,unanswered]=await Promise.all([queryOne('SELECT COUNT(*) count FROM ai_chat_sessions'),queryOne('SELECT COUNT(*) count FROM ai_chat_sessions WHERE DATE(created_at)=CURDATE()'),queryOne('SELECT COUNT(*) count FROM ai_chat_messages WHERE role="user"'),queryOne('SELECT COUNT(*) count FROM enquiries WHERE requirement LIKE "%[Chatbot]%"'),queryOne('SELECT COUNT(*) count FROM ai_chat_usage'),queryOne('SELECT COUNT(*) count FROM ai_chat_messages WHERE role="user" AND id NOT IN (SELECT id-1 FROM ai_chat_messages WHERE role="assistant")')]);res.json({success:true,data:{conversations:sessions.count,today:today.count,customerMessages:messages.count,enquiries:enquiries.count,requests:usage.count,unanswered:unanswered.count}})}catch(e){next(e)}});
router.get('/admin/settings',requireAuth,async(_req,res,next)=>{try{const s=await settings();res.json({success:true,data:{...s,providerConfigured:{gemini:Boolean(process.env.GEMINI_API_KEY),openai:Boolean(process.env.OPENAI_API_KEY)}}})}catch(e){next(e)}});
router.put('/admin/settings',requireAuth,async(req,res,next)=>{try{const allowed=['enabled','display_name','default_language','provider','model','daily_limit','monthly_limit','max_output_tokens','retention_days','fallback_message','business_instructions'];for(const key of allowed){if(req.body[key]!==undefined)await query(`UPDATE ai_chatbot_settings SET ${key}=? WHERE id=1`,[req.body[key]])}res.json({success:true,data:await settings()})}catch(e){next(e)}});
router.get('/admin/conversations',requireAuth,async(_req,res,next)=>{try{res.json({success:true,data:await query('SELECT id,language,created_at,updated_at FROM ai_chat_sessions ORDER BY updated_at DESC LIMIT 100')})}catch(e){next(e)}});
router.get('/admin/conversations/:id',requireAuth,async(req,res,next)=>{try{res.json({success:true,data:await query('SELECT role,content,products_json,created_at FROM ai_chat_messages WHERE session_id=? ORDER BY id',[req.params.id])})}catch(e){next(e)}});
router.delete('/admin/conversations/:id',requireAuth,async(req,res,next)=>{try{await query('DELETE FROM ai_chat_sessions WHERE id=?',[req.params.id]);res.json({success:true})}catch(e){next(e)}});
// Production-only validation path. It is protected by a database-backed,
// signed super-admin session and intentionally does not create a public chat
// session or store preview conversation text. It remains available while the
// public chatbot setting is disabled.
async function withProductSpecifications(products) {
  const productIds = [...new Set(products.map((product) => Number(product.id)).filter(Number.isInteger))].slice(0, 6);
  if (!productIds.length) return products;
  const placeholders = productIds.map(() => '?').join(',');
  const rows = await query(
    `SELECT product_id, name, value FROM product_specifications WHERE product_id IN (${placeholders}) ORDER BY product_id, id LIMIT 48`,
    productIds,
  );
  const specificationsByProduct = new Map();
  for (const row of rows) {
    const values = specificationsByProduct.get(row.product_id) || [];
    if (values.length < 8 && row.name && row.value) values.push({ name: row.name, value: row.value });
    specificationsByProduct.set(row.product_id, values);
  }
  return products.map((product) => ({ ...product, specifications: specificationsByProduct.get(product.id) || [] }));
}

router.post('/admin/preview/message', requireAuth, requireRole('super_admin'), [
  body('message').trim().isLength({ min: 1, max: 1200 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, message: 'Message validation failed.' });

    const text = req.body.message.trim();
    const language = languageFor(text, req.body.language);
    const s = await settings();
    const [today, month] = await Promise.all([
      queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE(created_at)=CURDATE()'),
      queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE_FORMAT(created_at,"%Y-%m")=DATE_FORMAT(CURDATE(),"%Y-%m")'),
    ]);
    if (Number(today.count) >= s.daily_limit || Number(month.count) >= s.monthly_limit) {
      return res.status(429).json({ success: false, message: 'Assistant usage limit reached. Please contact the showroom.' });
    }

    const products = canonicalChatbotProducts(await withProductSpecifications(await productsFor(text)));
    const ai = await geminiAnswer({ message: text, history: [], products, language, settings: s });
    await query(
      'INSERT INTO ai_chat_usage (session_id,provider,model,request_type,input_tokens,output_tokens,status) VALUES (?,?,?,?,?,?,?)',
      [null, 'gemini', ai.model, 'admin_preview', ai.usage.promptTokenCount || null, ai.usage.candidatesTokenCount || null, 'gemini'],
    );
    return res.json({ success: true, data: {
      answer: ai.answer,
      language,
      products,
      mode: 'gemini',
      model: ai.model,
      privatePreview: true,
    } });
  } catch (error) {
    const language = languageFor(req.body?.message || '', req.body?.language);
    if (['ECONNRESET', 'ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST'].includes(error?.code)) {
      const message = language === 'hi'
        ? 'à¤…à¤­à¥€ à¤ªà¥à¤°à¥‹à¤¡à¤•à¥à¤Ÿ à¤•à¥€ à¤œà¤¾à¤¨à¤•à¤¾à¤°à¥€ à¤²à¥‹à¤¡ à¤¨à¤¹à¥€à¤‚ à¤¹à¥‹ à¤ªà¤¾ à¤°à¤¹à¥€ à¤¹à¥ˆà¥¤ à¤•à¥ƒà¤ªà¤¯à¤¾ à¤¦à¥‹à¤¬à¤¾à¤°à¤¾ à¤•à¥‹à¤¶à¤¿à¤¶ à¤•à¤°à¥‡à¤‚à¥¤'
        : language === 'gu'
          ? 'àª¹àª¾àª²àª®àª¾àª‚ àªªà«àª°à«‹àª¡àª•à«àªŸàª¨à«€ àª®àª¾àª¹àª¿àª¤à«€ àª‰àªªàª²àª¬à«àª§ àª¨àª¥à«€. àª•à«ƒàªªàª¾ àª•àª°à«€àª¨à«‡ àª«àª°à«€ àªªà«àª°àª¯àª¾àª¸ àª•àª°à«‹.'
          : 'Product information is temporarily unavailable. Please try again in a moment.';
      return res.status(503).json({ success: false, message });
    }
    return next(error);
  }
});

export default router;
