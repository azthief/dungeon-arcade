# Regular enemy sprite sheets

The built-in image generation tool produced one 1536 × 1024 transparent PNG per original enemy with `transparent_background` enabled and no reference images. The lossless WebP sources in `scripts/monsters/art/` retain the original alpha. Each JSON file registers its own source pages. Repeating a prompt will give different coordinates, so review the anchors before replacing the source.

## Packing and review

From the repository root, run `node scripts/monsters/pack.mjs skeleton --preview` to inspect the result in `.cache/monsters/skeleton/preview.png` and `report.json`. Run the same command without `--preview` to write `public/assets/monsters/skeleton.webp`. Substitute any identifier in the table for `skeleton`. To import a new transparent source, use `cwebp -lossless source.png -o scripts/monsters/art/skeleton.webp` before adjusting the matching JSON.

Each original atlas uses four columns and three rows of 448 × 320 cells with the actor pivot at (224, 292). Read cells from left to right. Frames 0–1 are idle, 2–5 are locomotion, 6–8 are the attack or cast, 9 is guard, 10 is recoil and 11 is knockdown. The game displays the cells at half size.

The three Gallery of Eyes enemies share one source image, `art/gallery.webp`. Each uses a single row of four poses in its own packed atlas, with the same cell size and pivot. The manifest maps these poses to the combat animations.

| Enemy | Reference height in game pixels | Registration and design |
| --- | ---: | --- |
| `skeleton` | 100 | The exposed rib cage and short orange scarf keep the buckler and sword readable. The extended thrust leads the hips. |
| `giant_skeleton` | 138 | The crown, turquoise cape and double-bladed axe distinguish the giant from the smaller shield bearer. Align the planted foot for the sweep and overhead chop. |
| `cultist` | 102 | The leading palm carries a ruby orb through the cast. The split robe exposes the passing foot. |
| `wraith` | 113 | The hem floats above the baseline as the torso tilts forward. The recoil uses a separate drawing so the scythe stays in hand. |
| `ghoul` | 83 | Broken wrist chains follow the long claws. Separate crops isolate the raised hand and leaping foot in neighboring drawings. The second sheet adds a pounce, two hanging bite poses and a dismount. |
| `crimson_knight` | 119 | The red plume and high halberd leave room for a broad horizontal strike. The shield covers the torso in guard. |
| `mirror_knight` | 117 | The blue mirror face and diagonal reflection stay visible during the advance and the block. |
| `shadow_thief` | 94 | A bright scarf and belt pouch follow the running stride. The free hand reaches ahead of the hook. |
| `hellhound` | 80 | The planted feet define the idle baseline. Both the extended gallop and biting leap lift clear of it. |
| `blood_bat` | 80 | The torso sets the hover height so the body stays level through the upstroke and downstroke. Only the last frame rests on the ground. |
| `fire_serpent` | 91 | The coiled body stays at the ground pivot. Frame 7 extends the neck for the bite and frame 9 holds the fireball at the open mouth. |
| `flaming_sword` | 72 | The game adds the hover height. Frame 9 telegraphs the attack, frame 7 points horizontally for the dash and frame 11 extinguishes the flame. |
| `magma_spider` | 74 | The rear shell sets the scale while the raised front legs and mandibles lead the attack. |
| `weeping_statue` | 114 | A seated angel guards the beam lane before unfolding its wings for a charge. |
| `spore_mite` | 70 | Green fungal sacs swell during the poison burst. |
| `intellect_devourer` | 90 | The central pink eye stays visible above the tendrils during a curse. |

## Generation prompts

Each full prompt combines its shared opening, a single newline, and the corresponding enemy section below. The last three enemies use the creature opening. The first seven use the humanoid opening.

### Humanoid opening

