const express = require('express');
const Joi = require('joi');
const { v4: uuidv4 } = require('uuid');
const { query, transaction } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { asyncHandler, ValidationError, NotFoundError } = require('../middleware/errorHandler');

const router = express.Router();

// All order routes require authentication
router.use(authenticate);

// Validation schemas
const createOrderSchema = Joi.object({
  shippingAddress: Joi.object({
    street: Joi.string().required(),
    city: Joi.string().required(),
    state: Joi.string().required(),
    zipCode: Joi.string().required(),
    country: Joi.string().required(),
  }).required(),
  paymentMethod: Joi.string().valid('credit_card', 'paypal', 'stripe').required(),
});

// Get user's orders
router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
  const offset = (page - 1) * limit;

  const ordersResult = await query(
    `SELECT 
      id, order_number, items, subtotal, tax, shipping, total, 
      status, payment_status, shipping_address, created_at
     FROM orders 
     WHERE user_id = $1 
     ORDER BY created_at DESC 
     LIMIT $2 OFFSET $3`,
    [req.user.id, limit, offset]
  );

  const countResult = await query(
    'SELECT COUNT(*) as total FROM orders WHERE user_id = $1',
    [req.user.id]
  );

  const orders = ordersResult.rows;
  const total = parseInt(countResult.rows[0].total);
  const pages = Math.ceil(total / limit);

  res.json({
    success: true,
    data: {
      orders,
      pagination: {
        page,
        limit,
        total,
        pages,
        hasNext: page < pages,
        hasPrev: page > 1,
      },
    },
  });
}));

// Get single order
router.get('/:id', asyncHandler(async (req, res) => {
  const { id } = req.params;

  const orderResult = await query(
    `SELECT 
      id, order_number, items, subtotal, tax, shipping, total,
      status, payment_status, payment_method, shipping_address, created_at, updated_at
     FROM orders 
     WHERE id = $1 AND user_id = $2`,
    [id, req.user.id]
  );

  if (orderResult.rows.length === 0) {
    throw new NotFoundError('Order not found');
  }

  const order = orderResult.rows[0];

  res.json({
    success: true,
    data: { order },
  });
}));

// Create new order from cart
router.post('/', asyncHandler(async (req, res) => {
  const { error, value } = createOrderSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Invalid input data', error.details);
  }

  const { shippingAddress, paymentMethod } = value;

  const order = await transaction(async (client) => {
    // Get cart items
    const cartResult = await client.query(
      `SELECT 
        ci.product_id, ci.quantity,
        p.title, p.price, p.stock
       FROM cart_items ci
       JOIN carts c ON ci.cart_id = c.id
       JOIN products p ON ci.product_id = p.id
       WHERE c.user_id = $1 AND p.is_active = true`,
      [req.user.id]
    );

    if (cartResult.rows.length === 0) {
      throw new ValidationError('Cart is empty');
    }

    const cartItems = cartResult.rows;

    // Validate stock availability
    for (const item of cartItems) {
      if (item.stock < item.quantity) {
        throw new ValidationError(`Insufficient stock for ${item.title}. Available: ${item.stock}`);
      }
    }

    // Calculate totals
    const subtotal = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const tax = subtotal * 0.08; // 8% tax rate
    const shipping = subtotal > 50 ? 0 : 9.99; // Free shipping over $50
    const total = subtotal + tax + shipping;

    // Generate order number
    const orderNumber = `ORD-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    // Create order
    const orderResult = await client.query(
      `INSERT INTO orders (
        user_id, order_number, items, subtotal, tax, shipping, total,
        shipping_address, payment_method
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
       RETURNING id, order_number, created_at`,
      [
        req.user.id,
        orderNumber,
        JSON.stringify(cartItems.map(item => ({
          productId: item.product_id,
          title: item.title,
          price: item.price,
          quantity: item.quantity,
          total: item.price * item.quantity,
        }))),
        subtotal,
        tax,
        shipping,
        total,
        JSON.stringify(shippingAddress),
        paymentMethod,
      ]
    );

    const newOrder = orderResult.rows[0];

    // Update product stock
    for (const item of cartItems) {
      await client.query(
        'UPDATE products SET stock = stock - $1 WHERE id = $2',
        [item.quantity, item.product_id]
      );
    }

    // Record purchase interactions
    for (const item of cartItems) {
      await client.query(
        'INSERT INTO interactions (user_id, product_id, event_type, event_value) VALUES ($1, $2, $3, $4)',
        [req.user.id, item.product_id, 'purchase', item.quantity]
      );
    }

    // Clear cart
    await client.query(
      'DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = $1)',
      [req.user.id]
    );

    return {
      id: newOrder.id,
      orderNumber: newOrder.order_number,
      items: cartItems,
      subtotal: subtotal.toFixed(2),
      tax: tax.toFixed(2),
      shipping: shipping.toFixed(2),
      total: total.toFixed(2),
      status: 'pending',
      paymentStatus: 'pending',
      shippingAddress,
      paymentMethod,
      createdAt: newOrder.created_at,
    };
  });

  res.status(201).json({
    success: true,
    data: { order },
  });
}));

module.exports = router;
