"""
Database utilities for ML service
"""

import os
import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool
import logging

logger = logging.getLogger(__name__)

# Global connection pool
connection_pool = None

def init_db():
    """Initialize database connection pool"""
    global connection_pool
    
    database_url = os.getenv('DATABASE_URL')
    if not database_url:
        raise ValueError("DATABASE_URL environment variable is required")
    
    try:
        # Create connection pool
        connection_pool = ThreadedConnectionPool(
            minconn=1,
            maxconn=10,
            dsn=database_url
        )
        
        # Test connection
        with get_db_connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("SELECT 1")
                
        logger.info("Database connection pool initialized successfully")
        
    except Exception as e:
        logger.error(f"Failed to initialize database: {e}")
        raise

def get_db_connection():
    """Get a database connection from the pool"""
    if connection_pool is None:
        raise RuntimeError("Database not initialized. Call init_db() first.")
    
    return connection_pool.getconn()

def return_db_connection(conn):
    """Return a connection to the pool"""
    if connection_pool is not None:
        connection_pool.putconn(conn)

class DatabaseManager:
    """Context manager for database operations"""
    
    def __init__(self):
        self.conn = None
        self.cursor = None
    
    def __enter__(self):
        self.conn = get_db_connection()
        self.cursor = self.conn.cursor(cursor_factory=RealDictCursor)
        return self.cursor
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type is not None:
            self.conn.rollback()
        else:
            self.conn.commit()
        
        if self.cursor:
            self.cursor.close()
        
        if self.conn:
            return_db_connection(self.conn)

def execute_query(query, params=None, fetch_one=False, fetch_all=True):
    """Execute a database query and return results"""
    try:
        with DatabaseManager() as cursor:
            cursor.execute(query, params)
            
            if fetch_one:
                return cursor.fetchone()
            elif fetch_all:
                return cursor.fetchall()
            else:
                return cursor.rowcount
                
    except Exception as e:
        logger.error(f"Database query error: {e}")
        logger.error(f"Query: {query}")
        logger.error(f"Params: {params}")
        raise

def get_products_for_content_based():
    """Get all products with their features for content-based filtering"""
    query = """
    SELECT 
        p.id,
        p.title,
        p.description,
        p.category,
        p.tags,
        p.features,
        p.price,
        string_agg(pf.feature_key || ':' || pf.feature_value, ' ') as additional_features
    FROM products p
    LEFT JOIN product_features pf ON p.id = pf.product_id
    WHERE p.is_active = true
    GROUP BY p.id, p.title, p.description, p.category, p.tags, p.features, p.price
    ORDER BY p.created_at DESC
    """
    
    return execute_query(query)

def get_user_interactions():
    """Get user interactions for collaborative filtering"""
    query = """
    SELECT 
        user_id,
        product_id,
        event_type,
        event_value,
        timestamp
    FROM interactions
    WHERE user_id IS NOT NULL
    ORDER BY timestamp DESC
    """
    
    return execute_query(query)

def get_user_interaction_matrix():
    """Get user-item interaction matrix with weighted scores"""
    query = """
    SELECT 
        user_id,
        product_id,
        SUM(
            CASE event_type
                WHEN 'view' THEN 1
                WHEN 'click' THEN 2
                WHEN 'add_to_cart' THEN 3
                WHEN 'purchase' THEN 5
                ELSE 1
            END * event_value
        ) as interaction_score
    FROM interactions
    WHERE user_id IS NOT NULL
    GROUP BY user_id, product_id
    HAVING SUM(
        CASE event_type
            WHEN 'view' THEN 1
            WHEN 'click' THEN 2
            WHEN 'add_to_cart' THEN 3
            WHEN 'purchase' THEN 5
            ELSE 1
        END * event_value
    ) > 0
    ORDER BY interaction_score DESC
    """
    
    return execute_query(query)

def get_product_by_id(product_id):
    """Get a single product by ID"""
    query = """
    SELECT 
        id, title, description, category, tags, features, price
    FROM products
    WHERE id = %s AND is_active = true
    """
    
    return execute_query(query, (product_id,), fetch_one=True)

def get_user_purchase_history(user_id, limit=50):
    """Get user's purchase history"""
    query = """
    SELECT DISTINCT product_id
    FROM interactions
    WHERE user_id = %s AND event_type = 'purchase'
    ORDER BY timestamp DESC
    LIMIT %s
    """
    
    return execute_query(query, (user_id, limit))

def log_recommendation_request(user_id, strategy, product_ids, metadata=None):
    """Log a recommendation request for analytics"""
    query = """
    INSERT INTO interactions (user_id, product_id, event_type, metadata)
    VALUES (%s, NULL, 'recommendation_request', %s)
    """
    
    log_data = {
        'strategy': strategy,
        'recommended_products': product_ids,
        'metadata': metadata or {}
    }
    
    try:
        execute_query(query, (user_id, log_data), fetch_all=False)
    except Exception as e:
        logger.error(f"Failed to log recommendation request: {e}")

def update_model_metadata(model_name, version, model_type, metrics, file_path):
    """Update ML model metadata in database"""
    query = """
    INSERT INTO ml_models (name, version, model_type, metrics, file_path, is_active)
    VALUES (%s, %s, %s, %s, %s, true)
    ON CONFLICT (name, version) 
    DO UPDATE SET 
        metrics = EXCLUDED.metrics,
        file_path = EXCLUDED.file_path,
        is_active = EXCLUDED.is_active
    """
    
    return execute_query(
        query, 
        (model_name, version, model_type, metrics, file_path),
        fetch_all=False
    )

def get_active_model(model_type):
    """Get the active model for a given type"""
    query = """
    SELECT name, version, file_path, metrics
    FROM ml_models
    WHERE model_type = %s AND is_active = true
    ORDER BY created_at DESC
    LIMIT 1
    """
    
    return execute_query(query, (model_type,), fetch_one=True)