```text
Create a production-ready high-resolution 2D sprite sheet, landscape canvas 1536 by 1024, genuinely transparent RGBA background. Exactly TWELVE separated full-body drawings on a precise imaginary grid of 4 columns × 3 rows. One entire character per cell with blank gutters on all four sides. Keep the entire silhouette, every extremity, weapon and cloth inside its own cell. Never let neighboring drawings touch or overlap. No labels, no letters, numbers, outlines around cells, no grid lines, no borders, no floor, no ground shadows, decorative particles, detached FX, attack trails, scenography, background or text of any kind.
Original dark fantasy hand-painted 1990s Japanese arcade beat-em-up character animation. Vibrant richly shaded pixel art with sharp dark ink outline, strong graphic cel-shading shapes, fine pixel detailing, deep cool purple-black ambient occlusion, brilliant warm glinting edges from upper left, luminous colored accents, high contrast against a dark dungeon when viewed at 100px tall. Designed as finished iconic arcade game sprites. Consistent recognizable anatomy, equipment and colors throughout, same character design in all 12 poses. All facing RIGHT, moving to screen RIGHT, nose and toes point RIGHT, side view with slight three-quarter view of front of body. Fixed side-on camera. Naturalistic adult proportions, never chibi or caricature. Each drawing must be a DIFFERENT dynamic animation frame, identical head size, consistent scale.
```

### Creature opening

```text
Create a production-ready high-resolution 2D sprite sheet, landscape canvas 1536 by 1024, genuinely transparent RGBA background. Exactly TWELVE separated full-body drawings on a precise imaginary grid of 4 columns × 3 rows. One entire character per cell with blank gutters on all four sides. Keep the entire silhouette, every extremity, weapon and cloth inside its own cell. Never let neighboring drawings touch or overlap. No labels, no letters, numbers, outlines around cells, no grid lines, no borders, no floor, no ground shadows, decorative particles, detached FX, attack trails, scenography, background or text of any kind.
Original dark fantasy hand-painted 1990s Japanese arcade beat-em-up character animation. Vibrant richly shaded pixel art with sharp dark ink outline, strong graphic cel-shading shapes, fine pixel detailing, deep cool purple-black ambient occlusion, brilliant warm glinting edges from upper left, luminous colored accents, high contrast against a dark dungeon when viewed at 100px tall. Designed as finished iconic arcade game sprites. Consistent recognizable anatomy, equipment and colors throughout, same character design in all 12 poses. All facing RIGHT, moving to screen RIGHT, face points RIGHT, side view with slight three-quarter view of front of body. Fixed side-on camera. Naturalistic creature proportions, never chibi or caricature. Each drawing must be a DIFFERENT dynamic animation frame, identical head size, consistent scale.
```

### skeleton

```text
ONE undead dungeon infantry skeleton warrior. Bony, tall, lanky, about six and a half heads tall with long fully visible arms and legs. Grinning bleached ivory skull, angular jaw, two bright ruby pinprick eyes in deep black sockets, distinct exposed rib cage. A beaten bronze shoulder guard, studded leather cross belt and tattered umber waistcloth, a short torn burnt orange scarf, rusty bronze bracers and bits of greave. Hand-painted gold and blue shadows on chunky ivory bones, expressive bony fingers and bare bony feet. Near hand holds one chipped silver arming sword at the ready, offhand a small round weathered wooden buckler with a steel rim and bronze center.
Standing approx 82% of one cell's height. Action order strictly left to right per row.
TOP ROW: 1. Threatening battle-ready upright idle stance with feet planted apart. 2. Same wide stance exhaling, weight settling lower, slight knee bend. 3. Walk briskly right, near leg stretched forward long heel strike and rear foot back. 4. Walk passing pose, near leg under body and far knee lifted forward.
MIDDLE ROW: 1. Walk right opposite stride, far leg stretched out forward and near leg stretched far behind. 2. Other passing pose, far leg planted under body and near knee lifted forward. 3. Attack windup with sword raised back above left shoulder, buckler forward. 4. Explosive strike reaching far RIGHT with silver blade and extended arm horizontal at chest height, lunging.
BOTTOM ROW: 1. Follow-through deep low lunge with sword pointing down and RIGHT, shield still on arm. 2. Upright defensive guard pose, braced with knees bent and feet apart, blocking to RIGHT. 3. Hurt reaction, stagger backwards, head thrown back and chest recoiling, knees buckling. 4. Knocked down completely FLAT on ground on back, horizontal full body visible, head at LEFT and feet to RIGHT, including all equipment.
```

### cultist

