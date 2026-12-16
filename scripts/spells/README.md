# 마법과 필살기 효과

게임을 실행하고 `/spell-preview.html`을 열면 기술을 직접 재생할 수 있습니다. 처음에는 성기사의 성화 연쇄 강타를 보여 줍니다. **다시 시전**으로 같은 기술을 반복하거나 **자동 재생**으로 전체를 살펴보세요. 도감은 무음으로 동작하며 진행 상황을 저장하지 않습니다.

| 조작 | 효과 |
| --- | --- |
| `U` | 직업 특수기 |
| `J + K` | 메가 크래시 |
| `4` | 마법 두루마리 |
| `R` | 섬광 돌파 |
| `L + R` | 일식 해방 |
| `←` / `→` | 이전 / 다음 기술 |

## 원화와 제작 방법

내장 `image_gen`으로 투명 배경을 켜고 참조 그림 없이 네 시트를 각각 생성했습니다. 아래에 시트별 입력을 기록했습니다. 원본의 투명도를 유지해 [배포 폴더](../../public/assets/spells)에 WebP로 저장했습니다. 원화를 새로 만들면 칸 경계가 달라지므로 [프레임 좌표](../../src/graphics/fx/SpellFrames.ts)를 다시 확인하세요.

- [sigils.webp](../../public/assets/spells/sigils.webp)에 네 직업의 마법진을 담았습니다.
- [crests.webp](../../public/assets/spells/crests.webp)에 성검, 화염 늑대, 번개 매와 백합 문양을 담았습니다.
- [pillars.webp](../../public/assets/spells/pillars.webp)에 성화, 용암, 번개, 피의 창과 운석을 담았습니다.
- [sweeps.webp](../../public/assets/spells/sweeps.webp)에 성수 불꽃, 회오리, 두 종류의 참격, 전격과 일식을 담았습니다.

```sh
cwebp -q 96 -alpha_q 100 -m 6 sigils.png -o public/assets/spells/sigils.webp
npm run test:combat
npm run build
```

[SpellArt.ts](../../src/graphics/fx/SpellArt.ts)는 시작할 때 프레임을 등록하고 공통 광원·파동을 생성합니다. [SpellEffects.ts](../../src/graphics/fx/SpellEffects.ts)에서 시전자의 발 위치와 동작에 맞춰 그림과 입자를 함께 재생합니다. [Lightning.ts](../../src/graphics/fx/Lightning.ts)는 호스트가 선택한 적의 위치를 받아 선 사이의 가지를 약 0.05초 간격으로 새로 계산합니다.

[ProjectileArt.ts](../../src/graphics/fx/ProjectileArt.ts)와 [ProjectileZone.ts](../../src/graphics/fx/ProjectileZone.ts)는 투사체와 지속 마법을 담당합니다. [EnemyMagic.ts](../../src/graphics/fx/EnemyMagic.ts)는 일반 몬스터의 시전 자세를 처리합니다. 보스와 중간보스는 [Casting.ts](../../src/graphics/boss/Casting.ts) 및 [Spells.ts](../../src/graphics/boss/Spells.ts)에서 동작에 맞춰 빛과 광선을 그립니다.

## 생성 프롬프트

### sigils

