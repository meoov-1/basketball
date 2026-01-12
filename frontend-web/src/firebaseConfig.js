import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBruF-6ts330nVSHjxx45MdkOAj-5Fkcjk",
  authDomain: "basketball-7c5a2.firebaseapp.com",
  projectId: "basketball-7c5a2",
  storageBucket: "basketball-7c5a2.firebasestorage.app",
  messagingSenderId: "1040388190060",
  appId: "1:1040388190060:web:b08a6ce29e888f84840d49",
  measurementId: "G-XPYDR7X07M"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
