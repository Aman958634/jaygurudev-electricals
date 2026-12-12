import { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, Bot, LoaderCircle, MessageSquareText, Package, RotateCcw, Save, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { adminRequest } from './adminApi.js';
import { resolveMediaUrl } from '../services/api.js';
import { toSafeChatbotText } from '../components/chatbot/chatbotResponse.js';

const quickQuestions = [
  'Show me GreatWhite switches.',
  'Show me Polycab wires.',
  'Show me LED lights.',
  'Show me ceiling fans.',
  'Show me MCB products.',
  'મારે ઘર માટે LED લાઇટ જોઈએ છે.',
];

const providerLabels = {
  gemini: 'Gemini response',
  catalogue_fallback: 'Catalogue fallback',
  deterministic_fallback: 'Catalogue fallback',
};

function previewErrorMessage(error) {
  if (error?.status === 403) return 'Private testing is available only to super administrators.';
  if (error?.status === 429) return 'The configured chatbot usage limit has been reached. Please try again later.';
  return error?.message || 'The private AI preview is temporarily unavailable. Please retry.';
}

function availabilityLabel(status) {
  return ({ in_stock: 'In stock', limited: 'Limited availability', out_of_stock: 'Out of stock' })[status] || 'Confirm availability';
}

function ProductPreviewCard({ product }) {
  const facts = [
    product.category && `Category: ${product.category}`,
    product.size && `Specification: ${product.size}`,
    `Availability: ${availabilityLabel(product.stock_status)}`,
    product.price_on_request ? 'Price on request' : product.price ? `Price: ₹${product.price}` : null,
    !product.price && !product.price_on_request ? 'Price on request' : null,
    ...(Array.isArray(product.specifications) ? product.specifications.map((item) => item?.name && item?.value ? `${item.name}: ${item.value}` : null) : []),
  ].filter(Boolean);

  return <article className="admin-chatbot-product-card">
    {product.image
      ? <img src={resolveMediaUrl(product.image)} alt={product.name || 'Product'} />
      : <div className="admin-chatbot-product-placeholder"><Package size={20} /></div>}
    <div>
      <strong>{product.name || 'Catalogue product'}</strong>
      <span>{product.brand || 'Brand unavailable'} · {product.sku || 'SKU unavailable'}</span>
      {facts.length > 0 && <small>{facts.join(' · ')}</small>}
      {product.id && <a href={`/products/${product.id}`} target="_blank" rel="noreferrer">View product</a>}
    </div>
  </article>;
}

export default function AdminChatbot({ token }) {
  const [settings, setSettings] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');

  const statCards = useMemo(() => [
    { label: 'Conversations', value: metrics?.conversations, icon: MessageSquareText },
    { label: 'Today', value: metrics?.today, icon: Activity },
    { label: 'AI requests', value: metrics?.requests, icon: Sparkles },
    { label: 'Needs review', value: metrics?.unanswered, icon: AlertTriangle },
  ], [metrics]);

  const load = async () => {
    try {
      setError('');
      const [settingsResponse, dashboardResponse] = await Promise.all([
        adminRequest(token, '/chatbot/admin/settings'),
        adminRequest(token, '/chatbot/admin/dashboard'),
      ]);
      setSettings(settingsResponse.data);
      setMetrics(dashboardResponse.data);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load chatbot settings.');
    }
  };

  useEffect(() => { load(); }, [token]);

  const save = async (event) => {
    event.preventDefault();
    try {
      setSaving(true);
      setError('');
      await adminRequest(token, '/chatbot/admin/settings', { method: 'PUT', body: JSON.stringify(settings) });
      setNotice('Chatbot settings saved. Public availability changes only when you save this setting.');
    } catch (requestError) {
      setError(requestError.message || 'Unable to save chatbot settings.');
    } finally {
      setSaving(false);
    }
  };

  const askPreview = async (value = question) => {
    const prompt = String(value || '').trim();
    if (!prompt || previewBusy) return;
    setPreviewBusy(true);
    setPreviewError('');
    setLastQuestion(prompt);
    try {
      const response = await adminRequest(token, '/chatbot/admin/preview/message', {
        method: 'POST',
        body: JSON.stringify({ message: prompt, language: /[\u0A80-\u0AFF]/u.test(prompt) ? 'gu' : 'en' }),
      });
      const data = response?.data || {};
      setMessages((current) => [...current,
        { role: 'admin', content: prompt },
        { role: 'assistant', content: toSafeChatbotText(data.answer || 'No response was returned.'), products: Array.isArray(data.products) ? data.products : [], mode: data.mode, model: data.model },
      ]);
      setQuestion('');
    } catch (requestError) {
      setPreviewError(previewErrorMessage(requestError));
    } finally {
      setPreviewBusy(false);
    }
  };

  if (!settings) return <section className="admin-page">Loading AI Chatbot…</section>;

  return <section className="admin-page admin-chatbot-page">
    <div className="admin-page-heading">
      <div>
        <span className="admin-eyebrow">CUSTOMER SUPPORT</span>
        <h1><Bot size={23} /> AI Chatbot</h1>
        <p>Manage public availability, provider limits and an authenticated private preview without exposing customer data.</p>
      </div>
      <div className={`admin-chatbot-public-state ${settings.enabled ? 'is-enabled' : 'is-disabled'}`}>
        <ShieldCheck size={16} /> Public chatbot: {settings.enabled ? 'Enabled' : 'Disabled'}
      </div>
    </div>

    {error && <div className="admin-alert admin-alert--error">{error}</div>}
    {notice && <div className="admin-alert admin-alert--success">{notice}</div>}

    <div className="admin-chatbot-stats">
      {statCards.map(({ label, value, icon: Icon }) => <article className="admin-chatbot-stat" key={label}>
        <span><Icon size={17} /></span><div><small>{label}</small><strong>{Number(value || 0).toLocaleString()}</strong></div>
      </article>)}
    </div>

    <div className="admin-chatbot-layout">
      <form className="admin-card admin-chatbot-settings" onSubmit={save}>
        <div className="admin-card-heading"><div><h2>Chatbot settings</h2><p>Keys stay server-side. Private testing remains available while the public assistant is disabled.</p></div></div>
        <div className="admin-chatbot-toggle-row">
          <div><strong>Public chatbot</strong><span>Enable only after production sign-off.</span></div>
          <button className={`admin-chatbot-toggle ${settings.enabled ? 'is-on' : ''}`} type="button" role="switch" aria-checked={Boolean(settings.enabled)} onClick={() => setSettings({ ...settings, enabled: settings.enabled ? 0 : 1 })}>
            <span aria-hidden="true" /><b>{settings.enabled ? 'Enabled' : 'Disabled'}</b>
          </button>
        </div>
        <div className="admin-chatbot-fields">
          <label className="admin-field"><span>Display name</span><input value={settings.display_name || ''} onChange={(event) => setSettings({ ...settings, display_name: event.target.value })} /></label>
          <label className="admin-field"><span>Provider</span><select value={settings.provider || 'gemini'} onChange={(event) => setSettings({ ...settings, provider: event.target.value })}><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option></select><small>Gemini configured: {settings.providerConfigured?.gemini ? 'yes' : 'no'}. Keys are never shown here.</small></label>
          <label className="admin-field"><span>Model</span><input value={settings.model || ''} placeholder="Configured by environment" onChange={(event) => setSettings({ ...settings, model: event.target.value })} /></label>
          <label className="admin-field"><span>Daily request limit</span><input type="number" min="1" value={settings.daily_limit || ''} onChange={(event) => setSettings({ ...settings, daily_limit: Number(event.target.value) })} /></label>
          <label className="admin-field"><span>Monthly request limit</span><input type="number" min="1" value={settings.monthly_limit || ''} onChange={(event) => setSettings({ ...settings, monthly_limit: Number(event.target.value) })} /></label>
          <label className="admin-field"><span>Retention days</span><input type="number" min="1" value={settings.retention_days || ''} onChange={(event) => setSettings({ ...settings, retention_days: Number(event.target.value) })} /></label>
        </div>
        <div className="admin-form-actions"><button className="admin-button admin-button--primary" disabled={saving}>{saving ? <LoaderCircle className="admin-spinner" size={16} /> : <Save size={16} />}{saving ? 'Saving…' : 'Save chatbot settings'}</button></div>
      </form>

      <section className="admin-card admin-chatbot-preview" aria-labelledby="private-preview-title">
        <div className="admin-card-heading"><div><span className="admin-eyebrow">SUPER ADMIN ONLY</span><h2 id="private-preview-title">Private AI Chatbot Testing</h2><p>Uses the protected preview route and live catalogue context without enabling the public assistant.</p></div><ShieldCheck size={21} /></div>
        <div className="admin-chatbot-quick-questions" aria-label="Quick test questions">{quickQuestions.map((item) => <button key={item} type="button" disabled={previewBusy} onClick={() => askPreview(item)}>{item}</button>)}</div>
        <div className="admin-chatbot-conversation" aria-live="polite">
          {messages.length === 0 && <div className="admin-chatbot-empty"><Bot size={19} /><span>Choose a quick question or enter a private test prompt.</span></div>}
          {messages.map((message, index) => <article className={`admin-chatbot-message is-${message.role}`} key={`${message.role}-${index}`}>
            <small>{message.role === 'admin' ? 'Test question' : providerLabels[message.mode] || 'Assistant response'}{message.model ? ` · ${message.model}` : ''}</small>
            <p>{message.content}</p>
            {message.role === 'assistant' && message.products.map((product) => <ProductPreviewCard key={product.id || `${product.name}-${product.sku}`} product={product} />)}
          </article>)}
          {previewBusy && <div className="admin-chatbot-loading"><LoaderCircle className="admin-spinner" size={17} /> Contacting the protected AI preview…</div>}
        </div>
        {previewError && <div className="admin-chatbot-preview-error"><AlertTriangle size={17} /><span>{previewError}</span><button type="button" onClick={() => askPreview(lastQuestion)} disabled={previewBusy || !lastQuestion}>Retry</button></div>}
        <form className="admin-chatbot-preview-form" onSubmit={(event) => { event.preventDefault(); askPreview(); }}>
          <label className="sr-only" htmlFor="admin-chatbot-preview-question">Private test question</label>
          <input id="admin-chatbot-preview-question" value={question} maxLength="1200" onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a product, SKU, rating or quotation…" />
          <button className="admin-button admin-button--primary" type="submit" disabled={previewBusy || !question.trim()}>{previewBusy ? <LoaderCircle className="admin-spinner" size={16} /> : <Send size={16} />} Test privately</button>
        </form>
        <div className="admin-chatbot-preview-actions"><button type="button" className="admin-button admin-button--quiet" onClick={() => { setMessages([]); setQuestion(''); setPreviewError(''); setLastQuestion(''); }} disabled={messages.length === 0 && !question && !previewError}><RotateCcw size={15} /> Clear conversation</button><span>Public chatbot remains {settings.enabled ? 'enabled until saved otherwise' : 'disabled'}.</span></div>
      </section>
    </div>
  </section>;
}
