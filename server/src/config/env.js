const dotenv = require('dotenv');
const path = require('path');

// Load .env from the project root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const env = {
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  PORT: parseInt(process.env.PORT, 10) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',

  // Email service config (Brevo)
  BREVO_API_KEY: process.env.BREVO_API_KEY || null,
  EMAIL_FROM: process.env.EMAIL_FROM || null,

  // Admin email (optional; auto-promoted to admin role on register/login)
  ADMIN_EMAIL: process.env.ADMIN_EMAIL
    ? process.env.ADMIN_EMAIL.trim().toLowerCase()
    : null,
};

// Validate required variables
const required = ['MONGODB_URI', 'JWT_SECRET'];
for (const key of required) {
  if (!env[key]) {
    console.error(`❌ Missing required environment variable: ${key}`);
    console.error(`   Please configure it in your root .env file or deployment environment.`);
    process.exit(1);
  }
}

module.exports = env;
