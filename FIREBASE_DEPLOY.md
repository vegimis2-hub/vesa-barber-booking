# Deploy Vesa Barber Shop on Google Firebase (100% Free Spark Plan)

This app uses **Firebase Hosting** (static site) + **Cloud Firestore** + **Firebase Authentication** — all included on Google Firebase's **free Spark plan** (no paid Cloud Functions or billing card required).

## 1. Create a Free Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Keep the **Spark (Free)** plan.
3. In **Project Settings → Your apps**, click the **Web (`</>`)** icon to register a web app and copy your config values.

## 2. Enable Firestore Database & Authentication
1. In Firebase Console, open **Build → Firestore Database → Create database** (choose your nearest region and start in **Production mode**).
2. Open **Build → Authentication → Get started**, and enable **Email/Password** sign-in.
3. Under **Authentication → Users**, click **Add user** to create your barber login (email + password). Copy the new user's **User UID**.
4. In **Firestore Database → Data**, click **Start collection**:
   - Collection ID: `admins`
   - Document ID: paste your **User UID** from step 3
   - Add one field: `role` (string) = `barber`
   - Save. This ensures ONLY your barber account can read appointments, reservations, and edit products/offers.

## 3. Add Your Firebase Config Locally
Copy `.env.firebase.example` to `.env.local` and fill in the 6 `VITE_FIREBASE_*` values from Step 1:

```bash
cp .env.firebase.example .env.local
```

## 4. Build & Deploy to Firebase Hosting + Firestore Rules
```bash
npm install
npm install -g firebase-tools
firebase login
firebase use --add   # select your Firebase project
npm run build:firebase
firebase deploy
```

## 5. First-Time Setup in Barber Manager
1. Open your deployed site and go to `/admin` (or click **Barber** in the top bar).
2. Sign in with the email & password you created in Step 2.
3. Click **Load starter services & products** once to save the default services, barbers, products, and sample offer into Firestore — then customize everything freely!