const express = require('express');
const Joi = require('joi');
const { query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { asyncHandler, ValidationError, NotFoundError } = require('../middleware/errorHandler');

const router = express.Router();

// All cart routes require authentication
router.use(authenticate);

// Validation schemas
const addToCartSchema = Joi.object({
  productId: Joi.string().uuid().required(),
  quantity: Joi.number().integer().min(1).max(99).required(),
});

const updateCartItemSchema = Joi.object({
  quantity: Joi.number().integer().min(1).max(99).required(),
});

// Get user's cart
router.get('/', asyncHandler(async (req, res) => {
  const cartResult = await query(
    `SELECT 
      c.id as cart_id,
      ci.id as item_id,
      ci.product_id,
      ci.quantity,
      ci.added_at,
      p.title,
      p.price,
      p.images,
      p.stock,
      (p.price * ci.quantity) as item_total
     FROM carts c
     LEFT JOIN cart_items ci ON c.id = ci.cart_id
     LEFT JOIN products p ON ci.product_id = p.id
     WHERE c.user_id = $1 AND (p.is_active = true OR p.id IS NULL)
     ORDER BY ci.added_at DESC`,
    [req.user.id]
  );

  const items = cartResult.rows.filter(row => row.product_id !== null);
  const subtotal = items.reduce((sum, item) => sum + parseFloat(item.item_total), 0);

  res.json({
    success: true,
    data: {
      cart: {
        items,
        itemCount: items.length,
        subtotal: subtotal.toFixed(2),
      },
    },
  });
}));

// Add item to cart
router.post('/', asyncHandler(async (req, res) => {
  const { error, value } = addToCartSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Invalid input data', error.details);
  }

  const { productId, quantity } = value;

  // Check if product exists and has sufficient stock
  const productResult = await query(
    'SELECT id, title, price, stock FROM products WHERE id = $1 AND is_active = true',
    [productId]
  );

  if (productResult.rows.length === 0) {
    throw new NotFoundError('Product not found');
  }

  const product = productResult.rows[0];

  if (product.stock < quantity) {
    throw new ValidationError(`Insufficient stock. Available: ${product.stock}`);
  }

  const result = await transaction(async (client) => {
    // Get or create cart
    let cartResult = await client.query(
      'SELECT id FROM carts WHERE user_id = $1',
      [req.user.id]
    );

    let cartId;
    if (cartResult.rows.length === 0) {
      const newCartResult = await client.query(
        'INSERT INTO carts (user_id) VALUES ($1) RETURNING id',
        [req.user.id]
      );
      cartId = newCartResult.rows[0].id;
    } else {
      cartId = cartResult.rows[0].id;
    }

    // Check if item already exists in cart
    const existingItemResult = await client.query(
      'SELECT id, quantity FROM cart_items WHERE cart_id = $1 AND product_id = $2',
      [cartId, productId]
    );

    if (existingItemResult.rows.length > 0) {
      // Update existing item
      const existingItem = existingItemResult.rows[0];
      const newQuantity = existingItem.quantity + quantity;

      if (newQuantity > product.stock) {
        throw new ValidationError(`Cannot add ${quantity} items. Total would exceed available stock (${product.stock})`);
      }

      await client.query(
        'UPDATE cart_items SET quantity = $1 WHERE id = $2',
        [newQuantity, existingItem.id]
      );

      return { itemId: existingItem.id, quantity: newQuantity, action: 'updated' };
    } else {
      // Add new item
      const newItemResult = await client.query(
        'INSERT INTO cart_items (cart_id, product_id, quantity) VALUES ($1, $2, $3) RETURNING id',
        [cartId, productId, quantity]
      );

      return { itemId: newItemResult.rows[0].id, quantity, action: 'added' };
    }
  });

  // Log interaction
  setImmediate(async () => {
    try {
      await query(
        'INSERT INTO interactions (user_id, product_id, event_type, event_value) VALUES ($1, $2, $3, $4)',
        [req.user.id, productId, 'add_to_cart', quantity]
      );
    } catch (error) {
      console.error('Error logging cart interaction:', error);
    }
  });

  res.status(201).json({
    success: true,
    data: {
      message: `Item ${result.action} in cart`,
      itemId: result.itemId,
      quantity: result.quantity,
    },
  });
}));

// Update cart item quantity
router.put('/:itemId', asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const { error, value } = updateCartItemSchema.validate(req.body);
  
  if (error) {
    throw new ValidationError('Invalid input data', error.details);
  }

  const { quantity } = value;

  // Verify item belongs to user and get product info
  const itemResult = await query(
    `SELECT ci.id, ci.product_id, p.stock, p.title
     FROM cart_items ci
     JOIN carts c ON ci.cart_id = c.id
     JOIN products p ON ci.product_id = p.id
     WHERE ci.id = $1 AND c.user_id = $2`,
    [itemId, req.user.id]
  );

  if (itemResult.rows.length === 0) {
    throw new NotFoundError('Cart item not found');
  }

  const item = itemResult.rows[0];

  if (quantity > item.stock) {
    throw new ValidationError(`Insufficient stock. Available: ${item.stock}`);
  }

  // Update quantity
  await query(
    'UPDATE cart_items SET quantity = $1 WHERE id = $2',
    [quantity, itemId]
  );

  res.json({
    success: true,
    data: {
      message: 'Cart item updated successfully',
      itemId,
      quantity,
    },
  });
}));

// Remove item from cart
router.delete('/:itemId', asyncHandler(async (req, res) => {
  const { itemId } = req.params;

  // Verify item belongs to user
  const itemResult = await query(
    `SELECT ci.id, ci.product_id
     FROM cart_items ci
     JOIN carts c ON ci.cart_id = c.id
     WHERE ci.id = $1 AND c.user_id = $2`,
    [itemId, req.user.id]
  );

  if (itemResult.rows.length === 0) {
    throw new NotFoundError('Cart item not found');
  }

  // Remove item
  await query('DELETE FROM cart_items WHERE id = $1', [itemId]);

  res.json({
    success: true,
    data: {
      message: 'Item removed from cart',
    },
  });
}));

// Clear entire cart
router.delete('/', asyncHandler(async (req, res) => {
  await query(
    `DELETE FROM cart_items 
     WHERE cart_id IN (SELECT id FROM carts WHERE user_id = $1)`,
    [req.user.id]
  );

  res.json({
    success: true,
    data: {
      message: 'Cart cleared successfully',
    },
  });
}));

module.exports = router;
