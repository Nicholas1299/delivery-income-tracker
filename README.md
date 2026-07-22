# Delivery Income Tracker V1

Pure frontend web app for tracking Grab and Foodpanda delivery income, hours, orders, costs, and hourly rates.

## Features

- Dashboard for today, this week, this month, monthly target, and target progress.
- Add, view, edit, delete, filter, and persist delivery income records.
- Automatic duration, total income, net income, and hourly rate calculation.
- Correct cross-midnight duration handling.
- Statistics for daily, weekly, monthly, platform, total, average hourly, and highest income date.
- IndexedDB record storage.
- LocalStorage settings and theme storage.
- Static asset caching through `sw.js` when the app runs from a local or hosted HTTP server.
- CSV export, JSON export, strict JSON import validation, and duplicate import prevention.
- Dark mode, mobile-first layout, safe-area support, and accessible form controls.

## Local Run

Use any static server from this directory:

```powershell
python -m http.server 8080
```

Then open:

```text
http://localhost:8080
```

Use `http://localhost:8080`; do not run the app from `file://`. A static server is required for the manifest and service worker.

## Tests

Run all tests:

```powershell
node tests/calculations.test.js
node tests/validation.test.js
node tests/storage.test.js
```

## GitHub Pages Deployment

1. Create a GitHub repository.
2. Commit `index.html`, `css/`, `js/`, `tests/`, `manifest.json`, `sw.js`, and `README.md`.
3. Push to GitHub.
4. In the repository, open Settings, Pages.
5. Select Deploy from branch.
6. Choose the branch, usually `main`, and the root folder.
7. Save and wait for GitHub Pages to publish.

The app has no backend, API keys, build step, or server-only code, so it can be hosted directly from the repository root.

## Data Model

Records use:

```json
{
  "id": "string",
  "date": "string",
  "platform": "grab",
  "startTime": "string",
  "endTime": "string",
  "grossIncome": 0,
  "bonus": 0,
  "tips": 0,
  "expenses": 0,
  "orders": 0,
  "area": "string",
  "notes": "string",
  "durationHours": 0,
  "totalIncome": 0,
  "netIncome": 0,
  "hourlyRate": 0,
  "createdAt": "string",
  "updatedAt": "string"
}
```

## Known Limits

- Data is stored locally on the current browser and device.
- There is no account sync between devices.
- Clearing browser site data removes records and settings.
- GitHub Pages URL is available only after the repository is pushed and Pages is enabled.
