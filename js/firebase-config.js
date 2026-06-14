// firebase-config.js
// ═══════════════════════════════════════════════════════════
// CONFIGURACIÓN DE FIREBASE
// ═══════════════════════════════════════════════════════════

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";
import { getFirestore, collection, addDoc, doc, getDoc, setDoc, updateDoc, increment, query, orderBy, limit, getDocs, where, arrayUnion, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

// ⚠️ ATENCIÓN: DEBES PEGAR AQUÍ LA CONFIGURACIÓN DE TU PROYECTO FIREBASE ⚠️
// La encontrarás en la consola de Firebase > Configuración del Proyecto > General
const firebaseConfig = {
  apiKey: "AIzaSyDVrEl79XX_14wgKG__03eQ5boTaSfU2Xs",
  authDomain: "helados-13d67.firebaseapp.com",
  projectId: "helados-13d67",
  storageBucket: "helados-13d67.firebasestorage.app",
  messagingSenderId: "462060685259",
  appId: "1:462060685259:web:70b5593d64092e5aad184e"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

export { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  collection, 
  addDoc, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc,
  increment,
  query,
  orderBy,
  limit,
  getDocs,
  where,
  arrayUnion,
  serverTimestamp,
  GoogleAuthProvider
};
