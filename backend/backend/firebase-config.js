const admin = require('firebase-admin');
const path = require('path');
const winston = require('winston');
require('dotenv').config();

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    new winston.transports.File({ 
      filename: process.env.LOG_FILE || './logs/app.log' 
    })
  ]
});

const serviceAccountPath = path.join(__dirname, 'serviceAccountKey.json');

try {
  const serviceAccount = require(serviceAccountPath);
  
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: process.env.FIREBASE_DATABASE_URL
  });

  logger.info('✓ Firebase Admin SDK initialized');
} catch (error) {
  logger.error('✗ Firebase initialization error:', error.message);
  console.error('\n⚠️  MAKE SURE: serviceAccountKey.json is in backend folder!\n');
  process.exit(1);
}

const db = admin.database();

module.exports = { admin, db, logger };
