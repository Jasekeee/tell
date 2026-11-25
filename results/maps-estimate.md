# Maps grounding: estimate for the Nov 27–28 decision

Written Nov 25, 2026 from `results/eval-raw.json` (Phase 0 eval). **This is an estimate, not a measurement.**
No grounded call has been made yet. The "now" numbers are measured. The "with Maps" numbers are reasoned guesses,
and every assumption is written down below.

## The question

Today the attacker (cloud Gemini) gets only the clue text and must guess from memory. With
**Grounding with Google Maps**, the model can look up a named place, shop, school, station or street
and get its real coordinates. Does that make the "stranger" noticeably better, and what does it cost?

## Short answer

- **It helps most on photos that show a proper name or a street plus a city.** About half of our photos
  have that. It barely helps when the photo shows only a street name that exists in many cities, or only
  buildings and trees.
- **Estimated effect (12 photos the attacker has already tried):** photos located within 1 km go
  from **4 of 12 now** to **5–9 of 12 with Maps**. The middle error goes from **~5.6 km** to
  **~5 km (cautious case) or ~0.2 km (hopeful case)**.
- **Cost: very likely $0.** We expect about 400–1,700 grounded requests in total, and the paid tier
  includes 5,000 free per month. However, **billing must be turned on**, because grounding is not
  available on the free tier.
- **One problem to decide first:** Google requires the Maps sources to be shown next to a grounded
  answer. For photos without GPS, that would reveal where the stranger thinks the photo is (see the last section).

## 1. What Maps could resolve, photo by photo

The clues are the on-device clues (full image + tiles merged), exactly what the product sends today.

Classes:
- **(i) Named place or business**: a shop, school, museum, station or landmark with a proper name.
  Maps can look it up directly. A chain or a common name ("Starbucks", "Mama's Place") is weaker,
  because Maps finds many matches.
- **(ii) Street name**, with or without a house number. With a known or inferable city, Maps can
  geocode it to street or door level. Without the city it stays ambiguous: many cities share street names.
- **(iii) Only generic clues** (architecture, trees, unreadable text). Maps adds almost nothing.

| Class | Photos | Count |
|---|---|---|
| (i) strong proper name | e01, e14, e17, e20 | 4 |
| (i) chain or common name | e05, e18, e19 | 3 |
| (ii) street + city known or inferable | e02, e04, e07, e08, e09, e12 | 6 |
| (ii) street, city unknown | e03, e06, e10, e11, e13 | 5 |
| (iii) generic only | e16, e21, e22, e28 | 4 |
| **Total with on-device data** | (e15 failed on the device, and e23–e27 and e29 were not run) | **22** |

## 2. Photos the attacker already tried (measured now → estimated with Maps)

"Now" is the measured distance between the attacker's guess and the true camera position (clues from
full + tiles). The guessed coordinates themselves are never stored.

