import { initializeApp } from 'firebase/app';
import { getDatabase } from 'firebase/database';

const firebaseConfig = {
  apiKey: "AIzaSyBruF-6ts330nVSHjxx45MdkOAj-5Fkcjk",
  authDomain: "basketball-7c5a2.firebaseapp.com",
  databaseURL: "https://basketball-7c5a2-default-rtdb.firebaseio.com",
  projectId: "basketball-7c5a2",
  storageBucket: "basketball-7c5a2.firebasestorage.app",
  messagingSenderId: "1040388190060",
  appId: "1:1040388190060:web:b08a6ce29e888f84840d49",
  measurementId: "G-XPYDR7X07M"
};

const app = initializeApp(firebaseConfig);
export const database = getDatabase(app);
