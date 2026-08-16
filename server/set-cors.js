const admin = require('firebase-admin');
const serviceAccount = require('../vault-f3d47-firebase-adminsdk-fbsvc-36b56fe578.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: 'vault-f3d47.firebasestorage.app' // From your error message
  });
}

const bucket = admin.storage().bucket();

async function setCors() {
  try {
    console.log('Setting CORS policy for Firebase Storage...');
    await bucket.setCorsConfiguration([
      {
        origin: ['*'], // Allows all origins, you can restrict to ['http://localhost:3000'] in production
        method: ['GET', 'HEAD', 'OPTIONS'],
        responseHeader: ['Content-Type', 'Authorization', 'Content-Length', 'User-Agent', 'x-goog-resumable'],
        maxAgeSeconds: 3600,
      },
    ]);
    console.log('CORS policy set successfully!');
  } catch (error) {
    console.error('Error setting CORS:', error);
  } finally {
    process.exit(0);
  }
}

setCors();