```text
ONE occult acolyte of a scarlet eclipse sect, adult sinister spellcaster seven heads tall. Pointed drooping scarlet hood trimmed in gold with ONLY two piercing bright red eyes visible within the pitch-black face opening. Saturated ruby red heavy robes with black-violet lining, gold edging and crescent clasps, wide dark leather belt, long split flapping skirt exposing separate booted legs in each stride. Bloodred round crystal orb with white center held IN his far hand and ornate curved silver ritual dagger with brass pommel in his near hand. Orb fits palm, no detached glow. Ominous stooping stance.
Standing approx 82% of one cell's height. Action order strictly left to right per row.
TOP ROW: 1. Threatening battle-ready upright idle stance with feet planted apart. 2. Same wide stance exhaling, weight settling lower, slight knee bend. 3. Walk briskly right, near leg stretched forward long heel strike and rear foot back. 4. Walk passing pose, near leg under body and far knee lifted forward.
MIDDLE ROW: 1. Walk right opposite stride, far leg stretched out forward and near leg stretched far behind. 2. Other passing pose, far leg planted under body and near knee lifted forward. 3. Spell windup clutching orb to chest and raising dagger, cloth lifted. 4. Thrust bright red orb palm out to screen RIGHT with arm fully extended casting, lunging, dagger lowered.
BOTTOM ROW: 1. Low forward follow-through with trailing robes and outstretched hand, orb still held securely. 2. Upright defensive guard pose, braced with knees bent and feet apart, blocking to RIGHT. 3. Hurt reaction, stagger backwards, head thrown back and chest recoiling, knees buckling. 4. Knocked down completely FLAT on ground on back, horizontal full body visible, head at LEFT and feet to RIGHT, including all equipment.
```

### wraith

```text
ONE ghostly scythe-wielding wraith, an elongated towering sinister specter, six and a half heads tall. Ragged deep peacock teal hood over a shadowy pitch black face except brilliant mint blue eye slits, smoky turquoise tattered floor-length robe with fluttering long tatters flowing to LEFT, antique silver pauldrons, ornate silver collar and glowing cyan trim. Spindly ivory skeletal hands. Floating lower body trailing torn robe ends into vaporous ribbons INSTEAD of visible feet or legs. One sweeping crescent silver scythe with icy cyan blade bevel on a short twisted dark wood shaft wielded in two hands. Blade and handle fully visible, no detached effects or glow. Body occupies 78 percent height of each cell, action order strictly left to right.
TOP ROW: 1. Hovers upright, weapon carried beside body. 2. Lower idle hover, hood dips and tattered hems curl. 3. Forward glide to RIGHT, leaning, tatters trail behind sharply LEFT, weapon forward. 4. Rising glide, robes tucked, weapon lifted.
MIDDLE ROW: 1. Gliding forward leaned toward RIGHT, scythe trailing and ribbon hem tipped up, shoulder down. 2. Lowered glide, robes swirl under body, scythe leading. 3. Attack windup drawing the scythe high behind left shoulder. 4. Explosive striking pose with sweeping blade reaching horizontally far RIGHT, arms fully extended.
BOTTOM ROW: 1. Low follow-through with blade pointing diagonally down to RIGHT. 2. Upright guard blocking with scythe diagonally in front. 3. Hurt recoil, hood flung back, arms opened. 4. Collapsed flat horizontal at bottom with hood to LEFT, robe heaped on ground and scythe alongside.
```

### ghoul

```text
ONE rabid cemetery ghoul, a ferocious adult humanoid undead monster hunched low with long sinewy powerful arms, strong bent legs and pointed ears. Vivid pallid green-grey cadaverous skin, cool green shadows, wiry dark mane, sharp bone-white fangs, glowing sickly yellow eyes, deeply angled brows, pronounced cheekbones, open snarling jaws. Both large hands end in long curved ivory claws. Torn dark brown breeches, red cloth sash, broken iron wrist shackles and bare clawed feet. No weapon, no gore. Primal stalking pose, crouched like a sprinter even at rest with prominent high back.
Standing approx 82% of one cell's height. Action order strictly left to right per row.
TOP ROW: 1. Threatening battle-ready upright idle stance with feet planted apart. 2. Same wide stance exhaling, weight settling lower, slight knee bend. 3. Walk briskly right, near leg stretched forward long heel strike and rear foot back. 4. Walk passing pose, near leg under body and far knee lifted forward.
MIDDLE ROW: 1. Walk right opposite stride, far leg stretched out forward and near leg stretched far behind. 2. Other passing pose, far leg planted under body and near knee lifted forward. 3. Low coiled windup with both clawed arms raised over shoulder and jaws open wide. 4. Explosive pouncing claw attack leaping toward the RIGHT, claws outstretched far to RIGHT, body and legs elongated trailing LEFT.
BOTTOM ROW: 1. Aggressive low landing on bent legs with claws sweeping forward and down to RIGHT. 2. Upright defensive guard pose, braced with knees bent and feet apart, both long clawed arms covering its face in a block to the RIGHT. 3. Hurt reaction, stagger backwards, head thrown back and chest recoiling, knees buckling. 4. Knocked down completely FLAT on ground on back, horizontal full body visible, head at LEFT and feet to RIGHT, including all equipment.
```

