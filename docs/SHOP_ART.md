# 상점 원화와 상품 도감

내장 이미지 생성 도구(imagegen)로 만든 원화를 WebP로 변환해 `public/assets/merchants/`에 두었습니다. 상인 다섯 명은 모두 게임의 `public/assets/portraits/paladin.png`를 화풍 참고 자료로 사용했습니다. 영웅 초상화와 경로별 배경, 보스 그림은 기존 게임 에셋입니다.

## 상인 공통 지시문

각 상점 그림은 아래 공통 지시문 뒤에 해당 상인의 지시문을 붙여 생성합니다.

```text
Square 1:1 full-bleed, finished in-game shop scene, one original character. The attached silver-haired paladin image is our game's STYLE REFERENCE ONLY. Match the exact dark gothic fantasy graphic novel style, sculptural faces, heroic adult proportions, crisp finely tapered ink drawing over expressive hand-painted cels, realistically lit textures, strong readability at 400px square, deep indigo-black shadows, glints on worn old gold. Dramatic, solemn and beautifully atmospheric, like the portrait art for a 1990s fantasy arcade RPG remastered by a master Japanese illustrator. Do not include the paladin.
At eye level, square intimate medium close-up of the following merchant centered behind their counter, their face the dominant subject, smart and memorable, engaged with viewer as a customer. Keep all of head visible, eyes about 35% from top, chest visible, interesting silhouette framed against pools of light, weathered wood countertop with some wares around 76–85% height. Rich storytelling environment filling every edge. Keep outer corners dark. Do not add any letters, text, title, border, card frame, signs, UI, or watermark. No chibi, mascot designs, photography or 3D render.
```

### stage1.webp

```text
Loren, the wily fox peddler at a torchlit medieval castle gate by dusk. He is an adult anthropomorphic RED FOX, naturalistic angled fox muzzle, fine whiskers and tufts of burnt-orange and cream fur, large upright pointed black-tipped ears, sharp golden eyes, a subtle knowing smirk. Single gold hoop earring. He wears an elaborate draped oxblood red merchant headwrap set WITH A SMALL TURQUOISE AND GOLD GEM between his ears, embroidered dark teal coat with gold trim, old red scarf, leather straps, gold chains and trinkets. He appraises a raised gold coin in his gloved fingers. A small red potion, leather pouches and stacks of old coins on the counter. Behind, folds of crimson awning and a brass hanging lantern to the left, distant gothic castle spires fading into the cool blue twilight at right. Strong honey-gold firelight contrasting the cold sky.
```

### stage2a.webp

```text
Mor, the mysterious raven apothecary in an ancient crypt. Human medieval alchemist wearing a striking carved ivory-bone plague doctor mask with long curved raven beak in three-quarter view and round bronze goggles with glowing teal lenses. Deep petrol green brocade hood and cloak, black raven feather mantle, brass clasps, bandolier of tiny vials. A leather gloved hand holds up a luminous turquoise medicine flask. Behind him the dark gothic vaulted ossuary is full of shelves, bottles, a skull and drying herbs. Wisps of turquoise mist lit by the flask, with warm wax candles and mysterious pools of teal light in the gloom.
```

### stage2b.webp

```text
Irena, mature and serenely beautiful elven moonlight scribe in a secret monastic library. Long silvery platinum-blonde hair with tiny braids and a crimson feather on one side, pointed ears, lavender eyes, pale skin, delicate gold circlet set with ruby, burgundy and dark purple velvet high-collared scholar's robes with gold needlework. With a subtle smile she looks up at us from an open leather-bound codex with illuminated pages, holding a large elegant ivory feather quill. Gothic pointed window at the left with luminous lavender moon, cold violet-blue moonlight over bookshelves and warm candles. Air of a secret she wants to let us in on.
```

### stage3.webp

```text
Dorn, a brawny, proud older dwarf master smith at his volcanic forge. Broad rugged weathered face, deeply creased brow, long thick braided fiery red beard with gold bands, striking white bushy eyebrows and white moustache, bald crown, a set of round brass smithing goggles pushed up on his forehead. His expression is a confident welcoming grin. Soot on muscular arms, massive leather apron, banded steel shoulder plate on one shoulder, traditional hammer resting against the other shoulder. Glowing orange coals in a dark stone furnace behind him and a scattering of forge sparks. Contrasting cool blue slate silhouettes, strong orange light shining through the smoke.
```

### stage4.webp

```text
Sera, a dignified, otherworldly adult elven stargazer in a gothic tower observatory above the night clouds. Deep warm brown skin, long windswept sapphire blue hair with silver-blue highlights, long pointed ears, bright ice blue eyes. An elegant openwork gold star-pronged diadem with a cyan gemstone, high collared midnight blue and violet robes stitched with fine star constellations, layered gold jewelry. Benevolent, warm and wise expression. Her hands cradle a small radiant pale blue crystal orb in a gilded armillary ring. Behind, stone arches and a large golden astrolabe in silhouette against a starry indigo sky, tender golden candlelight illuminates her features contrasting icy blue rim lighting.
```

## 상품판과 아이콘

`ledger.webp`는 상품판 배경입니다. `wares.webp`와 `relics.webp`는 640×640 크기로 저장하며, 4행 4열로 나누어 사용합니다. `src/graphics/shop/ShopArt.ts`에서 상품별 위치를 정합니다.

