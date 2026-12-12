import { Router } from 'express';
import crypto from 'node:crypto';
import { body, validationResult } from 'express-validator';
import { query, queryOne } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { createChatbotCatalogue } from '../services/chatbotCatalogue.js';

const router = Router();
const catalogue = createChatbotCatalogue({ query });
const hash = (value) => crypto.createHash('sha256').update(String(value || '')).digest('hex');
const token = () => crypto.randomBytes(32).toString('hex');
const limit = (value, fallback, max) => Math.max(1, Math.min(max, Number(value) || fallback));
const languageFor = (text, preferred) => preferred || (/[઀-૿]/.test(text) ? 'gu' : /[ऀ-ॿ]/.test(text) ? 'hi' : 'en');
const fallback = { en: 'I found matching catalogue results below. For electrical compatibility, please confirm ratings with a qualified electrician or our showroom.', hi: 'नीचे मिलते-जुलते उत्पाद हैं। विद्युत अनुकूलता के लिए योग्य इलेक्ट्रीशियन या हमारे शोरूम से रेटिंग की पुष्टि करें।', gu: 'નીચે મેળ ખાતા કેટલોગ ઉત્પાદનો છે. ઇલેક્ટ્રિકલ સુસંગતતા માટે લાયક ઇલેક્ટ્રિશિયન અથવા શોરૂમ સાથે રેટિંગની પુષ્ટિ કરો.' };
// Keep deterministic fallbacks concise; a customer receives safety guidance only
// when the question or verified product context actually calls for it.
fallback.en = 'Here are the matching catalogue products.';
fallback.hi = 'यहाँ मिलते-जुलते कैटलॉग उत्पाद हैं।';
fallback.gu = 'અહીં મેળ ખાતા કેટલોગ પ્રોડક્ટ્સ છે.';

