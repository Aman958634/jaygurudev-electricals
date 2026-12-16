const MAX_RESULTS = 6;
const MAX_CANDIDATES = 72;
const MAX_SPECIFICATIONS = 8;

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'can', 'chhe', 'do', 'for', 'from', 'ghar', 'hai', 'have', 'hello', 'help', 'hey', 'hi', 'how', 'i', 'is', 'joie', 'ke', 'ki', 'ko', 'liye', 'maate', 'mare', 'mate', 'me', 'mujhe', 'my', 'need', 'please', 'show', 'the', 'to', 'want', 'with', 'aap', 'dikhao', 'what', 'you', 'your',
]);

const INTENT_DEFINITIONS = [
  { key: 'television', aliases: ['led tv', 'smart tv', 'television', 'tv'], include: ['television', 'smart tv', 'led tv', 'tv'], exclude: ['light', 'bulb', 'panel', 'downlight', 'tube'] },
  { key: 'lighting', aliases: ['lighting', 'light', 'led', 'bulb', 'panel light', 'downlight', 'tube light'], include: ['light', 'led', 'bulb', 'panel', 'downlight', 'tube'], exclude: ['television', 'smart tv', 'led tv', 'switch', 'socket', 'outlet', 'indicator'] },
  { key: 'switch', aliases: ['switch', 'switches', 'swich', 'swtich'], include: ['switch'], exclude: ['socket', 'outlet'] },
  { key: 'socket', aliases: ['socket', 'sockets', 'outlet', 'plug point'], include: ['socket', 'outlet'], exclude: [] },
  { key: 'mcb', aliases: ['mcb', 'mcbs', 'miniature circuit breaker', 'circuit breaker'], include: ['mcb', 'miniature circuit breaker', 'circuit breaker'], exclude: [] },
  { key: 'distribution_board', aliases: ['distribution board', 'db board', 'distribution box'], include: ['distribution board', 'db board', 'distribution box'], exclude: [] },
  { key: 'fan', aliases: ['ceiling fan', 'exhaust fan', 'pedestal fan', 'fan', 'fans', 'pankha', 'pankhe', 'pankho'], include: ['fan'], exclude: ['regulator', 'dimmer', 'controller', 'accessory', 'capacitor'] },
  { key: 'wire', aliases: ['wire', 'wires', 'cable', 'cables', 'fr wire'], include: ['wire', 'cable'], exclude: [] },
];

const GUJARATI_DIGITS = '૦૧૨૩૪૫૬૭૮૯';
const DEVANAGARI_DIGITS = '०१२३४५६७८९';

function replaceDigits(value) {
  return value
    .replace(/[૦-૯]/gu, (digit) => String(GUJARATI_DIGITS.indexOf(digit)))
    .replace(/[०-९]/gu, (digit) => String(DEVANAGARI_DIGITS.indexOf(digit)));
}

export function detectCatalogueLanguage(value) {
  const text = String(value || '');
  if (/[\u0A80-\u0AFF]/u.test(text)) return 'gu';
  if (/[\u0900-\u097F]/u.test(text)) return 'hi';
  return 'en';
}

