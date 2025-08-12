-- Database initialization script
-- This script is run when the PostgreSQL container starts

-- Create the main ecommerce database (if not exists)
SELECT 'CREATE DATABASE ecommerce'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ecommerce')\gexec

-- Create the MLflow database (if not exists)
SELECT 'CREATE DATABASE mlflow'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'mlflow')\gexec

-- Connect to ecommerce database and run schema
\c ecommerce;

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Note: The full schema will be applied via migrations
-- This is just the basic setup for Docker initialization
