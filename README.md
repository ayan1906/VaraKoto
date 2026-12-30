<p align="center">
  <img src="logo.webp" alt="VaraKoto — Dhaka Bus Fare &amp; Split (ভাড়াকতো)" width="460" />
</p>

# VaraKoto (ভাড়াকতো)

A bilingual (English / বাংলা / Banglish) Dhaka local bus fare estimator, road-snapped direct & break-journey route comparator, student half-pass calculator, and group fare splitter.

## Features

- **Bilingual Stop Search**: Search Dhaka bus stops in English, Bangla, or Banglish with keyboard-accessible combobox suggestions or tap directly on the map.
- **Direct & Break-Journey Comparison**: Compares direct routes and 1-transfer break-journeys, tagging **Direct** and **Cheapest** options clearly.
- **Interactive Leaflet Map**: Road-snapped route visualization with OpenStreetMap tiles, geolocation support, dark/light theme support, and graceful offline/fallback handling.
- **Student Half-Pass Calculator**: Toggle student discount with configurable rounding (`৳5` or `৳1`, respecting minimum `৳10` per leg) and AC-route eligibility notices.
- **Group Split Calculator**: Split fares among mixed regular and student riders, optional round-up to nearest `৳5`, custom traveler labels, and shareable bilingual summaries.
- **Saved & Recent Routes**: Local persistence for bookmarked and recent trips (degrades safely if `localStorage` is unavailable).

## Project Structure

```text
├── index.html          # Main calculator & interactive map
├── routes.html         # Bus Routes Directory (searchable & expandable)
├── stops.html          # Stops & Hubs Explorer (filter by area/hub)
├── fare-guide.html     # Fare Guide, quick estimator, chart & FAQs
├── saved.html          # Saved & Recent Trips manager
├── about.html          # About VaraKoto, stats & disclaimer
├── logo.webp           # VaraKoto brand logo
├── css/
│   ├── tokens.css      # Light/dark theme design tokens
│   ├── styles.css      # Calculator & map layout styles
│   └── pages.css       # Shared multi-page layout & component styles
├── js/                 # Core domain modules & app entry
│   ├── site-shell.js   # Shared navbar, mobile menu & theme toggle
│   └── pages/          # Page controllers for subpages
├── data/
│   ├── stops.json      # 96 Dhaka bus stops (34 major hubs)
│   ├── routes.json     # 26 local/sitting and AC routes
│   └── validate.mjs    # Data integrity validator
└── tests/
    └── engine.test.mjs # Unit & integration test suite
```

## Running Locally

Since the app uses ES modules and `fetch` for JSON data, serve it with any static HTTP server:

```bash
npx serve .
# or
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Validation & Tests

Requires Node.js (uses built-in `node:test`):

```bash
node data/validate.mjs
node tests/engine.test.mjs
```

## Disclaimer

Fares are estimates based on stored route data. Please confirm the actual fare with the bus conductor. This project is not an official BRTA product.
