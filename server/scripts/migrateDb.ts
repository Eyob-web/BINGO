// server/scripts/migrateDb.ts
import * as fs from 'fs';
import * as path from 'path';
import { pool } from '../src/config/db';

async function migrate() {
  const candidatePaths = [
    path.resolve(process.cwd(), 'src/models/schema.sql'),
    path.resolve(__dirname, '../src/models/schema.sql'),
    path.resolve(__dirname, '../../src/models/schema.sql'),
  ];
  const schemaPath = candidatePaths.find((candidate) => fs.existsSync(candidate));
  if (!schemaPath) {
    throw new Error(`Could not locate schema.sql. Checked: ${candidatePaths.join(', ')}`);
  }
  const sql = fs.readFileSync(schemaPath, 'utf-8');

  console.log('🔄 Running database migrations...');
  try {
    await pool.query(sql);
    console.log('✅ Database schema migrated successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

migrate();
