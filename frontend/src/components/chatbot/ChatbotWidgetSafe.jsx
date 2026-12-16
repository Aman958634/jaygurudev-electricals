import { useEffect, useRef, useState } from 'react';
import { Bot, Minus, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api.js';
import BrandLogo from '../common/BrandLogo.jsx';
import { useEnquiry } from '../../context/EnquiryContext.jsx';
import { useSiteData } from '../../context/SiteDataContext.jsx';
import { getWhatsAppUrl } from '../../utils/whatsapp.js';
import ChatbotErrorBoundary from './ChatbotErrorBoundary.jsx';
import { professionalProductCardLabels, safeChatbotResponse } from './chatbotResponse.js';
import ChatbotProductImage from './ChatbotProductImage.jsx';

const welcome='Welcome to Jay Gurudev Electricals! I am your AI shopping assistant. How can I help you today?';
const quickActions=['Show me switches','Find LED lights','I need a dealer quotation'];
const broadCatalogueSearch = (value) => /\b(?:fan|fans|fun|switch|switches|siwtch|swich|wire|wires|cable|cables|mcb|mcbs|led|light|lights|socket|sockets|plug|geyser|heater|doorbell)\b|[\u0A80-\u0AFF]|[\u0900-\u097F]/iu.test(String(value || ''))
  && !/\b[A-Za-z0-9]+(?:[-_/.][A-Za-z0-9]+)+\b/u.test(String(value || ''));

function BrandDiscovery({ discovery, onSelect }) {
  if (!discovery?.brands?.length) return null;
  return <section className="chatbot-discovery" aria-label="Matching catalogue brands">
    <strong>{discovery.totalBrands} brands · {discovery.totalProducts} matching products</strong>
    <p>Select a brand to explore matching products.</p>
    <div className="chatbot-brand-grid">
      {discovery.brands.map((brand) => <button className="chatbot-brand-card" key={brand.id} type="button" onClick={() => onSelect(brand)}>
        {brand.logo_url ? <img src={brand.logo_url} alt={`${brand.name} logo`} onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span className="chatbot-brand-fallback" aria-hidden="true">{brand.name.slice(0, 1)}</span>}
        <span><b>{brand.name}</b><small>{brand.product_count} products</small></span><em>View products</em>
      </button>)}
    </div>
    <Link className="chatbot-view-all" to={`/products?search=${encodeURIComponent(discovery.originalQuery || discovery.normalizedQuery)}`}>View all matching products</Link>
  </section>;
}
function ChatbotProductCard({ product, business, onAdd }) {
  if (product._brandDiscovery) return <article className="chatbot-brand-card">
    {product._summary && <header className="chatbot-brand-summary"><strong>Available {String(product._summary.type || 'Product').replace(/\b\w/g, (letter) => letter.toUpperCase())} Brands</strong><small>{product._summary.brands} matching {product._summary.brands === 1 ? 'brand' : 'brands'} · {product._summary.products} matching {product._summary.products === 1 ? 'product' : 'products'}</small></header>}
    <BrandLogo className="chatbot-brand-logo" brand={{ name: product.name, logo_url: product.logo_url }} />
    <div><strong>{product.name}</strong><small>{product.product_count} matching {product.product_count === 1 ? 'product' : 'products'}</small><button type="button" onClick={() => window.dispatchEvent(new CustomEvent('jaygurudev-chatbot-brand', { detail: { brandId: product._brandId, originalQuery: product._originalQuery } }))}>View Products</button></div>
    {product.previews?.length > 0 && <div className="chatbot-brand-previews">{product.previews.map((preview) => <article key={preview.id}><ChatbotProductImage product={preview} alt={preview.name || 'Product'} /><strong>{preview.name}</strong><small>{preview.sku || preview.model || 'Catalogue product'}</small><Link to={`/products/${preview.id}`}>View Product</Link></article>)}</div>}
    <Link className="chatbot-brand-view-all" to={`/products?search=${encodeURIComponent(product._query)}&brand=${encodeURIComponent(product.slug || '')}`}>View All Brand Products</Link>
  </article>;
  const labels = professionalProductCardLabels(product);
  return <article className="chatbot-product">
    <ChatbotProductImage product={product} alt={product.name || 'Product'} />
    <div>
      <strong>{product.name || 'Product'}</strong>
      <small>{[product.brand, product.sku].filter(Boolean).join(' · ')}</small>
      <small>{labels.availability}</small>
      {labels.catalogueMrp && <small>{labels.catalogueMrp}</small>}
      <small>{labels.price}</small>
      {Array.isArray(product.specifications) && product.specifications.slice(0, 2).map((item) => item?.name && item?.value && <small key={`${item.name}-${item.value}`}>{item.name}: {item.value}</small>)}
      <div>
        <Link to={`/products/${product.id}`}>View details</Link>
        <button type="button" onClick={() => onAdd(product)}>Add to enquiry</button>
        <a href={getWhatsAppUrl(`Hello, I am interested in ${product.name || 'this product'}.`, business)} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
      {product._pagination && <div className="chatbot-result-controls">
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('jaygurudev-chatbot-brand', { detail: product._brandQuery || product._query }))}>Back to Brands</button>
        <Link to={`/products?search=${encodeURIComponent(product._query)}&brand=${encodeURIComponent(product.brand || '')}`}>View all matching products</Link>
        {product._pagination.hasMore && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('jaygurudev-chatbot-brand', { detail: { loadMore: true, query: product._query, originalQuery: product._originalQuery || product._query, brandId: product._brandId || null, page: product._pagination.page + 1 } }))}>Load more products</button>}
      </div>}
    </div>
  </article>;
}
const friendlyError = (language) => language === 'gu'
  ? 'હાલમાં સહાયક ઉપલબ્ધ નથી. કૃપા કરીને ફરી પ્રયાસ કરો.'
  : language === 'hi'
    ? 'सहायक अभी उपलब्ध नहीं है। कृपया फिर प्रयास करें।'
    : 'The assistant is temporarily unavailable. Please retry.';
