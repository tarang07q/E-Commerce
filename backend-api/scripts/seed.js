#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

async function seedDatabase() {
  try {
    console.log('🌱 Starting database seeding...');
    
    // Read and execute seed.sql
    const seedPath = path.join(__dirname, '../db/seed.sql');
    const seedSql = fs.readFileSync(seedPath, 'utf8');
    
    console.log('📋 Executing seed data...');
    await pool.query(seedSql);
    
    console.log('✅ Database seeding completed successfully!');
    
    // Show summary of seeded data
    const summaryQueries = [
      { name: 'Users', query: 'SELECT COUNT(*) as count FROM users' },
      { name: 'Products', query: 'SELECT COUNT(*) as count FROM products' },
      { name: 'Interactions', query: 'SELECT COUNT(*) as count FROM interactions' },
      { name: 'Orders', query: 'SELECT COUNT(*) as count FROM orders' },
    ];
    
    console.log('📊 Seeded data summary:');
    for (const { name, query } of summaryQueries) {
      const result = await pool.query(query);
      console.log(`  - ${name}: ${result.rows[0].count}`);
    }
    
  } catch (error) {
    console.error('❌ Seeding failed:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run seeding if this script is executed directly
if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase };
