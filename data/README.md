# VaraKoto Data Guide

This folder contains the active inside-Dhaka bus network used by VaraKoto:

- `stops.json` — Verified Dhaka Metro bus stops (`lat` within `23.68–23.90`, `lng` within `90.30–90.52`).
- `routes.json` — Active inside-Dhaka bus routes and fares.
- `validate.mjs` — Schema, bounds, distance, and orphan-stop validator (`node data/validate.mjs`).

## Disable a Bus
Set `"active": false` on any route object in `data/routes.json`. The app automatically excludes it from search, fare calculations, route lines, and hides any stops that no remaining active route uses.

## Add a New Inside-Dhaka Bus
1. Ensure every stop ID referenced in `route.stops` exists in `data/stops.json` and sits inside Dhaka Metro bounds (`lat: 23.68–23.90`, `lng: 90.30–90.52`).
2. Add a route object with:
   - `"id"` (kebab-case unique slug)
   - `"nameEn"` / `"nameBn"`
   - `"active": true`, `"withinDhaka": true`, `"lastVerified": "YYYY-MM-DD"`
   - `"busType"`: `"Local/Sitting"` (`studentPassEligible: true`, `minRegularFare: 10`, `minStudentFare: 10`) or `"AC"` (`studentPassEligible: false`, `minStudentFare: null`)
   - `"brtaRouteNo"`: official route code or `null`
   - `"fareSource"`: `"brta-chart"` (matched BRTA Sept 22, 2026 diesel chart), `"distance-formula"` (`৳2.70/km`, min `৳10`), or `"counter-estimate"` (AC/counter)
   - `"stops"`: strictly increasing `kmFromStart` starting at `0`, non-decreasing `fareFromStart` starting at `0`
3. Run `node data/validate.mjs` to verify zero errors.

## Fare Reference
- BRTA Dhaka Metro circular `35.00.0000.020.26.005.16-540` (effective `2026-09-22`): diesel bus `৳2.70/km`, min `৳10`. Excludes gas/CNG vehicles and commercial AC counter buses.
