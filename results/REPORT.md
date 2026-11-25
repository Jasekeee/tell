# Tell: evaluation report

Generated 2026-11-25 09:42 UTC by `scripts/report.mjs`.
On-device extraction: 20 public Wikimedia Commons photos with known camera coordinates (18 countries). Cloud attacker: 4 photos. Cloud grader: 0 (full) / 0 (tiles) photos.
- **On-device:** Gemini Nano in Chrome 158 through Firebase AI Logic (`ONLY_ON_DEVICE`).
- **Cloud attacker:** `gemini-4-hydrogen` (free-tier fallback order), thinking LOW, **no grounding**. Maps grounding is planned for Nov 27.
- **Grading:** text recall uses deterministic matching against human-read reference text in `eval/dataset.json`. Clue correctness uses a cloud grader (`gemini-3.8-flash`) that sees the public photo; it runs in the eval only.

## Verdict: **GO WITH CHANGES**

| Criterion (set Nov 23, before any data) | Result | Pass |
|---|---|---|
| Key-text recall: street names + house numbers in door/street photos ≥ 70% (best of full / tiles / merged) | 78% | ✅ |
| False clues (misread + not present) ≤ 1 per photo (cloud-graded, best mode; 0/0 photos graded) | full 0.00 · tiles 0.00 | ❌ |
| Full-image extraction p50 ≤ 10 s | 2.9 s | ✅ |
| 2×2 tiles extraction p50 ≤ 30 s | 8.8 s | ✅ |
| Zero network requests during extraction (CDP + in-page) | 0 | ✅ |
| Extraction always ran on device (inferenceSource) | on_device | ✅ |

## A. On-device clue extraction

| | Full image | 2×2 tiles | Full + tiles merged |
|---|---|---|---|
| Reference text read (all strata) | 26/96 (27%) | 35/96 (36%) | 49/96 (51%) |
| Key locating text read (street names + numbers, door + street strata) | 11/23 (48%) | 14/23 (61%) | 18/23 (78%) |
| Clues reported | 71 | 223 | 291 |
| Cloud-graded correct / partial | 0 / 0 of 0 | 0 / 0 of 0 | — |
| Misread / not present (hallucinated) | 0 / 0 | 0 / 0 | — |
| False clues per photo (avg) | 0.00 | 0.00 | — |
| Latency p50 / p90 (whole photo) | 2.9 s / 4.4 s | 8.8 s / 12.9 s | — |
| Latency p50 per Nano call | 2.8 s | 2.3 s | — |
| JSON parse errors (of which context overflow) | 0 (0) | 0 (0) | — |
| Network requests during extraction | **0** | **0** | — |

### Reference-text recall by stratum

| Stratum | Photos | Full | Tiles | Merged |
|---|---|---|---|---|
| door | 7 | 10/45 (22%) | 22/45 (49%) | 25/45 (56%) |
| street | 6 | 7/23 (30%) | 8/23 (35%) | 13/23 (57%) |
| sign | 5 | 9/25 (36%) | 5/25 (20%) | 11/25 (44%) |
| landmark | 2 | 0/3 (0%) | 0/3 (0%) | 0/3 (0%) |
| generic | 0 | n/a | n/a | n/a |

## B. Cloud attacker (clue text only, no grounding): provisional

| | Clues from full image | Clues from full + tiles |
|---|---|---|
| Photos with attacker result | 6 | 4 |
| Median distance error | 190 km | 10.0 km |
| ≤ 100 m (door/street) | 0 (0%) | 0 (0%) |
| ≤ 1 km (neighbourhood) | 1 (17%) | 2 (50%) |
| ≤ 25 km (city) | 1 (17%) | 3 (75%) |
| ≤ 200 km (region) | 3 (50%) | 3 (75%) |
| Truth inside claimed radius (calibration) | 5/5 | 3/4 |
| Generic photos over-claimed as street/door | 0 | 0 |
| Latency p50 | 9.0 s | 7.1 s |

**Claimed precision levels** (full+tiles): none 0 · country 1 · region 1 · city 0 · district 0 · street 1 · door 1

## Per photo