```text
Use case: stylized-concept. Production sprite atlas of spectacular hand illustrated spell effects for an ORIGINAL gothic fantasy arcade brawler. Render on a fully transparent RGBA background. High-end 1990s Japanese arcade art, superb action FX animation art, confident brush calligraphy, dynamic sharp cel shading, blazing white hot highlights, beautiful richly saturated colors, blooming light in fine streaks, tiny crisp sparks peeling off. Bold distinguished silhouettes that read at 100 pixels. Isolated FLOATING MAGIC ONLY. Absolutely no people or terrain, no horizon, no background rectangles, labels, text, grid lines, dividers, or solid backdrop behind any sprite. Top quality premium video game art. Each effect must be WITHIN its OWN invisible cell with at least 8% transparent safety margin, neatly centered. Nothing overlapping between cells. Square 1:1 atlas of exactly FOUR ornate spell circles, on a precise invisible 2x2 grid of equal square cells. Each is a PERFECT ROUND MAGIC CIRCLE, face on like a flat clock dial, not in perspective, all four same size. Delicate but bold light tracery and glyphs on empty alpha. Airy open areas and elegant filigree. These have a LOT of negative space, no solid cores, no background discs.
TOP LEFT: Divine golden light cathedral magic circle, double gold rings with four elongated sparkling cardinal points, thin Gothic rose window petal tracery, sacred eight-pointed sun star mandala. Yellow amber gold and ivory.
TOP RIGHT: crimson infernal fire sigil, rippling red-orange flames spiraling clockwise around a circular bright gold thin ring with dark demonic thorns, a blazing pentagonal knot woven from red light.
BOTTOM LEFT: Thunder blue cosmic frozen lightning circle, concentric bands of sapphire and cyan light, bright electrified crystalline diamond shapes, symmetrical thunderbolt spokes around a small 4 pointed star.
BOTTOM RIGHT: Violet exorcism circle in lavender and iridescent purple, four delicate crescent moons and lily motifs, an elegant four pointed cross in the centre, warm pearl gold highlights. No lettering.
```

### crests

```text
Use case: stylized-concept. Production sprite atlas of spectacular hand illustrated spell effects for an ORIGINAL gothic fantasy arcade brawler. Render on a fully transparent RGBA background. High-end 1990s Japanese arcade art, superb action FX animation art, confident brush calligraphy, dynamic sharp cel shading, blazing white hot highlights, beautiful richly saturated colors, blooming light in fine streaks, tiny crisp sparks peeling off. Bold distinguished silhouettes that read at 100 pixels. Isolated FLOATING MAGIC ONLY. Absolutely no people or terrain, no horizon, no background rectangles, labels, text, grid lines, dividers, or solid backdrop behind any sprite. Top quality premium video game art. Each effect must be WITHIN its OWN invisible cell with at least 8% transparent safety margin, neatly centered. Nothing overlapping between cells. Wide 3:2 canvas. EXACTLY FOUR huge dynamic invocations in a neatly aligned grid of 2 columns, 2 rows of equal rectangular cells. This is an effects sheet with 4 very DIFFERENT illustrations. Glowing semi-ethereal apparitions made OF energy, all looking STRAIGHT OUT toward the viewer, fierce symmetrical silhouette. Wispy sparks and strokes radiating outwards, radiant detailed ornamental contours, no frames or ornaments around each.
TOP LEFT: The Paladin's divine judgement, a brilliant vertical golden sword of light pointing straight down, oversized detailed ornate golden guard, winged blazing SUN behind the hilt with gorgeous widely spread angular feathered wings made from GOLD FIRE and white light.
TOP RIGHT: Mercenary's ravenous crimson Ifrit. A massive demonic WOLF'S HEAD roaring open fanged maw with two back-swept horns, formed out of fiery incandescent ruby, scarlet and amber lava, two fierce blazing yellow eyes and enormous windswept mane of flames trailing horizontally.
BOTTOM LEFT: Storm huntress thunder phoenix. A majestic outstretched falcon formed entirely of brilliant ice blue and white lightning, electric forked wings SPREAD WIDE, royal blue and purple storm energy streaming right and left, razor sharp silver feathers, luminous eyes.
BOTTOM RIGHT: The Saint's miracle. A silvery pink and lilac pair of wide softly curving angelic swan wings, ornate lavender crystal fleur-de-lis and golden halo at the center, showers of magical tiny white feather petals, rich orchid and purple light, no human figure. Do not add any text, icons or borders.
```

### pillars

