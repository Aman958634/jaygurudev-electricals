import { useEffect, useMemo, useState } from 'react';
import { resolveMediaUrl } from '../../services/api.js';
import { usableChatbotImagePath } from './chatbotResponse.js';

export default function ChatbotProductImage({ product, alt, className, fallback = null }) {
  const path = usableChatbotImagePath(product?.image);
  const source = useMemo(() => {
    if (!path) return '';
    try {
      return resolveMediaUrl(path);
    } catch {
      return '';
    }
  }, [path]);
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [source]);
  if (!source || failed) return fallback;
  return <img className={className} src={source} alt={alt || ''} loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}