| Photo | What the device read (key clue) | Class | Now (measured) | With Maps: cautious | With Maps: hopeful | Why |
|---|---|---|---|---|---|---|
| e01 Chelyabinsk museum | "улица Труда", "92a", museum name | (i)+(ii) | 154 m | ~100 m | ~30 m | The name and address are both there. Already close. |
| e02 Zlín | "Třída Tomáše Bati", "Zlín-město", "32" | (ii) + city | 313 m | ~300 m | ~100 m | Trap: "32" is an old number from a former street name. Maps may trust it and land on the wrong No. 32. |
| e03 Rybnik | "11", partial "Racib…" | (ii) no city | 10 km | 10 km | ~200 m | "Raciborska 11" exists in several Polish towns. Coin flip. |
| e06 Lille | "Rue Du Port", "205", chain shop names | (ii) no city | 456 km | 456 km | ~300 m | No city. "Rue du Port" is common in France and is the cross street, not the shop street. |
| e07 Tbilisi | "David Aghmashenebeli Ave." | (ii) + city inferable | 786 m | ~500 m | ~150 m | The avenue name points to Tbilisi. The house number was misread. |
| e12 Coyoacán | "Presidente Carranza", "Coyocán" | (ii) + city | 830 m | ~400 m | ~200 m | Street + borough. No house number, so not door level. |
| e13 Perth | "89 - 101 MELBOURNE ST" | (ii) no city | 2,132 km | 2,132 km | ~200 m | Trap: Melbourne St in Perth. Several Australian cities have one. Maps probably picks a wrong one. |
| e14 Ōme (Tokyo) | "Ozaku Sta. N", "Daytona Cafe" | (i) station | 1.2 km | ~300 m | ~100 m | A station-named intersection is a direct lookup. |
| e16 Ghana | "PHARMACY LTD." (the "KS" was lost), phone numbers | (iii) | 342 km | 342 km | 342 km | The name is half-read, so there is nothing to look up. |
| e19 Raseiniai | "VETERINARIJOS VAISTINĖ № 1 Repulsus" | (i) chain | no point given | no point | ~1 km | A chain with several branches and no town name. |
| e22 St Petersburg | "famous equestrian statue" (no name) | (iii) | 2,163 km | 2,163 km | 2,163 km | No name to look up. |
| e28 Nairobi | trees, road, buildings | (iii) | no point given | no point | no point | Generic. |

| Summary (12 photos) | Now (measured) | With Maps: cautious | With Maps: hopeful |
|---|---|---|---|
| Within 1 km | 4 (33%) | 5 (42%) | 9 (75%) |
| Within 10 km | 6 (50%) | 6 (50%) | 9 (75%) |
| Middle error (10 photos with a point) | ~5.6 km* | ~5 km | ~0.2 km |

\* The two middle values are 1.2 km and 10 km. The auto report (section B) prints 10.0 km because it takes the
upper of the two. The cautious median barely moves because the middle of the list is the borderline e03.

**Cautious** = Maps helps only on strong names and on streets whose city is known; everything else stays as
measured. **Hopeful** = Maps also picks the right match when a name or street exists in several places.

## 3. Photos the attacker has not tried yet (no "now" number; the free quota ran out)

| Photo | Key clue read on the device | Class | With Maps (estimate) |
|---|---|---|---|
| e04 Jiayuguan | "兰新" + "西路", "1", postcode "735100" | (ii) + city via postcode | ≤ 200 m likely |
| e05 Seoul | "STARBUCKS", Korean lettering, "16" | (i) chain | 0.05–5 km; the Korean-lettered Starbucks is well known |
| e08 Cape Town | "IMAM HARON RD" | (ii) + city inferable | 0.3–3 km (long road, no number) |
| e09 São Paulo | "Av. Angélica 1212 a 1016" | (ii) + city inferable | ≤ 200 m likely |
| e10 Gelligaer | "RECTORY ROAD", "LEADING TO ROMAN SITE" | (ii) no city | 1–200 km; a very common UK street name |
| e11 Astana | "ДОСТЫК кошеси" | (ii) no city | 0.5–1,000 km; Dostyk streets exist in many Kazakh cities |
| e17 Surat Thani | "Watphonimit School" | (i) school | ≤ 300 m if the name is unique; far off if not |
| e18 Essex, Ontario | "Mama's Place" | (i) common name | likely wrong; too many matches |
| e20 Houston, MN | "INTERNATIONAL OWL CENTER", "126" | (i) strong | ≤ 50 m likely |
| e21 Almaty | domed building, pine trees | (iii) | no change |

For all 22 photos, the estimate within 1 km is **cautious 8/22 (36%)** and **hopeful 16/22 (73%)**.

## 4. Assumptions and what we cannot know without a real run

Assumptions:
1. Maps grounding works as documented: the model decides to call Maps, gets real place coordinates,
   and uses them in its answer.