function Content(){const [config,setConfig]=useState(null),[open,setOpen]=useState(false),[min,setMin]=useState(false),[session,setSession]=useState(null),[messages,setMessages]=useState([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[language,setLanguage]=useState('en');const alive=useRef(true),end=useRef(null),brandSelection=useRef(null);const {addEnquiryItem}=useEnquiry(),{business}=useSiteData();
useEffect(()=>{alive.current=true;apiRequest('/chatbot/config').then(r=>{if(alive.current)setConfig(r?.data||{enabled:false})}).catch(()=>{if(alive.current)setConfig({enabled:false})});return()=>{alive.current=false}},[]);
useEffect(()=>{const viewport=window.visualViewport;const sync=()=>document.documentElement.style.setProperty('--chatbot-visual-height',`${Math.round(viewport?.height||window.innerHeight)}px`);sync();viewport?.addEventListener('resize',sync);viewport?.addEventListener('scroll',sync);return()=>{viewport?.removeEventListener('resize',sync);viewport?.removeEventListener('scroll',sync);document.documentElement.style.removeProperty('--chatbot-visual-height')}},[]);
useEffect(()=>{const container=end.current?.parentElement;if(container)container.scrollTop=container.scrollHeight;},[messages,busy]);
useEffect(()=>{const select=async(event)=>{const detail=event.detail;if(detail?.brandId){if(busy||!session)return;setBusy(true);try{const response=await apiRequest('/chatbot/discovery',{method:'POST',headers:{'X-Chat-Session-Token':session.accessToken},body:JSON.stringify({sessionId:session.id,message:detail.originalQuery,originalQuery:detail.originalQuery,brandId:detail.brandId,page:1,pageSize:6,language})});const reply=safeChatbotResponse(response);if(alive.current)setMessages((current)=>[...current,{role:'assistant',content:'Matching brand products.',products:reply.products}]);}catch{if(alive.current)setMessages((current)=>[...current,{role:'assistant',content:friendlyError(language),error:true,retry:detail.originalQuery}]);}finally{if(alive.current)setBusy(false)}return;}if(detail?.loadMore){if(busy||!session)return;setBusy(true);try{const response=await apiRequest('/chatbot/discovery',{method:'POST',headers:{'X-Chat-Session-Token':session.accessToken},body:JSON.stringify({sessionId:session.id,message:detail.query,originalQuery:detail.originalQuery||detail.query,brandId:detail.brandId||undefined,language,page:detail.page,pageSize:6})});const reply=safeChatbotResponse(response);if(alive.current)setMessages((current)=>[...current,{role:'assistant',content:'More matching products.',products:reply.products}]);}catch{if(alive.current)setMessages((current)=>[...current,{role:'assistant',content:friendlyError(language),error:true,retry:detail.query}]);}finally{if(alive.current)setBusy(false)}return;}brandSelection.current?.(detail);};window.addEventListener('jaygurudev-chatbot-brand',select);return()=>window.removeEventListener('jaygurudev-chatbot-brand',select)},[busy,session,language]);
if(!config?.enabled)return null;
async function begin(){if(session)return session;const r=await apiRequest('/chatbot/session',{method:'POST',body:JSON.stringify({language})});if(!r?.data?.id||!r.data.accessToken)throw Error('Unable to start a secure chat session. Please try again.');if(alive.current){setSession(r.data);setMessages([{role:'assistant',content:welcome}])}return r.data}
async function send(value=text){const question=String(value||'').trim();if(!question||busy)return;setBusy(true);try{const active=session||await begin();if(broadCatalogueSearch(question)){const discovered=safeChatbotResponse(await apiRequest('/chatbot/discovery',{method:'POST',headers:{'X-Chat-Session-Token':active.accessToken},body:JSON.stringify({sessionId:active.id,message:question,language})}));if(discovered.discovery?.brands?.length){if(alive.current){setMessages(m=>[...m,{role:'user',content:question},{role:'assistant',content:'Here are the available catalogue brands. Select a brand to explore its products.',products:discovered.products,discovery:discovered.discovery}]);setText('')}return;}}const r=await apiRequest('/chatbot/message',{method:'POST',headers:{'X-Chat-Session-Token':active.accessToken},body:JSON.stringify({sessionId:active.id,message:question,language})});const reply=safeChatbotResponse(r);if(alive.current){setMessages(m=>[...m,{role:'user',content:question},{role:'assistant',content:reply.answer,products:reply.products}]);setText('')}}catch(error){if(alive.current)setMessages(m=>[...m,{role:'assistant',content:`${friendlyError(language)} Your question is still in the message box—please retry.`,error:true,retry:question}])}finally{if(alive.current)setBusy(false)}}
async function toggle(){setOpen(v=>!v);setMin(false);if(!session)try{await begin()}catch(error){if(alive.current)setMessages([{role:'assistant',content:error.message,error:true}])}}
brandSelection.current=send;
return <div className={`chatbot ${open?'is-open':''} ${min?'is-minimized':''}`}><button className="chatbot-launcher" type="button" onClick={toggle} aria-label="Open Jay Gurudev AI Assistant">{open?<X/>:<Sparkles aria-hidden="true"/>}<span>AI Assistant</span></button>{open&&!min&&<section className="chatbot-panel" role="dialog" aria-label="Jay Gurudev AI Assistant"><header><div><Bot size={20}/><span><strong>{config.displayName||'Jay Gurudev AI Assistant'}</strong><small>Your electrical shopping assistant</small></span></div><div><button type="button" title="Start new conversation" onClick={()=>{setSession(null);setMessages([]);setText('')}} aria-label="Start new conversation"><RotateCcw size={16}/></button><button type="button" title="Minimize chat" onClick={()=>setMin(true)} aria-label="Minimize chat"><Minus size={18}/></button><button type="button" title="Close chat" onClick={()=>setOpen(false)} aria-label="Close chat"><X size={18}/></button></div></header><div className="chatbot-tools"><select value={language} onChange={e=>setLanguage(e.target.value)} aria-label="Chat language"><option value="en">English</option><option value="hi">हिंदी</option><option value="gu">ગુજરાતી</option></select>{quickActions.map(action=><button key={action} type="button" disabled={busy} onClick={()=>send(action)}>{action}</button>)}</div><div className="chatbot-messages">{messages.map((m,i)=><div className={`chatbot-message ${m.role}${m.error?' error':''}`} key={i}><p>{String(m.content||'')}</p>{m.retry&&<button type="button" onClick={()=>send(m.retry)}>Retry</button>}{Array.isArray(m.products)&&m.products.map(p=><ChatbotProductCard key={p.id} product={p} business={business} onAdd={addEnquiryItem}/>)}</div>)}{busy&&<div className="chatbot-message assistant typing"><i/><i/><i/></div>}<span ref={end}/></div><form onSubmit={e=>{e.preventDefault();send()}}><input value={text} onChange={e=>setText(e.target.value)} maxLength="1200" placeholder="Ask about products, SKU or ratings…" aria-label="Chat message"/><button type="submit" disabled={busy||!text.trim()} aria-label="Send"><Send size={18}/></button></form><footer>Powered by ANOVA Technologies</footer></section>}</div>}
export default function ChatbotWidgetSafe(){return <ChatbotErrorBoundary><Content/></ChatbotErrorBoundary>}
