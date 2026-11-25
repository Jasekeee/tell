# Manual false-clue check (5 photos)

Why: the "≤ 1 false clue per photo" rule could not be fully checked by the cloud grader. Its main model ran out of free quota, and the backup model graded only 10 photos.

How (about 20–30 minutes):
1. Open the photo: `eval/photos/<id>.jpg` (or the Wikimedia link).
2. For each clue, mark one: **OK** (it is in the photo and read right; small typos are fine), **MISREAD** (it is there but the text/description is clearly wrong), **NOT THERE** (invented).
3. Count MISREAD + NOT THERE for each list. Pass = on average 1 or fewer per photo, in the full-image list OR in the tiles list.

Descriptions like "brick facade" count as OK if a reasonable person would agree. Only clearly wrong or invented clues count as false.

## e01: Здание пассажа Яушевых (Челябинск) f001.jpg

door, Russia. Photo: `eval/photos/e01.jpg` · [Wikimedia page](https://commons.wikimedia.org/wiki/File:%D0%97%D0%B4%D0%B0%D0%BD%D0%B8%D0%B5_%D0%BF%D0%B0%D1%81%D1%81%D0%B0%D0%B6%D0%B0_%D0%AF%D1%83%D1%88%D0%B5%D0%B2%D1%8B%D1%85_(%D0%A7%D0%B5%D0%BB%D1%8F%D0%B1%D0%B8%D0%BD%D1%81%D0%BA)_f001.jpg)

**Full image** (4 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | street_sign | улица Труда | |
| 2 | architecture | Brick facade with stone detailing | |
| 3 | other | Red awning with text partially visible: | |
| 4 | other | Window view showing buildings across the street | |

False clues in this list: ___

**2×2 tiles** (14 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | architecture | Red and white facade with a glass window frame | |
| 2 | street_sign | 92a | |
| 3 | street_sign | улица Труда | |
| 4 | other | Plaque text: ОБЪЕКТ КУЛЬТУРНОГО НАСЛЕДИЯ ФЕДЕРАЛЬНОГО ЗНАЧЕНИЯ, ЗДАНИЕ ПАССАЖА ЯУШЕВЫХ 1912-1913, ПОДЛЕЖИТ ГОСУДАРСТВЕННОЙ ОХРАНЕ | |
| 5 | other | Архитектор А.А. Федоров | |
| 6 | shop_sign | КАРТИННАЯ ГАЛЕРЕЯ | |
| 7 | architecture | Brick and stucco building facade | |
| 8 | shop_sign | ЧЕЛЯБИНСКИЙ ГОСУДАРСТВЕННЫЙ МУЗЕЙ ИЗОБРАЗИТЕЛЬНЫХ ИСКУССТВ | |
| 9 | shop_sign | ОКТЯБРЯ | |
| 10 | shop_sign | 0+ | |
| 11 | window_view | White and brown window frame with a small balcony railing visible through the glass. | |
| 12 | architecture | Light-colored brick or stone facade | |
| 13 | other | Reflections of light and buildings visible in the glass. | |
| 14 | architecture | Reflection of a multi-story white or light-colored building. | |

False clues in this list: ___

## e10: Corner of Rectory Road and Church Road, Gelligaer - geograph.org.uk - 6390191.jpg

street, United Kingdom. Photo: `eval/photos/e10.jpg` · [Wikimedia page](https://commons.wikimedia.org/wiki/File:Corner_of_Rectory_Road_and_Church_Road,_Gelligaer_-_geograph.org.uk_-_6390191.jpg)

**Full image** (6 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | street_sign | RECTORY ROAD | |
| 2 | vegetation | dense green hedge | |
| 3 | architecture | stone wall bordering a house | |
| 4 | architecture | grey stucco/render building with a dark roof and chimney | |
| 5 | other | utility pole | |
| 6 | street_sign | street sign post with a sign (text unreadable) | |

False clues in this list: ___

**2×2 tiles** (17 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | vegetation | green grass strip along the sidewalk | |
| 2 | other | Utility pole with wires | |
| 3 | architecture | low-rise residential buildings with pastel-colored facades | |
| 4 | architecture | utility pole/wooden post | |
| 5 | street_sign | RECTORY ROAD | |
| 6 | vegetation | Dense, overgrown hedge/ivy covering the wall | |
| 7 | architecture | Scrubbly, textured exterior wall of the house | |
| 8 | architecture | Sloping, tiled roof with a prominent brick chimney and antenna/aerials | |
| 9 | vegetation | Dense, dark green hedge in the foreground | |
| 10 | other | red bin next to a green public box | |
| 11 | other | LEADING TO ROMAN SITE | |
| 12 | architecture | Stone/brick retaining wall | |
| 13 | other | Street light fixture | |
| 14 | architecture | Stone wall forming a boundary | |
| 15 | vegetation | Scrub brush/shrubs on the right | |
| 16 | architecture | Roofline of a building visible at bottom-left | |
| 17 | street_sign | street sign visible on the right side of the road, text unreadable | |

False clues in this list: ___

## e13: Melbourne Street Sign.jpg

street, Australia. Photo: `eval/photos/e13.jpg` · [Wikimedia page](https://commons.wikimedia.org/wiki/File:Melbourne_Street_Sign.jpg)

**Full image** (4 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | street_sign | 89 - 101 MELBOURNE ST | |
| 2 | vegetation | Mature trees with green and autumnal foliage | |
| 3 | architecture | Multi-story residential or commercial buildings with light-colored facades | |
| 4 | other | Paved sidewalk and street with asphalt | |

False clues in this list: ___

**2×2 tiles** (17 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | architecture | Multi-story building with beige/tan facade and balconies | |
| 2 | vegetation | Dense green and brownish foliage | |
| 3 | other | Modern street lamp post | |
| 4 | architecture | Clear blue sky | |
| 5 | street_sign | 101ourne ST | |
| 6 | vegetation | Deciduous tree with autumn/winter foliage | |
| 7 | architecture | Paved walkway with geometric stone/paver blocks | |
| 8 | vegetation | Large, established trees with dense green foliage overhanging the walkway | |
| 9 | other | A tall metal pole with a red directional sign pointing upwards | |
| 10 | architecture | Multi-story buildings with stucco facades and balconies | |
| 11 | vegetation | Trees with autumn foliage casting shadows | |
| 12 | other | Black streetlamp/fixture | |
| 13 | architecture | Low-rise building facade visible behind trees on the left side | |
| 14 | shop_sign | Sign displaying 'GUNNESS' | |
| 15 | architecture | Modern commercial building with large windows | |
| 16 | architecture | Asphalt road with painted lane markings | |
| 17 | street_sign | Unreadable street sign | |

False clues in this list: ___

## e17: Wat Pho Nimit Surat Thani school sign.jpg

sign, Thailand. Photo: `eval/photos/e17.jpg` · [Wikimedia page](https://commons.wikimedia.org/wiki/File:Wat_Pho_Nimit_Surat_Thani_school_sign.jpg)

**Full image** (5 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | other | Thai script reading 'โรงเรียนวัดโพธิ์นิมิต Watphonimit School' | |
| 2 | architecture | Ornate, gilded wall structure with gold detailing | |
| 3 | landmark | Large tree trunk on the far right foreground | |
| 4 | vegetation | Lush green foliage and small flowering plants along the base of the wall | |
| 5 | other | Flag (appears to be a Thai flag) visible in the background on the right side | |

False clues in this list: ___

**2×2 tiles** (14 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | architecture | Ornate red and gold facade with decorative carvings and scrolling metalwork. | |
| 2 | vegetation | large, dense green trees in the background | |
| 3 | vegetation | large tree trunk with rough, textured bark in the foreground | |
| 4 | other | Thai script text visible on the black plaque, which appears to read 'โรงเรียน WATTHON' (โรงเรียน) | |
| 5 | school_crest | NUIT | |
| 6 | school_crest | SCHOOL | |
| 7 | architecture | Ornate yellow and red facade with gold detailing | |
| 8 | architecture | ornate yellow and red structure with gold trim | |
| 9 | vegetation | dense green and yellow flowering plants along a low wall | |
| 10 | architecture | thick tree trunk in the foreground | |
| 11 | architecture | ornate metal fence/gate with gold trim | |
| 12 | other | ornate Thai script text on a dark background | |
| 13 | other | A decorative element featuring a white bird or sculpture on top of the metal railing. | |
| 14 | other | white and orange striped flag | |

False clues in this list: ___

## e21: Ascension Cathedral, Almaty KZ.JPG

landmark, Kazakhstan. Photo: `eval/photos/e21.jpg` · [Wikimedia page](https://commons.wikimedia.org/wiki/File:Ascension_Cathedral,_Almaty_KZ.JPG)

**Full image** (5 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | architecture | Yellow and white facade with numerous windows and decorative trim. | |
| 2 | architecture | Ornate, pastel-colored, multi-domed building with elaborate decoration around the rooflines. | |
| 3 | architecture | Prominent gold-colored spire on the central tower. | |
| 4 | vegetation | Mature evergreen trees framing the building on both sides. | |
| 5 | architecture | Green roof sections contrasting with yellow and white walls. | |

False clues in this list: ___

**2×2 tiles** (11 clues)

| # | Type | Clue as read on the device | OK / MISREAD / NOT THERE |
|---|---|---|---|
| 1 | architecture | Ornate yellow and green building facade with white trim and decorative elements | |
| 2 | architecture | Multiple brightly lit rectangular windows with white frames on the building | |
| 3 | vegetation | Large, mature pine trees in the foreground | |
| 4 | architecture | Domed, ornate building with golden domes and colorful patterned facades | |
| 5 | architecture | Elaborate yellow and green building facade with white trim, suggesting classical or Baroque style. | |
| 6 | vegetation | Dark green coniferous trees at the bottom of the image | |
| 7 | architecture | ornate dome with colorful geometric patterns | |
| 8 | architecture | Ornate entrance with steps. | |
| 9 | vegetation | Tall, dense coniferous trees flanking the building. | |
| 10 | architecture | building facade with yellow and white trim | |
| 11 | other | A paved road or street in the immediate foreground | |

False clues in this list: ___

## Result

| | Full image | 2×2 tiles |
|---|---|---|
| False clues, total over 5 photos | ___ | ___ |
| Per photo (total ÷ 5) | ___ | ___ |
| Pass (≤ 1.0)? | ___ | ___ |

(24 full-image clues and 73 tile clues in total.)
