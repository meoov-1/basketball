const admin = require('firebase-admin');
const path = require('path');
const winston = require('winston');
require('dotenv').config();

// Logger setup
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

// Initialize Firebase Admin SDK
const serviceAccountPath = path.join(__dirname, 'serviceAccountKey.json');

try {
  const serviceAccount = require(serviceAccountPath);
  
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: process.env.FIREBASE_PROJECT_ID
  });

  logger.info('✓ Firebase Admin SDK initialized');
  logger.info(`Project ID: ${process.env.FIREBASE_PROJECT_ID}`);
  logger.info('✓ Using Firestore Database');
} catch (error) {
  logger.error('✗ Firebase initialization error:', error.message);
  console.error('\n⚠️  MAKE SURE: serviceAccountKey.json is in backend folder!\n');
  process.exit(1);
}

// Initialize Firestore
const db = admin.firestore();

// Firestore settings
db.settings({
  ignoreUndefinedProperties: true,
  timestampsInSnapshots: true
});

module.exports = { admin, db, logger };
