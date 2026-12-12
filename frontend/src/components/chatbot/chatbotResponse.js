export function toSafeChatbotText(value) {
  return String(value || '')
    .replace(/\r/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|`)/g, '')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function productCardLabels(product = {}) {
  const availability = ({
    in_stock: 'In stock',
    limited: 'Limited availability',
    out_of_stock: 'Out of stock',
  })[product.stock_status] || 'Confirm availability';
  const price = product.price_on_request || !Number(product.price)
    ? 'Price on request'
    : `₹${Number(product.price).toLocaleString('en-IN')}`;
  return { availability, price };
}

export function safeChatbotResponse(payload) {
  const data = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object' ? payload.data : {};
  return {
    answer: typeof data.answer === 'string' && data.answer.trim() ? toSafeChatbotText(data.answer) : 'I could not prepare a response. Please try again.',
    products: Array.isArray(data.products) ? data.products.filter((item) => item && typeof item === 'object' && item.id) : [],
  };
}
