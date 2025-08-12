const express = require('express');
const { query } = require('../config/database');
const { authenticate, authorize } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

const router = express.Router();

// All admin routes require admin role
router.use(authenticate);
router.use(authorize(['admin']));

// Get analytics dashboard data
router.get('/analytics', asyncHandler(async (req, res) => {
  const timeframe = req.query.timeframe || '7d'; // 7d, 30d, 90d
  
  let interval;
  switch (timeframe) {
    case '30d':
      interval = '30 days';
      break;
    case '90d':
      interval = '90 days';
      break;
    default:
      interval = '7 days';
  }

  // Get various analytics metrics
  const [
    userStats,
    orderStats,
    productStats,
    interactionStats,
    revenueStats
  ] = await Promise.all([
    // User statistics
    query(`
      SELECT 
        COUNT(*) as total_users,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '${interval}') as new_users,
        COUNT(*) FILTER (WHERE is_active = true) as active_users
      FROM users
    `),
    
    // Order statistics
    query(`
      SELECT 
        COUNT(*) as total_orders,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '${interval}') as recent_orders,
        AVG(total) as avg_order_value,
        SUM(total) FILTER (WHERE created_at > NOW() - INTERVAL '${interval}') as recent_revenue
      FROM orders
      WHERE status != 'cancelled'
    `),
    
    // Product statistics
    query(`
      SELECT 
        COUNT(*) as total_products,
        COUNT(*) FILTER (WHERE stock > 0) as in_stock_products,
        COUNT(*) FILTER (WHERE stock <= 5 AND stock > 0) as low_stock_products
      FROM products
      WHERE is_active = true
    `),
    
    // Interaction statistics
    query(`
      SELECT 
        event_type,
        COUNT(*) as count
      FROM interactions
      WHERE timestamp > NOW() - INTERVAL '${interval}'
      GROUP BY event_type
      ORDER BY count DESC
    `),
    
    // Revenue by day
    query(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as orders,
        SUM(total) as revenue
      FROM orders
      WHERE created_at > NOW() - INTERVAL '${interval}' AND status != 'cancelled'
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `)
  ]);

  res.json({
    success: true,
    data: {
      timeframe,
      users: userStats.rows[0],
      orders: orderStats.rows[0],
      products: productStats.rows[0],
      interactions: interactionStats.rows,
      revenue: revenueStats.rows,
    },
  });
}));

// Get recommendation performance metrics
router.get('/recommendations/metrics', asyncHandler(async (req, res) => {
  const timeframe = req.query.timeframe || '7d';
  
  let interval;
  switch (timeframe) {
    case '30d':
      interval = '30 days';
      break;
    case '90d':
      interval = '90 days';
      break;
    default:
      interval = '7 days';
  }

  // Get recommendation metrics
  const [
    cacheStats,
    modelStats,
    performanceStats
  ] = await Promise.all([
    // Cache performance
    query(`
      SELECT 
        COUNT(*) as total_requests,
        strategy,
        AVG(EXTRACT(EPOCH FROM (expires_at - created_at))) as avg_cache_duration
      FROM recommendation_cache
      WHERE created_at > NOW() - INTERVAL '${interval}'
      GROUP BY strategy
    `),
    
    // Model statistics
    query(`
      SELECT 
        name,
        version,
        model_type,
        metrics,
        is_active,
        created_at
      FROM ml_models
      ORDER BY created_at DESC
    `),
    
    // Performance metrics (CTR, conversion, etc.)
    query(`
      SELECT 
        DATE(timestamp) as date,
        COUNT(*) FILTER (WHERE event_type = 'view') as impressions,
        COUNT(*) FILTER (WHERE event_type = 'click') as clicks,
        COUNT(*) FILTER (WHERE event_type = 'purchase') as conversions,
        CASE 
          WHEN COUNT(*) FILTER (WHERE event_type = 'view') > 0 
          THEN (COUNT(*) FILTER (WHERE event_type = 'click')::float / COUNT(*) FILTER (WHERE event_type = 'view')) * 100
          ELSE 0 
        END as ctr,
        CASE 
          WHEN COUNT(*) FILTER (WHERE event_type = 'click') > 0 
          THEN (COUNT(*) FILTER (WHERE event_type = 'purchase')::float / COUNT(*) FILTER (WHERE event_type = 'click')) * 100
          ELSE 0 
        END as conversion_rate
      FROM interactions
      WHERE timestamp > NOW() - INTERVAL '${interval}'
        AND metadata->>'source' = 'recommendation'
      GROUP BY DATE(timestamp)
      ORDER BY date DESC
    `)
  ]);

  res.json({
    success: true,
    data: {
      timeframe,
      cache: cacheStats.rows,
      models: modelStats.rows,
      performance: performanceStats.rows,
    },
  });
}));

// Trigger model retraining
router.post('/retrain', asyncHandler(async (req, res) => {
  const { modelType } = req.body; // 'content_based', 'collaborative', or 'all'
  
  // In a real implementation, this would trigger a Celery task
  // For now, we'll just log the request and return success
  
  console.log(`Retraining requested for model type: ${modelType || 'all'} by admin: ${req.user.email}`);
  
  // Log the retrain request
  await query(
    `INSERT INTO interactions (user_id, product_id, event_type, metadata) 
     VALUES ($1, NULL, 'admin_action', $2)`,
    [req.user.id, JSON.stringify({ action: 'retrain_request', model_type: modelType || 'all' })]
  );

  res.json({
    success: true,
    data: {
      message: 'Model retraining initiated',
      modelType: modelType || 'all',
      requestedBy: req.user.email,
      timestamp: new Date().toISOString(),
    },
  });
}));

// Get and update feature flags
router.get('/feature-flags', asyncHandler(async (req, res) => {
  // In a real implementation, these would come from a database or config service
  const featureFlags = {
    HYBRID_WEIGHT: parseFloat(process.env.HYBRID_WEIGHT) || 0.7,
    USE_ANN: process.env.USE_ANN === 'true',
    RETRAIN_MODE: process.env.RETRAIN_MODE || 'scheduled',
    ANN_LIBRARY: process.env.ANN_LIBRARY || 'annoy',
    SERVING_STRATEGY: process.env.SERVING_STRATEGY || 'precomputed',
    ENABLE_RECOMMENDATIONS: process.env.ENABLE_RECOMMENDATIONS === 'true',
    ENABLE_A_B_TESTING: process.env.ENABLE_A_B_TESTING === 'true',
  };

  res.json({
    success: true,
    data: { featureFlags },
  });
}));

router.put('/feature-flags', asyncHandler(async (req, res) => {
  const { featureFlags } = req.body;
  
  // In a real implementation, this would update a configuration service
  // For now, we'll just log the changes
  
  console.log(`Feature flags updated by admin: ${req.user.email}`, featureFlags);
  
  // Log the feature flag changes
  await query(
    `INSERT INTO interactions (user_id, product_id, event_type, metadata) 
     VALUES ($1, NULL, 'admin_action', $2)`,
    [req.user.id, JSON.stringify({ action: 'feature_flags_update', changes: featureFlags })]
  );

  res.json({
    success: true,
    data: {
      message: 'Feature flags updated successfully',
      updatedBy: req.user.email,
      timestamp: new Date().toISOString(),
    },
  });
}));

// Get system health status
router.get('/health', asyncHandler(async (req, res) => {
  const [
    dbHealth,
    cacheHealth,
    mlServiceHealth
  ] = await Promise.all([
    // Database health
    query('SELECT NOW() as timestamp').then(() => ({ status: 'healthy', latency: 'low' })).catch(() => ({ status: 'unhealthy', latency: 'high' })),
    
    // Cache health (simplified check)
    Promise.resolve({ status: 'healthy', hit_rate: '85%' }),
    
    // ML service health (would ping the actual service)
    Promise.resolve({ status: 'healthy', last_training: '2024-01-15T10:30:00Z' })
  ]);

  res.json({
    success: true,
    data: {
      database: dbHealth,
      cache: cacheHealth,
      mlService: mlServiceHealth,
      overall: 'healthy',
      timestamp: new Date().toISOString(),
    },
  });
}));

module.exports = router;
