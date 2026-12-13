const ALLOWED_PAGE_SIZES = new Set([25, 50, 100]);

export function adminProductListParams(input = {}) {
  const requestedPage = Number(input.page || 1);
  const requestedLimit = Number(input.limit || 25);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const limit = ALLOWED_PAGE_SIZES.has(requestedLimit) ? requestedLimit : 25;

  return {
    page,
    limit,
    search: String(input.search || '').trim(),
    brand: String(input.brand || '').trim(),
    category: String(input.category || '').trim(),
    stockStatus: String(input.stock_status || '').trim(),
    status: String(input.status || '').trim(),
  };
}

export function buildAdminProductListQuery(input, { hasDisplayOrder = true } = {}) {
  const filters = ['1 = 1'];
  const values = [];
  const { search, brand, category, stockStatus, status } = input;

  if (search) {
    const term = `%${search}%`;
    filters.push('(p.name LIKE ? OR p.sku LIKE ? OR b.name LIKE ? OR c.name LIKE ?)');
    values.push(term, term, term, term);
  }
  if (brand) {
    filters.push('(b.id = ? OR b.slug = ? OR b.name = ?)');
    values.push(Number(brand) || 0, brand, brand);
  }
  if (category) {
    filters.push('(c.id = ? OR c.slug = ? OR c.name = ?)');
    values.push(Number(category) || 0, category, category);
  }
  if (['in_stock', 'out_of_stock', 'limited', 'price_on_request'].includes(stockStatus)) {
    filters.push('p.stock_status = ?');
    values.push(stockStatus);
  }
  if (status === 'active' || status === 'inactive') {
    filters.push('p.is_active = ?');
    values.push(status === 'active' ? 1 : 0);
  }

  const where = filters.join(' AND ');
  const order = hasDisplayOrder
    ? 'p.display_order ASC, p.created_at DESC, p.id DESC'
    : 'p.created_at DESC, p.id DESC';
  const displayOrderField = hasDisplayOrder ? 'p.display_order' : '0';
  const joins = `
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN product_images primary_image ON primary_image.id = (
      SELECT pi.id
      FROM product_images pi
      WHERE pi.product_id = p.id
      ORDER BY pi.is_primary DESC, pi.display_order ASC, pi.id ASC
      LIMIT 1
    )`;
  const select = `
    SELECT p.id, p.name, p.sku, p.category_id, p.brand_id, p.stock_status,
      p.is_active, p.is_featured, ${displayOrderField} AS display_order, p.updated_at,
      c.name AS category_name, c.slug AS category_slug,
      b.name AS brand_name, b.slug AS brand_slug,
      COALESCE(primary_image.image_path, p.image) AS image`;

  return {
    listSql: `${select}${joins} WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`,
    countSql: `SELECT COUNT(*) AS total${joins} WHERE ${where}`,
    values,
  };
}

export function adminProductListPagination(input, total) {
  const offset = (input.page - 1) * input.limit;
  return {
    page: input.page,
    limit: input.limit,
    total: Number(total || 0),
    totalPages: Math.ceil(Number(total || 0) / input.limit),
    offset,
  };
}
