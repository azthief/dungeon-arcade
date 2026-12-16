# Secret chamber boss animation sheets

The six right-facing sprite sheets use the built-in image generation tool with `transparent_background` enabled. Each sheet has nine distinct drawings. The lossless source files in `scripts/monsters/art/` are the reference for the pixel coordinates in the six matching JSON files.

## Rebuild

Run from the repository root with Chromium and the WebP tools installed. For example, the following commands preview and rebuild the mimic.

```sh
node scripts/monsters/pack.mjs mimic --preview
node scripts/monsters/pack.mjs mimic
```

The preview image and crop report go in `.cache/monsters/mimic/`. The game reads `public/assets/monsters/mimic.webp`. The packer uses a three-column grid of 704 × 480 cells with the anchor at (352, 444). It draws at twice game size. All coordinates in the JSON registration data are source pixels except the target height and the per-pose offsets `dx` and `dy`, which are game pixels.

## Pose order

The top row starts with two resting poses and the first stride or wingbeat. Frame 3 completes that movement and frame 8 is the hurt reaction. Frames 4 through 7 vary by species.

| Source | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- |
| `minotaur` | Lower horns | Charge | Swing axe | Raise axe |
| `mimic` | Clamp lid | Tongue lash | Spit coins | Closed chest |
| `gargoyle` | Gather for dive | Dive | Cross claws | Stone guard |
| `cerberus` | Crouch | Pounce | Three fire breaths | Howl |
| `griffin` | Prepare swoop | Swoop | Gale wingbeat | Thunder call |
| `chimera` | Crouch | Roar | Snake venom | Leap |

For effect placement, the mimic's open mouth in frame 5 is about 20 game pixels ahead and 64 above its feet. The tongue is drawn separately. In frame 6 the mouth is about 11 ahead and 83 above the feet. The three hound mouths in frame 6 sit at (74, −127), (48, −97) and (92, −86) relative to the ground anchor. The chimera's snake jaw in frame 6 is at (94, −124). Mirror the horizontal offset for left-facing poses.

## Regenerate the illustrations

Use the shared prompt immediately followed by the species prompt. No input image is needed for the first pass. Where a follow-up edit is recorded, use that species' first pass as the sole reference. Keep the transparent PNG output and encode the selected source with `cwebp -lossless -exact -m 5 source.png -o scripts/monsters/art/<id>.webp` after substituting the species name. A newly generated illustration may require different registration data. Review the preview and align feet, body placement and effect origins before exporting.

### Shared prompt

```text
Use case: stylized-concept. A premium gothic arcade side-view action game monster sprite atlas. Draw NINE full-body animation cels of one ORIGINAL boss character at consistent scale on transparent alpha. EXACT 3 x 3 layout, three equal rows and three equal columns, same monster once in each cell. Wide landscape 3:2 1536 x 1024 canvas. Leave ample EMPTY TRANSPARENT gutters between every figure, including all ends of wings, weapons, tails and feet. No overlap or touching, no crop. Never draw panel borders, labels, numbers, text, scenery, ground, shadows cast onto the ground, smoke, glow halos, detached lighting effects, motion lines, magic bolts, dust or projectiles.
Consistent identity, anatomy, size, costume, colors throughout. Always faces SCREEN RIGHT, nose points right, slight three-quarter SIDE view seen at waist height. Magnificent traditional 1990s Japanese high-end fantasy action arcade art, mature realistic proportions, dynamic powerful anatomy, fiercely detailed faces, sculptural muscles. Precise deeply inked outlines, distinct deliberate pixel contours, substantial graphic forms and hard hand-painted cel shading. High-contrast saturated local color, clean highlights, rich deep shadows, clear silhouettes at 150px height. Avoid generic cute mascot, caricature, tiny heads, chibi, plastic 3D, blurry or washed-out detail.
```

### minotaur

```text
The Crypt Minotaur Berserker. Huge bipedal bull-headed male, enormously muscular bare russet ox torso, broad black shaggy mane down the spine, paired large crescent bone-white horns tipped with gold bands, yellow burning eyes, brass nose ring, fierce dark bovine muzzle. Heavy single brass pauldron with skull relief, thick oxblood wrist wraps, tooled gold belt with red loincloth, muscular dark furry digitigrade legs ending in black cloven hooves. Always carries ONE great double-crescent battleaxe with bright steel blades and golden ornament on compact brown haft, no shield.
Row 1, left to right: (1) broad grounded idle, hooves apart, axe held at right pointing diagonally down; (2) same stance breathing in, lifting head and axe slightly, mane and cloth stirring, feet unmoved; (3) stomping forward, near hoof reaching right and axe back.
Row 2: (4) opposite marching stride, far hoof forward, near knee bent, axe carried low; (5) brace very low to ram, legs bent and horns lowered directly toward the right, axe pulled behind him; (6) explosive rightward sprint, torso near horizontal, goring with lowered horns, rear leg stretched back and axe trailing.
Row 3: (7) powerful horizontal axe swing fully extended out to the RIGHT at waist height, torso twisting; (8) tremendous overhead windup, poised to chop, axe lifted high above his horns, both knees bent wide; (9) stagger as if hit, head flung up, chest and shoulders twisting backwards left, axe lowered, knees buckle.
```