### crimson_knight

```text
ONE massive Crimson Knight, imposing adult armored enemy with broad shoulders and long articulated legs, seven heads tall. Spiky Gothic full plate, near-black charcoal steel reflecting bright silver edges, angular blood-red trim and glowing ruby eye slit in closed horned helmet with flowing red plume. Spiked pauldrons, thick layered greaves with taloned sabatons, crimson cloth sash and tattered deep scarlet half cape flowing to LEFT. Near hand holds a stout halberd with silver axe blade and short spear tip, shaft diagonally carried. Sturdy red and black heater shield on far forearm. Both weapons fully visible within cells.
Standing approx 82% of one cell's height. Action order strictly left to right per row.
TOP ROW: 1. Threatening battle-ready upright idle stance with feet planted apart. 2. Same wide stance exhaling, weight settling lower, slight knee bend. 3. Walk briskly right, near leg stretched forward long heel strike and rear foot back. 4. Walk passing pose, near leg under body and far knee lifted forward.
MIDDLE ROW: 1. Walk right opposite stride, far leg stretched out forward and near leg stretched far behind. 2. Other passing pose, far leg planted under body and near knee lifted forward. 3. Windup drawing halberd over shoulder behind to LEFT, shield forward. 4. Broad lunge to RIGHT, extends halberd in sweeping attack to RIGHT with blade forward at chest level.
BOTTOM ROW: 1. Powerful follow-through with weight low, halberd tip down RIGHT and cape flying. 2. Upright defensive guard pose, braced with knees bent and feet apart, blocking with shield raised in FRONT on RIGHT. 3. Hurt reaction, stagger backwards, head thrown back and chest recoiling, knees buckling. 4. Knocked down completely FLAT on ground on back, horizontal full body visible, head at LEFT and feet to RIGHT, including all equipment.
```

### mirror_knight

```text
ONE formidable Mirror Knight, tall armored sentinel seven heads high, broad shoulders, full legs. Luminous icy sapphire and white silver plate armor, cobalt blue shadow panels, ornate polished gold trim, closed winged helmet with glowing cyan eye slit, deep royal-blue cape fluttering to LEFT. In near hand carries a bright silver curved sabre held low. The far arm holds a LARGE unmistakable OVAL MIRROR SHIELD, visible on the RIGHT side in FRONT of the knight in every pose. Polished ice-blue glass surface with one brilliant white diagonal reflection stripe and elaborate gold filigree frame, luminous cyan rim, no faces or crest on the mirror surface. Shield should be the first thing the eye sees.
Standing approx 82% of one cell's height. Action order strictly left to right per row.
TOP ROW: 1. Threatening battle-ready upright idle stance with feet planted apart. 2. Same wide stance exhaling, weight settling lower, slight knee bend. 3. Walk briskly right, near leg stretched forward long heel strike and rear foot back. 4. Walk passing pose, near leg under body and far knee lifted forward.
MIDDLE ROW: 1. Walk right opposite stride, far leg stretched out forward and near leg stretched far behind. 2. Other passing pose, far leg planted under body and near knee lifted forward. 3. Windup drawing curved sabre up behind left shoulder, mirror shield covering chest. 4. Lunge forward RIGHT with cutting sabre arm fully extended to RIGHT at shoulder level, mirror shield braced by body.
BOTTOM ROW: 1. Follow-through in deep lunge, blade lowered diagonally RIGHT, shield still visible. 2. Upright defensive guard pose, braced with knees bent and feet apart, blocking with the mirror shield very visibly held out to the RIGHT. 3. Hurt reaction, stagger backwards, head thrown back and chest recoiling, knees buckling. 4. Knocked down completely FLAT on ground on back, horizontal full body visible, head at LEFT and feet to RIGHT, including all equipment.
```

