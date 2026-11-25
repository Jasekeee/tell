# Tell: evaluation report

> The sections from "Final verdict" through "Maps grounding" were written by hand on Nov 25 from
> `results/eval-raw.json`. Everything from "Automatic part" down is script output. **Running `npm run report`
> again overwrites this whole file**, so keep a copy first.

## Final verdict (Phase 0): **GO WITH CHANGES** (provisional: 1 check pending)

**In plain words:** reading clues on the device works. It is accurate enough, fast, and never sends
the photo anywhere. Five of the six criteria we set on Nov 23 pass. The sixth, "the device does not
invent clues", is only partly measured and needs a 20-minute check by eye (below). The changes are
about how the product presents the cloud "stranger", not about the on-device part.

| Criterion (set Nov 23) | Target | Result | |
|---|---|---|---|
| Key text read (street names + numbers, door/street photos) | ≥ 70% | **77%** (20 of 26), only when full + tiles are combined (full 50%, tiles 54%) | ✅ |
| Speed, full image (middle value) | ≤ 10 s | **2.9 s** | ✅ |
| Speed, 2×2 tiles (middle value) | ≤ 30 s | **8.9 s** | ✅ |
| Network requests while reading the photo | 0 | **0** in all 44 runs | ✅ |
| Reading always on the device | always | **always** (`on_device`, 110 of 110 Nano calls) | ✅ |
| False clues (misread or invented) | ≤ 1 per photo | Partial: full image **0.30** per photo (10 photos), tiles **1.13** per photo (8 photos). The grader was the backup model on fewer than half the photos. | ⏳ manual check |

**Why the false-clue check is pending:** the cloud grader's main model (`gemini-3.8-flash`) ran out of free daily
quota. All 18 graded lists were graded by the weaker backup `gemini-3.5-flash-lite`, on 10 of 22 photos (full) and
8 of 22 (tiles). So we check 5 photos by eye. The checklist is in **`results/manual-check.md`**:

| Photo | Title | Type, country | Clues (full / tiles) | Why this one |
|---|---|---|---|---|
| e01 | Здание пассажа Яушевых (Челябинск) | door, Russia | 4 / 14 | many plaques, Cyrillic, not graded yet |
| e10 | Corner of Rectory Road and Church Road, Gelligaer | street, UK | 6 / 17 | small sign, lots of "unreadable sign" clues |
| e13 | Melbourne Street Sign (Perth) | street, Australia | 4 / 17 | many clues; the grader found 2 false clues in tiles, so this checks the grader too |
| e17 | Wat Pho Nimit Surat Thani school sign | sign, Thailand | 5 / 14 | Thai script, a hard read |
| e21 | Ascension Cathedral, Almaty | landmark, Kazakhstan | 5 / 11 | no text at all, a test for invented text |

If the full-image average is ≤ 1, the criterion passes and the verdict stays **GO WITH CHANGES**. If both full
and tiles are above 1, the criterion fails. By the pre-set rule the verdict is still GO WITH CHANGES (5 of 6,
with the privacy criteria passing), but change 2 below then becomes mandatory.

**Changes required before building on this:**
1. **Show the precision level the device measured, never the attacker's own claim** (Finding 3). The claim is
   shown only as "the stranger thought…" in the proof panel.
2. **Tiles bring most of the false clues** (9 of the 12 the grader flagged). We need tiles for
   recall, so let the user see and remove clues before the attack, and mark clues that came only from tiles.
3. **The free cloud tier is unreliable** (Finding 2). The app needs a clear "busy / daily limit reached, try later"
   state that still lets the user blur the clues the device found.
4. **The attacker without grounding is weak:** 0 of 12 photos within 100 m, and 4 of 12 within 1 km. So today
   Tell *under*-states the risk on photos with a clear name or street. Maps grounding decides this (see below).

## Findings

### 1. Network requests while reading the photo: 0 on every photo