async function settings(){ return (await queryOne('SELECT * FROM ai_chatbot_settings WHERE id=1')) || { enabled: 0, display_name: 'Jay Gurudev AI Assistant', default_language:'en', provider:'gemini', daily_limit:200, monthly_limit:3000, max_output_tokens:600 }; }
function authorized(req, session){ return session && crypto.timingSafeEqual(Buffer.from(session.access_token), Buffer.from(String(req.headers['x-chat-session-token'] || 'x'.repeat(64)))); }
function normaliseSearch(value){ return String(value||'').toLocaleLowerCase().replace(/great\s*white/g,'greatwhite').replace(/[\-_/.]+/g,' ').replace(/\s+/g,' ').trim(); }
function searchTerms(value){ const text=normaliseSearch(value).replace(/\b(switches|switch|स्विच|स्विचेस|સ્વિચો?|switcho?)\b/gu,' switch ').replace(/\b(wires?|wire|तार|वायर|વાયર|તાર)\b/gu,' wire ').replace(/\b(lights?|led|लाइट|लाइट्स|લાઇટ)\b/gu,' light ').replace(/\b(fans?|पंखा|पंखे|પંખો)\b/gu,' fan ').replace(/\b(mcbs?|एमसीबी|એમસીબી)\b/gu,' mcb '); return [...new Set(text.split(/[^\p{L}\p{N}]+/u).filter(part=>part.length>1))].slice(0,10); }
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
    .replace(/^\s*(?:hello|hi|namaste|नमस्ते|નમસ્તે)[!,.:\s-]*/i, '')
    .replace(/\bfor electrical compatibility, please confirm ratings with a qualified electrician or our showroom\.?/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function groundedCatalogueAnswer(language, products) {
  const labels = {
    hi: 'मिलते-जुलते कैटलॉग उत्पाद नीचे दिखाए गए हैं।',
    gu: 'મેળ ખાતા કેટલોગ પ્રોડક્ટ્સ નીચે બતાવ્યા છે.',
    en: 'Matching catalogue products are shown below.',
  };
  return products.length ? (labels[language] || labels.en) : '';
}

export async function productionGeminiAnswer({ message, history = [], products = [], language, settings: chatbotSettings, fetchImpl = fetch }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Gemini is not configured.');
  const model = chatbotSettings.model || process.env.AI_MODEL || 'gemini-3.5-flash-lite';
  const catalogueContext = products.map((product) => ({
    id: product.id,
    name: product.name,
    sku: product.sku,
    brand: product.brand,
    category: product.category,
    specifications: Array.isArray(product.specifications) ? product.specifications.slice(0, 8) : [],
    availability: ['in_stock', 'limited', 'out_of_stock'].includes(product.stock_status) ? product.stock_status : 'confirm_availability',
    price: Number(product.price) > 0 ? Number(product.price) : null,
    price_label: product.price_on_request || !Number(product.price) ? 'Price on request' : null,
  }));
  const quotationRequested = /\b(wholesale|dealer|quotation|quote|bulk)\b|कोटेशन|થોક|ક્વોટેશન/iu.test(message);
  const instruction = [
    'You are Jay GuruDev Electricals sales assistant.',
    'Reply directly in the customer language. Do not greet or repeat the welcome message.',
    'Use concise plain text without Markdown.',
    'Mention only products and facts in the supplied catalogue context.',
    'Never invent names, brands, SKU/model, ratings, stock, price, discount, warranty, or specifications.',
    'Treat unknown stock as "Confirm availability" and unknown price as "Price on request".',
    'Do not add safety disclaimers unless the customer asks for installation or electrical-safety advice.',
    'If no catalogue result is supplied, say no matching catalogue result was found and ask for brand, SKU, rating, or product type.',
    ...(quotationRequested ? ['For a wholesale/dealer quotation, preserve and acknowledge any stated quantity and product type. Ask only for the preferred brand, switch model/type where relevant, and delivery city if missing. Do not suggest transfer/changeover switches unless the customer explicitly asks for them. Do not submit an enquiry or WhatsApp message until the customer confirms.'] : []),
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
  if (products.length && /\b(no\s+(?:matching|catalogue)|could not find|not found)\b/i.test(answer)) {
    answer = groundedCatalogueAnswer(language, products);
  }
  return { answer, model, usage: payload.usageMetadata || {}, language };
}

// Preserve the existing call sites while replacing the former verbose provider prompt.
geminiAnswer = productionGeminiAnswer;

router.post('/message',[body('sessionId').isUUID(),body('message').trim().isLength({min:1,max:1200})],async(req,res,next)=>{try{const errors=validationResult(req);if(!errors.isEmpty())return res.status(400).json({success:false,message:'Message validation failed.'});const s=await settings();if(!s.enabled)return res.status(503).json({success:false,message:'Chatbot is currently disabled.'});const session=await queryOne('SELECT * FROM ai_chat_sessions WHERE id=?',[req.body.sessionId]);if(!authorized(req,session))return res.status(403).json({success:false,message:'Invalid chat session.'});const [today,month]=await Promise.all([queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE(created_at)=CURDATE()'),queryOne('SELECT COUNT(*) count FROM ai_chat_usage WHERE DATE_FORMAT(created_at,"%Y-%m")=DATE_FORMAT(CURDATE(),"%Y-%m")')]);if(Number(today.count)>=s.daily_limit||Number(month.count)>=s.monthly_limit)return res.status(429).json({success:false,message:'Assistant usage limit reached. Please contact the showroom.'});const text=req.body.message.trim(),language=languageFor(text,req.body.language||session.language),products=await productsFor(text),history=await query('SELECT role,content FROM ai_chat_messages WHERE session_id=? ORDER BY id DESC LIMIT 6',[session.id]);await query('INSERT INTO ai_chat_messages (session_id,role,content) VALUES (?,?,?)',[session.id,'user',text]);let answer,mode='gemini',model=null,usage={};try{const ai=await geminiAnswer({message:text,history:history.reverse(),products,language,settings:s});answer=ai.answer;model=ai.model;usage=ai.usage;}catch(error){answer=products.length?(fallback[language]||fallback.en):'I could not reach the AI assistant right now. Please share the brand, SKU, rating, or product type.';mode='deterministic_fallback';}await query('INSERT INTO ai_chat_messages (session_id,role,content,products_json) VALUES (?,?,?,?)',[session.id,'assistant',answer,JSON.stringify(products)]);await query('INSERT INTO ai_chat_usage (session_id,provider,model,request_type,input_tokens,output_tokens,status) VALUES (?,?,?,?,?,?,?)',[session.id,mode==='gemini'?'gemini':'fallback',model,'message',usage.promptTokenCount||null,usage.candidatesTokenCount||null,mode]);await query('UPDATE ai_chat_sessions SET language=? WHERE id=?',[language,session.id]);res.json({success:true,data:{answer,language,products,mode,model}})}catch(e){next(e)}});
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

    const products = await withProductSpecifications(await productsFor(text));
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
        ? 'अभी प्रोडक्ट की जानकारी लोड नहीं हो पा रही है। कृपया दोबारा कोशिश करें।'
        : language === 'gu'
          ? 'હાલમાં પ્રોડક્ટની માહિતી ઉપલબ્ધ નથી. કૃપા કરીને ફરી પ્રયાસ કરો.'
          : 'Product information is temporarily unavailable. Please try again in a moment.';
      return res.status(503).json({ success: false, message });
    }
    return next(error);
  }
});

export default router;
