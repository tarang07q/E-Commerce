# Intelligent Product Recommendation System

A production-ready e-commerce platform with advanced ML-powered product recommendations.

## 🏗️ Architecture Overview

This system implements a hybrid recommendation engine combining:
- **Content-based filtering** (TF-IDF + ANN)
- **Collaborative filtering** (LightFM)
- **Business rules** (stock, promotions, freshness)

## 📁 Repository Structure

```
/
├── frontend-nextjs/          # Next.js + TypeScript + Tailwind frontend
├── backend-api/             # Node.js/Express core API
├── ml-service/              # Flask ML recommendation service
├── infra/                   # Docker, K8s, Helm configurations
├── ops/                     # CI/CD scripts and deployment
├── docs/                    # Architecture and decision documentation
├── docker-compose.yml       # Local development setup
└── README.md                # This file
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+
- Python 3.9+
- PostgreSQL 14+

### Local Development Setup

1. **Clone and setup environment**
```bash
git clone <repo-url>
cd E-Commerce
cp .env.example .env
# Edit .env with your configuration
```

2. **Start services with Docker Compose**
```bash
docker-compose up -d
```

3. **Initialize database**
```bash
npm run db:migrate
npm run db:seed
```

4. **Start development servers**
```bash
# Terminal 1: Backend API
cd backend-api
npm install
npm run dev

# Terminal 2: Frontend
cd frontend-nextjs
npm install
npm run dev

# Terminal 3: ML Service
cd ml-service
pip install -r requirements.txt
python app.py
```

## 🔧 Environment Variables

Create a `.env` file with the following variables:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/ecommerce
REDIS_URL=redis://localhost:6379

# Authentication
JWT_SECRET=your-jwt-secret-here
JWT_REFRESH_SECRET=your-refresh-secret-here

# ML Service
ML_SERVICE_URL=http://localhost:5001
MLFLOW_TRACKING_URI=http://localhost:5000

# Feature Flags
HYBRID_WEIGHT=0.7
USE_ANN=true
RETRAIN_MODE=scheduled
```

## 📊 Key Features

### Phase 1 - Core E-commerce (MVP)
- [x] User authentication (JWT + refresh tokens)
- [x] Product catalog with search
- [x] Shopping cart functionality
- [x] Order management
- [x] Dark/light theme toggle
- [x] Responsive design

### Phase 2 - Content-Based Recommendations
- [ ] TF-IDF product embeddings
- [ ] Item-item similarity service
- [ ] ANN search (FAISS/Annoy)

### Phase 3 - Collaborative Filtering
- [ ] LightFM model training
- [ ] User-item interaction tracking
- [ ] Personalized recommendations

### Phase 4 - Hybrid System
- [ ] Score combination algorithms
- [ ] Business rule integration
- [ ] A/B testing framework

## 🧪 Testing

```bash
# Unit tests
npm test                    # Backend tests
cd frontend-nextjs && npm test  # Frontend tests
cd ml-service && pytest    # ML service tests

# Integration tests
npm run test:integration

# E2E tests
npm run test:e2e
```

## 📈 Monitoring & Analytics

- **Metrics**: CTR, conversion rate, precision@K, NDCG@K
- **Monitoring**: Prometheus + Grafana
- **Logging**: Structured JSON logs
- **Error tracking**: Sentry integration

## 🔄 ML Pipeline

1. **Data Collection**: User interactions tracked in real-time
2. **Feature Engineering**: TF-IDF + categorical features
3. **Model Training**: Scheduled batch jobs (daily/weekly)
4. **Model Serving**: Online prediction + precomputed recommendations
5. **Evaluation**: A/B testing + offline metrics

## 📚 Documentation

- [Architecture Decisions](docs/DECISION_POINTS.md)
- [API Documentation](docs/API.md)
- [ML Pipeline Guide](docs/ML_PIPELINE.md)
- [Deployment Guide](docs/DEPLOYMENT.md)

## 🚧 TODOs & Future Enhancements

- [ ] Real-time personalization
- [ ] Session-based recommendations
- [ ] Two-tower deep learning models
- [ ] Multi-armed bandits for exploration
- [ ] SHAP explainability
- [ ] GDPR compliance tools

## 🤝 Contributing

1. Check [DECISION_POINTS.md](docs/DECISION_POINTS.md) for architectural decisions
2. Follow the established patterns and conventions
3. Add tests for new features
4. Update documentation as needed

## 📄 License

MIT License - see LICENSE file for details
