import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyAqlmJcGR0wdIf4b6Fx6_cunOR1_6B_VwQ",
  authDomain: "grocery-share-app.firebaseapp.com",
  projectId: "grocery-share-app",
  storageBucket: "grocery-share-app.firebasestorage.app",
  messagingSenderId: "269794853981",
  appId: "1:269794853981:web:d04859ec473ff74bdeb9b4",
  measurementId: "G-ZBJYTM9RQ9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize services
export const auth = getAuth(app);
export const db = getFirestore(app);