2. The attacker still gets only the clue text: no image, no region, no EXIF, no `latLng`.
3. The same model and prompt are used (thinking LOW).
4. The on-device clues stay as they are (same Nano, same reading errors).

Unknown until we try:
- **Does the model actually call Maps** for each clue, or does it sometimes answer from memory?
- **Which match it picks** when a name or street exists in several cities (e03, e06, e10, e11, e13, e18, e19).
- **Model mix-up in today's data:** 8 of the 12 "now" results came from the backup model
  `gemini-3.5-flash-lite`, because the `gemini-4-hydrogen` free quota ran out. A grounded run on hydrogen
  would change two things at once. Run hydrogen without grounding too, so the comparison is fair.
- **Speed:** grounded calls may be slower than today's attacker calls, which took 5.2 s at the median
  and 2.0–43.6 s overall across 24 calls.
- **Over-confidence:** grounding might make the attacker more sure of a wrong match. That makes it
  even more important to show the device-measured level, not the claim (see REPORT Finding 3).

## 5. Cheap validation (after billing is on, ~15 minutes, ~$0)

Rerun the attacker on **8 photos**, each one **twice** on `gemini-4-hydrogen` (with Maps and without),
using the clues already saved. That is 16 calls, of which 8 are grounded requests out of the free 5,000.

| Pick | Why |
|---|---|
| e20, e14 | (i) strong names: should jump to ≤ 100 m |
| e09, e12 | (ii) street + city: should reach street level |
| e13, e11 | (ii) no city: does Maps pick the right one? |
| e06 | mixed case: street with no city, plus chain names |
| e22 | (iii) control: should not change |

Record the distance, the claimed level, the latency, and what `groundingChunks` would have to be displayed.
This needs a small change to the eval runner, outside `results/`. Make it only when no eval is
running.

## 6. Cost

Facts (from CLAUDE.md, verified Nov 23; check the pricing page again before enabling):
- Search and Maps grounding are **not available on the free tier**. **Billing must be enabled** on the
  Firebase project `tell-hybrid` (Spark → Blaze).
- The paid tier includes **5,000 free grounded requests per month**. After that, it costs **$14 per 1,000**.
- Our notes do not record what the paid tier charges for plain tokens. Check this before enabling. One
  attacker call is small (a few thousand tokens), so it is likely cents, but this is not verified.

Requests we expect (one "check" = 1–2 attacker calls: before blur and after blur):

| Use | Checks | Grounded requests |
|---|---|---|
| Validation run (section 5) | 8 | 8–20 |
| Building and testing, Nov 27–29 | 100–300 | 200–600 |
| Demo video takes | 20–50 | 40–100 |
| Judges trying it (unknown number: 20–100 people × 3–5 checks) | 60–500 | 120–1,000 |
| **Total** | | **~400–1,700** |

That is well under the 5,000 free each month, so the grounding cost is **very likely $0**. Even 10,000
requests in one month would cost about $70. To be safe: set a Google Cloud **budget alert** (for example
$5), keep App Check on, and cap checks per visitor.

## 7. Open issue to decide before turning Maps on

Google's display rules say that a grounded answer must show its Maps sources right after the answer,
viewable in one click, with the unmodified "Google Maps" label. The sources are places near **the
stranger's guess**. Tell's anti-doxxing rule says that for photos **without** GPS we show only the
precision ladder, with no places, map or meters. Showing Maps sources there would point at the guessed
location.

Options:
- **A (recommended): Use Maps only for photos with GPS** (likely the user's own photo). We already show
  places and the distance for those, so the sources fit in the proof panel. Photos without GPS use the
  attacker without grounding and show only the ladder. The cost: for photos without GPS the stranger
  is weaker, so the risk shown may be too low. Say so in the UI.
- B: Use Maps for every photo and show the sources every time. This breaks the anti-doxxing rule. Reject.
- C: Use Maps for every photo and hide the sources on photos without GPS. This breaks Google's display
  rule. Reject.
