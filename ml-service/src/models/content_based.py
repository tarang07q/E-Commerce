"""
Content-based recommendation model using TF-IDF and cosine similarity
"""

import os
import pickle
import logging
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.preprocessing import StandardScaler
import joblib
import json

# CHOICE_POINT: ANN library selection for similarity search
# Default: Use exact cosine similarity for <10K products, Annoy for larger datasets
try:
    from annoy import AnnoyIndex
    ANNOY_AVAILABLE = True
except ImportError:
    ANNOY_AVAILABLE = False
    logging.warning("Annoy not available, using exact similarity search")

from ..utils.database import get_products_for_content_based, update_model_metadata

logger = logging.getLogger(__name__)

class ContentBasedRecommender:
    """Content-based recommender using TF-IDF and product features"""
    
    def __init__(self, use_ann=False, n_trees=10):
        self.vectorizer = None
        self.feature_matrix = None
        self.product_ids = None
        self.product_features = None
        self.scaler = StandardScaler()
        self.use_ann = use_ann and ANNOY_AVAILABLE
        self.ann_index = None
        self.n_trees = n_trees
        self.model_version = "1.0.0"
        
    def preprocess_text(self, text):
        """Preprocess text for TF-IDF"""
        if not text:
            return ""
        
        # Convert to lowercase and handle None values
        text = str(text).lower()
        
        # Basic text cleaning (can be enhanced with NLTK)
        import re
        text = re.sub(r'[^a-zA-Z0-9\s]', ' ', text)
        text = re.sub(r'\s+', ' ', text).strip()
        
        return text
    
    def extract_features(self, products_df):
        """Extract and combine features from products"""
        features = []
        
        for _, product in products_df.iterrows():
            # Combine text features
            text_features = []
            
            # Title and description
            text_features.append(self.preprocess_text(product.get('title', '')))
            text_features.append(self.preprocess_text(product.get('description', '')))
            
            # Category
            text_features.append(self.preprocess_text(product.get('category', '')))
            
            # Tags
            if product.get('tags'):
                if isinstance(product['tags'], list):
                    text_features.extend([self.preprocess_text(tag) for tag in product['tags']])
                else:
                    text_features.append(self.preprocess_text(str(product['tags'])))
            
            # JSON features from features column
            if product.get('features'):
                try:
                    if isinstance(product['features'], str):
                        features_dict = json.loads(product['features'])
                    else:
                        features_dict = product['features']
                    
                    for key, value in features_dict.items():
                        text_features.append(f"{key}_{self.preprocess_text(str(value))}")
                except (json.JSONDecodeError, TypeError):
                    pass
            
            # Additional features from product_features table
            if product.get('additional_features'):
                text_features.append(self.preprocess_text(product['additional_features']))
            
            # Combine all text features
            combined_text = ' '.join(filter(None, text_features))
            features.append(combined_text)
        
        return features
    
    def train(self, min_df=1, max_df=0.95, max_features=5000):
        """Train the content-based model"""
        logger.info("Starting content-based model training...")
        
        # Get products data
        products_data = get_products_for_content_based()
        if not products_data:
            raise ValueError("No products found for training")
        
        products_df = pd.DataFrame(products_data)
        logger.info(f"Training on {len(products_df)} products")
        
        # Store product information
        self.product_ids = products_df['id'].tolist()
        self.product_features = products_df[['id', 'title', 'category', 'price']].to_dict('records')
        
        # Extract text features
        text_features = self.extract_features(products_df)
        
        # Create TF-IDF matrix
        self.vectorizer = TfidfVectorizer(
            min_df=min_df,
            max_df=max_df,
            max_features=max_features,
            stop_words='english',
            ngram_range=(1, 2)  # Include bigrams
        )
        
        self.feature_matrix = self.vectorizer.fit_transform(text_features)
        logger.info(f"TF-IDF matrix shape: {self.feature_matrix.shape}")
        
        # Build ANN index if requested and available
        if self.use_ann and self.feature_matrix.shape[0] > 1000:
            self._build_ann_index()
        
        # Calculate some basic metrics
        metrics = {
            'n_products': len(products_df),
            'n_features': self.feature_matrix.shape[1],
            'sparsity': 1.0 - (self.feature_matrix.nnz / (self.feature_matrix.shape[0] * self.feature_matrix.shape[1])),
            'use_ann': self.use_ann,
            'model_version': self.model_version
        }
        
        logger.info(f"Model training completed. Metrics: {metrics}")
        return metrics
    
    def _build_ann_index(self):
        """Build Annoy index for approximate nearest neighbor search"""
        if not ANNOY_AVAILABLE:
            logger.warning("Annoy not available, skipping ANN index building")
            return
        
        logger.info("Building Annoy index for ANN search...")
        
        # Convert sparse matrix to dense for Annoy
        dense_matrix = self.feature_matrix.toarray()
        n_features = dense_matrix.shape[1]
        
        # Create Annoy index
        self.ann_index = AnnoyIndex(n_features, 'angular')  # Angular = cosine distance
        
        # Add all items to the index
        for i, vector in enumerate(dense_matrix):
            self.ann_index.add_item(i, vector)
        
        # Build the index
        self.ann_index.build(self.n_trees)
        logger.info(f"Annoy index built with {self.n_trees} trees")
    
    def get_similar_products(self, product_id, top_n=10, exclude_self=True):
        """Get similar products for a given product"""
        if product_id not in self.product_ids:
            raise ValueError(f"Product {product_id} not found in trained model")
        
        product_idx = self.product_ids.index(product_id)
        
        if self.use_ann and self.ann_index:
            # Use Annoy for approximate search
            similar_indices, similarities = self.ann_index.get_nns_by_item(
                product_idx, 
                top_n + (1 if exclude_self else 0), 
                include_distances=True
            )
            
            # Convert distances to similarities (Annoy returns distances)
            similarities = [1 - dist for dist in similarities]
            
        else:
            # Use exact cosine similarity
            product_vector = self.feature_matrix[product_idx]
            similarities = cosine_similarity(product_vector, self.feature_matrix).flatten()
            
            # Get top similar products
            similar_indices = similarities.argsort()[::-1][:top_n + (1 if exclude_self else 0)]
            similarities = similarities[similar_indices]
        
        # Prepare results
        results = []
        for idx, similarity in zip(similar_indices, similarities):
            if exclude_self and idx == product_idx:
                continue
            
            if len(results) >= top_n:
                break
            
            product_info = self.product_features[idx].copy()
            product_info['similarity_score'] = float(similarity)
            results.append(product_info)
        
        return results
    
    def get_recommendations_for_user_items(self, user_product_ids, top_n=10, diversity_weight=0.1):
        """Get recommendations based on user's interaction history"""
        if not user_product_ids:
            return []
        
        # Filter valid product IDs
        valid_product_ids = [pid for pid in user_product_ids if pid in self.product_ids]
        if not valid_product_ids:
            return []
        
        # Get similarities for each user product
        all_similarities = {}
        
        for product_id in valid_product_ids:
            similar_products = self.get_similar_products(product_id, top_n=top_n*2)
            
            for product in similar_products:
                pid = product['id']
                if pid not in user_product_ids:  # Don't recommend already interacted products
                    if pid not in all_similarities:
                        all_similarities[pid] = []
                    all_similarities[pid].append(product['similarity_score'])
        
        # Aggregate similarities (average with diversity consideration)
        recommendations = []
        for product_id, scores in all_similarities.items():
            # Average similarity score
            avg_score = np.mean(scores)
            
            # Diversity bonus (products similar to fewer user items get slight boost)
            diversity_bonus = diversity_weight * (1.0 - len(scores) / len(valid_product_ids))
            final_score = avg_score + diversity_bonus
            
            # Get product info
            product_idx = self.product_ids.index(product_id)
            product_info = self.product_features[product_idx].copy()
            product_info['similarity_score'] = float(final_score)
            product_info['recommendation_reason'] = f"Similar to {len(scores)} of your items"
            
            recommendations.append(product_info)
        
        # Sort by final score and return top N
        recommendations.sort(key=lambda x: x['similarity_score'], reverse=True)
        return recommendations[:top_n]
    
    def save_model(self, model_dir='models'):
        """Save the trained model"""
        os.makedirs(model_dir, exist_ok=True)
        
        model_path = os.path.join(model_dir, f'content_based_v{self.model_version}.pkl')
        
        # Prepare model data
        model_data = {
            'vectorizer': self.vectorizer,
            'feature_matrix': self.feature_matrix,
            'product_ids': self.product_ids,
            'product_features': self.product_features,
            'model_version': self.model_version,
            'use_ann': self.use_ann
        }
        
        # Save main model
        with open(model_path, 'wb') as f:
            pickle.dump(model_data, f)
        
        # Save Annoy index separately if it exists
        if self.ann_index:
            ann_path = os.path.join(model_dir, f'content_based_ann_v{self.model_version}.ann')
            self.ann_index.save(ann_path)
        
        logger.info(f"Model saved to {model_path}")
        return model_path
    
    def load_model(self, model_path):
        """Load a trained model"""
        with open(model_path, 'rb') as f:
            model_data = pickle.load(f)
        
        self.vectorizer = model_data['vectorizer']
        self.feature_matrix = model_data['feature_matrix']
        self.product_ids = model_data['product_ids']
        self.product_features = model_data['product_features']
        self.model_version = model_data.get('model_version', '1.0.0')
        self.use_ann = model_data.get('use_ann', False)
        
        # Load Annoy index if it exists
        if self.use_ann:
            ann_path = model_path.replace('.pkl', '.ann')
            if os.path.exists(ann_path):
                n_features = self.feature_matrix.shape[1]
                self.ann_index = AnnoyIndex(n_features, 'angular')
                self.ann_index.load(ann_path)
        
        logger.info(f"Model loaded from {model_path}")
    
    def get_model_info(self):
        """Get model information"""
        return {
            'model_type': 'content_based',
            'version': self.model_version,
            'n_products': len(self.product_ids) if self.product_ids else 0,
            'n_features': self.feature_matrix.shape[1] if self.feature_matrix is not None else 0,
            'use_ann': self.use_ann,
            'ann_available': ANNOY_AVAILABLE
        }
