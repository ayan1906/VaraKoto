# VaraKoto Data Match & Audit Report

- **Generated**: 2026-12-27
- **BRTA PDF Circular**: `35.00.0000.020.26.005.16-540` (effective `2026-09-22`, diesel rate **৳2.70/km**, min **৳10**)
- **BRTA Pages Extracted**: 10 of 116 (visually verified PNGs, **0 OCR anomalies**)
- **Stops in `data/stops.json`**: **88** (88 existing verified + 0 newly added)
- **Routes in `data/routes.json`**: **141** (14 existing curated + 127 added from `dhaka-city-local-bus.json`)
- **Matched to BRTA Chart (>= 75% ordered overlap)**: **32**
- **Unmatched (distance-formula / counter-estimate)**: **108**
- **Skipped from external JSON**: **30** (duplicate sequence, existing name, or < 3 mapped stops)

> **Note on fuel type**: Per the 22 Sep 2026 BRTA circular, the ৳2.70/km chart applies only to **diesel** buses and not to CNG/gas-powered or commercial AC counter buses.

## 1. Matched Routes (`brta-chart`)

| Route Name | Route ID | BRTA Route No | Ordered Overlap |
|---|---|---|---:|
| Bihongo | `bihongo-local` | **A-111** | 88% |
| Shikhor | `shikhor-local` | **A-111** | 88% |
| Akash | `akash-local` | **A-111** | 88% |
| Ashirbad Pahibahan | `ashirbad-pahibahan` | **A-127** | 100% |
| Bahon | `bahon` | **A-110** | 83% |
| Best Transport | `best-transport` | **A-101** | 75% |
| Bihanga | `bihanga` | **A-102** | 88% |
| Bikalpa Bus Auto Service | `bikalpa-bus-auto-service` | **A-111** | 88% |
| Bikalpa Bus City Super Service | `bikalpa-bus-city-super-service` | **A-105** | 88% |
| D Link | `d-link` | **A-127** | 83% |
| Dishari | `dishari` | **A-114** | 85% |
| ETC | `etc` | **A-101** | 78% |
| ETC Transport | `etc-transport` | **A-111** | 88% |
| Hazi Transport | `hazi-transport` | **A-111** | 100% |
| Himachal Suveccha | `himachal-suveccha` | **A-101** | 75% |
| Jabale Noor Paribahan | `jabale-noor-paribahan` | **A-105** | 75% |
| Khajababa | `khajababa` | **A-111** | 88% |
| Lams Paribahan | `lams-paribahan` | **A-111** | 75% |
| Mirpur Metro Services | `mirpur-metro-services` | **A-127** | 100% |
| Mirpur Mission | `mirpur-mission` | **A-114** | 80% |
| Mirpur United Service | `mirpur-united-service` | **A-102** | 100% |
| Moumita | `moumita` | **A-127** | 83% |
| New Vision Dhaka | `new-vision-dhaka` | **A-114** | 77% |
| Safety Druti | `safety-druti` | **A-105** | 88% |
| Shadhin Express | `shadhin-express` | **A-111** | 88% |
| Shikhor Paribahan | `shikhor-paribahan` | **A-111** | 88% |
| Shikhor Paribahan | `shikhor-paribahan-2` | **A-111** | 88% |
| Super | `super` | **A-114** | 80% |
| Tanjil Paribahan | `tanjil-paribahan` | **A-114** | 85% |
| Tetulia | `tetulia` | **A-105** | 75% |
| Thikana Express | `thikana-express` | **A-127** | 83% |
| Transilva | `transilva` | **A-110** | 100% |

## 2. Unmatched Routes (`distance-formula` / `counter-estimate`)