| ID | Stratum | Country | Text full | Text tiles | False clues full/tiles | Full | Tiles | Attacker (merged) | Distance error |
|---|---|---|---|---|---|---|---|---|---|
| [e01](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5_%D0%BF%D0%B0%D1%81%D1%81%D0%B0%D0%B6%D0%B0_%D0%AF%D1%83%D1%88%D0%B5%D0%B2%D1%8B%D1%85_(%D0%A7%D0%B5%D0%BB%D1%8F%D0%B1%D0%B8%D0%BD%D1%81%D0%BA)_f001.jpg) | door | Russia | 1/8 | 6/8 | –/– | 4.5 s | 11.4 s | door | 154 m |
| [e02](https://commons.wikimedia.org/wiki/File:Zl%C3%ADn,_t%C5%99%C3%ADda_Tom%C3%A1%C5%A1e_Bati,_n%C3%A1zev_ulice_a_orienta%C4%8Dn%C3%AD_%C4%8D%C3%ADslo.jpg) | door | Czechia | 3/4 | 3/4 | –/– | 2.2 s | 7.6 s | street | 313 m |
| [e03](https://commons.wikimedia.org/wiki/File:Rybnik,_Raciborska_11,_tablica_z_numerem_budynku.jpg) | door | Poland | 1/4 | 1/4 | –/– | 2.0 s | 7.3 s | region | 10.0 km |
| [e04](https://commons.wikimedia.org/wiki/File:House_number_plate_of_1_Lanxin_West_Rd,_Jiayuguan_City_(20230919195631).jpg) | door | China | 3/4 | 2/4 | –/– | 2.3 s | 6.1 s | – | — |
| [e05](https://commons.wikimedia.org/wiki/File:Starbucks_in_Insadong,_Seoul_2.jpg) | door | South Korea | 1/4 | 1/4 | –/– | 2.2 s | 8.0 s | – | — |
| [e06](https://commons.wikimedia.org/wiki/File:Lille_205_207_rue_nationale.jpg) | door | France | 1/12 | 5/12 | –/– | 2.9 s | 10.2 s | country | 456 km |
| [e07](https://commons.wikimedia.org/wiki/File:GPC_Pharmacy_Aghmashenebeli.jpg) | door | Georgia | 0/9 | 4/9 | –/– | 2.3 s | 10.7 s | – | — |
| [e08](https://commons.wikimedia.org/wiki/File:Imam_Haron_Rd,_Street_signs.jpg) | street | South Africa | 1/3 | 0/3 | –/– | 4.4 s | 8.2 s | – | — |
| [e09](https://commons.wikimedia.org/wiki/File:Edif%C3%ADcio_e_placa_da_rua.jpg) | street | Brazil | 0/4 | 3/4 | –/– | 2.6 s | 26.2 s | – | — |
| [e10](https://commons.wikimedia.org/wiki/File:Corner_of_Rectory_Road_and_Church_Road,_Gelligaer_-_geograph.org.uk_-_6390191.jpg) | street | United Kingdom | 1/5 | 2/5 | –/– | 3.3 s | 11.3 s | – | — |
| [e11](https://commons.wikimedia.org/wiki/File:Street_sign_in_Astana_01.jpg) | street | Kazakhstan | 1/2 | 0/2 | –/– | 1.5 s | 7.2 s | – | — |
| [e12](https://commons.wikimedia.org/wiki/File:Letrero_de_calle_Presidente_Carranza,_Coyoac%C3%A1n.jpg) | street | Mexico | 4/5 | 1/5 | –/– | 2.1 s | 7.2 s | – | — |
| [e14](https://commons.wikimedia.org/wiki/File:3_Chome_Shinmachi,_Oume-shi,_T%C5%8Dky%C5%8D-to_198-0024,_Japan_-_panoramio.jpg) | street | Japan | 0/4 | 2/4 | –/– | 3.0 s | 11.2 s | – | — |
| [e16](https://commons.wikimedia.org/wiki/File:KS_Pharmacy_Ltd_Sign_Post.jpg) | sign | Ghana | 2/3 | 0/3 | –/– | 3.2 s | 8.7 s | – | — |
| [e17](https://commons.wikimedia.org/wiki/File:Wat_Pho_Nimit_Surat_Thani_school_sign.jpg) | sign | Thailand | 2/5 | 0/5 | –/– | 3.3 s | 9.8 s | – | — |
| [e18](https://commons.wikimedia.org/wiki/File:Mama%27s_Place,_Essex,_Ontario,_2025-08-30.jpg) | sign | Canada | 1/5 | 1/5 | –/– | 2.5 s | 8.9 s | – | — |
| [e19](https://commons.wikimedia.org/wiki/File:Veterinary_pharmacy_in_Raseiniai.jpg) | sign | Lithuania | 2/8 | 4/8 | –/– | 3.0 s | 12.9 s | – | — |
| [e20](https://commons.wikimedia.org/wiki/File:International_Owl_Center,_126_E_Cedar_St,_Houston,_MN_55943_-_Storefront_view.jpg) | sign | United States | 2/4 | 0/4 | –/– | 2.2 s | 7.9 s | – | — |
| [e21](https://commons.wikimedia.org/wiki/File:Ascension_Cathedral,_Almaty_KZ.JPG) | landmark | Kazakhstan | 0/0 | 0/0 | –/– | 3.2 s | 8.8 s | – | — |
| [e22](https://commons.wikimedia.org/wiki/File:RUS-2016-SPB-Monument_to_Nicholas_I_of_Russia.jpg) | landmark | Russia | 0/3 | 0/3 | –/– | 2.9 s | 8.7 s | – | — |

### Failed runs
- e01: Timeout has expired.
- e02: Timeout has expired.
- e03: Timeout has expired.
- e04: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e05: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e06: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-3.8-flash:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e07: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [503 ] Deadline expired before operation could complete. (AI/fetch-error)
- e08: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e09: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e10: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e11: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e12: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e13: No on-device model is available, so we stopped. We won't upload your photo. (The response size exceeded the remaining available context.)
- e14: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e15: No on-device model is available, so we stopped. We won't upload your photo. (The response size exceeded the remaining available context.)
- e16: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e17: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e18: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e19: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e20: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e21: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e22: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate

## Method notes
- **Photos:** public places only, from Wikimedia Commons. The camera location comes from the file's `{{Location}}` coordinates. License and author for each photo are in `eval/dataset.json`; download them with `node scripts/fetch-eval-photos.mjs`.
- **Pipeline:** the evaluation runs the product's own code (`src/extract.ts`, `src/attack.ts`) inside Chrome 158 with Gemini Nano, from the dev-only page `eval.html` (optionally driven over CDP by `scripts/eval.mjs`). Results are saved per step; a photo can have on-device data without cloud data when the free-tier quota ran out.
- **Network check:** every extraction is watched by two independent observers, a CDP request listener and the in-page `netwatch`. `data:` URLs are excluded, because the SDK decodes the image locally through `fetch(data:…)`.
- **Text recall:** a reference string counts as read if every token appears in some clue (numbers exact, words ≤20% edit distance).
- **Privacy of guesses:** guessed coordinates are used only to compute the distance error and are never stored.