// A lexical normalizer: it maps supported product words and inflections, not
// full questions, so new customer phrasing still follows the same pipeline.
export function normaliseCatalogueText(value) {
  return replaceDigits(String(value || '').normalize('NFC').toLocaleLowerCase())
    .replace(/\u0AAA\u0A82\u0A96(?:\u0ABE\u0AA8\u0AC0|\u0ABE\u0AA8\u0ACB|\u0ABE|\u0ACB)?/gu, ' fan ')
    .replace(/\u092A\u0902\u0916(?:\u093E|\u0947|\u094B\u0902)?/gu, ' fan ')
    .replace(/\b(?:pankha|pankhe|pankho)\b/gu, ' fan ')
    .replace(/\u0AB8\u0ACD\u0AB5(?:\u0AC0|\u0ABF)\u0A9A(?:\u0ACB|\u0ABE|\u0AC7)?/gu, ' switch ')
    .replace(/\u0938\u094D\u0935\u093F\u091A(?:\u094B\u0902|\u0947)?/gu, ' switch ')
    .replace(/\u0A8F\u0AB2\u0A87\u0AA1\u0AC0/gu, ' led ')
    .replace(/\u0AB2\u0ABE\u0A87\u0A9F(?:\u0ACB|\u0ACB\u0A82)?/gu, ' light ')
    .replace(/\u0A8F\u0AAE\u0AB8\u0AC0\u0AAC\u0AC0/gu, ' mcb ')
    .replace(/\u0AB5\u0ABE\u0AAF\u0AB0|\u0AA4\u0ABE\u0AB0/gu, ' wire ')
    .replace(/\u0932\u093E\u0907\u091F(?:\u0947\u0902)?/gu, ' light ')
    .replace(/\u090F\u092E\u0938\u0940\u092C\u0940/gu, ' mcb ')
    .replace(/\u0935\u093E\u092F\u0930|\u0924\u093E\u0930/gu, ' wire ')
    .replace(/\u0A97\u0ACD?\u0AB0\u0AC7\u0A9F\s*\u0AB5\u0ACD?\u0AB9\u0ABE\u0A87\u0A9F(?:\u0AA8\u0AC0)?/gu, ' greatwhite ')
    .replace(/great\s*white/gu, 'greatwhite')
    // Controlled catalogue aliases only. These correct common product-search
    // slips without turning the catalogue into a broad fuzzy match.
    .replace(/\bfun\b/gu, 'fan')
    .replace(/\b(?:siwtch|swtich)\b/gu, 'switch')
    .replace(/\bcopy\b/gu, ' ')
    .replace(/[\-_/.]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

function compact(value) {
  return normaliseCatalogueText(value).replace(/\s/gu, '');
}

function normaliseSku(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function extractSku(value) {
  const matches = String(value || '').match(/\b[A-Za-z0-9]+(?:[-_/.][A-Za-z0-9]+)+\b|\b\d{3,}\s+[A-Za-z]{1,3}\b|\b\d{3,}[A-Za-z]{1,3}\b/g) || [];
  return matches.map(normaliseSku).find((candidate) => /\d/.test(candidate) && candidate.length >= 4) || null;
}

function hasPhrase(haystack, phrase) {
  if (!phrase) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const suffix = phrase.endsWith('ch') ? '(?:es|s)?' : '(?:s)?';
  return new RegExp(`(?:^|\\s)${escaped}${suffix}(?:$|\\s)`, 'iu').test(haystack);
}

function containsAny(haystack, values) {
  return values.some((value) => hasPhrase(haystack, value));
}

function productText(product) {
  return normaliseCatalogueText([
    product.name, product.sku, product.model, product.category, product.brand, product.size,
    product.short_description, product.description,
    ...(Array.isArray(product.specifications) ? product.specifications.map((item) => `${item?.name || ''} ${item?.value || ''}`) : []),
  ].join(' '));
}

function extractRating(normalised) {
  const match = normalised.match(/\b(\d{1,4})\s*(a|amp(?:s)?|w|watt(?:s)?|v|volt(?:s)?)\b/iu);
  if (!match) return null;
  const unit = /^a|^amp/iu.test(match[2]) ? 'a' : /^w|^watt/iu.test(match[2]) ? 'w' : 'v';
  return { value: Number(match[1]), unit, text: `${Number(match[1])}${unit}` };
}

function extractDimension(normalised) {
  const match = normalised.match(/\b(\d{3,4})\s*(?:mm|m\s*m|\u090F\u092E\u090F\u092E|\u0AAE\u0ABF\u0AAE\u0AC0)\b/iu);
  return match ? Number(match[1]) : null;
}

function extractQuantity(normalised, { dimension, rating, sku }) {
  const numbers = normalised.match(/\b\d{1,6}\b/gu) || [];
  const skuNumbers = (String(sku || '').match(/\d{1,6}/g) || []).map(Number);
  return numbers.map(Number).find((number) => number >= 2 && number !== dimension && number !== rating?.value && !skuNumbers.includes(number)) || null;
}

function fanSubtype(raw, normalised, type) {
  if (type !== 'fan') return null;
  if (/\b(?:ceiling|pankha|pankhe|pankho)\b/iu.test(normalised)
    || /\u0AAA\u0A82\u0A96|\u092A\u0902\u0916/gu.test(raw)) return 'ceiling';
  if (/\bpedestal\b/iu.test(normalised)) return 'pedestal';
  if (/\bexhaust\b/iu.test(normalised)) return 'exhaust';
  return null;
}

export function deriveCatalogueIntent(value) {
  const raw = String(value || '').trim().slice(0, 240);
  const normalised = normaliseCatalogueText(raw);
  const dimension = extractDimension(normalised);
  const rating = extractRating(normalised);
  const extractedSku = extractSku(raw);
  const sku = extractedSku && extractedSku !== `${dimension || ''}MM` ? extractedSku : null;
  const matches = INTENT_DEFINITIONS.filter((definition) => containsAny(normalised, definition.aliases));
  const primary = matches.find((definition) => definition.key === 'television') || matches[0] || null;
  const terms = normalised.split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term) && !/^\d+$/u.test(term))
    .slice(0, 10);
  const exclude = [...(primary?.exclude || [])];
  if (primary?.key === 'switch' && !/\b(?:transfer|changeover|industrial)\b/iu.test(normalised)) exclude.push('transfer switch', 'changeover');
  // These are showroom-information requests, not catalogue discovery.  They
  // are handled by Gemini/FAQ context without opening an unnecessary product
  // query or returning unrelated cards.
  const showroomInformationRequest = /\b(?:opening\s+hours?|showroom\s+hours?|business\s+hours?|store\s+hours?|opening\s+time|closing\s+time)\b/iu.test(normalised);
  return {
    raw, language: detectCatalogueLanguage(raw), normalised, sku,
    modelTerms: terms.filter((term) => /[a-z]/iu.test(term) && !primary?.aliases.includes(term)),
    dimension, rating, quantity: extractQuantity(normalised, { dimension, rating, sku }),
    type: primary?.key || null, include: primary?.include || [], exclude, terms,
    fanSubtype: fanSubtype(raw, normalised, primary?.key || null),
    shouldSearch: !showroomInformationRequest && Boolean(sku || primary || terms.some((term) => term.length >= 3)),
  };
}

export function productMatchesCatalogueIntent(product, intent) {
  const text = productText(product);
  if (intent.sku) return normaliseSku(product.sku) === intent.sku;
  if (intent.type && !containsAny(text, intent.include)) return false;
  if (intent.dimension && !new RegExp(`\\b${intent.dimension}\\s*mm\\b`, 'iu').test(text)) return false;
  if (intent.rating && !new RegExp(`\\b${intent.rating.value}\\s*${intent.rating.unit}(?:mp(?:s)?|att(?:s)?|olt(?:s)?)?\\b`, 'iu').test(text)) return false;
  if (intent.type === 'fan' && intent.fanSubtype === 'ceiling' && containsAny(text, ['pedestal', 'table fan', 'exhaust fan', 'wall fan'])) return false;
  if (containsAny(text, intent.exclude)) return false;
  return intent.type ? true : intent.terms.some((term) => hasPhrase(text, term));
}

function categoryMatchesIntent(category, intent) {
  const text = normaliseCatalogueText(category);
  const categoryAliases = intent.type === 'lighting' ? ['lighting'] : intent.include;
  return Boolean(intent.type) && containsAny(text, [...intent.include, ...categoryAliases]) && !containsAny(text, intent.exclude);
}

export function rankCatalogueProducts(products, intent) {
  return [...products]
    .filter((product) => productMatchesCatalogueIntent(product, intent))
    .map((product) => {
      const text = productText(product);
      let score = 0;
      if (intent.sku && normaliseSku(product.sku) === intent.sku) score += 1000;
      if (intent.type && containsAny(text, intent.include)) score += 180;
      if (intent.dimension && new RegExp(`\\b${intent.dimension}\\s*mm\\b`, 'iu').test(text)) score += 120;
      if (intent.rating && new RegExp(`\\b${intent.rating.value}\\s*${intent.rating.unit}`, 'iu').test(text)) score += 100;
      score += intent.terms.filter((term) => hasPhrase(text, term)).length * 20;
      if (product.stock_status === 'in_stock') score += 6;
      if (product.stock_status === 'limited') score += 3;
      return { product, score };
    })
    .sort((left, right) => right.score - left.score || String(left.product.name || '').localeCompare(String(right.product.name || '')))
    .slice(0, MAX_RESULTS)
    .map(({ product }) => product);
}

function searchableFieldClause() {
  return '(LOWER(CONCAT_WS(" ", p.name, p.sku, p.size, p.short_description, p.description, c.name, b.name)) LIKE ? OR EXISTS (SELECT 1 FROM product_specifications ps_match WHERE ps_match.product_id = p.id AND LOWER(CONCAT_WS(" ", ps_match.name, ps_match.value)) LIKE ?))';
}

function addSearchableFilter(clauses, params, value) {
  clauses.push(searchableFieldClause());
  const like = `%${value.toLocaleLowerCase()}%`;
  params.push(like, like);
}

function addCollapsedSearchableFilter(clauses, params, value) {
  clauses.push('(LOWER(REPLACE(CONCAT_WS(" ", p.name, p.sku, p.size, p.short_description, p.description, c.name, b.name), " ", "")) LIKE ? OR EXISTS (SELECT 1 FROM product_specifications ps_match WHERE ps_match.product_id = p.id AND LOWER(REPLACE(CONCAT_WS(" ", ps_match.name, ps_match.value), " ", "")) LIKE ?))');
  const like = `%${value.toLocaleLowerCase().replace(/\s/gu, '')}%`;
  params.push(like, like);
}

function catalogueWhere(intent, brandIds, categoryIds) {
  const clauses = ['p.is_active = 1'];
  const params = [];
  if (brandIds.length) {
    clauses.push(`p.brand_id IN (${brandIds.map(() => '?').join(',')})`);
    params.push(...brandIds);
  }
  if (intent.type && categoryIds.length) {
    clauses.push(`p.category_id IN (${categoryIds.map(() => '?').join(',')})`);
    params.push(...categoryIds);
  }
  if (intent.sku) {
    clauses.push('UPPER(REPLACE(REPLACE(REPLACE(REPLACE(p.sku, "-", ""), " ", ""), "_", ""), ".", "")) = ?');
    params.push(intent.sku);
    return { clauses, params };
  }
  // Constraints are applied before LIMIT so unrelated records cannot crowd
  // out valid dimensions, ratings, brands, or product families.
  if (intent.dimension) addCollapsedSearchableFilter(clauses, params, `${intent.dimension}mm`);
  if (intent.rating) addCollapsedSearchableFilter(clauses, params, `${intent.rating.value}${intent.rating.unit}`);
  if (intent.include.length) {
    clauses.push(`(${intent.include.map(() => searchableFieldClause()).join(' OR ')})`);
    for (const term of intent.include) {
      const like = `%${term.toLocaleLowerCase()}%`;
      params.push(like, like);
    }
  } else if (intent.terms.length) {
    addSearchableFilter(clauses, params, intent.terms[0]);
  }
  for (const term of intent.exclude) {
    clauses.push(`NOT ${searchableFieldClause()}`);
    const like = `%${term.toLocaleLowerCase()}%`;
    params.push(like, like);
  }
  return { clauses, params };
}

function brandDiscoveryRequested(intent, brandIds) {
  return Boolean(intent.type && !intent.sku && !brandIds.length);
}

function publicIntent(intent, { brandIds, categoryIds, candidateCount, matchedCount }) {
  return {
    language: intent.language, normalised: intent.normalised, type: intent.type, fanSubtype: intent.fanSubtype, sku: intent.sku, modelTerms: intent.modelTerms,
    dimensionMm: intent.dimension, rating: intent.rating?.text || null, quantity: intent.quantity,
    filters: { brandIds, categoryIds, include: intent.include, exclude: intent.exclude },
    counts: { sqlCandidates: candidateCount, finalMatches: matchedCount },
  };
}

export function createChatbotCatalogue({ query }) {
  if (typeof query !== 'function') throw new TypeError('A query function is required.');
  let vocabulary = null;
  let vocabularyExpiresAt = 0;

  async function getVocabulary() {
    if (vocabulary && vocabularyExpiresAt > Date.now()) return vocabulary;
    const [brands, categories] = await Promise.all([
      query('SELECT id, name FROM brands WHERE is_active = 1 ORDER BY name LIMIT 500'),
      query('SELECT id, name FROM categories WHERE is_active = 1 ORDER BY name LIMIT 500'),
    ]);
    vocabulary = { brands, categories };
    vocabularyExpiresAt = Date.now() + 5 * 60_000;
    return vocabulary;
  }

  async function specificationsFor(products) {
    const ids = [...new Set(products.map((product) => Number(product.id)).filter(Number.isInteger))].slice(0, MAX_RESULTS);
    if (!ids.length) return products;
    const rows = await query(`SELECT product_id, name, value FROM product_specifications WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY product_id, id LIMIT ${MAX_RESULTS * MAX_SPECIFICATIONS}`, ids);
    const byProduct = new Map();
    for (const row of rows) {
      if (!row.name || !row.value) continue;
      const values = byProduct.get(row.product_id) || [];
      if (values.length < MAX_SPECIFICATIONS) values.push({ name: row.name, value: row.value });
      byProduct.set(row.product_id, values);
    }
    return products.map((product) => ({ ...product, specifications: byProduct.get(product.id) || [] }));
  }

  async function findDetailed(text, options = {}) {
    const page = Math.max(1, Number(options.page) || 1);
    const pageSize = Math.max(1, Math.min(MAX_RESULTS, Number(options.pageSize) || MAX_RESULTS));
    const offset = (page - 1) * pageSize;
    const intent = deriveCatalogueIntent(text);
    if (!intent.shouldSearch) return { intent: publicIntent(intent, { brandIds: [], categoryIds: [], candidateCount: 0, matchedCount: 0 }), products: [], discovery: null };
    const { brands, categories } = await getVocabulary();
    const normalizedQuery = compact(intent.normalised);
    const detectedBrandIds = brands.filter((brand) => {
      const name = compact(brand.name);
      return name.length > 2 && normalizedQuery.includes(name);
    }).map((brand) => brand.id);
    const requestedBrandId = Number(options.brandId);
    const brandIds = Number.isInteger(requestedBrandId) && brands.some((brand) => Number(brand.id) === requestedBrandId)
      ? [requestedBrandId]
      : detectedBrandIds;
    const categoryIds = categories.filter((category) => categoryMatchesIntent(category.name, intent)).map((category) => category.id);
    const { clauses, params } = catalogueWhere(intent, intent.sku ? [] : brandIds, intent.sku ? [] : categoryIds);
    // Aggregate in SQL before product pagination. COUNT(DISTINCT p.id) keeps
    // product-image/specification joins from inflating brand totals.
    const discovery = brandDiscoveryRequested(intent, brandIds)
      ? await query(
        `SELECT p.brand_id AS id, b.name, b.slug, b.logo_url, COUNT(DISTINCT p.id) AS product_count
         FROM products p
         LEFT JOIN brands b ON b.id = p.brand_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE ${clauses.join(' AND ')}
         GROUP BY p.brand_id, b.name, b.slug, b.logo_url
         ORDER BY product_count DESC, b.name ASC`,
        params,
      )
      : [];
    const countRows = await query(
      `SELECT COUNT(DISTINCT p.id) AS total from products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN brands b ON b.id = p.brand_id WHERE ${clauses.join(' AND ')}`,
      params,
    );
    const totalMatchingProducts = Number(countRows[0]?.total || 0);
    const candidates = await query(
      `SELECT p.id, p.name, p.sku, p.size, p.price, p.price_on_request, p.stock_status,
              COALESCE(NULLIF(primary_image.image_path, ''), NULLIF(p.image, '')) AS image, c.name AS category, b.name AS brand
       FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN product_images primary_image ON primary_image.id = (
         SELECT pi.id FROM product_images pi WHERE pi.product_id = p.id
         ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC LIMIT 1
       ) WHERE ${clauses.join(' AND ')} ORDER BY p.name ASC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    );
    // One bounded shared read supplies preview cards for every aggregated
    // brand; this avoids an N+1 query while keeping discovery lightweight.
    const previewCandidates = discovery.length
      ? await query(
        `SELECT p.id, p.name, p.sku, p.size, p.price, p.price_on_request, p.stock_status,
                COALESCE(NULLIF(primary_image.image_path, ''), NULLIF(p.image, '')) AS image, c.name AS category, b.name AS brand, p.brand_id
         FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN brands b ON b.id = p.brand_id
         LEFT JOIN product_images primary_image ON primary_image.id = (
           SELECT pi.id FROM product_images pi WHERE pi.product_id = p.id
           ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC LIMIT 1
         ) WHERE ${clauses.join(' AND ')} ORDER BY p.name ASC LIMIT ${MAX_CANDIDATES}`,
        params,
      )
      : candidates;
    // SQL already applies explicit brands before LIMIT. Keep this in-memory
    // verification as a defence-in-depth guard before cards or Gemini context
    // are produced from the final candidate set.
    const requestedBrands = new Set(brands.filter((brand) => brandIds.includes(brand.id)).map((brand) => compact(brand.name)));
    const verifiedCandidates = requestedBrands.size
      ? candidates.filter((product) => requestedBrands.has(compact(product.brand)))
      : candidates;
    const products = await specificationsFor(rankCatalogueProducts(verifiedCandidates, intent));
    const previewsByBrand = new Map();
    for (const product of previewCandidates.filter((item) => productMatchesCatalogueIntent(item, intent))) {
      const key = Number(product.brand_id);
      const previews = previewsByBrand.get(key) || [];
      if (previews.length < 4) previews.push(product);
      previewsByBrand.set(key, previews);
    }
    const discoveredBrands = discovery
      .filter((brand) => brand.id && brand.name)
      .map((brand) => ({
        id: Number(brand.id), name: brand.name, slug: brand.slug || '', logo_url: brand.logo_url || '',
        product_count: Number(brand.product_count || 0),
        previews: previewsByBrand.get(Number(brand.id)) || [],
      }));
    const unbrandedCount = discovery
      .filter((brand) => !brand.id)
      .reduce((total, brand) => total + Number(brand.product_count || 0), 0);
    const totalProducts = discovery.length
      ? discovery.reduce((total, brand) => total + Number(brand.product_count || 0), 0)
      : totalMatchingProducts;
    return {
      intent: publicIntent(intent, { brandIds, categoryIds, candidateCount: candidates.length, matchedCount: products.length }),
      products,
      pagination: { page, pageSize, total: totalMatchingProducts, hasMore: offset + products.length < totalMatchingProducts },
      discovery: brandDiscoveryRequested(intent, brandIds) ? {
        originalQuery: String(text || '').trim(), normalizedQuery: intent.normalised,
        correction: intent.normalised !== normaliseCatalogueText(text) ? intent.normalised : null,
        totalProducts, totalBrands: discoveredBrands.length, unbrandedCount, brands: discoveredBrands,
      } : null,
    };
  }

  return { find: async (text) => (await findDetailed(text)).products, findDetailed, specificationsFor };
}