| Route Name | Route ID | Bus Type | Fare Source |
|---|---|---|---|
| Raida Enterprise | `raida-enterprise` | Local/Sitting | `distance-formula` |
| Turag | `turag-local` | Local/Sitting | `distance-formula` |
| Alif | `alif-local` | Local/Sitting | `distance-formula` |
| Victor Classic | `victor-classic` | Local/Sitting | `distance-formula` |
| Anabil Super | `anabil-super` | Local/Sitting | `distance-formula` |
| Projapoti | `projapoti-local` | Local/Sitting | `distance-formula` |
| Dhaka Chaka | `dhaka-chaka-ac` | AC | `counter-estimate` |
| Achim | `achim-local` | Local/Sitting | `distance-formula` |
| Bikash | `bikash-local` | Local/Sitting | `distance-formula` |
| Thikana | `thikana-local` | Local/Sitting | `distance-formula` |
| Green Dhaka | `green-dhaka-ac` | AC | `counter-estimate` |
| Achim Paribahan | `achim-paribahan` | Local/Sitting | `distance-formula` |
| Agradut | `agradut` | Local/Sitting | `distance-formula` |
| Airport Bangabandhu Avenue | `airport-bangabandhu-avenue` | Local/Sitting | `distance-formula` |
| Azmeri Glory | `azmeri-glory` | Local/Sitting | `distance-formula` |
| Akash Enterprise | `akash-enterprise` | Local/Sitting | `distance-formula` |
| Akik | `akik` | Local/Sitting | `distance-formula` |
| Al Makka | `al-makka` | Local/Sitting | `distance-formula` |
| Al Madina Plus One | `al-madina-plus-one` | Local/Sitting | `distance-formula` |
| Arnob | `arnob` | Local/Sitting | `distance-formula` |
| Ashulia Classic | `ashulia-classic` | Local/Sitting | `distance-formula` |
| Asmani | `asmani` | Local/Sitting | `distance-formula` |
| ATCL | `atcl` | Local/Sitting | `distance-formula` |
| Ayat | `ayat` | Local/Sitting | `distance-formula` |
| Balaka | `balaka` | Local/Sitting | `distance-formula` |
| Basumati | `basumati` | Local/Sitting | `distance-formula` |
| Basumati Transport | `basumati-transport` | Local/Sitting | `distance-formula` |
| Best Satabdi AC | `best-satabdi-ac` | AC | `counter-estimate` |
| Bhuiyan Paribahan | `bhuiyan-paribahan` | Local/Sitting | `distance-formula` |
| Bikash Paribahan | `bikash-paribahan` | Local/Sitting | `distance-formula` |
| Bondhu Paribahan | `bondhu-paribahan` | Local/Sitting | `distance-formula` |
| Bashumoti | `bashumoti` | Local/Sitting | `distance-formula` |
| BRTC | `brtc` | Local/Sitting | `distance-formula` |
| BRTC | `brtc-2` | Local/Sitting | `distance-formula` |
| BRTC | `brtc-3` | Local/Sitting | `distance-formula` |
| BRTC | `brtc-4` | Local/Sitting | `distance-formula` |
| BRTC | `brtc-5` | Local/Sitting | `distance-formula` |
| BRTC | `brtc-6` | Local/Sitting | `distance-formula` |
| BRTC | `brtc-7` | Local/Sitting | `distance-formula` |
| BRTC Articulated | `brtc-articulated` | Local/Sitting | `distance-formula` |
| Cantonment | `cantonment` | Local/Sitting | `distance-formula` |
| Cantonment Mini Service | `cantonment-mini-service` | Local/Sitting | `distance-formula` |
| City Link | `city-link` | Local/Sitting | `distance-formula` |
| D One Transport | `d-one-transport` | Local/Sitting | `distance-formula` |
| Deepan | `deepan` | Local/Sitting | `distance-formula` |
| Desh Bangla | `desh-bangla` | Local/Sitting | `distance-formula` |
| Dewan | `dewan` | Local/Sitting | `distance-formula` |
| Dhakar Chaka | `dhakar-chaka` | Local/Sitting | `distance-formula` |
| Dipon | `dipon` | Local/Sitting | `distance-formula` |
| Dip Paribahan | `dip-paribahan` | Local/Sitting | `distance-formula` |
| Everest Paribahan | `everest-paribahan` | Local/Sitting | `distance-formula` |
| FTCL | `ftcl` | Local/Sitting | `distance-formula` |
| FTCL | `ftcl-2` | Local/Sitting | `distance-formula` |
| Gazipur Paribahan | `gazipur-paribahan` | Local/Sitting | `distance-formula` |
| Green Anabil | `green-anabil` | Local/Sitting | `distance-formula` |
| Himachal | `himachal` | Local/Sitting | `distance-formula` |
| Itihash | `itihash` | Local/Sitting | `distance-formula` |
| Jabale Noor Paribahan | `jabale-noor-paribahan-2` | Local/Sitting | `distance-formula` |
| Kamal Plus Paribahan | `kamal-plus-paribahan` | Local/Sitting | `distance-formula` |
| kanak | `kanak` | Local/Sitting | `distance-formula` |
| Kironmala Paribahan | `kironmala-paribahan` | Local/Sitting | `distance-formula` |
| Labbayek | `labbayek` | Local/Sitting | `distance-formula` |
| Lal Sabuj | `lal-sabuj` | Local/Sitting | `distance-formula` |
| Malancha | `malancha` | Local/Sitting | `distance-formula` |
| Manjil Express | `manjil-express` | Local/Sitting | `distance-formula` |
| Meghla Transport | `meghla-transport` | Local/Sitting | `distance-formula` |
| Meshkat | `meshkat` | Local/Sitting | `distance-formula` |
| Midline | `midline` | Local/Sitting | `distance-formula` |
| Mirpur Link | `mirpur-link` | Local/Sitting | `distance-formula` |
| Modhumita | `modhumita` | Local/Sitting | `distance-formula` |
| Mohona | `mohona` | Local/Sitting | `distance-formula` |
| Moitri | `moitri` | Local/Sitting | `distance-formula` |
| MTCL-2 | `mtcl-2` | Local/Sitting | `distance-formula` |
| Nur E Makka | `nur-e-makka` | Local/Sitting | `distance-formula` |
| Omama International | `omama-international` | Local/Sitting | `distance-formula` |
| Pallabi Super | `pallabi-super` | Local/Sitting | `distance-formula` |
| Paristhan | `paristhan` | Local/Sitting | `distance-formula` |
| Projapati | `projapati` | Local/Sitting | `distance-formula` |
| Provati Banasree | `provati-banasree` | Local/Sitting | `distance-formula` |
| Raja City Dhaka | `raja-city-dhaka` | Local/Sitting | `distance-formula` |
| Rajanigandha Dhaka | `rajanigandha-dhaka` | Local/Sitting | `distance-formula` |
| Ramjan Dhaka | `ramjan-dhaka` | Local/Sitting | `distance-formula` |
| Robrob Dhaka | `robrob-dhaka` | Local/Sitting | `distance-formula` |
| Rupa Paribahan Dhaka | `rupa-paribahan-dhaka` | Local/Sitting | `distance-formula` |
| Sakalpa Transport | `sakalpa-transport` | Local/Sitting | `distance-formula` |
| Savar Paribahan | `savar-paribahan` | Local/Sitting | `distance-formula` |
| Shadhin | `shadhin` | Local/Sitting | `distance-formula` |
| Shahria Enterprise | `shahria-enterprise` | Local/Sitting | `distance-formula` |
| Shatabdi | `shatabdi` | Local/Sitting | `distance-formula` |
| Suvojatra Bus | `suvojatra-bus` | Local/Sitting | `distance-formula` |
| Siam Transport | `siam-transport` | Local/Sitting | `distance-formula` |
| Skyline | `skyline` | Local/Sitting | `distance-formula` |
| Supravat | `supravat` | Local/Sitting | `distance-formula` |
| Swajan Paribahan | `swajan-paribahan` | Local/Sitting | `distance-formula` |
| Talukdar | `talukdar` | Local/Sitting | `distance-formula` |
| Taranga Plus | `taranga-plus` | Local/Sitting | `distance-formula` |
| Titas | `titas` | Local/Sitting | `distance-formula` |
| Trust Transport Services | `trust-transport-services` | Local/Sitting | `distance-formula` |
| Trust Transport Services | `trust-transport-services-2` | Local/Sitting | `distance-formula` |
| Trust Transport Services | `trust-transport-services-3` | Local/Sitting | `distance-formula` |
| Trust Transport Services | `trust-transport-services-4` | Local/Sitting | `distance-formula` |
| Victor Paribahan | `victor-paribahan` | Local/Sitting | `distance-formula` |
| VIP 27 | `vip-27` | Local/Sitting | `distance-formula` |
| Winner | `winner` | Local/Sitting | `distance-formula` |
| 4 No. Alike Dhaka | `4-no-alike-dhaka` | Local/Sitting | `distance-formula` |
| 6 No. Dhaka | `6-no-dhaka` | Local/Sitting | `distance-formula` |
| 7 No. Dhaka | `7-no-dhaka` | Local/Sitting | `distance-formula` |
| 8 No. Dhaka | `8-no-dhaka` | Local/Sitting | `distance-formula` |