무기 상품은 전투와 같은 [영웅별 무기 시트](../public/assets/icons/armory.webp)를 씁니다. 256×256 크기의 다섯 열은 대검, 도끼, 세검, 철퇴, 지팡이 순입니다. 네 행은 기본, 성화, 뇌전, 일식 순입니다. 기존 `relics.webp`의 마지막 행은 보급품에 계속 사용합니다.

### ledger.webp

```text
An EMPTY horizontal dark game menu background, aspect ratio 5:4 landscape. A closeup perfectly front-on nearly BLACK, deep charcoal brown medieval embossed leather book cover from a 1990s hand-painted Japanese dark fantasy arcade RPG. Show nothing outside the leather surface, full bleed. The entire broad central 90% is uniformly very dark, subtly distressed fine grain and EXTREMELY FAINT near-invisible pressed symmetrical Gothic damask foliage texture, clean and blank enough as a backdrop for light text to be overlaid later. Only at the extreme four corners and outermost left and right edge: beautiful symmetrical aged bronze filigree metal corner caps with fine pointed gothic leaf scrolls, a tiny dark garnet inset in each corner, subtle gold edge-worn glints from firelight. Keep these thin, restricted to the very edges, pointing inward only 5% of width maximum, leave middle of edges quiet. Low contrast corners, dark, rich, elegant, tactile, sharp, old-world, not shiny. NO central motif, no letters, words, icons, clasps, emblems, horizontal lines, grid, rows, title, logo or watermark. Flat straight-on unwarped rectangular surface.
```

### wares.webp

```text
Draw a square, strictly aligned 4 columns × 4 rows game inventory icon sprite sheet. 16 DISTINCT ISOLATED OBJECTS on pure solid black #000000, no frames, no dividers, no lettering. Each item's center is exactly centered in an equal sized square cell (centers at 12.5,37.5,62.5,87.5 percent across and down). Fill about 75% of each cell with one bold object surrounded by clear pure black negative space on all sides for slicing. Jewel-like details, strong graphic silhouettes and dimensional volume optimized for tiny 40px icons. Aged high contrast gothic dark fantasy arcade RPG item illustrations in the style of hand-inked colored gouache fantasy game art. Heavy outlined crisp edges, intense firelit highlights, burnished brass hardware, deep colorful shaded folds, worn leather, precious metals. Beautiful rich color with purposeful variation. No sparkles or cast shadows outside the shapes.
Row 1, left to right: (1) small tied red leather travel satchel, brass buckles and fluffy orange fox tail charm (2) closed emerald-green apothecary coffer with brass corners and skull lock (3) dark violet leather document case with parchment scrolls and a red wax seal (4) rugged brown smith's rucksack with a small hammer strapped to it.
Row 2: (1) blue velvet pouch with bright golden astral star clasp (2) curled orange fox tail talisman with white tip and red braided knot (3) luminous teal heart gemstone in a pair of spread raven wings (4) golden crescent moon bookmark with lilac faceted gem and violet tassel.
Row 3: (1) heavy metal gauntlet with glowing red lava cracks (2) large brilliant blue star-shaped sapphire pendant on a gold chain (3) ancient closed red leather spellbook with embossed gold sunburst, brass buckles (4) ancient open magic book with glowing sky blue pages and rising pale blue light.
Row 4: (1) delicious roasted chicken thigh on bone on a serving plate with green herbs (2) ornate slender rose-colored holy oil flask with winged gold filigree and a gold stopper (3) bright stack of shiny gold coins with one leaning upright coin embossed with a star (4) golden ornate gothic fleur-de-lis heraldic badge with central large red ruby gem.
Follow this order with exactly four items in each of the four rows. No captions or grids or decorations.
```

### relics.webp

```text
Square strictly regular 4 × 4 inventory icon atlas for our original dark fantasy brawler. EXACTLY FOUR COLUMNS AND FOUR ROWS. 16 isolated fantasy RPG illustrations on solid pure black, no gridlines or borders. Each icon occupies 80% of its square cell, centered precisely at 12.5%,37.5%,62.5%,87.5% across and down the canvas. Glossy rich hand-painted high-contrast, 1990s gothic fantasy arcade illustration style, bold silhouettes legible when tiny, exquisite fine etched gold highlights. Every relic in rows 1 to 3 points DIAGONALLY UP-RIGHT with handle at bottom left and tip at top right. Keep them separate and equally big. Emphasize strong color differences between the rows. Magical, heavy, decorative, precious, legendary.
Each of the first three rows contains four objects in this exact order from left to right: a massive broad paladin greatsword, a broad double-headed berserker battle-axe, a thin aristocratic duelist rapier with an elaborate gold swept hilt, a heavy cleric's flanged mace with an ornate large spiked crown head.
Row 1 = all four are enchanted with glowing fiery ORANGE & GOLD flame motifs and amber gems.
Row 2 = all four are enchanted with glowing electric ICE BLUE lightning, bright silver metal and sapphire stones.
Row 3 = all four are dark obsidian gothic relics enchanted with vivid luminous MAGENTA/VIOLET and blood red ruby gems.
Row 4 is different, four supply items, in exact order: (1) a single bright silver throwing dagger (2) a small sky blue bottle of holy water with a gold cross (3) a round bright ruby red potion in a glass bottle with a cork (4) a rolled parchment scroll bound with a red ribbon and a wax seal.
No words, no markings, no figures, no particle trails outside items, no text of any kind. Keep margin around each icon for slicing into 16 equal cells.
```