### mimic

```text
The Abyssal Ossuary Mimic. A massive living TREASURE CHEST built like a richly ornamented pirate coffer with arched domed lid of dark chestnut wood, heavy golden brass straps and skull relief, a large cyan diamond lock and curious luminous turquoise slit eyes on the moving lid. Upper and lower jaw lined with substantial inward-pointing ivory fangs, deep red and violet velvet throat. The opening faces right and toward viewer, near hinge on left. Exactly four squat hooked bronze lion-clawed feet directly under the box. No arms, no wings, NO tongue in any pose. Keep a short wide old-fashioned chest shape with consistent width as lid opens. Individual movement is the lid angle, feet gait and tilt of the box. Plenty of space, nothing coming out of mouth.
Row 1, left to right: (1) menacing idle open partly, fangs bared with a narrow gap; (2) same box with top lid lifted a little higher as if breathing in, same feet planted; (3) stepping to the right with clawed feet striding, tilting the box slightly forward.
Row 2: (4) opposite stepping feet, rear talons hopping clear, chest tilting back; (5) crouch compressed low over its feet, lid nearly shut and eyes narrowed; (6) furious attacking lunge, massive maw gaping open to right like snapping crocodile, red dark empty mouth fully visible between fangs. No tongue.
Row 3: (7) rock on hind feet tipping entire chest upwards, wide open mouth as if howling toward upper right but nothing emerges; (8) completely CLOSED chest resting on all feet as a trap, no teeth, eyes dimmed; (9) hurt, thrown backward at diagonal, eyes pinched shut, front claws flailing, teeth clenching.
```

### gargoyle

```text
The Crimson Gargoyle Executioner. Towering cathedral grotesque with a snarling horned leonine demon head, short ivory fangs, ruby eyes, long swept-back horns, massively muscled bipedal torso carved in cool purple-slate stone. Clawed fingers, compact curling tail, digitigrade legs with massive talons. Pair of great bat wings with deep CRIMSON inner membranes. Restrained crimson glowing magma cracks within shoulders and chest, golden collar with red gem, ornate iron waist guard and cuffs. No weapons, fights with claws. Head, arms, tail, wing tips and feet always INSIDE each cell.
Row 1, left to right: (1) wide planted watchful crouch facing right, wings half raised behind, claws ready; (2) same stance inhaling, shoulders rising and wings slightly lifted, feet fixed; (3) hovering with wings up, legs tucked, arms stretched low.
Row 2: (4) opposite hover wingbeat with wings swept low to sides and feet extended; (5) swoop windup, knees coiled high against chest and both wings dramatically raised, claws pulled back; (6) diagonal diving strike, body pitched forward to the RIGHT, legs trailing left, wings swept back, both clawed hands stretched out at the enemy.
Row 3: (7) slash, sweeping hands with long talons crossing one another in front of chest, wings unfurled; (8) rigid STONE GUARD pose of compact crouched statue, wings folded in tight wrapping around torso like a protective cocoon, head bowed peeking between stone wings, now entirely cold grey petrified stone, no red; (9) hurt, head and shoulders thrown backwards left in agony, mouth open, wings crumpled, knees bent.
```

### cerberus

```text
Molten Cerberus. In EVERY cell one beast has precisely THREE clearly separate snarling wolf heads staggered like a triangle, one high and two lower, attached to the shoulders of ONE massive powerful canine body with exactly FOUR strong dog legs, one tail. High pointed ears, raised hackles, distinct long wolf snouts, exposed fangs, burning saffron eyes. Flowing obsidian and dark oxblood fur with fiery amber manes, molten orange fissures like cooling lava, golden bronze studded collars with glowing fire opals and a heavy brass harness with central sun medallion. A short flame-tipped tail curls up behind. Keep flames small, intrinsic, attached. All heads facing toward the RIGHT, fierce and readable. Keep the three heads visibly distinct in each cell. No wings or horns.
Row 1 left to right: (1) guarding grounded alert idle on four paws, heads poised snarling low; (2) same idle inhaling, middle head and shoulders rise as fiery fur flickers, paws planted; (3) pacing right with nearest forepaw extended down and forward and far hind paw leading.
Row 2: (4) opposite stride with nearest forepaw lifted tucked and far forepaw stretching right, front heads lean forward; (5) attack anticipation, coil low against ground with hindquarters high, fangs showing; (6) great leap RIGHT fully airborne with both front paws reaching for prey, legs stretched behind.
Row 3: (7) three gaping jaws, orange-hot mouths opened wide blasting to RIGHT, forelegs braced apart, no actual projectiles or fire breath; (8) all three muzzles tilted up howling, chest lifted, glowing fissures blazing; (9) wounded flinch, stagger back left as shoulders twist away, muzzles recoiling and eyes squeezed shut.
```

