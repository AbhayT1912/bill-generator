# BillBanao

Nearby place discovery and actual-sale receipt invoicing built with React, Vite, Express, and MongoDB.

## Run locally

```powershell
npm install
copy .env.example .env
npm run dev:all
```

Open `http://localhost:5173`. The API runs on `http://localhost:3001`.

Nearby place search uses OpenStreetMap's Nominatim geocoder and an Asia-region Overpass mirror, with no Google API key required. Search restaurants, cafes, hotels, healthcare providers, ATMs, banks, pharmacies, shops, and fuel stations within 5 km of a city or area. Results include OpenStreetMap attribution. Map updates may take time to appear in the regional dataset. Editable starter business profiles and a suggested quick-add menu catalog are available separately from real place listings.

Replace starter business details with the restaurant's actual information and confirm each item and price against the sale before saving or exporting. Configure the tax rate for the restaurant's applicable use.

Set `MONGODB_URI` to persist invoice drafts in MongoDB. Without MongoDB, drafts are stored in the browser on that device.

## Print on a portable thermal printer

The **Print** action uses the device's browser print dialog, so it works with portable thermal printers that are paired with the device and available as a system printer. Choose **58 mm** or **80 mm** paper beside the print action, select the matching paper size in the printer settings, and use the **Thermal POS** receipt design for the most compact layout. The application does not currently connect directly to a printer over Bluetooth; direct printing support depends on the printer model and the device/browser.

## Build

```powershell
npm run build
npm run preview
```

## Deploy to Vercel with MongoDB Atlas

### 1. Create the Atlas database and application user

1. In MongoDB Atlas, create or select a project and cluster.
2. Under **Security → Database Access**, create a database user for the app. Give it `readWrite` access to the `billbanao` database only, and use a strong unique password.
3. Under **Security → Network Access**, add your current IP for local testing. For Vercel, use Vercel static egress IPs if your plan provides them. Otherwise, Vercel's serverless egress IPs are not fixed; a broad `0.0.0.0/0` entry is the simple but less restrictive option. If you use it, protect the cluster with the dedicated least-privilege database user and strong password, and replace the broad entry with static egress IPs when available.
4. In **Database → Connect → Drivers**, copy the Node.js connection string. Replace the username, password, and cluster host, and use `billbanao` as the database name in the URI:

   ```text
   mongodb+srv://<db-user>:<url-encoded-password>@<cluster-host>/billbanao?retryWrites=true&w=majority
   ```

   URL-encode special characters in the password. Keep the URI private.

### 2. Test the Atlas connection locally

Set `MONGODB_URI` in your local `.env` file (not `.env.example`) to the Atlas URI, then run:

```powershell
npm run dev:all
```

Open `http://localhost:5173`, create and save an invoice, then check **Atlas → Data Explorer → billbanao → bills**. The app creates the database and `bills` collection when the first invoice is saved; do not seed them manually.

### 3. Push the project to a private GitHub repository

This project ignores `.env` in `.gitignore`. Confirm it is ignored before staging any files:

```powershell
git check-ignore -v .env
```

If this folder is not already a Git repository, create an empty **private** repository on GitHub, then run these commands from the project folder:

```powershell
git init
git add .
git commit -m "Prepare BillBanao for deployment"
git branch -M main
git remote add origin https://github.com/<your-account>/<your-repository>.git
git push -u origin main
```

Never use `git add -f .env`, and do not paste the MongoDB URI into source code or chat.

### 4. Import and configure the Vercel project

1. Sign in at [Vercel](https://vercel.com), choose **Add New → Project**, and import the GitHub repository.
2. Keep the project root as the repository root. Use the Vite framework preset, build command `npm run build`, and output directory `dist` (these are also set in `vercel.json`).
3. Before deploying, open **Project → Settings → Environment Variables** and add:

   | Name | Value | Environments |
   | --- | --- | --- |
   | `MONGODB_URI` | The Atlas connection string from step 1 | Production |

   Do not prefix it with `VITE_`; it must remain a server-only secret. For Preview, use a separate test database URI if you want preview deployments to save invoices. No Google, Nominatim, or Overpass API key is required.
4. Click **Deploy**. The included Vercel function and explicit rewrites route the app's API paths to Express, while Vercel serves the Vite build.

### 5. Verify the deployment

1. Open `https://<your-vercel-domain>/api/health`. Expect JSON with `ok: true`, `mongoConfigured: true`, and `mongo: true`.
2. Open the site, search for a city, create an invoice, and save it.
3. In Atlas Data Explorer, refresh `billbanao → bills` and confirm the saved invoice appears.
4. If you change environment variables, redeploy so the new values are applied.

The place search uses public OpenStreetMap services and may occasionally be delayed by provider availability. If `/api/health` shows `mongoConfigured: false`, check the Vercel environment variable; if `mongo` is false, check the URI, Atlas database user's permissions, and Atlas Network Access list.