```text
Use case: stylized-concept. Production sprite atlas of spectacular hand illustrated spell effects for an ORIGINAL gothic fantasy arcade brawler. Render on a fully transparent RGBA background. High-end 1990s Japanese arcade art, superb action FX animation art, confident brush calligraphy, dynamic sharp cel shading, blazing white hot highlights, beautiful richly saturated colors, blooming light in fine streaks, tiny crisp sparks peeling off. Bold distinguished silhouettes that read at 100 pixels. Isolated FLOATING MAGIC ONLY. Absolutely no people or terrain, no horizon, no background rectangles, labels, text, grid lines, dividers, or solid backdrop behind any sprite. Top quality premium video game art. Each effect must be WITHIN its OWN invisible cell with at least 8% transparent safety margin, neatly centered. Nothing overlapping between cells. Wide 3:2 canvas. A single horizontal row of EXACTLY FIVE distinct thin tall VERTICAL pillar effects next to each other, each centered in a separate equal-width tall rectangular cell. 5 columns x 1 row. All FIVE shown completely, standing straight up at the same height with a narrow, forceful burst at the foot of each pillar and point at the very top. The very tip and very bottom of each blast must fit inside. Effect reaches within 8% of top and bottom edges. All are EXPLOSIVE, dynamic, and ornate, NOT actual architecture.
From LEFT to RIGHT:
1. Column of sacred golden-white light from heaven. Brilliant long vertical sword blade made of radiance stabbing into a splash of golden flames, thin glimmering angelic cross guard, smaller ribbons and sparks of gold.
2. An explosive fountain of fiery magma rising vertically, twisting and roaring, broken chunks of basalt with incandescent orange-red cracks bursting into the air. Rich scarlet red, pure yellow highlights.
3. A jagged bolt of ELECTRIC BLUE lightning striking vertically downward, hot white core surrounded by bright cyan forked lightning and a little indigo plasma. High contrast, dramatic.
4. Tornado of dark crimson BLOOD MAGIC shooting up. A tall violent barbed spear of ruby energy bursting out from the ground, spiral ribbons of liquid scarlet, red petals and drops.
5. A giant purple meteor of the eclipse falling STRAIGHT down, trailing a long comet tail of intense magenta and violet flame and breaking apart at the bottom. Dark obsidian core, glowing fuchsia cracks, tongues of purple fire.
Five effects only. No crossovers, no touching. Transparent gaps.
```

### sweeps

```text
Use case: stylized-concept. Production sprite atlas of spectacular hand illustrated spell effects for an ORIGINAL gothic fantasy arcade brawler. Render on a fully transparent RGBA background. High-end 1990s Japanese arcade art, superb action FX animation art, confident brush calligraphy, dynamic sharp cel shading, blazing white hot highlights, beautiful richly saturated colors, blooming light in fine streaks, tiny crisp sparks peeling off. Bold distinguished silhouettes that read at 100 pixels. Isolated FLOATING MAGIC ONLY. Absolutely no people or terrain, no horizon, no background rectangles, labels, text, grid lines, dividers, or solid backdrop behind any sprite. Top quality premium video game art. Each effect must be WITHIN its OWN invisible cell with at least 8% transparent safety margin, neatly centered. Nothing overlapping between cells. Tall portrait 2:3 canvas, EXACTLY SIX effects, arranged two columns by three rows, on an orderly invisible grid of equal cells. Horizontal wide side view. SIX SEPARATE BRUSH PAINTED ELEMENTAL MAGIC STRIKE FX with expressive and varied silhouettes. Left and right in each row. Each effect fits within a single cell.
TOP LEFT: Wide strip of holy FIRE rising upward, ten dancing yellow gold flames lapping up from a shared horizontal pool, several honey colored glowing embers. Only the fire, no ground.
TOP RIGHT: A spiraling tornado of vermilion and orange fire. Wide, low fiery rotating whirlwind shown in perspective, two horizontal elliptical blazing crescents forming a ring, loose trailing speedlines as it spins, hollow center.
MIDDLE LEFT: A single dramatic curved sword swipe of piercing white gold LIGHT, very long sharp crescent from upper left to lower right, clean bold calligraphic speed lines and sparks. Just the arc of light suspended in air, no sword.
MIDDLE RIGHT: A long curved blade slash effect made of bright crimson and magenta dark energy, from upper left to lower right. Black ruby smoke, deep crimson fangs and blood sparks streaming behind. No sword.
BOTTOM LEFT: A circular burst of fierce white and turquoise electric lightning, individual jagged forked bolts radiating out from a tiny bright point, sparks.
BOTTOM RIGHT: A dramatic dark black ablaze total eclipse with a pitch black circular center that is circled by a bright irregular orange-scarlet solar corona, two horizontal lens flare spikes. Fire wisps peeling off the rim.
```