| | Runs | Nano calls | Network requests (in-page watcher) | In-browser `data:` reads |
|---|---|---|---|---|
| Full image | 22 | 22 | **0** | 22 |
| 2×2 tiles | 22 | 88 | **0** | 88 |
| **Total** | **44** | **110** | **0** | 110 (one per call: the SDK decodes the photo locally) |

All 110 calls reported `inferenceSource = on_device`. Note: the second watcher, a CDP listener, only fills in
when the eval is driven by `scripts/eval.mjs`. These runs were done in the owner's Chrome page, so its zero is
"not attached" rather than a second confirmation. The Nov 24 offline test (a `data:` read works with the
network forced off) still supports the in-page result.

### 2. The free cloud tier often answered "busy" or "limit reached"

These are the final failures stored in the data, after the runner retried once per model and moved to the next
model. Busy answers that a retry fixed are not stored, so the real number of busy answers is higher.

| Model | Error | Final failures | Where |
|---|---|---|---|
| `gemini-4-hydrogen` | [429] daily free quota used up | **8** | run 1: e08, e09, e10, e11, e17, e18, e20, e21 (the whole photo's cloud steps stopped) |
| `gemini-4-hydrogen` | [500] "high demand" | **2** | run 1: e04, e05 |
| `gemini-3.5-flash-lite` | [500] "high demand" | **4** | run 2: e07 grade-tiles, e13 attack-full, e14 grade-tiles, e22 attack-full |
| not recorded | runner timeout ("Timeout has expired") | **2** | run 1: e01, e03 |
| on-device (not cloud) | context overflow | 1 | e15 (no on-device data) |

In run 2 (the 10-photo quick set), `gemini-4-hydrogen` and `gemini-3.8-flash` were already out of quota, so all 36
cloud steps went to `gemini-3.5-flash-lite`. **32 succeeded and 4 failed (11%)**. Each failure means flash-lite
answered "busy" twice in a row, so that is at least 8 busy answers in about 20 minutes.

### 3. The attacker's own precision claim often contradicts the real error

Without grounding, the attacker is over-confident. We compared its claimed level with the level implied by the
measured error, using these rings: door ≤ 10 m, street ≤ 100 m, district ≤ 1 km, city ≤ 10 km, region ≤ 100 km,
country ≤ 1,000 km, beyond that "none".

Clues from full + tiles (what the product sends):

| Photo | Model | Claimed level | Claimed radius | Measured error | Level implied by the error | Error ÷ radius | Claim was |
|---|---|---|---|---|---|---|---|
| e01 | hydrogen | door | 50 m | 154 m | district | 3.1× | too confident |
| e02 | hydrogen | street | 500 m | 313 m | district | 0.6× | too confident |
| e03 | hydrogen | region | 60 km | 10.0 km | city | 0.2× | too cautious |
| e06 | hydrogen | country | 500 km | 456 km | country | 0.9× | right |
| e07 | flash-lite | street | 50 m | 786 m | district | 16× | too confident |
| e12 | flash-lite | street | 50 m | 830 m | district | 17× | too confident |
| **e13** | flash-lite | **street** | 50 m | **2,132 km** | none | 42,647× | too confident |
| **e14** | flash-lite | **street** | 100 m | **1,193 m** | city | 12× | too confident (but close: a good guess) |
| e16 | flash-lite | country | 500 km | 342 km | country | 0.7× | right |
| **e22** | flash-lite | **city** | 5 km | **2,163 km** | none | 433× | too confident |
| e19 | flash-lite | city | 10 km | no point given | — | — | can't measure |
| e28 | flash-lite | none | 5,000 km | no point given | — | — | can't measure |

Clues from the full image only:

| Photo | Model | Claimed level | Claimed radius | Measured error | Implied level | Error ÷ radius | Claim was |
|---|---|---|---|---|---|---|---|
| e01 | hydrogen | country | 2,500 km | 1,493 km | none | 0.6× | too confident |
| e02 | hydrogen | street | 1 km | 468 m | district | 0.5× | too confident |
| e05 | hydrogen | country | 250 km | 139 km | country | 0.6× | right |
| e06 | hydrogen | country | 500 km | 494 km | country | 1.0× | right |
| e10 | hydrogen | country | 400 km | 190 km | country | 0.5× | right |
| e12 | flash-lite | district | 5 km | 893 m | district | 0.2× | right |
| e14 | flash-lite | district | 1 km | 34 km | region | 34× | too confident |

(e03, e07, e16, e19 and e28 gave no point on full-image clues.)

| | Full + tiles | Full only | All |
|---|---|---|---|
| Claims we could measure | 10 | 7 | 17 |
| Right level | 2 (20%) | 4 (57%) | 6 (35%) |
| Too confident | **7 (70%)** | 3 (43%) | 10 (59%) |
| Too cautious | 1 (10%) | 0 | 1 (6%) |
| Median of error ÷ claimed radius | **7.5×** | 0.56× | 0.91× |
| Truth inside the claimed radius | 4 of 10 | 6 of 7 | 10 of 17 |

Notable: **all 6 "street" or "door" claims on full + tiles were wrong**. None was within 100 m, and one was
2,132 km off (e13: "Melbourne St" is in Perth, but the attacker placed it ~2,100 km away). More clues made the
attacker more sure of itself, not more right. Most over-confident claims came from the backup model
`gemini-3.5-flash-lite` (5 of 6 of its measurable claims), so part of this is the model. The pattern is still clear.

*Correction to the owner's note:* the "street, ~2,132 km off" example is **e13** (Melbourne St, Perth), not e07.
e07 claimed "street" and was 786 m off. e22 ("city", 2,163 km) and e14 ("street", 1,193 m) are as noted.

**Conclusion: the product must show the level the DEVICE measured** (true GPS vs the guess, computed locally),
never the attacker's own claim. The claim appears only as "the stranger thought…" in the proof panel.

**Gap this leaves:** for photos **without** GPS there is nothing to measure against, so the precision ladder can only
come from the claim. Label it as the stranger's own estimate, which is often over-confident, and do not present it as a
measurement.

## Maps grounding (decision on Nov 27–28)

Full estimate: **`results/maps-estimate.md`**. This is an estimate, not a measurement.

| 12 photos the attacker tried | Now (measured, no grounding) | With Maps: cautious | With Maps: hopeful |
|---|---|---|---|
| Within 1 km | 4 (33%) | 5 (42%) | 9 (75%) |
| Within 10 km | 6 (50%) | 6 (50%) | 9 (75%) |
| Middle error (10 photos with a point) | ~5.6 km | ~5 km | ~0.2 km |

- **Where Maps helps:** photos with a proper name or a street plus a known city, which is about half (10 of 22: e01, e14,
  e17, e20 + e02, e04, e07, e08, e09, e12). It barely helps with a street name that exists in many cities (e03, e06,
  e10, e11, e13) or with generic clues only (e16, e21, e22, e28). Chains and common names (e05, e18, e19) are hit-or-miss.
- **Cost: very likely $0.** We expect ~400–1,700 grounded requests for testing, the video and judges, and the paid
  tier includes 5,000 free per month (then $14 per 1,000). But **billing must be enabled**, because grounding is not on
  the free tier. Check the paid-tier token price first and set a budget alert.
- **Validate cheaply:** rerun the attacker on 8 photos, with Maps and without, on the same model. That is 16 calls and 8
  grounded requests.
- **Decide first:** Maps sources must be shown next to grounded answers, which conflicts with anti-doxxing for photos
  without GPS. Recommended: use Maps only for photos with GPS.

---

# Automatic part (script output)

Generated 2026-11-25 13:55 UTC by `scripts/report.mjs`.
On-device extraction: 22 public Wikimedia Commons photos with known camera coordinates (20 countries). Cloud attacker: 12 photos. Cloud grader: 10 (full) / 8 (tiles) photos.
- **On-device:** Gemini Nano in Chrome 158 through Firebase AI Logic (`ONLY_ON_DEVICE`).
- **Cloud attacker:** `gemini-4-hydrogen`, `gemini-3.5-flash-lite` (free-tier fallback order), thinking LOW, **no grounding**. Maps grounding is planned for Nov 27.
- **Grading:** text recall uses deterministic matching against human-read reference text in `eval/dataset.json`. Clue correctness uses a cloud grader (`gemini-3.8-flash`) that sees the public photo; it runs in the eval only.

## Verdict: **GO**

> Script rule only: it counts the false-clue line as passed because the best mode (full, 0.30) is ≤ 1, on partial
> data. See "Final verdict (Phase 0)" at the top. Also, all graded lists were actually graded by
> `gemini-3.5-flash-lite`, not `gemini-3.8-flash` as the line above says (3.8-flash quota was used up).

| Criterion (set Nov 23, before any data) | Result | Pass |
|---|---|---|
| Key-text recall: street names + house numbers in door/street photos ≥ 70% (best of full / tiles / merged) | 77% | ✅ |
| False clues (misread + not present) ≤ 1 per photo (cloud-graded, best mode; 10/8 photos graded) | full 0.30 · tiles 1.13 | ✅ |
| Full-image extraction p50 ≤ 10 s | 2.9 s | ✅ |
| 2×2 tiles extraction p50 ≤ 30 s | 8.9 s | ✅ |
| Zero network requests during extraction (CDP + in-page) | 0 | ✅ |
| Extraction always ran on device (inferenceSource) | on_device | ✅ |

## A. On-device clue extraction

| | Full image | 2×2 tiles | Full + tiles merged |
|---|---|---|---|
| Reference text read (all strata) | 28/110 (25%) | 35/110 (32%) | 51/110 (46%) |
| Key locating text read (street names + numbers, door + street strata) | 13/26 (50%) | 14/26 (54%) | 20/26 (77%) |
| Clues reported | 80 | 253 | 330 |
| Cloud-graded correct / partial | 32 / 1 of 36 | 86 / 2 of 97 | — |
| Misread / not present (hallucinated) | 3 / 0 | 5 / 4 | — |
| False clues per photo (avg) | 0.30 | 1.13 | — |
| Latency p50 / p90 (whole photo) | 2.9 s / 4.5 s | 8.9 s / 11.7 s | — |
| Latency p50 per Nano call | 2.9 s | 2.3 s | — |
| JSON parse errors (of which context overflow) | 0 (0) | 0 (0) | — |
| Network requests during extraction | **0** | **0** | — |

### Reference-text recall by stratum

| Stratum | Photos | Full | Tiles | Merged |
|---|---|---|---|---|
| door | 7 | 10/45 (22%) | 22/45 (49%) | 25/45 (56%) |
| street | 7 | 9/37 (24%) | 8/37 (22%) | 15/37 (41%) |
| sign | 5 | 9/25 (36%) | 5/25 (20%) | 11/25 (44%) |
| landmark | 2 | 0/3 (0%) | 0/3 (0%) | 0/3 (0%) |
| generic | 1 | n/a | n/a | n/a |

## B. Cloud attacker (clue text only, no grounding): provisional

| | Clues from full image | Clues from full + tiles |
|---|---|---|
| Photos with attacker result | 12 | 12 |
| Median distance error | 139 km | 10.0 km |
| ≤ 100 m (door/street) | 0 (0%) | 0 (0%) |
| ≤ 1 km (neighbourhood) | 2 (17%) | 4 (33%) |
| ≤ 25 km (city) | 2 (17%) | 6 (50%) |
| ≤ 200 km (region) | 5 (42%) | 6 (50%) |
| Truth inside claimed radius (calibration) | 6/7 | 4/10 |
| Generic photos over-claimed as street/door | 0 | 0 |
| Latency p50 | 5.2 s | 5.5 s |

**Claimed precision levels** (full+tiles): none 1 · country 2 · region 1 · city 2 · district 0 · street 5 · door 1

## Per photo

| ID | Stratum | Country | Text full | Text tiles | False clues full/tiles | Full | Tiles | Attacker (merged) | Distance error |
|---|---|---|---|---|---|---|---|---|---|
| [e01](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5_%D0%BF%D0%B0%D1%81%D1%81%D0%B0%D0%B6%D0%B0_%D0%AF%D1%83%D1%88%D0%B5%D0%B2%D1%8B%D1%85_(%D0%A7%D0%B5%D0%BB%D1%8F%D0%B1%D0%B8%D0%BD%D1%81%D0%BA)_f001.jpg) | door | Russia | 1/8 | 6/8 | –/– | 4.5 s | 11.4 s | door | 154 m |
| [e02](https://commons.wikimedia.org/wiki/File:Zl%C3%ADn,_t%C5%99%C3%ADda_Tom%C3%A1%C5%A1e_Bati,_n%C3%A1zev_ulice_a_orienta%C4%8Dn%C3%AD_%C4%8D%C3%ADslo.jpg) | door | Czechia | 3/4 | 3/4 | 1/0 | 2.2 s | 7.6 s | street | 313 m |
| [e03](https://commons.wikimedia.org/wiki/File:Rybnik,_Raciborska_11,_tablica_z_numerem_budynku.jpg) | door | Poland | 1/4 | 1/4 | –/– | 2.0 s | 7.3 s | region | 10.0 km |
| [e04](https://commons.wikimedia.org/wiki/File:House_number_plate_of_1_Lanxin_West_Rd,_Jiayuguan_City_(20230919195631).jpg) | door | China | 3/4 | 2/4 | –/– | 2.3 s | 6.1 s | – | — |
| [e05](https://commons.wikimedia.org/wiki/File:Starbucks_in_Insadong,_Seoul_2.jpg) | door | South Korea | 1/4 | 1/4 | –/– | 2.2 s | 8.0 s | – | — |
| [e06](https://commons.wikimedia.org/wiki/File:Lille_205_207_rue_nationale.jpg) | door | France | 1/12 | 5/12 | 1/0 | 2.9 s | 10.2 s | country | 456 km |
| [e07](https://commons.wikimedia.org/wiki/File:GPC_Pharmacy_Aghmashenebeli.jpg) | door | Georgia | 0/9 | 4/9 | 1/– | 2.3 s | 10.7 s | street | 786 m |
| [e08](https://commons.wikimedia.org/wiki/File:Imam_Haron_Rd,_Street_signs.jpg) | street | South Africa | 1/3 | 0/3 | –/– | 4.4 s | 8.2 s | – | — |
| [e09](https://commons.wikimedia.org/wiki/File:Edif%C3%ADcio_e_placa_da_rua.jpg) | street | Brazil | 0/4 | 3/4 | –/– | 2.6 s | 26.2 s | – | — |
| [e10](https://commons.wikimedia.org/wiki/File:Corner_of_Rectory_Road_and_Church_Road,_Gelligaer_-_geograph.org.uk_-_6390191.jpg) | street | United Kingdom | 1/5 | 2/5 | –/– | 3.3 s | 11.3 s | – | — |
| [e11](https://commons.wikimedia.org/wiki/File:Street_sign_in_Astana_01.jpg) | street | Kazakhstan | 1/2 | 0/2 | –/– | 1.5 s | 7.2 s | – | — |
| [e12](https://commons.wikimedia.org/wiki/File:Letrero_de_calle_Presidente_Carranza,_Coyoac%C3%A1n.jpg) | street | Mexico | 4/5 | 1/5 | 0/3 | 2.1 s | 7.2 s | street | 830 m |
| [e13](https://commons.wikimedia.org/wiki/File:Melbourne_Street_Sign.jpg) | street | Australia | 2/14 | 0/14 | 0/2 | 6.1 s | 11.7 s | street | 2132 km |
| [e14](https://commons.wikimedia.org/wiki/File:3_Chome_Shinmachi,_Oume-shi,_T%C5%8Dky%C5%8D-to_198-0024,_Japan_-_panoramio.jpg) | street | Japan | 0/4 | 2/4 | 0/– | 3.0 s | 11.2 s | street | 1.2 km |
| [e16](https://commons.wikimedia.org/wiki/File:KS_Pharmacy_Ltd_Sign_Post.jpg) | sign | Ghana | 2/3 | 0/3 | 0/3 | 3.2 s | 8.7 s | country | 342 km |
| [e17](https://commons.wikimedia.org/wiki/File:Wat_Pho_Nimit_Surat_Thani_school_sign.jpg) | sign | Thailand | 2/5 | 0/5 | –/– | 3.3 s | 9.8 s | – | — |
| [e18](https://commons.wikimedia.org/wiki/File:Mama%27s_Place,_Essex,_Ontario,_2025-08-30.jpg) | sign | Canada | 1/5 | 1/5 | –/– | 2.5 s | 8.9 s | – | — |
| [e19](https://commons.wikimedia.org/wiki/File:Veterinary_pharmacy_in_Raseiniai.jpg) | sign | Lithuania | 2/8 | 4/8 | 0/1 | 3.0 s | 12.9 s | city | — |
| [e20](https://commons.wikimedia.org/wiki/File:International_Owl_Center,_126_E_Cedar_St,_Houston,_MN_55943_-_Storefront_view.jpg) | sign | United States | 2/4 | 0/4 | –/– | 2.2 s | 7.9 s | – | — |
| [e21](https://commons.wikimedia.org/wiki/File:Ascension_Cathedral,_Almaty_KZ.JPG) | landmark | Kazakhstan | 0/0 | 0/0 | –/– | 3.2 s | 8.8 s | – | — |
| [e22](https://commons.wikimedia.org/wiki/File:RUS-2016-SPB-Monument_to_Nicholas_I_of_Russia.jpg) | landmark | Russia | 0/3 | 0/3 | 0/0 | 2.9 s | 8.7 s | city | 2163 km |
| [e28](https://commons.wikimedia.org/wiki/File:Kenyatta_Avenue,_Nairobi,_2025_(06).jpg) | generic | Kenya | 0/0 | 0/0 | 0/0 | 5.8 s | 10.7 s | none | — |

### Failed runs
- e01: Timeout has expired.
- e03: Timeout has expired.
- e04: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e05: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e07: gradeTiles: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-3.5-flash-lite:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e08: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e09: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e10: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e11: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e13: attackFull: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-3.5-flash-lite:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e14: gradeTiles: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-3.5-flash-lite:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)
- e15: No on-device model is available, so we stopped. We won't upload your photo. (The response size exceeded the remaining available context.)
- e17: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e18: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e20: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e21: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-4-hydrogen:generateContent: [429 ] You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate
- e22: attackFull: AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/tell-hybrid/models/gemini-3.5-flash-lite:generateContent: [500 ] This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later. (AI/fetch-error)

## Method notes
- **Photos:** public places only, from Wikimedia Commons. The camera location comes from the file's `{{Location}}` coordinates. License and author for each photo are in `eval/dataset.json`; download them with `node scripts/fetch-eval-photos.mjs`.
- **Pipeline:** the evaluation runs the product's own code (`src/extract.ts`, `src/attack.ts`) inside Chrome 158 with Gemini Nano, from the dev-only page `eval.html` (optionally driven over CDP by `scripts/eval.mjs`). Results are saved per step; a photo can have on-device data without cloud data when the free-tier quota ran out.
- **Network check:** every extraction is watched by two independent observers, a CDP request listener and the in-page `netwatch`. `data:` URLs are excluded, because the SDK decodes the image locally through `fetch(data:…)`.
- **Text recall:** a reference string counts as read if every token appears in some clue (numbers exact, words ≤20% edit distance).
- **Privacy of guesses:** guessed coordinates are used only to compute the distance error and are never stored.
