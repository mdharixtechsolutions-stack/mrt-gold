/**
 * MRT Gold - Database Configuration Module
 * Exports environment settings and MySQL pool parameters.
 */
import dotenv from 'dotenv';
dotenv.config();

export const dbConfig = {
  host: process.env.MYSQL_HOST || process.env.DB_HOST || 'localhost',
  user: process.env.MYSQL_USER || process.env.DB_USER || 'root',
  password: process.env.MYSQL_PASSWORD || process.env.DB_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || process.env.DB_NAME || 'MRT Gold_db',
  port: Number(process.env.MYSQL_PORT || process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 3000
};

export const appConfig = {
  port: Number(process.env.PORT || process.env.BACKEND_PORT) || 3000,
  jwtSecret: process.env.MRT GOLD_JWT_SECRET || process.env.PAWN360_JWT_SECRET || 'MRT Gold_secure_default_secret_key_2026',
  statutorySafeLtvPercent: 75,
  govtInterestCapAnnual: 12.0
};

export default {
  dbConfig,
  appConfig
};
