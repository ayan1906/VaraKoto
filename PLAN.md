# Dhaka Bus Fare & Route Split Calculator — Master Implementation Plan (`PLAN.md`)

> **Status:** Planning phase only — no application code written yet.  
> **Target Audience:** Daily Dhaka local commuters, university students, and friend groups splitting bus fares.  
> **Constraint:** Zero-build, 100% free static web app. Pure HTML5 + Tailwind CSS (CDN) + Vanilla ES6 Modules + Leaflet.js (OpenStreetMap).

---

## Table of Contents

1. [Architecture & Design Direction](#1-architecture--design-direction)
2. [Folder & File Structure](#2-folder--file-structure)
3. [Data Architecture & Exact JSON Schemas](#3-data-architecture--exact-json-schemas)
4. [Core Algorithms & Module Contracts](#4-core-algorithms--module-contracts)
5. [UI/UX Layout Blueprint & Design System](#5-uiux-layout-blueprint--design-system)
6. [Accessibility, Performance & Browser QA Plan](#6-accessibility-performance--browser-qa-plan)
7. [Swarm Execution Breakdown (`/swarm`)](#7-swarm-execution-breakdown-swarm)
8. [Verification & Open Decisions](#8-verification--open-decisions)

---

## 1. Architecture & Design Direction

### 1.1 Tech Stack (Zero-Build, Free Forever)

| Layer | Technology | Version / Source | Purpose |
| :--- | :--- | :--- | :--- |
| Markup | HTML5 (semantic) | Native | Accessible app shell, landmarks, ARIA combobox, bottom sheet |
| Styling | Tailwind CSS (Play CDN) + CSS custom properties | `https://cdn.tailwindcss.com` (v3 config) + `css/tokens.css` | Utility layout, responsive split-view, three-layer design tokens |
| Logic | Vanilla JavaScript (ES6 Modules) | Native (`<script type="module">`) | Pure computation modules + clean DOM/map controllers |
| Map | Leaflet.js + OpenStreetMap raster tiles | `leaflet@1.9.4` (unpkg CDN + SRI) | Interactive 2D map, markers, polylines, zero API key required |
| Icons | Lucide Icons (SVG line icons) | `lucide@latest` (unpkg CDN, pinned minor before build) | Single stroke (`1.5`), consistent `16px`/`18px` icons; zero emojis in UI |
| Typography | Google Fonts | `Inter`, `Noto Sans Bengali`, `IBM Plex Mono` | Crisp bilingual UI + tabular BDT currency/distance numerals |
| Persistence | `localStorage` | Browser API | Recent searches (max 8) + calculator preferences |
| Testing | Node.js built-in `node:test` + `browser-qa` | Node >= 18 + browser MCP | Unit tests for routing/fare/split + visual/a11y/interaction QA |

> **Local Dev Note:** Because ES6 Modules load `data/stops.json` and `data/routes.json` via `fetch()`, opening `index.html` over `file://` will trigger CORS errors in browsers. Always serve over HTTP locally (`python -m http.server 8000` or `npx serve .`). `js/app.js` will also detect `file://` and show a clear, actionable inline error banner rather than failing silently.

### 1.2 `unslop` Design Direction

Derived strictly from Dhaka local bus commuting (following the `unslop` 5-line direction):

- **Product:** A bilingual fare, route, and group-split calculator for daily Dhaka bus commuters and students.
- **Character:** Utilitarian, calm, fast, street-exact.
- **World:** Folded city transit maps, printed bus tickets, asphalt, and crisp painted route markers in daylight.
- **Moments:** The interactive Leaflet Dhaka map with bold cobalt direct-route and ember-orange transfer-route polylines, paired with the crisp tabular fare-split ticket receipt panel.
- **Signature:** A vertical two-dot transit connector line (solid origin circle -> hairline vertical track -> outlined destination square) uniting the From/To search inputs, route timeline legs, and transfer indicators.

Explicit anti-slop rules enforced across all files:
- No hue-to-hue gradients, no gradient text, no glows, no colored shadows, no pulsing dots on static elements.
- No emoji icons in buttons, tabs, badges, or section headings (emojis appear *only* optionally inside the copied Messenger/WhatsApp plain-text payload if kept minimal—actually keep copied summary crisp and clean with plain symbols like `•`, `→`, `৳`, and text labels).
- No uppercase wide-tracked micro-labels (`NAVIGATION`, `FARE DETAILS` -> `Route options`, `Group split`).
- No exclamation marks in interface text (`Copied to clipboard` instead of `Copied!`; exception: toast label `Copied` is crisp and calm).
- Weights limited to `400`, `500`, and rare `600` emphasis. Never `font-bold`/`font-extrabold`/`font-black` spam.
- Every fare, distance, and stop count uses `tabular-nums` in one consistent format (`৳35`, `6.4 km`, `7 stops`).
- Strictly 4px spacing grid (`4, 8, 12, 16, 20, 24, 32, 48`) and nested border radii (`panel 16px` -> `card 12px` -> `control 8px` -> `chip/keycap 6px`).

### 1.3 Engineering Standards (`frontend-patterns` + `coding-standards`)

- **Unidirectional State Store:** Single lightweight observable store inside `js/app.js` (immutable updates via spread/new objects; UI and Map subscribe cleanly without tangled cross-module DOM mutations).
- **Pure Domain Modules:** `fare-engine.js`, `route-finder.js`, `split-calculator.js`, and `summary-formatter.js` have **zero DOM, Leaflet, or `window` imports** so they run identically in the browser and in Node.js unit tests.
- **Strict File Naming & Immutability:** `kebab-case.js` files, `verbNoun` functions (`findRoutes`, `calculateLegFare`, `computeGroupSplit`), named constants (no magic numbers like `10`, `5`, `1.8`), early returns, max ~50 lines per function, JSDoc on exported functions.
- **Safe Error Handling:** Graceful fallbacks for JSON fetch failures, missing Clipboard API (`document.execCommand('copy')` fallback over non-HTTPS), disabled/full `localStorage`, and offline OSM tile failures (subtle neutral canvas fallback message).
- **XSS Safety:** Never inject user input (traveler names, search queries) via unsanitized `innerHTML`; build dynamic DOM nodes with `document.createElement` + `textContent` or an explicit HTML escape helper.

---

## 2. Folder & File Structure

Every file has a single responsibility and a **single swarm owner** (zero overlapping writes):

```text
college project/
├── PLAN.md                       # This master plan (coordinator)
├── index.html                    # Semantic shell, CDN imports, mobile sheet + desktop sidebar [@map-ui]
│
├── css/
│   ├── tokens.css                # 3-layer design tokens: primitive -> semantic -> component [@map-ui]
│   └── styles.css                # Leaflet overrides, bottom-sheet drag states, focus rings, motion [@map-ui]
│
├── data/
│   ├── stops.json                # 30 major Dhaka bus stops (bilingual, aliases, accurate lat/lng) [@data]
│   ├── routes.json               # 14 popular Dhaka bus routes (Local/Sitting + AC, fare stages) [@data]
│   └── validate.mjs              # Node schema + referential integrity validator [@data]
│
├── js/
│   ├── constants.js              # Named constants (BRTA rules, storage keys, limits, route colors) [@engine-and-split]
│   ├── fare-engine.js            # Stop-to-stop fare lookup, Student Half Pass, BRTA min fare, Haversine [@engine-and-split]
│   ├── route-finder.js           # Direct + 1-transfer BFS/intersection finder, pruning, ranking [@engine-and-split]
│   ├── split-calculator.js       # Regular/Student group fare split, Paid By settlements, round-up ৳5 [@engine-and-split]
│   ├── summary-formatter.js      # Bilingual Bengali+English Messenger/WhatsApp plain-text builder [@engine-and-split]
│   ├── storage.js                # Safe localStorage wrapper (recent searches + user prefs) [@engine-and-split]
│   ├── map-controller.js         # Leaflet map, stop markers, start/dest pins, route polylines [@map-ui]
│   ├── search-combobox.js        # Bilingual synced ARIA combobox (Bangla, English, aliases) [@map-ui]
│   ├── bottom-sheet.js           # Mobile 3-snap draggable sheet (peek / mid / full) + keyboard toggle [@map-ui]
│   ├── ui-renderer.js            # Pure DOM renderers (route cards, split panel, recents, empty states) [@map-ui]
│   ├── toast.js                  # Accessible polite live-region toast notification utility [@map-ui]
│   └── app.js                    # Entry point: boot, fetch data, state store, event wiring [@map-ui]
│
├── tests/
│   └── engine.test.mjs           # Node native unit test suite for all pure engine modules [@engine-and-split]
│
└── qa/                           # Created during verification only [@verifier]
    ├── REPORT.md                 # browser-qa structured report + verdict
    └── screenshots/              # 375px, 768px, 1440px captures
```

> **Optional enhancement post-v1 (do NOT build during initial swarm):** `manifest.webmanifest` + offline service worker for PWA installability.

---

## 3. Data Architecture & Exact JSON Schemas

### 3.1 `data/stops.json` Schema

Top-level object with metadata (`version`, `updatedAt`, `city`, `center`) and `stops` array.

**Field definitions:**
| Field | Type | Required | Constraints / Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Yes | Unique kebab-case slug (e.g., `"mirpur-10"`). Referenced by `routes.json`. |
| `nameEn` | `string` | Yes | Concise English name displayed on cards/pins. |
| `nameBn` | `string` | Yes | Accurate Bangla name displayed alongside English and indexed in search. |
| `area` | `string` | Yes | Short zone/thana grouping (`"Mirpur"`, `"Tejgaon"`, `"Motijheel"`, `"Uttara"`, etc.). |
| `lat` | `number` | Yes | WGS84 latitude inside Dhaka bounds (`23.68` to `23.90`). |
| `lng` | `number` | Yes | WGS84 longitude inside Dhaka bounds (`90.32` to `90.47`). |
| `isMajorHub` | `boolean` | Yes | `true` for major transfer interchanges (highlighted at lower map zooms). |
| `aliases` | `string[]` | Yes | Phonetic, shorthand, and Bangla spelling variants for forgiving search (`"m10"`, `"golchottor"`, `"মিরপুর দশ"`). |

**Exact JSON Structure (2 Complete Sample Entries):**

```json
{
  "version": "1.0.0",
  "updatedAt": "2026-12-27",
  "city": "Dhaka",
  "defaultCenter": { "lat": 23.7778, "lng": 90.3981, "zoom": 12 },
  "stops": [
    {
      "id": "mirpur-10",
      "nameEn": "Mirpur 10",
      "nameBn": "মিরপুর ১০",
      "area": "Mirpur",
      "lat": 23.8069,
      "lng": 90.3687,
      "isMajorHub": true,
      "aliases": ["m10", "mirpur 10 circle", "golchottor", "মিরপুর ১০ গোলচত্বর", "মিরপুর দশ"]
    },
    {
      "id": "farmgate",
      "nameEn": "Farmgate",
      "nameBn": "ফার্মগেট",
      "area": "Tejgaon",
      "lat": 23.7561,
      "lng": 90.3872,
      "isMajorHub": true,
      "aliases": ["farm get", "ananda cinema", "tejturi", "ফার্মগেইট", "ফার্ম গেট"]
    }
  ]
}
```

#### Planned 30 Major Dhaka Bus Stops (Target for `@data`)

| # | `id` | English | Bangla | Approx `lat, lng` | Major Hub |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | `uttara-house-building` | Uttara House Building | উত্তরা হাউজ বিল্ডিং | `23.8759, 90.3982` | Yes |
| 2 | `airport` | Airport | বিমানবন্দর | `23.8511, 90.4084` | Yes |
| 3 | `khilkhet` | Khilkhet | খিলক্ষেত | `23.8312, 90.4193` | No |
| 4 | `kuril-bishwa-road` | Kuril Bishwa Road | কুড়িল বিশ্বরোড | `23.8206, 90.4209` | Yes |
| 5 | `jamuna-future-park` | Jamuna Future Park | যমুনা ফিউচার পার্ক | `23.8136, 90.4242` | No |
| 6 | `badda-link-road` | Badda Link Road | বাড্ডা লিংক রোড | `23.7805, 90.4257` | Yes |
| 7 | `rampura` | Rampura Bazar | রামপুরা বাজার | `23.7618, 90.4209` | Yes |
| 8 | `malibagh` | Malibagh Railgate | মালিবাগ রেলগেট | `23.7495, 90.4119` | No |
| 9 | `banani` | Banani | বনানী | `23.7937, 90.4043` | Yes |
| 10 | `gulshan-2` | Gulshan 2 | গুলশান ২ | `23.7925, 90.4078` | Yes |
| 11 | `mohakhali` | Mohakhali | মহাখালী | `23.7778, 90.3981` | Yes |
| 12 | `mirpur-12` | Mirpur 12 | মিরপুর ১২ | `23.8286, 90.3641` | Yes |
| 13 | `mirpur-11` | Mirpur 11 | মিরপুর ১১ | `23.8186, 90.3652` | No |
| 14 | `mirpur-10` | Mirpur 10 | মিরপুর ১০ | `23.8069, 90.3687` | Yes |
| 15 | `kazipara` | Kazipara | কাজীপাড়া | `23.7976, 90.3712` | No |
| 16 | `shewrapara` | Shewrapara | শেওড়াপাড়া | `23.7916, 90.3746` | No |
| 17 | `agargaon` | Agargaon | আগারগাঁও | `23.7782, 90.3792` | Yes |
| 18 | `mirpur-1` | Mirpur 1 | মিরপুর ১ | `23.7956, 90.3536` | Yes |
| 19 | `gabtoli` | Gabtoli | গাবতলী | `23.7836, 90.3442` | Yes |
| 20 | `technical` | Technical | টেকনিক্যাল | `23.7820, 90.3526` | No |
| 21 | `shyamoli` | Shyamoli | শ্যামলী | `23.7746, 90.3654` | No |
| 22 | `asad-gate` | Asad Gate | আসাদ গেট | `23.7606, 90.3728` | No |
| 23 | `dhanmondi-27` | Dhanmondi 27 | ধানমন্ডি ২৭ | `23.7562, 90.3753` | No |
| 24 | `science-lab` | Science Lab | সায়েন্স ল্যাব | `23.7393, 90.3827` | Yes |
| 25 | `new-market` | New Market | নিউ মার্কেট | `23.7330, 90.3842` | No |
| 26 | `farmgate` | Farmgate | ফার্মগেট | `23.7561, 90.3872` | Yes |
| 27 | `karwan-bazar` | Karwan Bazar | কারওয়ান বাজার | `23.7506, 90.3935` | No |
| 28 | `shahbagh` | Shahbagh | শাহবাগ | `23.7382, 90.3958` | Yes |
| 29 | `paltan` | Paltan / Press Club | পল্টন / প্রেস ক্লাব | `23.7301, 90.4106` | No |
| 30 | `gulistan` | Gulistan | গুলিস্তান | `23.7250, 90.4119` | Yes |
| 31 | `motijheel` | Motijheel | মতিঝিল | `23.7289, 90.4184` | Yes |
| 32 | `sayedabad` | Sayedabad | সায়েদাবাদ | `23.7155, 90.4272` | Yes |
| 33 | `jatrabari` | Jatrabari | যাত্রাবাড়ী | `23.7104, 90.4351` | Yes |

*(33 stops total — cleanly exceeds the 25+ requirement and gives realistic coverage for AC shuttles like Dhaka Chaka at Gulshan 2 and every major West/North/East/South corridor.)*

---

### 3.2 `data/routes.json` Schema

Top-level object with BRTA baseline fare metadata (`farePolicy`) and `routes` array.

To stay compact, auditable, and accurate without an $O(N^2)$ fare matrix, each route stores an ordered `stops` array with **cumulative distance (`kmFromStart`)** and **cumulative fare stage (`fareFromStart`)**, plus an optional `fareOverrides` map keyed by `"fromStopId->toStopId"` for real-world non-linear Dhaka flat/counter fares!

**Field definitions:**
| Field | Type | Required | Constraints / Description |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Yes | Unique kebab-case slug (e.g., `"raida-enterprise"`). |
| `nameEn` | `string` | Yes | Bus operator name in English. |
| `nameBn` | `string` | Yes | Bus operator name in Bangla. |
| `busType` | `"Local/Sitting" \| "AC"` | Yes | Controls badge, AC filter, and student eligibility defaults. |
| `bidirectional` | `boolean` | Yes | `true` if the bus serves the reverse sequence on return trips. |
| `minRegularFare` | `number` | Yes | Minimum regular fare in BDT (e.g., `10` for Local/Sitting, `20`–`30` for AC). |
| `minStudentFare` | `number \| null` | Yes | Minimum student fare in BDT (`10` for eligible Local/Sitting; `null` if ineligible). |
| `studentPassEligible` | `boolean` | Yes | `true` for BRTA-regulated Local/Sitting buses; `false` for most private AC shuttles. |
| `avgFrequencyMin` | `number` | Yes | Estimated daytime headway in minutes (shown as subtle meta). |
| `notesEn` | `string` | No | Short corridor/boarding hint (e.g., `"Counter ticket at Uttara & Rampura"`). |
| `notesBn` | `string` | No | Short Bangla boarding hint. |
| `stops` | `RouteStop[]` | Yes | Ordered sequence (`length >= 3`). Every `stopId` MUST exist in `stops.json`. |
| `stops[].stopId` | `string` | Yes | Foreign key referencing `stops.json`. |
| `stops[].kmFromStart` | `number` | Yes | Strictly non-decreasing cumulative road distance in km (`0` at index 0). |
| `stops[].fareFromStart` | `number` | Yes | Non-decreasing estimated BDT fare from index 0 (`0` at index 0). |
| `fareOverrides` | `Record<string, number>` | No | Exact stop-pair regular fare override, e.g., `"banani->gulshan-2": 20` (symmetric unless inverse specified). |

**Exact JSON Structure (2 Complete Sample Entries):**

```json
{
  "version": "1.0.0",
  "updatedAt": "2026-12-27",
  "farePolicy": {
    "sourceNote": "Estimated commuter fares based on BRTA Dhaka Metro stage rates; verify onboard.",
    "brtaPerKmLocal": 2.45,
    "minRegularLocal": 10,
    "minStudentLocal": 10,
    "studentDiscountRatio": 0.5,
    "roundUpStepBdt": 5
  },
  "routes": [
    {
      "id": "bihongo-local",
      "nameEn": "Bihongo",
      "nameBn": "বিহঙ্গ",
      "busType": "Local/Sitting",
      "bidirectional": true,
      "minRegularFare": 10,
      "minStudentFare": 10,
      "studentPassEligible": true,
      "avgFrequencyMin": 8,
      "notesEn": "Frequent sitting service along Mirpur Road and Farmgate",
      "notesBn": "মিরপুর রোড ও ফার্মগেট হয়ে নিয়মিত সিটিং সার্ভিস",
      "stops": [
        { "stopId": "mirpur-12", "kmFromStart": 0.0, "fareFromStart": 0 },
        { "stopId": "mirpur-11", "kmFromStart": 1.3, "fareFromStart": 10 },
        { "stopId": "mirpur-10", "kmFromStart": 2.7, "fareFromStart": 10 },
        { "stopId": "kazipara", "kmFromStart": 4.0, "fareFromStart": 15 },
        { "stopId": "shewrapara", "kmFromStart": 4.9, "fareFromStart": 15 },
        { "stopId": "agargaon", "kmFromStart": 6.6, "fareFromStart": 20 },
        { "stopId": "farmgate", "kmFromStart": 9.3, "fareFromStart": 25 },
        { "stopId": "karwan-bazar", "kmFromStart": 10.4, "fareFromStart": 30 },
        { "stopId": "shahbagh", "kmFromStart": 12.1, "fareFromStart": 35 },
        { "stopId": "paltan", "kmFromStart": 14.2, "fareFromStart": 40 },
        { "stopId": "gulistan", "kmFromStart": 15.0, "fareFromStart": 40 }
      ],
      "fareOverrides": {
        "mirpur-12->mirpur-10": 10,
        "farmgate->shahbagh": 10
      }
    },
    {
      "id": "dhaka-chaka-ac",
      "nameEn": "Dhaka Chaka",
      "nameBn": "ঢাকা চাকা",
      "busType": "AC",
      "bidirectional": true,
      "minRegularFare": 25,
      "minStudentFare": null,
      "studentPassEligible": false,
      "avgFrequencyMin": 6,
      "notesEn": "AC counter service; flat stage fares, student half pass not accepted",
      "notesBn": "এসি কাউন্টার সার্ভিস; স্টুডেন্ট হাফ পাস প্রযোজ্য নয়",
      "stops": [
        { "stopId": "banani", "kmFromStart": 0.0, "fareFromStart": 0 },
        { "stopId": "gulshan-2", "kmFromStart": 1.4, "fareFromStart": 25 },
        { "stopId": "badda-link-road", "kmFromStart": 3.8, "fareFromStart": 30 },
        { "stopId": "jamuna-future-park", "kmFromStart": 7.9, "fareFromStart": 40 },
        { "stopId": "kuril-bishwa-road", "kmFromStart": 9.1, "fareFromStart": 40 }
      ],
      "fareOverrides": {
        "banani->gulshan-2": 25,
        "gulshan-2->badda-link-road": 25
      }
    }
  ]
}
```

#### Planned 14 Popular Dhaka Bus Routes (Target for `@data`)

| # | `id` | Operator | Type | Student Pass | Primary Corridor |
| :---: | :--- | :--- | :--- | :---: | :--- |
| 1 | `raida-enterprise` | Raida Enterprise (রাইদা) | Local/Sitting | Yes | `jatrabari` <-> `sayedabad` <-> `malibagh` <-> `rampura` <-> `badda-link-road` <-> `kuril-bishwa-road` <-> `airport` <-> `uttara-house-building` |
| 2 | `turag-local` | Turag (তুরাগ) | Local/Sitting | Yes | `jatrabari` <-> `sayedabad` <-> `rampura` <-> `badda-link-road` <-> `jamuna-future-park` <-> `khilkhet` <-> `airport` <-> `uttara-house-building` |
| 3 | `bihongo-local` | Bihongo (বিহঙ্গ) | Local/Sitting | Yes | `mirpur-12` <-> `mirpur-10` <-> `kazipara` <-> `shewrapara` <-> `agargaon` <-> `farmgate` <-> `karwan-bazar` <-> `shahbagh` <-> `paltan` <-> `gulistan` |
| 4 | `alif-local` | Alif (আলিফ) | Local/Sitting | Yes | `mirpur-10` <-> `kazipara` <-> `agargaon` <-> `mohakhali` <-> `gulshan-2` <-> `badda-link-road` <-> `rampura` |
| 5 | `shikhor-local` | Shikhor (শিখর) | Local/Sitting | Yes | `mirpur-12` <-> `mirpur-10` <-> `shewrapara` <-> `agargaon` <-> `farmgate` <-> `shahbagh` <-> `gulistan` <-> `sayedabad` <-> `jatrabari` |
| 6 | `victor-classic` | Victor Classic (ভিক্টর ক্লাসিক) | Local/Sitting | Yes | `gulistan` <-> `paltan` <-> `malibagh` <-> `rampura` <-> `badda-link-road` <-> `kuril-bishwa-road` <-> `khilkhet` <-> `airport` <-> `uttara-house-building` |
| 7 | `anabil-super` | Anabil Super (অনাবিল সুপার) | Local/Sitting | Yes | `jatrabari` <-> `sayedabad` <-> `malibagh` <-> `rampura` <-> `badda-link-road` <-> `jamuna-future-park` <-> `kuril-bishwa-road` <-> `airport` <-> `uttara-house-building` |
| 8 | `projapoti-local` | Projapoti (প্রজাপতি) | Local/Sitting | Yes | `gabtoli` <-> `technical` <-> `mirpur-1` <-> `mirpur-10` <-> `kuril-bishwa-road` <-> `khilkhet` <-> `airport` <-> `uttara-house-building` |
| 9 | `dhaka-chaka-ac` | Dhaka Chaka (ঢাকা চাকা) | AC | No | `banani` <-> `gulshan-2` <-> `badda-link-road` <-> `jamuna-future-park` <-> `kuril-bishwa-road` |
| 10 | `achim-local` | Achim (অসীম) | Local/Sitting | Yes | `gabtoli` <-> `technical` <-> `mirpur-1` <-> `mirpur-10` <-> `banani` <-> `gulshan-2` <-> `badda-link-road` <-> `rampura` <-> `sayedabad` <-> `jatrabari` |
| 11 | `bikash-local` | Bikash (বিকাশ) | Local/Sitting | Yes | `new-market` <-> `science-lab` <-> `dhanmondi-27` <-> `asad-gate` <-> `farmgate` <-> `mohakhali` <-> `banani` <-> `khilkhet` <-> `airport` <-> `uttara-house-building` |
| 12 | `thikana-local` | Thikana (ঠিকানা) | Local/Sitting | Yes | `gabtoli` <-> `technical` <-> `shyamoli` <-> `asad-gate` <-> `dhanmondi-27` <-> `science-lab` <-> `new-market` <-> `shahbagh` <-> `gulistan` <-> `motijheel` |
| 13 | `akash-local` | Akash (আকাশ) | Local/Sitting | Yes | `mirpur-12` <-> `mirpur-11` <-> `mirpur-10` <-> `kazipara` <-> `agargaon` <-> `farmgate` <-> `karwan-bazar` <-> `shahbagh` <-> `paltan` <-> `motijheel` |
| 14 | `green-dhaka-ac` | Green Dhaka (গ্রিন ঢাকা) | AC | No | `motijheel` <-> `paltan` <-> `malibagh` <-> `rampura` <-> `badda-link-road` <-> `kuril-bishwa-road` <-> `airport` <-> `uttara-house-building` |

*(Wait: `@data` will also confirm every route's `stops` sequence has accurate intermediate stops and non-decreasing `kmFromStart` & `fareFromStart`, checked automatically by `data/validate.mjs`.)*

---

## 4. Core Algorithms & Module Contracts

### 4.1 Route-Finding & Comparison Flow

```mermaid
flowchart TD
    A["User picks Start Stop (S) and Dest Stop (D)"] --> B{"S === D?"}
    B -- Yes --> C["Return empty state + inline hint"]
    B -- No --> D["Build Stop -> Route index map"]
    D --> E["Scan all routes containing both S and D"]
    E --> F["Check direction valid (i < j or bidirectional)"]
    F --> G["Collect Direct candidates (0 transfers)"]
    D --> H["Scan 1-Transfer pairs (R1 serves S->T, R2 serves T->D)"]
    H --> I{"Prune: R1 != R2, T != S/D, totalKm <= 1.8x directHaversine"}
    I -- Pass --> J["Collect 1-Transfer candidates"]
    I -- Fail --> K["Discard backtracking detour"]
    G --> L["Compute Regular & Student leg fares (BRTA rules)"]
    J --> L
    L --> M["Deduplicate same corridor/transfer, rank Cheapest / Direct / Alternative"]
    M --> N["Sync map polylines + Comparison Cards + Group Split"]
```

### 4.2 Fare Calculation Algorithm (`js/fare-engine.js`)

Given `(route, fromStopId, toStopId, farePolicy)`:

1. **Locate indices:** Find `fromIdx` and `toIdx` in `route.stops`. If `fromIdx === toIdx` or either is missing, throw descriptive error. If `fromIdx > toIdx && !route.bidirectional`, leg is invalid (`null`).
2. **Override lookup:** Check `route.fareOverrides?.["${fromStopId}->${toStopId}"]`, then inverse `"${toStopId}->${fromStopId}"` if `route.bidirectional`.
3. **Stage delta calculation:** If no override, compute:
   - `rawKm = Math.abs(route.stops[toIdx].kmFromStart - route.stops[fromIdx].kmFromStart)`
   - `rawStageFare = Math.abs(route.stops[toIdx].fareFromStart - route.stops[fromIdx].fareFromStart)`
   - If `rawStageFare === 0 && rawKm > 0`, fallback to `Math.round(rawKm * farePolicy.brtaPerKmLocal)`.
   - `regularFare = Math.max(route.minRegularFare, Math.round(rawStageFare))`
4. **Student Half Pass calculation:**
   - If `!route.studentPassEligible || route.minStudentFare === null`:
     - `studentFare = regularFare`
     - `studentDiscountApplied = false`
   - Else:
     - `studentFare = Math.max(route.minStudentFare, Math.ceil((regularFare * farePolicy.studentDiscountRatio)))`
     - `studentDiscountApplied = true`
   - *Note:* Applying BRTA minimum fare **per bus leg** is critical for 1-transfer break-journeys! Two short legs (`৳10` + `৳10` regular -> `৳10` + `৳10` = `৳20` student because each bus enforces its own `৳10` minimum), NOT `max(10, 20 * 0.5) = ৳10`. This directly reflects real Dhaka commuting!
5. **Haversine helper:** `computeHaversineKm(a, b)` returns straight-line distance in km for detour pruning (using `ROAD_TORTUOSITY_FACTOR = 1.35` baseline so short river/flyover corridors aren't wrongly pruned).

### 4.3 Direct + 1-Transfer Finding & Ranking (`js/route-finder.js`)

**Time complexity:** With 33 stops and 14 routes, exhaustive indexed scan takes **< 0.5 ms** in any browser.

```js
// Pseudocode for findRoutes(startId, destId, stopsById, routes, farePolicy, options)
// options: { studentPass: boolean, busTypeFilter: 'all' | 'Local/Sitting' | 'AC' }

1. Validate startId !== destId and both exist in stopsById.
2. Compute baselineKm = max(1.0, computeHaversineKm(start, dest) * 1.35).
3. Build stopToRoutes index Map<stopId, Array<{ route, index }>>.
4. Direct Candidates:
   For each entry in stopToRoutes.get(startId):
     Check if route also contains destId at valid direction.
     Build Leg object { route, fromStopId, toStopId, stopIds[], km, regularFare, studentFare, effectiveFare }.
     Add RouteOption { kind: 'direct', transfers: 0, legs: [leg], totalKm, totalRegularFare, totalStudentFare, totalEffectiveFare, stopCount }.
5. 1-Transfer Candidates (Break-journey):
   For each leg1Route serving startId:
     For each downstream stop T on leg1Route (excluding startId and destId):
       For each leg2Route serving T (where leg2Route.id !== leg1Route.id):
         If leg2Route validly reaches destId after T:
           totalKm = leg1.km + leg2.km
           Prune if totalKm > max(baselineKm * 1.9, baselineKm + 4.0)
           Prune if leg1.stopIds and leg2.stopIds overlap at any stop other than T (avoids U-turn loops)
           Build RouteOption { kind: 'transfer', transfers: 1, transferStopId: T, legs: [leg1, leg2], ... }.
6. Deduplicate transfer options:
   For identical (leg1.route.id, leg2.route.id) pairs, keep only the transfer hub T with lowest totalEffectiveFare (tie-break: lowest totalKm).
7. Select Top Comparison Cards (up to 3 distinct slots + expandable "More options" list):
   - Slot "Cheapest": lowest totalEffectiveFare (tie-break: fewest transfers, then shortest totalKm).
   - Slot "Direct": lowest totalEffectiveFare among kind === 'direct' (if available; if same as Cheapest, tag Cheapest as "Cheapest & Direct" and promote next best Direct/AC option so no duplicate cards appear!).
   - Slot "Alternative": best distinct option NOT already in Cheapest/Direct (prefers AC option if available, otherwise lowest-fare different transfer hub or alternate corridor).
8. Sort remaining routes cleanly for "Show all options" drawer/accordion.
```

**Edge Cases Handled:**
- **Same Start & Destination:** Early return with `{ status: 'same-stop', options: [] }`.
- **Direct route already cheapest:** Shows `Direct & Cheapest` badge on card #1, next distinct direct operator on card #2 (`Fast alternative`), and best AC or 1-transfer hub alternative on card #3.
- **No direct route exists** (e.g., `mirpur-1` -> `rampura` on a filtered subset, or `AC` filter): Clearly labels `"No direct route — best break-journey options shown"` and displays top 3 distinct 1-transfer routes in Ember Orange.
- **AC Student Toggle:** When `studentPass = true` on an AC route (`studentPassEligible: false`), displays clear muted inline caption: `"Student half pass not accepted on AC"` rather than silently showing a misleading discount.

### 4.4 Group Fare Split Calculator (`js/split-calculator.js`)

**Inputs:**
```js
{
  selectedOption,     // RouteOption from route-finder
  regularCount,       // integer 0..20
  studentCount,       // integer 0..20
  paidById,           // 'pool' | 'regular-1' | ... | 'student-1' | ...
  roundUpToFive,      // boolean (default: false; rounds each share UP to nearest 5 BDT)
  customLabels        // optional Map<travelerId, string>
}
```

**Logic:**
1. Guard `totalPeople = regularCount + studentCount`. If `totalPeople === 0`, return empty error state.
2. Compute per-person exact fare:
   - `rawRegularShare = selectedOption.totalRegularFare`
   - `rawStudentShare = selectedOption.totalStudentFare` *(Wait: per person, a student in the group ALWAYS gets the student fare on eligible buses regardless of the single-commuter preview toggle! We clearly reflect this in the UI label: `Student (Half Pass)` passenger count.)*
3. Apply optional Round-up toggle (`৳5` step):
   - `roundUp(amount) = roundUpToFive ? Math.ceil(amount / 5) * 5 : Math.ceil(amount)`
   - Track `roundingDeltaPerPerson = rounded - raw` and `totalRoundingSurplus = totalRounded - totalExact` so commuters see *exact* conductor total vs rounded cash share (e.g., `Exact total ৳65 · Cash rounded to ৳5: ৳70 (+৳5 extra)`).
4. Build `passengers` array: `regular-1..N`, `student-1..M` with `{ id, label, type, exactFare, shareFare, isPayer }`.
5. Compute **Paid By** settlements:
   - If `paidById === 'pool'`: each person pays conductor directly (`settlements = []`).
   - If a specific passenger `P` paid the full bus total:
     - Every other passenger `X` owes `P`: `amount = X.shareFare`
     - `totalToCollectFromOthers = sum(settlements)`
     - `payerNetCost = P.shareFare`
6. Output immutable `SplitResult`:
   `{ totalPeople, totalExact, totalCollected, totalRoundingSurplus, roundUpToFive, paidById, payerLabel, passengers, settlements }`.

### 4.5 Bilingual Summary Formatter (`js/summary-formatter.js`)

Generates a clean, Messenger/WhatsApp-ready plain-text summary (Bengali + English) copied via `navigator.clipboard.writeText`:

```text
Dhaka Bus Fare Summary | ঢাকা বাস ভাড়া হিসাব
----------------------------------------
Route: Mirpur 10 (মিরপুর ১০) → Farmgate (ফার্মগেট)
Option: Direct · Bihongo (বিহঙ্গ) [Local/Sitting]
Distance: 6.6 km | 5 stops

Group Split (3 people):
• Regular x2: ৳20 each (subtotal ৳40)
• Student Half Pass x1: ৳10 each (subtotal ৳10)
Exact Total: ৳50
Rounded (৳5 step): Off

Paid by: Regular 1 (মোট দিয়েছেন: ৳50)
Settlement (কে কাকে দেবেন):
• Regular 2 → Regular 1: ৳20
• Student 1 → Regular 1: ৳10

Note: Estimated BRTA-based fare; verify with conductor.
```

### 4.6 Local Persistence (`js/storage.js`)

Versioned `localStorage` keys (all wrapped in `try/catch` for private-browsing/quota safety):

- `dhakaBusCalc:v1:recentSearches`: array of up to **8** unique `{ startId, destId, timestamp }` entries (most recent first; deduplicated on save).
- `dhakaBusCalc:v1:prefs`: `{ studentPass: boolean, roundUpToFive: boolean, busTypeFilter: 'all' | 'Local/Sitting' | 'AC' }`.

### 4.7 Frozen Shared Interface Contracts (Critical for Parallel Swarm)

All workers code against these exact ES6 export signatures so `@data`, `@engine-and-split`, and `@map-ui` build simultaneously with zero rework:

```js
// js/constants.js
export const STORAGE_KEYS = { RECENT: 'dhakaBusCalc:v1:recentSearches', PREFS: 'dhakaBusCalc:v1:prefs' };
export const MAX_RECENT_SEARCHES = 8;
export const MAX_PASSENGERS_PER_TYPE = 20;
export const ROUND_UP_STEP_BDT = 5;
export const ROUTE_COLORS = {
  DIRECT: '#2563EB',        // Cobalt blue
  TRANSFER_LEG_1: '#EA580C',// Ember orange (solid)
  TRANSFER_LEG_2: '#C2410C',// Deep ember orange (dashed)
  INACTIVE: '#94A3B8',
  START_PIN: '#0F172A',
  DEST_PIN: '#2563EB',
  TRANSFER_HUB: '#EA580C',
};

// js/fare-engine.js
export function computeHaversineKm(coordA, coordB) // -> number
export function calculateLegFare(route, fromStopId, toStopId, farePolicy) // -> LegFare | null

// js/route-finder.js
export function findRoutes(startId, destId, stopsById, routes, farePolicy, options)
// -> { status: 'ok' | 'same-stop' | 'no-route', direct: RouteOption[], transfers: RouteOption[], comparison: { cheapest, direct, alternative }, all: RouteOption[] }

// js/split-calculator.js
export function computeGroupSplit(params) // -> SplitResult

// js/summary-formatter.js
export function formatShareSummary(routeOption, stopsById, splitResult, options) // -> string

// js/storage.js
export function loadRecentSearches() // -> Array<{ startId, destId, timestamp }>
export function saveRecentSearch(startId, destId) // -> updated array
export function clearRecentSearches() // -> []
export function loadPreferences() // -> { studentPass, roundUpToFive, busTypeFilter }
export function savePreferences(prefs) // -> saved prefs
```

---

## 5. UI/UX Layout Blueprint & Design System

### 5.1 Design Tokens (`css/tokens.css` — 3-Layer Architecture)

Grounded in `ui-ux-pro-max` (`--design-system --density 7`) and `unslop` light Ink neutral ramp:

```css
:root {
  /* Layer 1: Primitives */
  --slate-50: #F8FAFC;
  --slate-100: #F1F5F9;
  --slate-200: #E2E8F0;
  --slate-500: #64748B;
  --slate-600: #475569;
  --slate-900: #0F172A;
  --white: #FFFFFF;
  --cobalt-50: #EFF6FF;
  --cobalt-600: #2563EB;
  --cobalt-700: #1D4ED8;
  --ember-50: #FFF7ED;
  --ember-600: #EA580C;
  --ember-700: #C2410C;
  --green-50: #F0FDF4;
  --green-700: #15803D;
  --red-50: #FEF2F2;
  --red-600: #DC2626;

  /* Layer 2: Semantic */
  --bg-app: var(--slate-50);
  --bg-surface: var(--white);
  --bg-raised: var(--slate-100);
  --border-hairline: rgba(15, 23, 42, 0.08);
  --border-strong: rgba(15, 23, 42, 0.16);
  --text-primary: var(--slate-900);
  --text-secondary: var(--slate-600);
  --text-muted: var(--slate-500);
  --accent-direct: var(--cobalt-600);
  --accent-direct-ink: var(--cobalt-700);
  --accent-direct-soft: var(--cobalt-50);
  --accent-transfer: var(--ember-600);
  --accent-transfer-ink: var(--ember-700);
  --accent-transfer-soft: var(--ember-50);
  --color-savings: var(--green-700);
  --color-savings-soft: var(--green-50);
  --color-danger: var(--red-600);
  --color-danger-soft: var(--red-50);

  /* Layer 3: Components & Motion */
  --font-ui: 'Inter', 'Noto Sans Bengali', system-ui, sans-serif;
  --font-mono: 'IBM Plex Mono', 'Noto Sans Bengali', monospace;
  --radius-chip: 6px;
  --radius-control: 8px;
  --radius-card: 12px;
  --radius-panel: 16px;
  --shadow-float: 0 8px 24px rgba(15, 23, 42, 0.08);
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
  --ease-standard: cubic-bezier(0.22, 1, 0.36, 1);
  --duration-fast: 150ms;
  --duration-menu: 180ms;
  --duration-sheet: 320ms;
}
```

> **Contrast Check (WCAG AA >= 4.5:1):**
> - `#0F172A` on `#FFFFFF`: 17.8:1
> - `#475569` on `#FFFFFF`: 7.5:1
> - `#64748B` on `#FFFFFF`: 4.7:1
> - `#FFFFFF` on `#2563EB`: 5.17:1 (direct badge/button)
> - `#1D4ED8` on `#EFF6FF`: 6.1:1 (direct chip text)
> - `#C2410C` on `#FFF7ED`: 4.92:1 (transfer chip text)
> - `#FFFFFF` on `#C2410C`: 5.18:1 (transfer badge/button)

### 5.2 Desktop Split-View Wireframe (`>= 1024px`)

Full viewport height (`100dvh`), zero outer scroll—only the left control rail scrolls cleanly while the 2D Leaflet map fills the remaining canvas.

```text
+-----------------------------------+---------------------------------------------------+
| [Logo Mark] Dhaka Bus Fare        |                                                   |
| Local fare & split calculator     |     [Legend chip: ● Direct   ● Break-journey]     |
+-----------------------------------+                                                   |
| From   ● [Mirpur 10 / মিরপুর ১০ ] |                  Leaflet 2D Map                   |
|   |                       [Swap ⇅]|         (OpenStreetMap, zoom controls BL)         |
| To     □ [Farmgate / ফার্মগেট   ] |                                                   |
+-----------------------------------+             ● Mirpur 10 (dark pin)                |
| [Student Half Pass]  [All|Local|AC]|              \  (blue polyline + stop dots)       |
+-----------------------------------+               ● Kazipara -> Shewrapara            |
| Recent: Mirpur 10 -> Farmgate     |                  \                                |
|         Uttara -> Rampura         |                   □ Farmgate (cobalt pin)         |
+-----------------------------------+                                                   |
| Route options (3 shown)           |                                                   |
| +-------------------------------+ |                                                   |
| | [Direct & Cheapest]   ৳20     | |                                                   |
| | Bihongo (বিহঙ্গ) · Local      | |                                                   |
| | 6.6 km · 5 stops · ~8 min     | |                                                   |
| +-------------------------------+ |                                                   |
| | [Alternative]         ৳20     | |                                                   |
| | Akash (আকাশ) · Local          | |                                                   |
| +-------------------------------+ |                                                   |
| | [1 Transfer]          ৳30     | |                                                   |
| | Change at Agargaon            | |                                                   |
| +-------------------------------+ |                                                   |
|                                   |                                                   |
| Group split                       |                                                   |
| Regular  [-] 2 [+]  ৳20 each      |                                                   |
| Student  [-] 1 [+]  ৳10 each      |                                                   |
| Paid by  [Regular 1          v]   |                                                   |
| [ ] Round up shares to ৳5         |                                                   |
| --------------------------------- |                                                   |
| Ticket total            ৳50       |                                                   |
| Regular 2 -> Regular 1  ৳20       |                                                   |
| Student 1 -> Regular 1  ৳10       |                                                   |
| [     Copy summary (BN + EN)    ] |                                                   |
+-----------------------------------+---------------------------------------------------+
  Width: 420px fixed (lg) / 440px (xl)         Fluid flex-1 (calc(100vw - sidebar))
```

### 5.3 Mobile Bottom-Sheet Wireframe (`< 1024px`, Uber/Pathao Style)

```text
+-----------------------------------+
| [● From: Mirpur 10          ⇅]    |  <- Floating compact top search card
| [□ To:   Farmgate            ]    |     (safe-area top padding, z-400)
+-----------------------------------+
|                                   |
|                                   |
|      Interactive 2D Map           |  <- Full-screen Leaflet behind sheet
|      (tapping stop sets pin)      |
|                                   |
|                   [+] [-] [⌖]     |  <- Zoom + Recenter Dhaka controls
+-----------------------------------+
|           -----------             |  <- Drag handle (tap toggles snap; pointer drag)
| Direct · Bihongo       ৳20        |  <- PEEK state (~136px): selected route headline
| 3 stops · Student ৳10   [Details] |     + quick Student toggle & Copy icon
| --------------------------------- |
| [Student Pass] [All | Local | AC] |  <- MID (~52dvh) & FULL (~86dvh) reveal:
| Route comparison cards (horiz.    |     horizontal snap cards on mobile +
|   scroll snap on mobile)          |     full Group Split + Copy Summary button
| Group split + Settlements         |
| [    Copy summary (BN + EN)     ] |
+-----------------------------------+
```

**Snap states (CSS `transform: translateY(...)` ONLY—no animated `height` or `top`!):**
- `peek` (default when route not selected or right after pin drop on map): shows drag handle + route summary headline (~136px visible).
- `mid` (~52dvh): shows Student toggle, filter chips, and Route Comparison cards while keeping the map corridor clearly visible above.
- `full` (~86dvh): full scrolling view for Group Split Calculator, Paid By settlements, Recent searches, and Copy Summary.
- Accessibility fallback: drag handle is also a native `<button>` with `aria-expanded` so keyboard and screen-reader users can cycle `peek -> mid -> full` without dragging (satisfies WCAG 2.5.7 Dragging Movements).

### 5.4 Map Visual Language (`js/map-controller.js`)

- **Tile layer:** `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` with a calm subtle CSS filter (`saturate(0.75) brightness(1.03)`) so colored bus polylines pop immediately without visual noise from bright green parks/roads.
- **Stop markers:**
  - Unselected major hub: `10px` white circle with `2px` `#0F172A` ring, subtle tooltip on hover/focus (`Mirpur 10 · মিরপুর ১০`).
  - Unselected regular stop: `7px` white circle with `1.5px` `#64748B` ring (shown more prominently at zoom >= 13).
  - **Start pin:** `18px` solid `#0F172A` badge with white inner dot + permanent concise label.
  - **Destination pin:** `18px` solid `#2563EB` square-rounded marker with white inner square.
  - **Transfer hub pin:** `16px` `#EA580C` double-ring interchange marker with concise tooltip `Transfer: Agargaon`.
- **Route polylines:**
  - Direct route: solid `5px` `#2563EB` line with crisp `8px` white casing underneath (high readability over streets) + `5px` white/blue intermediate stop dots.
  - Transfer Leg 1: solid `5px` `#EA580C` line with white casing.
  - Transfer Leg 2: dashed (`8, 8`) `5px` `#C2410C` line with white casing so both legs read clearly *even without relying on hue alone* (WCAG 1.4.1 Use of Color).
- **Direct marker click UX:**
  - First click on any stop sets Start (if empty) or opens a crisp Leaflet popup with two 44px-tall buttons: `Set as start` and `Set as destination`.
  - When a route option is selected, `map.fitBounds` pads smoothly to account for the desktop sidebar or mobile bottom-sheet peek height so pins are never obscured underneath the sheet!

### 5.5 Bilingual Search UX (`js/search-combobox.js`)

- Single-pass normalized matching against:
  - `nameEn.toLowerCase()`
  - `nameBn` (exact substring, trimmed Unicode NFC)
  - `area.toLowerCase()`
  - `aliases[]` (e.g., `"m10"`, `"golchottor"`, `"d27"`, `"ফার্মগেইট"`)
- Scoring order: Exact prefix on English/Bangla -> Exact prefix on alias -> Substring match. Shows top 8 results with keyboard support (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`).
- Each dropdown row shows **English name** (primary), **Bangla name** (secondary), and subtle **Area** meta (muted mono/small). Clicking selects stop, drops pin, smoothly pans/zooms map (`flyTo` when single pin, `fitBounds` when both pins are set).
- **Swap button** swaps Start <-> Destination instantly, re-runs route finder, updates polylines, and flips pin styles.

---

## 6. Accessibility, Performance & Browser QA Plan

### 6.1 Accessibility Requirements (WCAG 2.2 AA)

1. **Keyboard navigation:** All stop search inputs, swap button, toggles (`aria-pressed`), steppers (`aria-label`), route cards (`role="radio"` inside `role="radiogroup"` or `<button aria-pressed>`), bottom sheet handle button, and Leaflet zoom/pan (`keyboard: true`) work fully without a mouse.
2. **Touch targets:** Minimum `44x44px` hit area on mobile controls, stepper `-`/`+` buttons, swap button, copy button, and map zoom buttons (`min-h-[44px] min-w-[44px]`).
3. **Focus visibility:** Crisp `2px` solid `#2563EB` outline with `2px` offset (`:focus-visible`) on every interactive control.
4. **Live announcements:** `aria-live="polite"` region for route calculation summary (`Found 3 route options from Mirpur 10 to Farmgate`), passenger count updates, and Copy Summary toast (`Copied`).
5. **Color independence:** Direct (solid blue) vs Transfer (solid + dashed orange + text badge `1 transfer` + transfer icon) never rely solely on color.
6. **Reduced motion:** Wrap transitions in `@media (prefers-reduced-motion: reduce)` removing non-essential slide/scale animations.
7. **Input attributes:** `inputmode="numeric"` on any manual numeric input if editable; semantic `<label>` tied via `for`/`id`.

### 6.2 Core Web Vitals & Performance Budget

- **LCP < 2.5s:** Minimal HTML/CSS shell loads immediately with skeleton card slots; JSON files total < 30 KB uncompressed.
- **CLS < 0.1:** Fixed viewport map height (`100dvh`), reserved heights on route summary cards and toast container (floating overlay, never pushes layout).
- **INP < 200ms:** Route-finder runs in `< 1 ms`; search input debounced (`100ms`); map polyline layer group clears & updates cleanly without recreating the Leaflet map instance.

### 6.3 `browser-qa` Verification Protocol (`@verifier`)

1. **Phase 1 — Smoke Test:** Serve via local HTTP server, confirm `0` console errors, `0` failed network requests (`200/304` on JSON/CSS/JS), capture above-the-fold desktop + mobile screenshots, report LCP/CLS/INP.
2. **Phase 2 — Interaction Test:**
   - Search `"m10"` -> select `Mirpur 10`; search `"ফার্মগেট"` -> select `Farmgate`; verify blue Direct polyline + pins appear.
   - Click map marker directly -> set destination (`Motijheel` or `Rampura`) -> verify Orange 1-transfer break-journey route renders if needed.
   - Swap Start/Dest button -> verify reverse fare works cleanly.
   - Toggle Student Half Pass -> verify fares halve respecting `৳10` min on Local/Sitting AND verify AC route (`Dhaka Chaka` / `Green Dhaka`) displays `"not accepted"` without discounting.
   - Group split: set Regular `2`, Student `1`, Paid by `Regular 1`, toggle Round-up to `৳5` -> assert arithmetic exactness and settlement lines.
   - Click Copy Summary -> verify `"Copied"` toast appears.
   - Reload page -> verify recent search persists from `localStorage`.
   - Invalid/edge flow: pick same Start & Dest -> verify friendly inline empty/warning state.
3. **Phase 3 — Visual Regression (3 Breakpoints):** Screenshots at `375px` (mobile bottom-sheet peek + mid + full), `768px` (tablet), and `1440px` (desktop split-view). Check zero horizontal overflow, clean spacing rhythm, readable Bangla rendering, no obscured pins. *(No prior baseline exists -> label baseline comparison `INCONCLUSIVE` on first run and save baselines inside `qa/screenshots/`.)*
4. **Phase 4 — Accessibility Audit:** Inject/run `axe-core` audit checking WCAG 2.2 AA violations, verify end-to-end Tab/Shift+Tab/Arrow/Enter/Escape keyboard nav and ARIA landmarks (`<header>`, `<main>`, `<aside>`/`<section>`, `aria-live`).
5. **Output:** `qa/REPORT.md` ending in `SHIP` / `SHIP WITH FIXES` / `DO NOT SHIP`.

---

## 7. Swarm Execution Breakdown (`/swarm`)

Work splits cleanly across **4 parallel/staged workers with ZERO file overlap**:

### 7.1 Ownership Matrix (Zero File Conflicts)

| Worker | Owns (Exclusive Write Access) | Reads Only | Cannot Touch |
| :--- | :--- | :--- | :--- |
| **`@data`** | `data/stops.json`, `data/routes.json`, `data/validate.mjs` | `PLAN.md` | `index.html`, `css/*`, `js/*`, `tests/*`, `qa/*` |
| **`@engine-and-split`** | `js/constants.js`, `js/fare-engine.js`, `js/route-finder.js`, `js/split-calculator.js`, `js/summary-formatter.js`, `js/storage.js`, `tests/engine.test.mjs` | `PLAN.md`, `data/*` (for final integration check) | `index.html`, `css/*`, `data/*`, `js/map-controller.js`, `js/ui-renderer.js`, `js/search-combobox.js`, `js/bottom-sheet.js`, `js/toast.js`, `js/app.js` |
| **`@map-ui`** | `index.html`, `css/tokens.css`, `css/styles.css`, `js/map-controller.js`, `js/search-combobox.js`, `js/bottom-sheet.js`, `js/ui-renderer.js`, `js/toast.js`, `js/app.js` | `PLAN.md`, frozen contracts in §4.7 | `data/*`, `js/constants.js`, `js/fare-engine.js`, `js/route-finder.js`, `js/split-calculator.js`, `js/summary-formatter.js`, `js/storage.js`, `tests/*` |
| **`@verifier`** | `qa/REPORT.md`, `qa/screenshots/*` | All project files (read-only) | All application, data, CSS, HTML, and test files |

### 7.2 Dependency DAG

```mermaid
flowchart LR
    P["PLAN.md (Frozen Contracts)"] --> D["@data (stops.json, routes.json, validate.mjs)"]
    P --> E["@engine-and-split (pure JS modules + node tests)"]
    P --> U["@map-ui (HTML, CSS, Leaflet map, UI, app.js)"]
    D --> V["@verifier (data validator + unit tests + browser-qa)"]
    E --> V
    U --> V
```

**Why this runs at maximum parallelism:**
- `@data`, `@engine-and-split`, and `@map-ui` all start **simultaneously in Wave 1** because the exact JSON schemas (§3) and ES6 module export signatures (§4.7) are frozen in `PLAN.md`.
- Only once all three report **done** does `@verifier` start **Wave 2** (running `node data/validate.mjs`, `node --test tests/engine.test.mjs`, local HTTP server, and full `browser-qa` verification). If `@verifier` reports issues, the coordinator routes targeted fixes *solely* to the single file owner!

### 7.3 Worker Briefs (Ready to Copy into `/swarm`)

- **`@data` Brief:**
  - Create `data/stops.json` with all 33 Dhaka stops listed in §3.1 (accurate `lat`/`lng`, English + Bangla names, rich phonetic & Bangla aliases, `isMajorHub` flags).
  - Create `data/routes.json` with all 14 popular Dhaka bus routes listed in §3.2 (accurate stop sequences referencing only valid `stopId`s, non-decreasing `kmFromStart` and `fareFromStart`, realistic `minRegularFare` / `minStudentFare`, `studentPassEligible`, `avgFrequencyMin`, bilingual notes, and practical `fareOverrides`).
  - Create `data/validate.mjs` (Node ES module) checking schema types, coordinate bounds (`23.68..23.90`, `90.32..90.47`), duplicate IDs, dangling `stopId`s, strictly non-decreasing `kmFromStart` & `fareFromStart`, and `studentPassEligible` consistency. Run it and confirm exit code `0`.

- **`@engine-and-split` Brief:**
  - Implement pure ES6 modules strictly matching §4.7 signatures: `js/constants.js`, `js/fare-engine.js`, `js/route-finder.js`, `js/split-calculator.js`, `js/summary-formatter.js`, `js/storage.js`.
  - Zero DOM/Leaflet imports in domain modules. Use named constants, JSDoc comments, and immutable return values.
  - Create `tests/engine.test.mjs` using `node:test` + `node:assert/strict` covering: Haversine sanity, override vs stage fare lookup, bidirectional reversal, BRTA `৳10` minimum student fare per leg (especially on 1-transfer break-journeys!), AC student ineligibility, direct + 1-transfer finding & loop pruning, deduplication/ranking (`cheapest`, `direct`, `alternative`), group split (regular + student + `paidBy` specific person + `pool` + `roundUpToFive`), same-stop edge case, and bilingual summary string output. Run `node --test tests/engine.test.mjs` and confirm 100% pass.

- **`@map-ui` Brief:**
  - Build `index.html`, `css/tokens.css`, `css/styles.css`, `js/map-controller.js`, `js/search-combobox.js`, `js/bottom-sheet.js`, `js/ui-renderer.js`, `js/toast.js`, and `js/app.js` following the `unslop` direction (§1.2), design tokens (§5.1), wireframes (§5.2–5.3), Leaflet visual spec (§5.4), and accessibility rules (§6.1).
  - Use Tailwind CSS CDN + Lucide icons (`16px`/`18px`, stroke `1.5`, zero emojis in chrome) + Google Fonts (`Inter`, `Noto Sans Bengali`, `IBM Plex Mono`).
  - Wire strictly against the frozen ES6 exports in §4.7. Ensure safe `textContent` / escaping for dynamic strings, graceful `file://` fetch error notice, `fitBounds` padding for sidebar/sheet, keyboard combobox, 44px touch targets, and `aria-live` toast feedback.

- **`@verifier` Brief:**
  - Read-only code review + automated verification. Run `node data/validate.mjs` and `node --test tests/engine.test.mjs`.
  - Start local static server (`python -m http.server 8000` in workspace root) and execute the full 4-phase `browser-qa` checklist (§6.3) across `375px`, `768px`, and `1440px` viewports.
  - Verify `unslop` compliance visually (no gradients/glows/emojis/uppercase tracked labels, crisp Bangla typography, proper contrast, clean tabular numerals).
  - Write `qa/REPORT.md` with saved screenshots and final verdict (`SHIP` / `SHIP WITH FIXES` / `DO NOT SHIP`). Report defects mapped explicitly to the owning worker (`@data`, `@engine-and-split`, or `@map-ui`).

---

## 8. Verification & Open Decisions

### 8.1 Acceptance Criteria (Done When)

- [ ] `node data/validate.mjs` exits `0` (33 stops, 14 routes, zero broken references or fare inversions).
- [ ] `node --test tests/engine.test.mjs` passes all unit tests covering routing, BRTA fares, transfers, and splits.
- [ ] Clicking any 2 map pins OR searching in Bangla/English draws color-coded polylines (Blue = Direct, Orange = 1-Transfer with dashed 2nd leg + transfer hub ring).
- [ ] Side-by-side comparison cards cleanly distinguish Cheapest, Direct, and Alternative without duplicates.
- [ ] Student Half Pass respects `৳10` min fare per leg on eligible Local/Sitting buses and transparently flags AC buses as ineligible.
- [ ] Group Split handles mixed Regular + Student counts, `Paid by` settlements, and optional `৳5` cash round-up.
- [ ] One-click Copy Summary copies clean bilingual text with `"Copied"` toast; recent searches persist across reload.
- [ ] `qa/REPORT.md` confirms clean responsive layout at `375px`, `768px`, and `1440px`, zero console errors, and no critical WCAG 2.2 AA violations.

### 8.2 Open Decisions to Confirm Before Launching `/swarm`

1. **Student Fare Rounding:** For odd regular fares (e.g., `৳25 × 0.5 = ৳12.5`), default is **`Math.ceil` to nearest `৳1` (`৳13`)** respecting `৳10` minimum (and conductors often take `৳15` — covered by the optional `৳5` Round-up toggle). Should student half-pass default instead to nearest `৳5`?
2. **Copy Summary Language:** Currently planned as **bilingual Bengali + English** in one Messenger/WhatsApp-ready block. Keep combined bilingual, or add a small `BN | EN` switch on the copy block?
3. **AC Student Half Pass Policy:** Currently set to `studentPassEligible: false` for `Dhaka Chaka` and `Green Dhaka` (matching real-world Dhaka AC counter rules). Confirm if that matches your project requirements.
4. **Passenger Custom Names:** Default traveler labels are `Regular 1`, `Regular 2`, `Student 1` with optional inline renaming—keep optional inline renaming in v1, or keep strictly numbered labels for simplicity?