## 3. Unmapped Stops (Need Manual Coordinates or Outside Dhaka Bounds)

Top 60 unmapped stop strings appearing in `sources/dhaka-city-local-bus.json` (not added to avoid fabricating coordinates or exceeding `DHAKA_BOUNDS`):

| Stop Name | Route Occurrences |
|---|---:|
| Hemayetpur | 23 |
| Amin Bazar | 23 |
| Savar | 21 |
| Tongi | 16 |
| Baipayl | 12 |
| Mill Gate | 11 |
| Board Bazar | 11 |
| Nandan Park | 11 |
| Zirani Bazar | 11 |
| Gazipur Chourasta | 11 |
| Station Road | 10 |
| Chittagong Road | 10 |
| Nobinagar | 9 |
| Janapath Moor | 9 |
| Chandra | 8 |
| Kamarpara | 8 |
| Dainik Bangla Moor | 8 |
| Gazipur Bypass | 6 |
| Keraniganj | 6 |
| Zia Uddyan | 5 |
| Zirabo | 5 |
| Konabari | 4 |
| Ashulia | 4 |
| Fantasy Kingdom | 4 |
| Manik Nagar | 4 |
| Vashantek | 4 |
| Workshop | 4 |
| Sony Cenema Hall | 3 |
| Beribadh | 3 |
| Birulia | 3 |
| Dhour | 3 |
| Madanpur | 3 |
| Maowa | 3 |
| Dhakeshwari | 3 |
| Kachukhet | 3 |
| Ghatar Char | 3 |
| Kuril Chourasta | 3 |
| Chashara | 3 |
| Shibu Market | 3 |
| Jalkuri | 3 |
| Golapbag Chourasta | 3 |
| Kazla | 3 |
| Dayaganj | 3 |
| Jurain | 3 |
| Saudi Colony | 3 |
| Garrison (Cantonment) | 3 |
| Kadamtali | 2 |
| Shia Mosque | 2 |
| Old Airport | 2 |
| Duaripara | 2 |
| Rupnagar Abashik | 2 |
| Jamgora | 2 |
| Diabari | 2 |
| Ittefaq Moor | 2 |
| Kanchpur | 2 |
| Vulta | 2 |
| Balughat | 2 |
| Tajmahal Road | 2 |
| Eden College | 2 |
| Tolarbag | 2 |

## 4. OCR / PDF Anomalies

- **0 anomalies** across extracted pages 1–10 (`A-101`, `A-102`, `A-105`, `A-110`, `A-111`, `A-114`, `A-115`, `A-119`, `A-122`, `A-127`). Every table cell matched `max(10, round(km * 2.70))` with strict monotonic progression.
- Remaining PDF pages (11–116) can be batch-extracted into `sources/brta-extracted.json` in future passes and re-run with `node data/build-from-sources.mjs`.
