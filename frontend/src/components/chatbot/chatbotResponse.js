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

export function safeChatbotResponse(payload) {
  const data = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object' ? payload.data : {};
  return {
    answer: typeof data.answer === 'string' && data.answer.trim() ? toSafeChatbotText(data.answer) : 'I could not prepare a response. Please try again.',
    products: Array.isArray(data.products) ? data.products.filter((item) => item && typeof item === 'object' && item.id) : [],
  };
}
