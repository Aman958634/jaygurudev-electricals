const MAX_RESULTS = 6;
const MAX_CANDIDATES = 72;
const MAX_SPECIFICATIONS = 8;

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'for', 'from', 'ghar', 'have', 'hello', 'help', 'hey', 'hi', 'how', 'i', 'is', 'ke', 'ki', 'ko', 'me', 'mujhe',
  'my', 'need', 'please', 'show', 'the', 'to', 'want', 'with', 'aap', 'dikhao', 'joie', 'chhe',
  'mare', 'mate', 'maate', 'mara', 'mari', 'liye', 'chahiye', 'hai', 'muj', 'mujhe', 'what', 'you', 'your',
]);

const INTENT_DEFINITIONS = [
  {
    key: 'television',
    phrases: ['led tv', 'smart tv', 'television', 'tv', 'टीवी', 'टेलीविजन', 'ટીવી', 'ટેલિવિઝન'],
    include: ['television', 'smart tv', 'led tv', 'tv'],
    exclude: ['light', 'bulb', 'panel', 'downlight', 'tube'],
  },
  {
    key: 'lighting',
    phrases: ['lighting', 'light', 'led', 'bulb', 'panel light', 'downlight', 'tube light', 'लाइट', 'बल्ब', 'लाइटिंग', 'લાઇટ', 'બલ્બ', 'લાઇટિંગ'],
    include: ['light', 'led', 'bulb', 'panel', 'downlight', 'tube'],
    // A lighting search must not leak representative LED switch/indicator
    // hardware or televisions into cards before ranking applies its LIMIT.
    exclude: ['television', 'smart tv', 'led tv', 'switch', 'socket', 'outlet', 'indicator'],
  },
  {
    key: 'switch',
    phrases: ['switch', 'switches', 'swich', 'swtich', 'स्विच', 'स्विचेस', 'સ્વિચ', 'સ્વીચ'],
    include: ['switch'],
    exclude: ['socket', 'outlet'],
  },
  {
    key: 'socket',
    phrases: ['socket', 'sockets', 'outlet', 'plug point', 'सॉकेट', 'सॉकेट्स', 'સોકેટ'],
    include: ['socket', 'outlet'],
    exclude: [],
  },
  {
    key: 'mcb',
    phrases: ['mcb', 'mcbs', 'miniature circuit breaker', 'circuit breaker', 'एमसीबी', 'एम सी बी', 'એમસીબી', 'એમ સી બી'],
    include: ['mcb', 'miniature circuit breaker', 'circuit breaker'],
    exclude: [],
  },
  {
    key: 'distribution_board',
    phrases: ['distribution board', 'db board', 'db', 'distribution box', 'डिस्ट्रिब्यूशन बोर्ड', 'डिबी', 'ડિસ્ટ્રિબ્યુશન બોર્ડ', 'ડીબી'],
    include: ['distribution board', 'db board', 'distribution box'],
    exclude: [],
  },
  {
    key: 'fan',
    phrases: ['ceiling fan', 'exhaust fan', 'pedestal fan', 'fan', 'fans', 'pankha', 'pankhe', 'पंखा', 'पंखे', 'पंखों', 'પંખો', 'પંખા', 'પંખાની'],
    include: ['fan'],
    // Regulators and dimmers are fan accessories, not fans themselves.
    exclude: ['regulator', 'dimmer', 'controller', 'accessory', 'capacitor'],
  },
  {
    key: 'wire',
    phrases: ['wire', 'wires', 'cable', 'cables', 'fr wire', 'तार', 'वायर', 'વાયર', 'તાર'],
    include: ['wire', 'cable'],
    exclude: [],
  },
];

