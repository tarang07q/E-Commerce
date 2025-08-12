const express = require('express');
const Joi = require('joi');
const { query } = require('../config/database');
const { cache } = require('../config/database');
const { optionalAuth } = require('../middleware/auth');
const { asyncHandler, ValidationError, NotFoundError } = require('../middleware/errorHandler');

const router = express.Router();

// Validation schemas
const productQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  search: Joi.string().max(255).optional(),
  category: Joi.string().max(100).optional(),
  minPrice: Joi.number().min(0).optional(),
  maxPrice: Joi.number().min(0).optional(),
  sortBy: Joi.string().valid('price', 'title', 'created_at', 'popularity').default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
});

// Get products with filtering and pagination
router.get('/', optionalAuth, asyncHandler(async (req, res) => {
  // Validate query parameters
  const { error, value } = productQuerySchema.validate(req.query);
  if (error) {
    throw new ValidationError('Invalid query parameters', error.details);
  }

  const { page, limit, search, category, minPrice, maxPrice, sortBy, sortOrder } = value;
  const offset = (page - 1) * limit;

  // Build cache key
  const cacheKey = `products:${JSON.stringify(value)}`;
  
  // Try to get from cache first
  const cachedResult = await cache.get(cacheKey);
  if (cachedResult) {
    return res.json({
      success: true,
      data: cachedResult,
    });
  }

  // Build dynamic query
  let whereConditions = ['p.is_active = true'];
  let queryParams = [];
  let paramIndex = 1;

  if (search) {
    whereConditions.push(`(
      p.title ILIKE $${paramIndex} OR 
      p.description ILIKE $${paramIndex} OR 
      array_to_string(p.tags, ' ') ILIKE $${paramIndex}
    )`);
    queryParams.push(`%${search}%`);
    paramIndex++;
  }

  if (category) {
    whereConditions.push(`p.category = $${paramIndex}`);
    queryParams.push(category);
    paramIndex++;
  }

  if (minPrice !== undefined) {
    whereConditions.push(`p.price >= $${paramIndex}`);
    queryParams.push(minPrice);
    paramIndex++;
  }

  if (maxPrice !== undefined) {
    whereConditions.push(`p.price <= $${paramIndex}`);
    queryParams.push(maxPrice);
    paramIndex++;
  }

  const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

  // Build ORDER BY clause
  let orderBy = 'p.created_at DESC';
  if (sortBy === 'price') {
    orderBy = `p.price ${sortOrder.toUpperCase()}`;
  } else if (sortBy === 'title') {
    orderBy = `p.title ${sortOrder.toUpperCase()}`;
  } else if (sortBy === 'popularity') {
    // Join with interactions to sort by popularity
    orderBy = `COALESCE(interaction_count, 0) ${sortOrder.toUpperCase()}`;
  }

  // Main query with popularity calculation
  const productsQuery = `
    SELECT 
      p.id,
      p.title,
      p.description,
      p.price,
      p.category,
      p.tags,
      p.images,
      p.stock,
      p.features,
      p.created_at,
      COALESCE(i.interaction_count, 0) as popularity_score
    FROM products p
    LEFT JOIN (
      SELECT 
        product_id, 
        COUNT(*) as interaction_count
      FROM interactions 
      WHERE timestamp > NOW() - INTERVAL '30 days'
      GROUP BY product_id
    ) i ON p.id = i.product_id
    ${whereClause}
    ORDER BY ${orderBy}
    LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
  `;

  queryParams.push(limit, offset);

  // Count query
  const countQuery = `
    SELECT COUNT(*) as total
    FROM products p
    ${whereClause}
  `;

  // Execute queries
  const [productsResult, countResult] = await Promise.all([
    query(productsQuery, queryParams),
    query(countQuery, queryParams.slice(0, -2)) // Remove limit and offset for count
  ]);

  const products = productsResult.rows;
  const total = parseInt(countResult.rows[0].total);
  const pages = Math.ceil(total / limit);

  const result = {
    products,
    pagination: {
      page,
      limit,
      total,
      pages,
      hasNext: page < pages,
      hasPrev: page > 1,
    },
  };

  // Cache the result for 5 minutes
  await cache.set(cacheKey, result, 300);

  // Track search interaction if user is authenticated
  if (req.user && search) {
    // Log search interaction asynchronously
    setImmediate(async () => {
      try {
        await query(
          `INSERT INTO interactions (user_id, product_id, event_type, metadata) 
           VALUES ($1, NULL, 'search', $2)`,
          [req.user.id, JSON.stringify({ query: search, results: products.length })]
        );
      } catch (error) {
        console.error('Error logging search interaction:', error);
      }
    });
  }

  res.json({
    success: true,
    data: result,
  });
}));

