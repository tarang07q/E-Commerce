-- Sample data for development and testing
-- Run this after schema.sql to populate the database with demo data

-- Insert sample users
INSERT INTO users (id, email, password_hash, first_name, last_name, role, theme) VALUES
('550e8400-e29b-41d4-a716-446655440001', 'admin@example.com', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uDjO', 'Admin', 'User', 'admin', 'dark'),
('550e8400-e29b-41d4-a716-446655440002', 'john@example.com', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uDjO', 'John', 'Doe', 'customer', 'light'),
('550e8400-e29b-41d4-a716-446655440003', 'jane@example.com', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uDjO', 'Jane', 'Smith', 'customer', 'dark'),
('550e8400-e29b-41d4-a716-446655440004', 'bob@example.com', '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj/RK.s5uDjO', 'Bob', 'Johnson', 'customer', 'light');

-- Insert sample products
INSERT INTO products (id, title, description, price, category, tags, images, stock, features) VALUES
('650e8400-e29b-41d4-a716-446655440001', 'Wireless Bluetooth Headphones', 'High-quality wireless headphones with noise cancellation', 99.99, 'electronics', ARRAY['audio', 'wireless', 'bluetooth'], ARRAY['headphones1.jpg', 'headphones2.jpg'], 50, '{"brand": "AudioTech", "color": "Black", "battery_life": "30 hours", "noise_cancellation": true}'),
('650e8400-e29b-41d4-a716-446655440002', 'Smartphone Case', 'Protective case for latest smartphone models', 24.99, 'accessories', ARRAY['phone', 'protection', 'case'], ARRAY['case1.jpg'], 100, '{"brand": "ProtectPro", "color": "Blue", "material": "Silicone", "drop_protection": "6 feet"}'),
('650e8400-e29b-41d4-a716-446655440003', 'Gaming Laptop', 'High-performance laptop for gaming and productivity', 1299.99, 'computers', ARRAY['gaming', 'laptop', 'performance'], ARRAY['laptop1.jpg', 'laptop2.jpg', 'laptop3.jpg'], 15, '{"brand": "GameForce", "processor": "Intel i7", "ram": "16GB", "storage": "512GB SSD", "graphics": "RTX 3060"}'),
('650e8400-e29b-41d4-a716-446655440004', 'Coffee Maker', 'Automatic drip coffee maker with programmable timer', 79.99, 'appliances', ARRAY['coffee', 'kitchen', 'appliance'], ARRAY['coffee1.jpg'], 25, '{"brand": "BrewMaster", "capacity": "12 cups", "programmable": true, "auto_shutoff": true}'),
('650e8400-e29b-41d4-a716-446655440005', 'Running Shoes', 'Lightweight running shoes with advanced cushioning', 129.99, 'sports', ARRAY['running', 'shoes', 'athletic'], ARRAY['shoes1.jpg', 'shoes2.jpg'], 75, '{"brand": "RunFast", "size": "Various", "material": "Mesh", "cushioning": "Advanced Foam"}'),
('650e8400-e29b-41d4-a716-446655440006', 'Desk Lamp', 'LED desk lamp with adjustable brightness and color temperature', 45.99, 'furniture', ARRAY['lighting', 'desk', 'led'], ARRAY['lamp1.jpg'], 40, '{"brand": "BrightDesk", "led_type": "Full Spectrum", "adjustable": true, "usb_charging": true}'),
('650e8400-e29b-41d4-a716-446655440007', 'Yoga Mat', 'Non-slip yoga mat with carrying strap', 34.99, 'sports', ARRAY['yoga', 'fitness', 'exercise'], ARRAY['yoga1.jpg'], 60, '{"brand": "FlexFit", "thickness": "6mm", "material": "TPE", "non_slip": true}'),
('650e8400-e29b-41d4-a716-446655440008', 'Wireless Mouse', 'Ergonomic wireless mouse with precision tracking', 39.99, 'electronics', ARRAY['computer', 'mouse', 'wireless'], ARRAY['mouse1.jpg'], 80, '{"brand": "ClickPro", "dpi": "1600", "battery_life": "12 months", "ergonomic": true}'),
('650e8400-e29b-41d4-a716-446655440009', 'Water Bottle', 'Insulated stainless steel water bottle', 22.99, 'accessories', ARRAY['water', 'bottle', 'insulated'], ARRAY['bottle1.jpg'], 120, '{"brand": "HydroKeep", "capacity": "32oz", "material": "Stainless Steel", "insulation": "24 hours"}'),
('650e8400-e29b-41d4-a716-446655440010', 'Bluetooth Speaker', 'Portable Bluetooth speaker with waterproof design', 69.99, 'electronics', ARRAY['audio', 'speaker', 'bluetooth', 'portable'], ARRAY['speaker1.jpg'], 35, '{"brand": "SoundWave", "waterproof": "IPX7", "battery_life": "20 hours", "bass_boost": true}');

-- Insert product features for ML
INSERT INTO product_features (product_id, feature_key, feature_value, feature_type) VALUES
('650e8400-e29b-41d4-a716-446655440001', 'price_range', 'mid', 'categorical'),
('650e8400-e29b-41d4-a716-446655440001', 'wireless', 'true', 'categorical'),
('650e8400-e29b-41d4-a716-446655440002', 'price_range', 'low', 'categorical'),
('650e8400-e29b-41d4-a716-446655440003', 'price_range', 'high', 'categorical'),
('650e8400-e29b-41d4-a716-446655440003', 'performance', 'high', 'categorical'),
('650e8400-e29b-41d4-a716-446655440004', 'price_range', 'mid', 'categorical'),
('650e8400-e29b-41d4-a716-446655440005', 'price_range', 'mid', 'categorical'),
('650e8400-e29b-41d4-a716-446655440006', 'price_range', 'low', 'categorical'),
('650e8400-e29b-41d4-a716-446655440007', 'price_range', 'low', 'categorical'),
('650e8400-e29b-41d4-a716-446655440008', 'price_range', 'low', 'categorical'),
('650e8400-e29b-41d4-a716-446655440008', 'wireless', 'true', 'categorical'),
('650e8400-e29b-41d4-a716-446655440009', 'price_range', 'low', 'categorical'),
('650e8400-e29b-41d4-a716-446655440010', 'price_range', 'mid', 'categorical'),
('650e8400-e29b-41d4-a716-446655440010', 'wireless', 'true', 'categorical');

-- Insert sample interactions for collaborative filtering
INSERT INTO interactions (user_id, product_id, event_type, event_value, session_id) VALUES
-- John's interactions
('550e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440001', 'view', 1, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440001', 'click', 2, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440001', 'add_to_cart', 3, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440008', 'view', 1, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440003', 'view', 1, uuid_generate_v4()),
-- Jane's interactions
('550e8400-e29b-41d4-a716-446655440003', '650e8400-e29b-41d4-a716-446655440005', 'view', 1, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440003', '650e8400-e29b-41d4-a716-446655440005', 'purchase', 5, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440003', '650e8400-e29b-41d4-a716-446655440007', 'view', 1, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440003', '650e8400-e29b-41d4-a716-446655440007', 'add_to_cart', 3, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440003', '650e8400-e29b-41d4-a716-446655440009', 'view', 1, uuid_generate_v4()),
-- Bob's interactions
('550e8400-e29b-41d4-a716-446655440004', '650e8400-e29b-41d4-a716-446655440003', 'view', 1, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440004', '650e8400-e29b-41d4-a716-446655440003', 'click', 2, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440004', '650e8400-e29b-41d4-a716-446655440008', 'view', 1, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440004', '650e8400-e29b-41d4-a716-446655440008', 'purchase', 5, uuid_generate_v4()),
('550e8400-e29b-41d4-a716-446655440004', '650e8400-e29b-41d4-a716-446655440010', 'view', 1, uuid_generate_v4());

-- Insert sample carts
INSERT INTO carts (id, user_id) VALUES
('750e8400-e29b-41d4-a716-446655440001', '550e8400-e29b-41d4-a716-446655440002'),
('750e8400-e29b-41d4-a716-446655440002', '550e8400-e29b-41d4-a716-446655440003');

-- Insert sample cart items
INSERT INTO cart_items (cart_id, product_id, quantity) VALUES
('750e8400-e29b-41d4-a716-446655440001', '650e8400-e29b-41d4-a716-446655440001', 1),
('750e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440007', 1),
('750e8400-e29b-41d4-a716-446655440002', '650e8400-e29b-41d4-a716-446655440009', 2);

-- Insert sample orders
INSERT INTO orders (id, user_id, order_number, items, subtotal, tax, shipping, total, shipping_address, payment_method, status, payment_status) VALUES
('850e8400-e29b-41d4-a716-446655440001', '550e8400-e29b-41d4-a716-446655440003', 'ORD-2024-001', 
'[{"productId": "650e8400-e29b-41d4-a716-446655440005", "title": "Running Shoes", "price": 129.99, "quantity": 1}]', 
129.99, 10.40, 9.99, 150.38,
'{"street": "123 Main St", "city": "Anytown", "state": "CA", "zipCode": "12345", "country": "USA"}',
'credit_card', 'delivered', 'paid'),
('850e8400-e29b-41d4-a716-446655440002', '550e8400-e29b-41d4-a716-446655440004', 'ORD-2024-002',
'[{"productId": "650e8400-e29b-41d4-a716-446655440008", "title": "Wireless Mouse", "price": 39.99, "quantity": 1}]',
39.99, 3.20, 5.99, 49.18,
'{"street": "456 Oak Ave", "city": "Another City", "state": "NY", "zipCode": "67890", "country": "USA"}',
'paypal', 'shipped', 'paid');

-- Insert sample ML model metadata
INSERT INTO ml_models (name, version, model_type, file_path, metrics, is_active) VALUES
('content_based_tfidf', 'v1.0.0', 'content_based', '/models/content_based_v1.pkl', '{"precision_at_5": 0.65, "recall_at_5": 0.45}', true),
('collaborative_lightfm', 'v1.0.0', 'collaborative', '/models/collaborative_v1.pkl', '{"precision_at_10": 0.72, "auc": 0.85}', true);

-- Note: Password hash is for 'password123' - DO NOT use in production!
