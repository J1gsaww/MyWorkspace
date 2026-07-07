// ============================================================
// Firebase initialization
// ============================================================
// 1. Go to https://console.firebase.google.com > your project > ⚙️ Project settings
// 2. Scroll to "Your apps" > click the </> (Web) icon (or select your existing web app)
// 3. Copy the firebaseConfig object shown there and paste it below, replacing the
//    placeholder values.
//
// NOTE: This apiKey is safe to expose in client-side code — it just identifies your
// Firebase project. Real protection comes from Firebase Auth + Firestore Security Rules,
// not from hiding this value.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAXbrzfE06lhMYrdLDm7rGM6KToBG4L0CU",
  authDomain: "artisancrab-a0e7b.firebaseapp.com",
  projectId: "artisancrab-a0e7b",
  storageBucket: "artisancrab-a0e7b.firebasestorage.app",
  messagingSenderId: "659720888762",
  appId: "1:659720888762:web:9a7925f84a8cb2cb527d83"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Bridge so classic (non-module) scripts like js/app.js can reach these.
window.firebaseApp = app;
window.firebaseAuth = auth;
window.firebaseDb = db;

// Let other scripts know Firebase is initialized and ready to use.
window.dispatchEvent(new Event('firebase-ready'));