Follow-up edit

```text
Use case: precise-object-edit. The image is my 3 x 3 sprite sheet of the three-headed hellhound Cerberus. Correct a single drawing error in the BOTTOM CENTER sprite only (row three column two). That one accidentally has FOUR howling heads. Remove the EXTRA upper-right middle head growing between the others (centered about x860 y748 in the 1536x1024 source). Replace that head with flowing dark fur and a clear patch of empty space. The final howling monster must have exactly THREE distinct heads: one above, one in front below and left, one in front below and right, no fourth. Keep all three heads looking UP and howling, with visible open jaws. Keep all body, paws, tail, armor, silhouette, shadows, style, framing and scale. Preserve the other EIGHT poses unchanged, especially their correct three heads per pose, same layout and exact canvas framing. Maintain the real transparent alpha background, empty clear margins, crisp, rich arcade color and clean contours. Nothing else changes.
```

### griffin

```text
Tempest Storm Griffin. One majestic athletic quadruped guardian, noble white-headed eagle face with swept white crest, piercing cyan eyes, bright golden hooked beak, massive white feathered ruff. Sapphire blue and silver primary feathers with electric turquoise tips on two imposing eagle wings. Gold chest harness with big blue gemstone. Two powerful golden eagle forelegs with black talons, two feline hindlegs on muscular tawny-gold lion hindquarters, graceful tufted lion tail curling behind, no human features. Keep recognizable eagle head visible in every cell and beak toward right. Wings always folded enough to fit INSIDE the cell. No floating magic, lightning bolts or wind effects.
Row 1 left to right: (1) proud grounded idle, feet apart, both wings half raised behind; (2) same steady stance breathing in, crest flaring, wings rise slightly, same fixed feet; (3) flying to the RIGHT, upstroke with wings swept high, talons tucked beneath chest.
Row 2: (4) flying downstroke, wings lowered wide and behind, talons extending; (5) aerial swoop preparation, diving head low, wings steeply angled up behind, legs coiled to strike; (6) super-fast airborne rightward tackle diving headfirst, body horizontal, hooked talons reaching ahead RIGHT, wings and hind legs stream backward LEFT.
Row 3: (7) ferocious forward wingbeat, braced against the air, broad wings in front beating down and forward, beak open; (8) rearing, front claws raised, beak to the sky screaming for thunder, wings flared dramatically up behind; (9) stagger in pain, head flung up and back and wings crumpled, legs buckle.
```

Follow-up edit

```text
Use case: precise-object-edit. Cleanly edit only the top row's third griffin in my sprite sheet. Its blue raised wings graze the top edge. Preserve exactly same 3 by 3 transparent arrangement and the other eight sprites. Move only that flying bird down 21 pixels to make room for the three truncated feather tips. Complete those pointed feathers so the wings have a natural contour with empty space above all nine sprites. Keep the exact original cel ink colors, rich sapphire and turquoise feathers, ivory beak crest, golden lion body and blue jewel chest harness. Essential: export as fully transparent cutouts. The entire area AROUND the sprites is 100% empty transparent pixels. Remove any traces of backdrop, fog, white, haze, glow, cast shadow, reflection, gradient, halo, even if faint. No added objects, text or FX. True transparent alpha PNG with zero background.
```

### chimera

```text
The Abyssal Eclipse Chimera. A colossal four-legged midnight-purple LION with sweeping dark magenta mane, ivory saber teeth, crimson eyes and massive clawed paws. One smaller horned ivory ram SKULL with glowing pink eyes rises from its shoulders beside its lion head, and its tail at the rump is a coiling slim emerald venomous SNAKE with pale green viper head. This one fused beast also has a compact pair of garnet bat wings and heavy ornate gold chest armor bearing a ruby eclipse emblem. Four feline legs. Maintain ONE snarling lion face PLUS one clearly distinct white ram skull on shoulders and one green snake tail in EVERY pose. Lion and skull face RIGHT. Strong graphic contrast between violet lion, ivory skull and green tail. No floating effects.
Row 1 left to right: (1) idle powerful lion guarding on all four paws, faces high, tail snake curled; (2) same stance inhaling, shoulders and mane lifting, wings flexing, snake lifting, paws locked; (3) strides to right with near forepaw stretched down ahead and far hindleg reaching.
Row 2: (4) opposite stride with nearer forepaw bent and raised and far forepaw reaching right, tail uncoiling; (5) threatening crouch as feline shoulders lower and lion chin tucks in, about to roar; (6) great lion roar toward RIGHT, mane flares, jaw wide open fangs bared, chest lifted, forelegs braced. No FX.
Row 3: (7) poison stance, crouches low as the long green serpent tail lashes over the lion's back to face RIGHT above the skull, viper mouth open with bright fangs; (8) ambush leap airborne toward RIGHT, lion forepaws lunging at prey, wings flared, rear legs trail behind, tail snakes behind; (9) wounded recoil, head flinching up and backwards and forepaws buckle, wings droop.
```