### shadow_thief

```text
ONE agile Shadow Thief. Lithe adult rogue with long legs and lean muscular build, six and a half heads tall in a forward-leaning prowl. Plum purple hood over a face masked in pure ink shadow with a pair of mischievous glowing golden eyes. Intricate violet and black fitted leather armor, lilac highlights, brass buckles, fingerless gloves, agile black leather boots, vivid magenta scarf streaming to LEFT. A bulging brown leather loot pouch with gold clasp strapped at hip in every pose. Curved silver hook-shaped dagger held low in near hand, far hand open like a pickpocket reaching out sneaking.
Standing approx 82% of one cell's height. Action order strictly left to right per row.
TOP ROW: 1. Threatening battle-ready upright idle stance with feet planted apart. 2. Same wide stance exhaling, weight settling lower, slight knee bend. 3. Walk briskly right, near leg stretched forward long heel strike and rear foot back. 4. Walk passing pose, near leg under body and far knee lifted forward.
MIDDLE ROW: 1. Walk right opposite stride, far leg stretched out forward and near leg stretched far behind. 2. Other passing pose, far leg planted under body and near knee lifted forward. 3. Ambush windup, crouched with hooked dagger drawn back and open hand poised. 4. Explosive forward lunge to RIGHT thrusting out the hooked blade and stretching open hand to snatch, scarf whipping back.
BOTTOM ROW: 1. Low follow-through with crouched knees and hooking arm drawn toward waist, pouch visible. 2. Upright defensive guard pose, braced with knees bent and feet apart, blocking to RIGHT. 3. Hurt reaction, stagger backwards, head thrown back and chest recoiling, knees buckling. 4. Knocked down completely FLAT on ground on back, horizontal full body visible, head at LEFT and feet to RIGHT, including all equipment.
```

### hellhound

```text
ONE ferocious quadruped Hellhound. Massive lean muscular black obsidian wolf, four powerful legs with huge clawed paws. Long pointed ears pinned back, demonic glowing scarlet eyes, sharp white fangs, bronze studded collar. Midnight blue and charcoal highlights on defined fur and glossy black scales streaked with glowing lava seams. Spectacular bright mane of orange-yellow fire growing directly from neck and spine, a black tail tipped with flame streaming behind to LEFT like a banner. Keep the flames integral to its silhouette, no detached sparks or ground fire. Clearly a quadruped wolf. Each drawing about 80% of one cell width. Fixed camera, same proportions. Animation order strictly left to right.
TOP ROW: 1. Menacing alert standing pose, four feet planted, glaring to RIGHT. 2. Crouches slightly, pants, tail curves lower. 3. Running gallop, forelegs outstretched and hind feet stretched far behind, body fully extended. 4. Forepaws hit ground, hips raised, hind paws swing under.
MIDDLE ROW: 1. Gallop collected phase, paws bunched close under curled spine. 2. Hind feet taking off, shoulders rising, forelegs reach forward high. 3. Attack anticipation, deep crouch, head and chest almost touching ground, hackles raised. 4. Ferocious pounce bite to RIGHT, powerful leap with forelegs and open snarling jaws extended far forward.
BOTTOM ROW: 1. Pounce follow-through, lands low on forepaws, jaws snapping shut. 2. Guard pose braced feet, hunched with bared teeth, flame mane flaring. 3. Hurt, rearing back with head flung upward and paws curled. 4. Defeated, collapsed completely flat on ground, head resting on paws at RIGHT, fire nearly extinguished.
```

### blood_bat