// Get single product by ID
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    throw new ValidationError('Invalid product ID format');
  }

  // Try cache first
  const cacheKey = `product:${id}`;
  const cachedProduct = await cache.get(cacheKey);
  if (cachedProduct) {
    // Track view if user is authenticated
    if (req.user) {
      setImmediate(async () => {
        try {
          await query(
            `INSERT INTO interactions (user_id, product_id, event_type) 
             VALUES ($1, $2, 'view')`,
            [req.user.id, id]
          );
        } catch (error) {
          console.error('Error logging view interaction:', error);
        }
      });
    }

    return res.json({
      success: true,
      data: { product: cachedProduct },
    });
  }

  // Get product from database
  const productResult = await query(
    `SELECT 
      id, title, description, price, category, tags, images, stock, features, created_at,
      (SELECT COUNT(*) FROM interactions WHERE product_id = $1 AND event_type = 'view') as view_count,
      (SELECT COUNT(*) FROM interactions WHERE product_id = $1 AND event_type = 'purchase') as purchase_count
     FROM products 
     WHERE id = $1 AND is_active = true`,
    [id]
  );

  if (productResult.rows.length === 0) {
    throw new NotFoundError('Product not found');
  }

  const product = productResult.rows[0];

  // Cache the product for 10 minutes
  await cache.set(cacheKey, product, 600);

  // Track view interaction if user is authenticated
  if (req.user) {
    setImmediate(async () => {
      try {
        await query(
          `INSERT INTO interactions (user_id, product_id, event_type) 
           VALUES ($1, $2, 'view')`,
          [req.user.id, id]
        );
      } catch (error) {
        console.error('Error logging view interaction:', error);
      }
    });
  }

  res.json({
    success: true,
    data: { product },
  });
}));

// Get product categories
router.get('/meta/categories', asyncHandler(async (req, res) => {
  const cacheKey = 'product:categories';
  
  // Try cache first
  const cachedCategories = await cache.get(cacheKey);
  if (cachedCategories) {
    return res.json({
      success: true,
      data: { categories: cachedCategories },
    });
  }

  // Get categories from database
  const categoriesResult = await query(
    `SELECT category, COUNT(*) as product_count 
     FROM products 
     WHERE is_active = true 
     GROUP BY category 
     ORDER BY product_count DESC, category ASC`
  );

  const categories = categoriesResult.rows;

  // Cache for 1 hour
  await cache.set(cacheKey, categories, 3600);

  res.json({
    success: true,
    data: { categories },
  });
}));

// Get popular products
router.get('/meta/popular', optionalAuth, asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);
  const cacheKey = `products:popular:${limit}`;

  // Try cache first
  const cachedPopular = await cache.get(cacheKey);
  if (cachedPopular) {
    return res.json({
      success: true,
      data: { products: cachedPopular },
    });
  }

  // Get popular products based on recent interactions
  const popularResult = await query(
    `SELECT 
      p.id, p.title, p.price, p.category, p.images, p.stock,
      COUNT(i.id) as interaction_count
     FROM products p
     LEFT JOIN interactions i ON p.id = i.product_id 
       AND i.timestamp > NOW() - INTERVAL '7 days'
     WHERE p.is_active = true AND p.stock > 0
     GROUP BY p.id, p.title, p.price, p.category, p.images, p.stock
     ORDER BY interaction_count DESC, p.created_at DESC
     LIMIT $1`,
    [limit]
  );

  const popularProducts = popularResult.rows;

  // Cache for 30 minutes
  await cache.set(cacheKey, popularProducts, 1800);

  res.json({
    success: true,
    data: { products: popularProducts },
  });
}));

module.exports = router;
