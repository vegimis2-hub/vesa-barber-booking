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

## Clone for another barber shop

Use a separate Firebase project per shop (separate Auth, private customer records, and stock). Change `src/config/shop.json` to a unique `id`, name, city, address, phone, WhatsApp number, currency label, supported/default language, opening/closing times, closed weekdays, default/enabled booking layouts, and section visibility. These files are public: never put passwords, private credentials, or customer information in them.

| JSON file | Controls |
| --- | --- |
| `shop.json` | Identity, contacts, currency, hours, languages, layouts, section switches |
| `payments.json` | Enabled in-person payment methods and labels in all three languages |
| `services.json` | Starter service names, descriptions, prices in hundredths of currency, durations |
| `barbers.json` | Starter barber names, workdays (0 Sunday–6 Saturday), shifts, holidays, photo keys |
| `products.json` | Starter product catalog, prices, stock, photo keys |
| `promotions.json` | Starter offer alerts |
| `translations.json` | All storefront text in sq/mk/en; `{shop}` and `{city}` are replaced automatically |
| `media.json` | Named photo aliases: `logo`, `hero`, `barbers.barber-vesa`, `products.prod-beard-oil` |

Keep photos in `public/images/` and map aliases to `/images/your-photo.jpg` (or your own HTTPS image URLs). Change `photoKey` in a barber/product JSON row to the corresponding alias. An empty logo falls back to the shop name; missing images show a neutral image placeholder. Manager-added photos continue to use their saved URLs/uploads.

The confirmed payment methods are Cash, Visa/Mastercard, and Apple Pay/Google Pay. Enable/disable methods in `payments.json`; disabled methods are never shown. These badges do not process online payments.

JSON catalog files are a starter blueprint, not continuous synchronization: Firestore records take precedence after loading the starter catalog. Changing JSON does not overwrite live stock, reservations, or manager edits. Use `/admin` for live products/offers, and update services/barbers in Firestore if needed. Identity, layout, translations, media aliases, and payment files require rebuilding and redeploying; they are not remotely editable in this version. When editing an existing core service, also update its `service_*` / `desc_*` translations in `translations.json`.

Preview data and language/layout preferences are isolated by the configured shop ID in browser storage. Without Firebase keys the preview is browser-local, not a shared production database.

Keep the 30-minute slot-lock interval unchanged unless you also update its security rules. After changing opening days/hours, check booking availability on the deployed site. Firebase's free plan has usage quotas; free hosting is not unlimited traffic.
