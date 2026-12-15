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

## Commands

`npm run dev`, `npm test`, `npm run build`, and `node test/e2e.mjs` for a browser check against a fake Google (needs Chrome).

Pushing to `main` tests, builds and deploys to GitHub Pages.
