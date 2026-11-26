import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

function readFirebaseConfig() {
  const apiKey = (import.meta.env["VITE_FIREBASE_API_KEY"] ?? "").trim();
  const authDomain = (import.meta.env["VITE_FIREBASE_AUTH_DOMAIN"] ?? "").trim();
  const projectId = (import.meta.env["VITE_FIREBASE_PROJECT_ID"] ?? "").trim();
  const storageBucket = (import.meta.env["VITE_FIREBASE_STORAGE_BUCKET"] ?? "").trim();
  const messagingSenderId = (import.meta.env["VITE_FIREBASE_MESSAGING_SENDER_ID"] ?? "").trim();
  const appId = (import.meta.env["VITE_FIREBASE_APP_ID"] ?? "").trim();

  return {
    apiKey,
    authDomain,
    projectId,
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(appId ? { appId } : {}),
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = readFirebaseConfig();
  return cfg.apiKey.length > 0 && cfg.authDomain.length > 0 && cfg.projectId.length > 0;
}

export type StorageMode = "firebase" | "local-preview";

export function getStorageMode(): StorageMode {
  return isFirebaseConfigured() ? "firebase" : "local-preview";
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined" || !isFirebaseConfigured()) return null;
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length > 0 ? getApp() : initializeApp(readFirebaseConfig());
  return cachedApp;
}

export function getFirebaseDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseApp();
  if (!app) return null;
  cachedAuth = getAuth(app);
  return cachedAuth;
}