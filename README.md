# NaijaHomes

Houses for sale in Nigeria — houses only. Buyers browse approved houses and
enquire on WhatsApp. Owners and agents submit houses, and nothing goes public
until it is approved.

- WhatsApp enquiries: +234 706 932 9725
- Prices are in naira (₦)
- No payment is taken on the site

## Files

- `index.html` — the whole site (Browse, house detail, Sell form, Manage view)
- `styles.css` — styling (mobile-first, green accent)
- `app.js` — site logic (Supabase when configured, local demo mode otherwise)
- `config.js` — Supabase URL/key and the WhatsApp number
- `supabase-schema.sql` — run this in Supabase to create the `houses` table

## Setup

### 1) Create a Supabase project

1. Go to supabase.com and sign in.
2. Create a new project (any name, e.g. `naijahomes`).
3. Wait for the project to finish setting up.

### 2) Create the houses table

1. In the Supabase project, open **SQL Editor**.
2. Paste the full contents of `supabase-schema.sql` and click **Run**.

### 3) Connect the website to Supabase

1. In Supabase, open **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key.
3. Open `config.js` and paste them in:

```js
window.NAIJAHOMES_CONFIG = {
  supabaseUrl: "https://your-project.supabase.co",
  supabaseAnonKey: "your-anon-public-key",
  whatsappNumber: "2347069329725"
};
```

Until these are filled in, the site runs in a local demo mode (listings are
saved only in your own browser) and shows a "Supabase is not connected yet"
notice. Never paste the secret `service_role` key into `config.js`.

### 4) Deploy on Vercel

1. Push these files to the GitHub repo `aceanalyst/naijahomes`.
2. Go to vercel.com/new and import the `naijahomes` repo.
3. No build settings are needed — it is a plain static site. Click **Deploy**.

## How listings work

- **Sell tab:** owners/agents submit a house. It is saved with status
  `pending` and is NOT visible to the public.
- **Approval:** for now, approve/reject/mark-sold from the Supabase dashboard
  (Table Editor → `houses` → set `status` to `approved`, `rejected` or
  `sold`). The Manage view in the site works fully in demo mode; with
  Supabase connected, admin changes are done in the dashboard until real
  admin login (Supabase Auth) is added.
- **Browse:** only `approved` houses appear. Sold houses do not appear.
