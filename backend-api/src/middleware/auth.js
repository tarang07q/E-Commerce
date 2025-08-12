const jwt = require('jsonwebtoken');
const { query } = require('../config/database');

// CHOICE_POINT: JWT vs Session-based authentication
// Selected JWT for stateless authentication and microservices compatibility
// Tradeoffs: JWT tokens can't be revoked easily but offer better scalability
// See DECISION_POINTS.md for full analysis

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!JWT_SECRET || !JWT_REFRESH_SECRET) {
  throw new Error('JWT secrets must be defined in environment variables');
}

// Generate access token
function generateAccessToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '15m' } // Short-lived access token
  );
}

// Generate refresh token
function generateRefreshToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      tokenType: 'refresh',
    },
    JWT_REFRESH_SECRET,
    { expiresIn: '7d' } // Longer-lived refresh token
  );
}

// Verify access token
function verifyAccessToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    throw new Error('Invalid or expired access token');
  }
}

// Verify refresh token
function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET);
  } catch (error) {
    throw new Error('Invalid or expired refresh token');
  }
}

// Authentication middleware
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Access token required',
        },
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    const decoded = verifyAccessToken(token);

    // Check if user still exists and is active
    const userResult = await query(
      'SELECT id, email, role, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'User not found',
        },
      });
    }

    const user = userResult.rows[0];

    if (!user.is_active) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Account is deactivated',
        },
      });
    }

    // Add user info to request object
    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    console.error('Authentication error:', error);
    
    return res.status(401).json({
      success: false,
      error: {
        code: 'AUTHENTICATION_ERROR',
        message: error.message || 'Invalid token',
      },
    });
  }
}

// Authorization middleware factory
function authorize(roles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Authentication required',
        },
      });
    }

    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'AUTHORIZATION_ERROR',
          message: 'Insufficient permissions',
        },
      });
    }

    next();
  };
}

// Optional authentication middleware (for endpoints that work with or without auth)
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }

    const token = authHeader.substring(7);
    const decoded = verifyAccessToken(token);

    // Check if user exists and is active
    const userResult = await query(
      'SELECT id, email, role, is_active FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (userResult.rows.length > 0 && userResult.rows[0].is_active) {
      const user = userResult.rows[0];
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
      };
    } else {
      req.user = null;
    }

    next();
  } catch (error) {
    // If token is invalid, continue without authentication
    req.user = null;
    next();
  }
}

// Store refresh token in database
async function storeRefreshToken(userId, tokenHash, expiresAt) {
  try {
    await query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) 
       VALUES ($1, $2, $3)`,
      [userId, tokenHash, expiresAt]
    );
  } catch (error) {
    console.error('Error storing refresh token:', error);
    throw error;
  }
}

// Revoke refresh token
async function revokeRefreshToken(tokenHash) {
  try {
    await query(
      'UPDATE refresh_tokens SET is_revoked = true WHERE token_hash = $1',
      [tokenHash]
    );
  } catch (error) {
    console.error('Error revoking refresh token:', error);
    throw error;
  }
}

// Check if refresh token is valid and not revoked
async function isRefreshTokenValid(tokenHash) {
  try {
    const result = await query(
      `SELECT id FROM refresh_tokens 
       WHERE token_hash = $1 AND is_revoked = false AND expires_at > NOW()`,
      [tokenHash]
    );
    
    return result.rows.length > 0;
  } catch (error) {
    console.error('Error checking refresh token:', error);
    return false;
  }
}

// Clean up expired tokens (should be run periodically)
async function cleanupExpiredTokens() {
  try {
    const result = await query(
      'DELETE FROM refresh_tokens WHERE expires_at < NOW() OR is_revoked = true'
    );
    
    console.log(`Cleaned up ${result.rowCount} expired/revoked tokens`);
  } catch (error) {
    console.error('Error cleaning up tokens:', error);
  }
}

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  authenticate,
  authorize,
  optionalAuth,
  storeRefreshToken,
  revokeRefreshToken,
  isRefreshTokenValid,
  cleanupExpiredTokens,
};
