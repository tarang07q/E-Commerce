# API Documentation

## Base URLs
- **Backend API**: `http://localhost:3001/api`
- **ML Service**: `http://localhost:5001/ml`

## Authentication

All authenticated endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer <jwt_token>
```

### Auth Endpoints

#### POST /api/auth/register
Register a new user account.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe",
      "role": "customer"
    },
    "accessToken": "jwt_token",
    "refreshToken": "refresh_token"
  }
}
```

#### POST /api/auth/login
Authenticate user and get tokens.

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepassword"
}
```

#### POST /api/auth/refresh
Refresh access token using refresh token.

**Request Body:**
```json
{
  "refreshToken": "refresh_token"
}
```

#### POST /api/auth/logout
Logout user and invalidate tokens.

---

## Product Endpoints

#### GET /api/products
Get paginated list of products with optional filtering.

**Query Parameters:**
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 20)
- `search` (string): Search query
- `category` (string): Filter by category
- `minPrice` (number): Minimum price filter
- `maxPrice` (number): Maximum price filter
- `sortBy` (string): Sort field (price, title, created_at)
- `sortOrder` (string): asc or desc

**Response:**
```json
{
  "success": true,
  "data": {
    "products": [...],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 150,
      "pages": 8
    }
  }
}
```

#### GET /api/products/:id
Get single product details.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "title": "Product Name",
    "description": "Product description",
    "price": 29.99,
    "category": "electronics",
    "tags": ["tag1", "tag2"],
    "images": ["url1", "url2"],
    "stock": 100,
    "features": {
      "brand": "BrandName",
      "color": "Blue"
    }
  }
}
```

---

## Cart & Order Endpoints

#### GET /api/cart
Get current user's cart. (Authenticated)

#### POST /api/cart
Add item to cart. (Authenticated)

**Request Body:**
```json
{
  "productId": "uuid",
  "quantity": 2
}
```

#### PUT /api/cart/:itemId
Update cart item quantity. (Authenticated)

#### DELETE /api/cart/:itemId
Remove item from cart. (Authenticated)

#### POST /api/orders
Create new order from cart. (Authenticated)

**Request Body:**
```json
{
  "shippingAddress": {
    "street": "123 Main St",
    "city": "City",
    "state": "State",
    "zipCode": "12345",
    "country": "Country"
  },
  "paymentMethod": "credit_card"
}
```

---

## ML Recommendation Endpoints

#### POST /ml/recommend
Get personalized recommendations for a user.

**Request Body:**
```json
{
  "userId": "uuid",
  "sessionItems": ["product_id1", "product_id2"],
  "topN": 10,
  "strategy": "hybrid"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "recommendations": [
      {
        "productId": "uuid",
        "score": 0.95,
        "reason": "Users who bought X also bought this",
        "strategy": "collaborative"
      }
    ],
    "metadata": {
      "strategy": "hybrid",
      "modelVersion": "v1.2.3",
      "generatedAt": "2024-01-15T10:30:00Z"
    }
  }
}
```

#### GET /ml/content-recommend
Get content-based recommendations for a product.

**Query Parameters:**
- `productId` (string): Product ID for similarity
- `top` (number): Number of recommendations (default: 5)

#### POST /ml/feedback
Record user interaction for model training.

**Request Body:**
```json
{
  "userId": "uuid",
  "productId": "uuid",
  "event": "view|click|add_to_cart|purchase",
  "value": 1,
  "sessionId": "session_uuid"
}
```

---

## Admin Endpoints (Admin Role Required)

#### GET /api/admin/analytics
Get recommendation analytics dashboard data.

#### POST /api/admin/retrain
Trigger model retraining.

#### GET /api/admin/feature-flags
Get current feature flag configuration.

#### PUT /api/admin/feature-flags
Update feature flag configuration.

---

## Error Responses

All endpoints return errors in this format:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": {
      "field": "email",
      "issue": "Invalid email format"
    }
  }
}
```

### Common Error Codes
- `VALIDATION_ERROR`: Invalid input data
- `AUTHENTICATION_ERROR`: Invalid or missing token
- `AUTHORIZATION_ERROR`: Insufficient permissions
- `NOT_FOUND`: Resource not found
- `RATE_LIMIT_EXCEEDED`: Too many requests
- `INTERNAL_ERROR`: Server error
