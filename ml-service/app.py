"""
ML Service for E-commerce Recommendation System
Provides content-based and collaborative filtering recommendations
"""

import os
import logging
from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime

from src.api.content_based import content_bp
from src.api.collaborative import collaborative_bp
from src.api.hybrid import hybrid_bp
from src.utils.database import init_db
from src.utils.redis_client import init_redis
from src.utils.logger import setup_logging

# CHOICE_POINT: Flask vs FastAPI vs Django REST
# Selected Flask for simplicity and ML ecosystem compatibility
# Tradeoffs: Flask is simpler but FastAPI offers better async support
# See DECISION_POINTS.md for full analysis

def create_app():
    app = Flask(__name__)
    
    # Configuration
    app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'dev-secret-key')
    app.config['DEBUG'] = os.getenv('FLASK_DEBUG', 'False').lower() == 'true'
    
    # Setup CORS
    CORS(app, origins=os.getenv('CORS_ORIGIN', 'http://localhost:3000'))
    
    # Setup logging
    setup_logging()
    logger = logging.getLogger(__name__)
    
    # Initialize database and Redis connections
    try:
        init_db()
        init_redis()
        logger.info("Database and Redis connections initialized")
    except Exception as e:
        logger.error(f"Failed to initialize connections: {e}")
        raise
    
    # Register blueprints
    app.register_blueprint(content_bp, url_prefix='/ml/content')
    app.register_blueprint(collaborative_bp, url_prefix='/ml/collaborative')
    app.register_blueprint(hybrid_bp, url_prefix='/ml')
    
    # Health check endpoint
    @app.route('/health')
    def health_check():
        return jsonify({
            'status': 'healthy',
            'service': 'ml-service',
            'timestamp': datetime.utcnow().isoformat(),
            'version': '1.0.0'
        })
    
    # Service info endpoint
    @app.route('/ml/info')
    def service_info():
        return jsonify({
            'service': 'E-commerce ML Recommendation Service',
            'version': '1.0.0',
            'features': [
                'Content-based filtering (TF-IDF)',
                'Collaborative filtering (LightFM)',
                'Hybrid recommendations',
                'Real-time inference',
                'Model versioning'
            ],
            'endpoints': {
                'content_based': '/ml/content/recommend',
                'collaborative': '/ml/collaborative/recommend',
                'hybrid': '/ml/recommend',
                'feedback': '/ml/feedback'
            }
        })
    
    # Error handlers
    @app.errorhandler(400)
    def bad_request(error):
        return jsonify({
            'success': False,
            'error': {
                'code': 'BAD_REQUEST',
                'message': 'Invalid request data'
            }
        }), 400
    
    @app.errorhandler(404)
    def not_found(error):
        return jsonify({
            'success': False,
            'error': {
                'code': 'NOT_FOUND',
                'message': 'Endpoint not found'
            }
        }), 404
    
    @app.errorhandler(500)
    def internal_error(error):
        logger.error(f"Internal server error: {error}")
        return jsonify({
            'success': False,
            'error': {
                'code': 'INTERNAL_ERROR',
                'message': 'Internal server error'
            }
        }), 500
    
    # Request logging middleware
    @app.before_request
    def log_request_info():
        logger.info(f"{request.method} {request.url} - {request.remote_addr}")
    
    @app.after_request
    def log_response_info(response):
        logger.info(f"Response: {response.status_code}")
        return response
    
    return app

# Create the Flask app
app = create_app()

if __name__ == '__main__':
    # Development server
    app.run(
        host='0.0.0.0',
        port=int(os.getenv('PORT', 5001)),
        debug=os.getenv('FLASK_DEBUG', 'False').lower() == 'true'
    )