export function normaliseCatalogueText(value) {
  return String(value || '')
    .normalize('NFC')
    .toLocaleLowerCase()
    // Gujarati/Hindi inflections are mapped before intent and brand matching.
    .replace(/\u0AAA\u0A82\u0A96(?:\u0ABE\u0AA8\u0AC0|\u0ABE\u0AA8\u0ACB|\u0ACB|\u0ABE)/gu, 'fan')
    .replace(/\u092A\u0902\u0916(?:\u093E|\u0947|\u094B\u0902)?/gu, 'fan')
    .replace(/\u0AB8\u0ACD\u0AB5(?:\u0AC0|\u0ABF)\u0A9A(?:\u0ACB|\u0ABE|\u0AC7)?/gu, 'switch')
    .replace(/\u0938\u094D\u0935\u093F\u091A(?:\u094B\u0902|\u0947)?/gu, 'switch')
    .replace(/\u0A97\u0ACD?\u0AB0\u0AC7\u0A9F\s*\u0AB5\u0ACD?\u0AB9\u0ABE\u0A87\u0A9F(?:\u0AA8\u0AC0)?/gu, 'greatwhite')
    .replace(/great\s*white/g, 'greatwhite')
    .replace(/\bcopy\b/gu, ' ')
    .replace(/[\-_/.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compact(value) {
  return normaliseCatalogueText(value).replace(/\s/g, '');
}

function normaliseSku(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function extractSku(value) {
  const raw = String(value || '');
  const matches = raw.match(/\b[A-Za-z0-9]+(?:[-_/.][A-Za-z0-9]+)+\b|\b\d{3,}\s+[A-Za-z]{1,3}\b|\b\d{3,}[A-Za-z]{1,3}\b/g) || [];
  const candidate = matches
    .map((match) => normaliseSku(match))
    .find((match) => /\d/.test(match) && match.length >= 4);
  return candidate || null;
}

function hasPhrase(haystack, phrase) {
  if (!phrase) return false;
  if (/[^a-z0-9 ]/i.test(phrase)) return haystack.includes(phrase);
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const suffix = phrase.endsWith('ch') ? '(?:es|s)?' : '(?:s)?';
  return new RegExp(`(?:^|\\s)${escaped}${suffix}(?:$|\\s)`, 'i').test(haystack);
}

function containsAny(haystack, values) {
  return values.some((value) => hasPhrase(haystack, value));
}

function productText(product) {
  return normaliseCatalogueText([
    product.name,
    product.sku,
    product.model,
    product.category,
    product.brand,
    product.size,
    product.short_description,
    product.description,
    ...(Array.isArray(product.specifications) ? product.specifications.map((item) => `${item?.name || ''} ${item?.value || ''}`) : []),
  ].join(' '));
}

export function deriveCatalogueIntent(value) {
  const raw = String(value || '').trim().slice(0, 180);
  const normalised = normaliseCatalogueText(raw);
  const dimensionMatch = raw.match(/\b(\d{3,4})\s*(?:mm|m\.m\.|एमएम|મિમી)\b/iu);
  // Gujarati/Hindi unit suffixes are not ASCII word characters. Keep this
  // supplemental matcher so both `1200mm` and `1200 mm` remain equivalent.
  const unicodeDimensionMatch = raw.match(/(\d{3,4})\s*(?:mm|m\.m\.|\u090F\u092E\u090F\u092E|\u0AAE\u0ABF\u0AAE\u0AC0)/iu);
  const effectiveDimensionMatch = unicodeDimensionMatch || dimensionMatch;
  const extractedSku = extractSku(raw);
  const sku = extractedSku && extractedSku !== `${effectiveDimensionMatch?.[1] || ''}MM` ? extractedSku : null;
  const matches = INTENT_DEFINITIONS.filter((definition) => containsAny(normalised, definition.phrases));
  // "LED TV" must be considered a television search, never a lighting search.
  const primary = matches.find((definition) => definition.key === 'television') || matches[0] || null;
  const terms = normalised.split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term))
    .slice(0, 8);
  const exclude = [...(primary?.exclude || [])];
  if (primary?.key === 'switch' && !/\b(?:transfer|changeover|industrial)\b/i.test(normalised)) {
    exclude.push('transfer switch', 'changeover');
  }
  return {
    raw,
    normalised,
    sku,
    dimension: effectiveDimensionMatch ? Number(effectiveDimensionMatch[1]) : null,
    type: primary?.key || null,
    include: primary?.include || [],
    exclude,
    terms,
    shouldSearch: Boolean(sku || primary || terms.some((term) => term.length >= 3)),
  };
}

export function productMatchesCatalogueIntent(product, intent) {
  const text = productText(product);
  if (intent.sku) return normaliseSku(product.sku) === intent.sku;
  if (!intent.type) return intent.terms.some((term) => hasPhrase(text, term));
  if (!containsAny(text, intent.include)) return false;
  if (intent.dimension && !new RegExp(`\\b${intent.dimension}\\s*mm\\b`, 'i').test(text)) return false;
  if (intent.type === 'fan' && /\b(ceiling|pankha)\b/i.test(intent.normalised)) {
    // A category-only fan record is valid when no conflicting subtype is stored;
    // explicit pedestal/table/exhaust records must never satisfy a ceiling-fan query.
    if (containsAny(text, ['pedestal', 'table fan', 'exhaust fan', 'wall fan'])) return false;
  }
  return !containsAny(text, intent.exclude);
}

function categoryMatchesIntent(category, intent) {
  const text = normaliseCatalogueText(category);
  return Boolean(intent.type)
    && containsAny(text, intent.include)
    && !containsAny(text, intent.exclude);
}

export function rankCatalogueProducts(products, intent) {
  const exactSku = intent.sku;
  return [...products]
    .filter((product) => productMatchesCatalogueIntent(product, intent))
    .map((product) => {
      const text = productText(product);
      let score = 0;
      if (exactSku && normaliseSku(product.sku) === exactSku) score += 1000;
      if (intent.type && containsAny(text, intent.include)) score += 180;
      if (intent.terms.some((term) => hasPhrase(normaliseCatalogueText(product.brand), term))) score += 110;
      score += intent.terms.filter((term) => hasPhrase(text, term)).length * 20;
      if (product.stock_status === 'in_stock') score += 6;
      if (product.stock_status === 'limited') score += 3;
      return { product, score };
    })
    .sort((left, right) => right.score - left.score || String(left.product.name || '').localeCompare(String(right.product.name || '')))
    .slice(0, MAX_RESULTS)
    .map(({ product }) => product);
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
  if (intent.include.length) {
    const matches = intent.include.map(() => '(LOWER(CONCAT_WS(" ", p.name, p.sku, p.size, p.short_description, p.description, c.name)) LIKE ? OR EXISTS (SELECT 1 FROM product_specifications ps_match WHERE ps_match.product_id = p.id AND LOWER(CONCAT_WS(" ", ps_match.name, ps_match.value)) LIKE ?))');
    clauses.push(`(${matches.join(' OR ')})`);
    for (const term of intent.include) {
      const like = `%${term.toLocaleLowerCase()}%`;
      params.push(like, like);
    }
  } else if (intent.terms.length) {
    const term = `%${intent.terms[0]}%`;
    clauses.push('(LOWER(p.name) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.description) LIKE ?)');
    params.push(term, term, term, term);
  }
  for (const term of intent.exclude) {
    const like = `%${term.toLocaleLowerCase()}%`;
    clauses.push('NOT (LOWER(CONCAT_WS(" ", p.name, p.sku, p.size, p.short_description, p.description, c.name)) LIKE ? OR EXISTS (SELECT 1 FROM product_specifications ps_exclude WHERE ps_exclude.product_id = p.id AND LOWER(CONCAT_WS(" ", ps_exclude.name, ps_exclude.value)) LIKE ?))');
    params.push(like, like);
  }
  return { clauses, params };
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
    const rows = await query(
      `SELECT product_id, name, value FROM product_specifications WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY product_id, id LIMIT ${MAX_RESULTS * MAX_SPECIFICATIONS}`,
      ids,
    );
    const byProduct = new Map();
    for (const row of rows) {
      if (!row.name || !row.value) continue;
      const current = byProduct.get(row.product_id) || [];
      if (current.length < MAX_SPECIFICATIONS) current.push({ name: row.name, value: row.value });
      byProduct.set(row.product_id, current);
    }
    return products.map((product) => ({ ...product, specifications: byProduct.get(product.id) || [] }));
  }

  async function find(text) {
    const intent = deriveCatalogueIntent(text);
    if (!intent.shouldSearch) return [];
    const { brands, categories } = await getVocabulary();
    const normalizedQuery = compact(intent.normalised);
    const brandIds = brands
      .filter((brand) => {
        const name = compact(brand.name);
        return name.length > 2 && (normalizedQuery.includes(name) || name.includes(normalizedQuery));
      })
      .map((brand) => brand.id);
    const categoryIds = categories
      .filter((category) => categoryMatchesIntent(category.name, intent))
      .map((category) => category.id);
    // An exact SKU is authoritative and must not be narrowed by inferred
    // category/brand context from surrounding natural-language words.
    const { clauses, params } = catalogueWhere(intent, intent.sku ? [] : brandIds, intent.sku ? [] : categoryIds);
    const candidates = await query(
      `SELECT p.id, p.name, p.sku, p.size, p.price, p.price_on_request, p.stock_status,
              COALESCE(primary_image.image_path, p.image) AS image,
              c.name AS category, b.name AS brand
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN brands b ON b.id = p.brand_id
       LEFT JOIN product_images primary_image ON primary_image.id = (
         SELECT pi.id FROM product_images pi WHERE pi.product_id = p.id
         ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC LIMIT 1
       )
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.name ASC
       LIMIT ${MAX_CANDIDATES}`,
      params,
    );
    return specificationsFor(rankCatalogueProducts(candidates, intent));
  }

  return { find, specificationsFor };
}
