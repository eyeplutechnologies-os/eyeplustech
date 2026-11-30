# Eyeplus Technologies website: React + Node + PostgreSQL

* **client/**: React (Vite) public website and the `/admin` back office
* **server/**: Node (Express) API, serves the built site in production
* **database/schema.sql**: PostgreSQL tables (applied automatically when the server starts)

## 1. Requirements
Node 18+ and PostgreSQL 12+.

## 2. Database (once)
Run as a superuser (`psql -U postgres`):
```sql
CREATE ROLE eyeplus LOGIN PASSWORD 'a-strong-password';
CREATE DATABASE eyeplus OWNER eyeplus ENCODING 'UTF8';
```
The server creates the tables itself on start. To load them by hand instead: `psql -U eyeplus -d eyeplus -f database/schema.sql`.

## 3. Configure and run
```bash
npm run setup                          # installs client + server packages
cp server/.env.example server/.env     # fill in DB_PASSWORD (or DATABASE_URL), JWT_SECRET (openssl rand -hex 32),
                                       # ADMIN_EMAIL and ADMIN_PASSWORD (creates the first admin)
npm run build                          # builds the React site
npm start                              # http://localhost:4000   (admin: /admin)
```
Development with hot reload: run `npm run dev` (starts server and client together), then open http://localhost:5173.

After the first start you can delete `ADMIN_PASSWORD` from `.env` and change the password under **Admin → Account**.
Never commit `server/.env`; it contains private credentials. The tracked `server/.env.example` contains placeholders only.

## Deploying to Vercel
Import the repository into Vercel with the repository root as the project root. The included `vercel.json` builds the Vite site and routes `/api/*` through the Express serverless function. Configure these environment variables in the Vercel project settings:

* `DATABASE_URL`: connection string for a remotely reachable PostgreSQL database (use the provider's pooled URL when available; do not use localhost).
* `JWT_SECRET`: a random secret of at least 24 characters.
* `ADMIN_EMAIL` and `ADMIN_PASSWORD`: optional; used to create the initial admin if the `admins` table is empty.
* `DB_SSL=1`: if required by the PostgreSQL provider.

The database schema is applied when the API function initializes. Vercel deployment requires a linked Vercel project/account and a hosted PostgreSQL database; local `.env` values are not uploaded.

## 4. What the admin does (`/admin`)
| Area | What you get |
|---|---|
| Overview | Page views, visitors, sessions, navigation / button / contact clicks, chat opens, enquiries, daily chart, sections viewed, scroll depth, devices, referrers |
| Navigation | Counter and share for every menu / in-page link, button and email or phone click |
| Enquiries | Contact-form messages stored in PostgreSQL, mark read, delete, CSV export, unread badge |
| Content | Every text on the public site (about 270 fields) editable, with search, per-field reset and one Save |
| Account | Change password |
Both the Overview and Navigation pages can download the full report as CSV (7, 30 or 90 days).

## 5. How tracking works
The site sends anonymous events (page view, navigation click, button click, section viewed, scroll depth 25/50/75/100, chat opened, enquiry sent). It uses a random ID kept in the visitor's browser. **No IP address, cookies or personal data are stored**, and the browser's Do Not Track setting is respected. The admin pages are never tracked.

## 6. How editable content works
Each text on the page is a `<T k="hero.2" d="Original text" />` in `client/src/Site.js`. Text saved in the admin goes to the `content` table and replaces the default. "Reset" restores the original. Keys are numbered by position inside each section, so if a developer adds or removes text in `Site.js`, give new text a fresh key (for example `k="hero.30"`) rather than renumbering. Text is shown as plain text only (never as HTML), so edits cannot inject scripts.
Images, colours and layout are not editable from the admin; they live in `client/src/site.css` and `client/public/assets/`.

## 7. Going live checklist
* Serve over HTTPS (nginx, Caddy or Cloudflare in front of Node) and set `TRUST_PROXY=1` so rate limits see the real visitor.
* Use a strong `JWT_SECRET` and admin password; back up the database regularly.
* Login is limited to 10 tries per 15 minutes and the contact form to 8 messages per 15 minutes per visitor.
* The AI chat widget answers from built-in site content. To use a real AI model, set `AI_ENDPOINT` in `client/src/legacy.js` to a server route of yours that holds the API key and returns `{ "reply": "…" }`.
