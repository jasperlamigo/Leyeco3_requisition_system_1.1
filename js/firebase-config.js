/**
 * Firebase settings used ONLY by js/firebase-driver.js (Google AI Studio / hosted preview mode).
 * The PHP + MySQL driver on localhost never reads this file.
 *
 * Fill in the values from  Firebase console -> Project settings -> Your apps -> Web app.
 * In Google AI Studio you can instead leave this file as is: the driver also reads a
 * "firebase-applet-config.json" placed in the project root, if one exists.
 *
 * These web keys are NOT secrets, but your Firestore Security Rules decide who can read/write.
 * Do not leave Firestore in "test mode" (open to everyone) on a real deployment.
 */
window.LEYECO_FIREBASE_CONFIG = window.LEYECO_FIREBASE_CONFIG || {
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
  // Optional: only when you use a named Firestore database instead of "(default)"
  firestoreDatabaseId: '(default)',
};
