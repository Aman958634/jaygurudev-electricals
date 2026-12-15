import { useEffect, useRef, useState } from 'react';
import { Bot, Minus, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api.js';
import { useEnquiry } from '../../context/EnquiryContext.jsx';
import { useSiteData } from '../../context/SiteDataContext.jsx';
import { getWhatsAppUrl } from '../../utils/whatsapp.js';
import ChatbotErrorBoundary from './ChatbotErrorBoundary.jsx';
import { professionalProductCardLabels, safeChatbotResponse } from './chatbotResponse.js';
import ChatbotProductImage from './ChatbotProductImage.jsx';

const welcome='Welcome to Jay Gurudev Electricals! I am your AI shopping assistant. How can I help you today?';
const quickActions=['Show me switches','Find LED lights','I need a dealer quotation'];
function ChatbotProductCard({ product, business, onAdd }) {
  const labels = professionalProductCardLabels(product);
  return <article className="chatbot-product">
    <ChatbotProductImage product={product} alt={product.name || 'Product'} />
    <div>
      <strong>{product.name || 'Product'}</strong>
      <small>{[product.brand, product.sku].filter(Boolean).join(' · ')}</small>
      <small>{labels.availability}</small>
      {labels.catalogueMrp && <small>{labels.catalogueMrp}</small>}
      <small>{labels.price}</small>
      <div>
        <Link to={`/products/${product.id}`}>View details</Link>
        <button type="button" onClick={() => onAdd(product)}>Add to enquiry</button>
        <a href={getWhatsAppUrl(`Hello, I am interested in ${product.name || 'this product'}.`, business)} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
    </div>
  </article>;
}
const friendlyError = (language) => language === 'gu'
  ? 'હાલમાં સહાયક ઉપલબ્ધ નથી. કૃપા કરીને ફરી પ્રયાસ કરો.'
  : language === 'hi'
    ? 'सहायक अभी उपलब्ध नहीं है। कृपया फिर प्रयास करें।'
    : 'The assistant is temporarily unavailable. Please retry.';
function Content(){const [config,setConfig]=useState(null),[open,setOpen]=useState(false),[min,setMin]=useState(false),[session,setSession]=useState(null),[messages,setMessages]=useState([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[language,setLanguage]=useState('en');const alive=useRef(true),end=useRef(null);const {addEnquiryItem}=useEnquiry(),{business}=useSiteData();
useEffect(()=>{alive.current=true;apiRequest('/chatbot/config').then(r=>{if(alive.current)setConfig(r?.data||{enabled:false})}).catch(()=>{if(alive.current)setConfig({enabled:false})});return()=>{alive.current=false}},[]);
useEffect(()=>{const container=end.current?.parentElement;if(container)container.scrollTop=container.scrollHeight;},[messages,busy]);
if(!config?.enabled)return null;
async function begin(){if(session)return session;const r=await apiRequest('/chatbot/session',{method:'POST',body:JSON.stringify({language})});if(!r?.data?.id||!r.data.accessToken)throw Error('Unable to start a secure chat session. Please try again.');if(alive.current){setSession(r.data);setMessages([{role:'assistant',content:welcome}])}return r.data}
async function send(value=text){const question=String(value||'').trim();if(!question||busy)return;setBusy(true);try{const active=session||await begin();const r=await apiRequest('/chatbot/message',{method:'POST',headers:{'X-Chat-Session-Token':active.accessToken},body:JSON.stringify({sessionId:active.id,message:question,language})});const reply=safeChatbotResponse(r);if(alive.current){setMessages(m=>[...m,{role:'user',content:question},{role:'assistant',content:reply.answer,products:reply.products}]);setText('')}}catch(error){if(alive.current)setMessages(m=>[...m,{role:'assistant',content:`${friendlyError(language)} Your question is still in the message box—please retry.`,error:true,retry:question}])}finally{if(alive.current)setBusy(false)}}
async function toggle(){setOpen(v=>!v);setMin(false);if(!session)try{await begin()}catch(error){if(alive.current)setMessages([{role:'assistant',content:error.message,error:true}])}}
return <div className={`chatbot ${open?'is-open':''} ${min?'is-minimized':''}`}><button className="chatbot-launcher" type="button" onClick={toggle} aria-label="Open Jay Gurudev AI Assistant">{open?<X/>:<Sparkles aria-hidden="true"/>}<span>AI Assistant</span></button>{open&&!min&&<section className="chatbot-panel" role="dialog" aria-label="Jay Gurudev AI Assistant"><header><div><Bot size={20}/><span><strong>{config.displayName}</strong><small>{config.providerConfigured?'AI assistant':'Catalogue assistant'}</small></span></div><div><button type="button" onClick={()=>{setSession(null);setMessages([]);setText('')}} aria-label="Start new conversation"><RotateCcw size={16}/></button><button type="button" onClick={()=>setMin(true)} aria-label="Minimize chat"><Minus size={18}/></button><button type="button" onClick={()=>setOpen(false)} aria-label="Close chat"><X size={18}/></button></div></header><div className="chatbot-tools"><select value={language} onChange={e=>setLanguage(e.target.value)} aria-label="Chat language"><option value="en">English</option><option value="hi">हिंदी</option><option value="gu">ગુજરાતી</option></select>{quickActions.map(action=><button key={action} type="button" disabled={busy} onClick={()=>send(action)}>{action}</button>)}</div><div className="chatbot-messages">{messages.map((m,i)=><div className={`chatbot-message ${m.role}${m.error?' error':''}`} key={i}><p>{String(m.content||'')}</p>{m.retry&&<button type="button" onClick={()=>send(m.retry)}>Retry</button>}{Array.isArray(m.products)&&m.products.map(p=><ChatbotProductCard key={p.id} product={p} business={business} onAdd={addEnquiryItem}/>)}</div>)}{busy&&<div className="chatbot-message assistant typing"><i/><i/><i/></div>}<span ref={end}/></div><form onSubmit={e=>{e.preventDefault();send()}}><input value={text} onChange={e=>setText(e.target.value)} maxLength="1200" placeholder="Ask about products, SKU or ratings…" aria-label="Chat message"/><button type="submit" disabled={busy||!text.trim()} aria-label="Send"><Send size={18}/></button></form><footer>Powered by ANOVA Technologies</footer></section>}</div>}
export default function ChatbotWidgetSafe(){return <ChatbotErrorBoundary><Content/></ChatbotErrorBoundary>}
