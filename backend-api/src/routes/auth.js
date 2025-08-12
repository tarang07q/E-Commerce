const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const Joi = require('joi');

const { query, transaction } = require('../config/database');
const { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyRefreshToken,
  authenticate,
  storeRefreshToken,
  revokeRefreshToken,
  isRefreshTokenValid 
} = require('../middleware/auth');
const { 
  asyncHandler, 
  ValidationError, 
  AuthenticationError, 
  ConflictError 
} = require('../middleware/errorHandler');

const router = express.Router();

// Validation schemas
const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(8).required(),
  firstName: Joi.string().min(1).max(100).required(),
  lastName: Joi.string().min(1).max(100).required(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const refreshSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

// Register new user
router.post('/register', asyncHandler(async (req, res) => {
  // Validate input
  const { error, value } = registerSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Invalid input data', error.details);
  }

  const { email, password, firstName, lastName } = value;

  // Check if user already exists
  const existingUser = await query(
    'SELECT id FROM users WHERE email = $1',
    [email.toLowerCase()]
  );

  if (existingUser.rows.length > 0) {
    throw new ConflictError('User with this email already exists');
  }

  // Hash password
  const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  // Create user in transaction
  const result = await transaction(async (client) => {
    // Insert user
    const userResult = await client.query(
      `INSERT INTO users (email, password_hash, first_name, last_name) 
       VALUES ($1, $2, $3, $4) 
       RETURNING id, email, first_name, last_name, role, theme, created_at`,
      [email.toLowerCase(), passwordHash, firstName, lastName]
    );

    const user = userResult.rows[0];

    // Create empty cart for user
    await client.query(
      'INSERT INTO carts (user_id) VALUES ($1)',
      [user.id]
    );

    return user;
  });

  // Generate tokens
  const accessToken = generateAccessToken(result);
  const refreshToken = generateRefreshToken(result);

  // Store refresh token
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await storeRefreshToken(result.id, tokenHash, expiresAt);

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: result.id,
        email: result.email,
        firstName: result.first_name,
        lastName: result.last_name,
        role: result.role,
        theme: result.theme,
      },
      accessToken,
      refreshToken,
    },
  });
}));

// Login user
router.post('/login', asyncHandler(async (req, res) => {
  // Validate input
  const { error, value } = loginSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Invalid input data', error.details);
  }

  const { email, password } = value;

  // Find user
  const userResult = await query(
    `SELECT id, email, password_hash, first_name, last_name, role, theme, is_active 
     FROM users WHERE email = $1`,
    [email.toLowerCase()]
  );

  if (userResult.rows.length === 0) {
    throw new AuthenticationError('Invalid email or password');
  }

  const user = userResult.rows[0];

  if (!user.is_active) {
    throw new AuthenticationError('Account is deactivated');
  }

  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new AuthenticationError('Invalid email or password');
  }

  // Generate tokens
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  // Store refresh token
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await storeRefreshToken(user.id, tokenHash, expiresAt);

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        theme: user.theme,
      },
      accessToken,
      refreshToken,
    },
  });
}));

// Refresh access token
router.post('/refresh', asyncHandler(async (req, res) => {
  // Validate input
  const { error, value } = refreshSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Invalid input data', error.details);
  }

  const { refreshToken } = value;

  // Verify refresh token
  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    throw new AuthenticationError('Invalid refresh token');
  }

  // Check if token exists and is not revoked
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const isValid = await isRefreshTokenValid(tokenHash);

  if (!isValid) {
    throw new AuthenticationError('Refresh token is invalid or revoked');
  }

  // Get user
  const userResult = await query(
    'SELECT id, email, role, is_active FROM users WHERE id = $1',
    [decoded.userId]
  );

  if (userResult.rows.length === 0 || !userResult.rows[0].is_active) {
    throw new AuthenticationError('User not found or deactivated');
  }

  const user = userResult.rows[0];

  // Generate new access token
  const newAccessToken = generateAccessToken(user);

  res.json({
    success: true,
    data: {
      accessToken: newAccessToken,
    },
  });
}));

// Logout user
router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  if (refreshToken) {
    // Revoke the refresh token
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    await revokeRefreshToken(tokenHash);
  }

  res.json({
    success: true,
    data: {
      message: 'Logged out successfully',
    },
  });
}));

// Get current user profile
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const userResult = await query(
    `SELECT id, email, first_name, last_name, role, theme, created_at 
     FROM users WHERE id = $1`,
    [req.user.id]
  );

  if (userResult.rows.length === 0) {
    throw new AuthenticationError('User not found');
  }

  const user = userResult.rows[0];

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
        theme: user.theme,
        createdAt: user.created_at,
      },
    },
  });
}));

// Update user theme
router.patch('/theme', authenticate, asyncHandler(async (req, res) => {
  const themeSchema = Joi.object({
    theme: Joi.string().valid('light', 'dark').required(),
  });

  const { error, value } = themeSchema.validate(req.body);
  if (error) {
    throw new ValidationError('Invalid theme value', error.details);
  }

  const { theme } = value;

  await query(
    'UPDATE users SET theme = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
    [theme, req.user.id]
  );

  res.json({
    success: true,
    data: {
      message: 'Theme updated successfully',
      theme,
    },
  });
}));

module.exports = router;
