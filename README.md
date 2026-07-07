# Jigsaw Workspace · Artisan Crab Back Office

A Town Hall hub (with room for more projects later) leading into the Artisan Crab back-office app:
Accounting, Content Planner, Workflow, Notifications, and a PIN-locked Interface page for
Import/Export.

## Status: Phase 2 complete — all data now lives in Firestore

- Real login with **Firebase Authentication** (email/password) gates the whole app.
- **Every** data domain — Expenses, Orders, Products, Content Planner cards, Workflow cards,
  the Product/Interface PIN, and the Notification advance-notice setting — now lives in
  **Firestore**, not `localStorage`. Nothing reads or writes `localStorage` anymore.
- `js/app.js` is now an ES module (`<script type="module">`) so it can import the Firestore SDK
  directly, instead of the `window`-bridge trick used in Phase 1.

### How the sync works (read this before it surprises you)

Firestore access here uses a simple **"load once on page load, save the whole list on every
change"** pattern — the same shape the app used with `localStorage` — rather than live
`onSnapshot` listeners. In practice that means:

- Opening the app pulls the latest data from Firestore once.
- Every add/edit/delete writes the updated list back to Firestore immediately.
- **A second open tab or a teammate's browser won't see your changes until they refresh.**
  There is no live, instant cross-device sync. If that becomes a real problem (e.g. two people
  editing at once), the fix is to switch the `load*`/`save*` functions to `onSnapshot` listeners
  — say the word and that's a contained follow-up, not a rewrite.
- Data loading is gated behind login: nothing touches Firestore until Firebase confirms an
  authenticated user, so Security Rules requiring `request.auth != null` won't get hit while
  the login screen is still showing.

### Firestore collections

| Collection | What's in it |
|---|---|
| `artisancrab_expenses_v1` | Expense rows |
| `artisancrab_orders_v1` | Orders / invoices |
| `artisancrab_products_v1` | Product catalog |
| `artisancrab_content_cards_v1` | Content Planner cards |
| `artisancrab_workflow_cards_v1` | Workflow cards |
| `settings/security` (doc) | `appPin` — the PIN for Product Management / Interface |
| `settings/notifications` (doc) | `advanceDays` — the notification lead time (1/3/5) |

## 1. Fill in your Firebase config

Open `js/firebase-config.js` and replace the placeholder values with your project's config
(Firebase Console → ⚙️ Project settings → Your apps → Web app).

## 2. Create at least one login user

Firebase Console → Authentication → Users → **Add user** → enter an email + password.

## 3. Firestore Security Rules

The public storefront (`shop.html`) needs to **read** the products collection **without login**
(it's meant to be shared on Instagram/TikTok, not gated behind the back-office login). Everything
else stays locked to signed-in users only:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /artisancrab_products_v1/{doc} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

If you only did Phase 2's rules before (`allow read, write: if request.auth != null;` for
everything), update it to the version above — otherwise `shop.html` will show "โหลดสินค้าไม่สำเร็จ"
because it can't read products while logged out.

## 4. Run it locally

**Important:** `index.html` loads ES modules (`firebase-config.js`, `auth.js`, `app.js`), so
opening it directly by double-clicking (`file://...`) will **not** work. Use a local web server:

- **Node**: `npx serve .`
- **Python**: `python3 -m http.server 8000`
- **VS Code**: "Live Server" extension → right-click `index.html` → "Open with Live Server"

## 5. Deploy to GitHub Pages

1. Push this folder to a GitHub repo.
2. Repo → Settings → Pages → Source: "Deploy from a branch" → `main` / `(root)` → Save.
3. Firebase Console → Authentication → Settings → **Authorized domains** → add your GitHub Pages
   domain (e.g. `yourusername.github.io`).
4. Live at `https://yourusername.github.io/your-repo-name/`.

## Public storefront (`shop.html`)

A separate, unauthenticated page meant to be linked from Instagram/TikTok/etc. It shows the
product catalog (name, price, image, and a Pre-Order/Out of Stock badge when relevant) with no
login and **no way back into the back-office app** — it's a dead end by design, since anyone with
the link can open it. The "🛒 เปิดหน้าร้าน" button on the Accounting page opens it in a new tab.

Once deployed, share `https://yourusername.github.io/your-repo-name/shop.html`.

## Folder structure

```
artisan-crab-app/
├── index.html               (back office, login-gated)
├── shop.html                (public storefront, no login)
├── css/
│   ├── styles.css           (back office)
│   └── shop.css             (storefront)
├── js/
│   ├── firebase-config.js   (Firebase init — shared by both pages)
│   ├── auth.js              (login/logout, auth-state gate — index.html only)
│   ├── app.js                (all back-office logic — Firestore-backed, ES module)
│   └── shop.js               (storefront logic — reads products only, ES module)
├── assets/
│   ├── Jigsaw_logo.png      (login screen wordmark)
│   ├── crab_logo.png        (Artisan Crab wordmark — used in shop.html header)
│   └── Townhall.png         (Town Hall background image)
└── README.md
```

## Known limitations (by design, not bugs)

- No live cross-tab/cross-device sync — see "How the sync works" above.
- Images (product photos, card images) are still stored as base64 strings directly inside their
  Firestore documents rather than in Firebase Storage. This works but bloats document size —
  each Firestore document has a 1MB limit, so very large images could hit that ceiling. If product
  photos start getting cropped or failing to save, that's the first thing to check.
- The Interface page's Import/Export still works the same way (Excel round-trip); it now reads
  from and writes to Firestore instead of `localStorage` under the hood.