```text
ONE terrifying giant vampire Blood Bat in flight. Real predatory bat anatomy, furred charcoal and violet muscular torso, oversized pointed ears, glowing red eyes, snarling muzzle and long sharp ivory vampire fangs. Two huge scalloped crimson leathery bat wings, stained-glass ruby red wing membranes, layered bright scarlet veins between dark purple wing fingers, bone white thumb talons. Two sharp-clawed dangling hind feet. Every frame is a bat flying toward the RIGHT, head angled three quarters toward RIGHT. Keep entire wings clearly visible inside each cell, including tips with ample blank gutters. Body, head and wing length stay same size, change wing angles dramatically. No floor. Poses strictly left to right:
TOP ROW: 1. Idle hover, majestic raised wings forming a V shape, feet dangling. 2. Alternate hover, wings beating down to sides of torso. 3. Flight high upstroke, wing tips straight up over its head, ears pricked. 4. Flight mid downstroke, wings spread wide nearly horizontal.
MIDDLE ROW: 1. Flight deep downstroke with both wing tips well BELOW its feet. 2. Recovery upstroke, elbows raised with tips tucked and trailing toward LEFT. 3. Attack windup rearing with wings folded up close and mouth wide open. 4. Steep downward diagonal dive toward the RIGHT with fangs extended and wings swept high behind, head lower right.
BOTTOM ROW: 1. Attack follow-through, pulls up with jaws snapping and wings spread broadly down. 2. Defensive guard with wings curled around chest. 3. Hurt, rears back, head angled upwards, asymmetric wing spread. 4. Collapsed flat on belly, horizontal on ground with limp crumpled wings, head resting to RIGHT.
```

### magma_spider

```text
ONE giant Magma Spider, fierce authentic eight-legged arachnid with a large high domed obsidian abdomen on LEFT and a lower compact horned head on RIGHT with clustered blazing yellow eyes, two huge ivory mandibles and a red-hot maw. Black volcanic rock shell with bright orange branching lava fissures, molten gold knee rings and sharp obsidian spikes. Four jointed legs each side with articulated segments, long angular knees bent and tapering talon-like feet. Glossy metallic deep purple armor reflecting bright molten orange highlights. Low and wide spidery silhouette, obvious face oriented screen RIGHT. Keep whole body and legs isolated with blank gutters; no loose fire or droplets. Each frame takes about 80% of one cell width. Animation strictly ordered left to right:
TOP ROW: 1. Ready alert spider stance, body high, all legs planted spread wide. 2. Idle breathing lower stance, mandibles open. 3. Scuttling right with near front leg reaching far forward right, rear planted. 4. Passing stride, legs gathering under raised body and front leg bent high.
MIDDLE ROW: 1. Other stride, far foreleg extended and near legs stroking back. 2. Lowered passing stride, near hind leg high and forelegs bent. 3. Winding up attack, reared back on hind legs with front legs raised, fangs bared. 4. Lunging RIGHT, long hooked forelegs extended horizontally and open shining orange maw thrust far RIGHT.
BOTTOM ROW: 1. Follow-through landing low, forelegs stabbing down toward RIGHT. 2. Guard, crouched with front pair of legs curled protecting face. 3. Hurt recoil rearing backwards with head flung upwards. 4. Defeated and flipped upside down on ground, back down, legs curled tightly inward, embers dimming.
```

## Wraith recoil

`wraith_recoil.webp` replaces frame 10. The reference was `art/wraith.webp`. The tool generated this drawing with `transparent_background` enabled.

```text
Make ONE isolated full body colorful sprite on transparent alpha. The same jade hooded wraith as the reference. Only the ONE hurt pose is needed. Draw exactly the same action as the third figure in the third (bottom) row of the reference grid (the only pose where its weapon is missing), BUT include the wraith's identical scythe gripped in his right skeletal hand. Adult ghost reeling backwards from a heavy hit, head tilted back dramatically, skeletal claw reaching and twisting body to the RIGHT. Detailed glinting bronze and silver pauldrons, faceless black void with 2 glowing turquoise eyes. Tattered dark teal green hooded robe ending in smoky ragged wispy tendrils streaming left, no legs. Right hand STILL clutching his same glowing teal crescent scythe angled diagonally down toward screen right, left hand flung up. Waist-height sideview from fighting game screen. Match this wraith in the reference sheet exactly: same detailed jewel colours, strong clean dark ink contour, shape and high-resolution illustrated cel-shaded fighting sprite. Transparent padding all sides. No cropping scythe or hands or tendrils. No shadow, scenery, FX or letters. SINGLE FIGURE ONLY.
```
