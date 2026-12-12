export function safeChatbotResponse(payload) {
  const data = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object' ? payload.data : {};
  return {
    answer: typeof data.answer === 'string' && data.answer.trim() ? data.answer.trim() : 'I could not prepare a response. Please try again.',
    products: Array.isArray(data.products) ? data.products.filter((item) => item && typeof item === 'object' && item.id) : [],
  };
}
