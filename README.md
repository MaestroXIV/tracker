# Tracker

Private daily tracker for one household. A static web app: no server, and no data or secrets in this repository.

- Entries are saved on the device first (IndexedDB) and synced to Google Sheets in the users' own Drive.
- Three spreadsheets: one private per person, and one shared. A private tracker's rows are only ever written to its owner's private sheet.
- `?demo` opens the app with sample data in a separate local database.

## Code

- `src/model`: trackers, dates and all calculations
- `src/store`: what is kept on the device
- `src/sync`: `merge.ts` decides what a sync does (pure, tested), `sheets.ts` reads and writes the spreadsheets, `engine.ts` runs it
- `src/ui`: screens; charts are plain SVG
- `src/strings.ts`: every text in the app

## Reminders

Settings, Reminders turns on a morning and an evening notification on a phone. The app is static, so `.github/workflows/remind.yml` sends them: every hour, `scripts/remind.mjs` sends a Web Push that says only "morning" or "evening" to each phone whose chosen hour it is, and the service worker (`src/sw.ts`) reads that phone's own data to say what is still to log.

- Once: run `npx web-push generate-vapid-keys`, add the public key as the repository variable `VAPID_PUBLIC_KEY` and the private key as the secret `VAPID_PRIVATE_KEY`, then run the Deploy workflow again so the app gets the public key.
- Each phone: turn reminders on, then add the code it shows as a secret named `REMIND_GREGOR` or `REMIND_HANA` (any name starting with `REMIND_`). Changing the times changes the code.
- Actions, Reminders, Run workflow sends one to every phone straight away, to test.

## Commands

`npm run dev`, `npm test`, `npm run build`, and `node test/e2e.mjs` for a browser check against a fake Google (needs Chrome; build with any `VITE_VAPID_PUBLIC_KEY` so the reminder check can run).

Pushing to `main` tests, builds and deploys to GitHub Pages.
