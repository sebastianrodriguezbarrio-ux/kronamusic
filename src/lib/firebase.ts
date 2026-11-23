// Firebase web config for the kronamusic-app project. These values are public
// identifiers (safe in browser code); access is controlled by Firestore rules.
import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

export const firebaseConfig = {
  apiKey: "AIzaSyBvuOHDoBo-Yr3DzPwyNpwdke3rOOYGqpc",
  authDomain: "kronamusic-app.firebaseapp.com",
  projectId: "kronamusic-app",
  storageBucket: "kronamusic-app.firebasestorage.app",
  messagingSenderId: "451326143934",
  appId: "1:451326143934:web:f291cecd73d31d7c23ddef",
  measurementId: "G-9N18R7FSQT",
};

export interface FirebaseHandles {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let handles: Promise<FirebaseHandles> | null = null;

/**
 * Lazily loads Firebase in the browser only (call from effects or event handlers),
 * so server rendering never touches the SDK.
 */
export function getFirebase(): Promise<FirebaseHandles> {
  if (typeof window === "undefined") return Promise.reject(new Error("Firebase is browser-only"));
  handles ??= (async () => {
    const [{ initializeApp, getApps }, { getAuth }, { getFirestore }] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
      import("firebase/firestore"),
    ]);
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    return { app, auth: getAuth(app), db: getFirestore(app) };
  })();
  return handles;
}
