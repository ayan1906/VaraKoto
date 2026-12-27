# QA Report — Dhaka Bus Fare & Route Split Calculator (Final — Pass 7)

**Target URL:** `http://127.0.0.1:8006`  
**Workspace:** `c:\Users\Ayan\Desktop\college project`  
**Date:** 2026-12-27  
**Browser:** Chromium 156.0.8078.4 via Python Playwright (headless)  
**Visual Baseline Comparison:** `INCONCLUSIVE` (no prior committed baselines before Wave 2; Pass 6 & Pass 7 baselines saved in `qa/screenshots/`).

---

## Automated Checks Summary
- **`node data/validate.mjs`:** **PASS (exit 0)** — 33 stops (20 major hubs, 33 reachable, `mirpur-1` & `gabtoli` aligned within landmark precision), 14 routes (12 Local/Sitting, 2 AC), `0` warnings, `0` errors.
- **`node --test tests/engine.test.mjs`:** **PASS (24/24, exit 0)**.

---

## Pass 7 Verification Matrix (Geolocation Accuracy & Top 3 Nearest Stops)

| Check | Status | Evidence |
|---|---|---|
| Console / page / local failed requests | **PASS** | `0` console errors, `0` page errors, `0` failed local requests in both scenarios |
| **Coarse Wi-Fi/ISP scenario** (`23.7920, 90.3740`, `±1500 m`, Light mode) | **PASS** | Shows `Accuracy: ±1.5 km`, `Refining location accuracy...`, orange accuracy circle, calm warning `"Approximate location (Wi-Fi/network). If this is off, pick your stop below or tap the map."` (`pass7_01`) |
| **Top 3 nearest stops + non-#1 selection** | **PASS** | Lists `Shewrapara (76 m)`, `Kazipara (685 m)`, `Agargaon (1.6 km)` with `Set as start` / `Dest` + `Retry GPS` + `Pick on map`; clicking 2nd stop set Start to **`Kazipara · কাজীপাড়া`** |
| **Accurate GPS scenario** (`23.8069, 90.3687`, `±25 m`, Dark mode) | **PASS** | Immediate fix, **`hasWarning: false`**, `Accuracy: ±25 m`, `"Drag this blue pin to fine-tune your exact spot."`, #1 stop is **`Mirpur 10 · মিরপুর ১০ (0 m)`**, #2 `Kazipara (1.1 km)`, #3 `Mirpur 11 (1.3 km)` (`pass7_02`) |
| Button touch targets & typography inside popup | **PASS** | `buttonsUnder44px: []` (all 8 buttons `44px` height), `smallTextUnder14px: []` (all text `>= 14px`) |

---

## Screenshots (`qa/screenshots/`)
- `pass7_01_coarse_wifi_light_popup.png` — Light coarse Wi-Fi (`±1.5 km`) warning popup + top 3 stops + accuracy ring
- `pass7_02_accurate_gps_dark_popup.png` — Dark accurate GPS (`±25 m`) popup anchored at Mirpur 10 (0 m)
- *(Prior redesign baselines retained in `qa/screenshots/pass6_*.png`.)*

---

### Verdict: **SHIP**
Pass 7 verified the fresh `watchPosition` refinement, honest accuracy warning, draggable pin cue, top-3 nearest stop selection (including non-#1 pick), Light/Dark popup contrast, `>= 44px` touch targets, `>= 14px` text, `0` console/page/local errors, `0` data validation warnings/errors, and `24/24` unit tests passing.
