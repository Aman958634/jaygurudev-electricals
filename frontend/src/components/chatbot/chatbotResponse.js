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

export function canonicalAvailability(value) {
  return ['in_stock', 'limited', 'out_of_stock'].includes(value) ? value : 'confirm_availability';
}

export function usableChatbotImagePath(value) {
  const image = String(value || '').trim();
  if (!image) return '';
  if (/^\/uploads\/[A-Za-z0-9._-]+(?:\?[A-Za-z0-9._~%=&-]+)?$/u.test(image)) return image;
  try {
    const url = new URL(image);
    return /^https?:$/u.test(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function usableChatbotBrandLogoPath(value) {
  const image = String(value || '').trim();
  if (!image) return '';
  if (/^\/[A-Za-z0-9][A-Za-z0-9._/-]*(?:\?[A-Za-z0-9._~%=&-]+)?$/u.test(image)) return image;
  try {
    const url = new URL(image);
    return /^https?:$/u.test(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function professionalProductCardLabels(product = {}) {
  const availability = ({
    in_stock: 'In stock',
    limited: 'Limited availability',
    out_of_stock: 'Out of stock',
    confirm_availability: 'Confirm availability',
  })[canonicalAvailability(product.stock_status || product.availability)];
  const catalogueMrp = product.price_on_request || !Number(product.price)
    ? null
    : `Catalogue MRP: INR ${Number(product.price).toLocaleString('en-IN')}`;
  return { availability, catalogueMrp, price: 'Price on request' };
}

export function safeChatbotResponse(payload) {
  const data = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object' ? payload.data : {};
  const discovery = data.discovery && typeof data.discovery === 'object'
    ? {
      originalQuery: String(data.discovery.originalQuery || '').trim(),
      normalizedQuery: String(data.discovery.normalizedQuery || '').trim(),
      totalProducts: Number(data.discovery.totalProducts || 0),
      totalBrands: Number(data.discovery.totalBrands || 0),
      brands: Array.isArray(data.discovery.brands) ? data.discovery.brands
        .filter((brand) => brand && Number(brand.id) && String(brand.name || '').trim())
        .map((brand) => ({
          id: Number(brand.id), name: String(brand.name).trim(), slug: String(brand.slug || '').trim(),
          logo_url: usableChatbotBrandLogoPath(brand.logo_url), product_count: Number(brand.product_count || 0),
          previews: Array.isArray(brand.previews) ? brand.previews.filter((product) => product && product.id).slice(0, 4).map((product) => ({
            ...product, image: usableChatbotImagePath(product.image), specifications: Array.isArray(product.specifications) ? product.specifications.slice(0, 4) : [],
          })) : [],
        })) : [],
    }
    : null;
  const selection = data.selection && Number(data.selection.brandId)
    ? { brandId: Number(data.selection.brandId), originalQuery: String(data.selection.originalQuery || data.query || '').trim() }
    : null;
  return {
    answer: typeof data.answer === 'string' && data.answer.trim() ? toSafeChatbotText(data.answer) : 'I could not prepare a response. Please try again.',
    products: discovery?.brands?.length
      ? discovery.brands.map((brand, index) => ({
        ...brand,
        _brandDiscovery: true,
        _query: `${discovery.originalQuery} ${brand.name}`,
        _originalQuery: discovery.originalQuery,
        _brandId: brand.id,
        _summary: index === 0 ? { type: discovery.normalizedQuery, brands: discovery.totalBrands, products: discovery.totalProducts } : null,
      }))
      : Array.isArray(data.products)
      ? data.products.filter((item) => item && typeof item === 'object' && item.id)
        .map((item, index) => ({
          ...item,
          availability: canonicalAvailability(item.stock_status || item.availability),
          stock_status: canonicalAvailability(item.stock_status || item.availability),
          image: usableChatbotImagePath(item.image),
          ...(index === 0 && data.pagination && data.query ? {
            _pagination: data.pagination,
            _query: String(data.query).trim(),
            _brandQuery: String(data.query).replace(String(item.brand || ''), '').trim(),
            _brandId: selection?.brandId || null,
            _originalQuery: selection?.originalQuery || String(data.query).trim(),
          } : {}),
        }))
      : [],
    discovery,
    pagination: data.pagination && typeof data.pagination === 'object' ? {
      page: Number(data.pagination.page || 1), pageSize: Number(data.pagination.pageSize || 6),
      total: Number(data.pagination.total || 0), hasMore: Boolean(data.pagination.hasMore),
    } : null,
  };
}
