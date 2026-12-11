import path from 'node:path';
import dotenv from 'dotenv';

const envPath = process.env.ENV_FILE
  ? path.resolve(process.env.ENV_FILE)
  : path.resolve(__dirname, '../.env');

dotenv.config({ path: envPath });

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  process.env.JWT_SECRET = 'test-only-jwt-secret-at-least-32-characters-long';
}
