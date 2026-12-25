import Phaser from 'phaser';

// Shared seamless 256×256 RGB noise tile reused across every boss WebGL beam
// shader so no shader allocates duplicate textures or performs readbacks.
export const BEAM_NOISE_KEY = 'boss-beam-noise';

export function hasWebGLPipelines(scene: Phaser.Scene): boolean {
  const renderer = scene.game?.renderer as Phaser.Renderer.WebGL.WebGLRenderer | undefined;
  return Boolean(renderer && 'pipelines' in renderer && renderer.pipelines);
}

export function ensureBeamNoiseTexture(scene: Phaser.Scene, key = BEAM_NOISE_KEY): string {
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 256, 256)!;
  const ctx = texture.getContext();
  const tile = ctx.createImageData(256, 256);
  let seed = 58123;
  for (let i = 0; i < tile.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    tile.data[i] = seed >>> 24;
    tile.data[i + 1] = (seed >>> 16) & 255;
    tile.data[i + 2] = (seed >>> 8) & 255;
    tile.data[i + 3] = 255;
  }
  // Duplicate the opposite border for seamless linear sampling.
  for (let y = 0; y < 256; y++) tile.data.copyWithin(y * 1024 + 1020, y * 1024, y * 1024 + 4);
  tile.data.copyWithin(255 * 1024, 0, 1024);
  ctx.putImageData(tile, 0, 0);
  texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  texture.refresh();
  return key;
}

const NOISE_GLSL = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec4 uBeam; // x: elapsed/time sec, y: style/phase, z: fade/gale, w: charge (-1 firing, 0..1 charging)
varying vec2 outTexCoord;
varying vec4 outTint;

vec3 noiseAt(vec2 p) {
    return texture2D(uMainSampler, (fract(p / 255.0) * 255.0 + 0.5) / 256.0).rgb - 0.5;
}
`;

// 1. Synnath (Crimson Dragon) — Roaring turbulent dragonfire torrent with
//    pressurized jaw ignition, curling flame billows, ember sparks, and tip flare.
const DRAGON_FLAME_FRAG = `
void main() {
    float x = outTexCoord.x * 1.24 - 0.12;
    float y = (outTexCoord.y - 0.5) * 212.0;
    float t = uBeam.x;
    float p2 = uBeam.y;
    float fade = uBeam.z;
    float u = clamp(x, 0.0, 1.0);
    float burst = exp(-t * 6.5);
    float roar = 1.0 + 0.24 * burst + 0.11 * sin(t * 18.0 - x * 14.0);

    // Thermal buoyancy gently lifts the rolling smoke and curling flame tongues.
    float lift = -12.0 * u * u;
    vec2 flow = vec2(x * 8.2 - t * 13.5, (y + lift) * 0.052);
    vec3 n1 = noiseAt(flow * 0.62 + vec2(0.0, t * 1.9));
    vec3 n2 = noiseAt(flow * 1.48 + n1.rg * 1.95);
    vec3 n3 = noiseAt(flow * vec2(3.1, 3.8) + n2.gb * 1.65 + n1.bg * 2.9);
    vec3 n4 = noiseAt(flow * vec2(6.5, 8.2) + n3.br * 1.2);
    float turb = 0.48 * n1.r + 0.30 * n2.g + 0.16 * n3.b + 0.06 * n4.r;

    // Narrow white-hot nozzle at the jaws ballooning into a wide roaring torrent.
    float width = (13.0 + 33.0 * smoothstep(0.0, 0.55, u) + 14.0 * u) * roar;
    float sway = (n1.g * 0.44 + n2.r * 0.22) * width;
    float r = abs(y + lift * 0.45 + sway) / width;

    float headMask = 1.0 - smoothstep(0.80, 1.07, x + turb * 0.42);
    float startMask = smoothstep(-0.02, 0.04, x);
    float plume = startMask * headMask;

    float density = max(0.0, 1.12 - r * 0.72 + turb * 1.85);
    float core = max(0.0, 1.0 - r * 1.45 + (n2.b * 0.65 + n3.r * 0.35));

    // Blackbody dragonfire ramp: soot-crimson -> roaring scarlet -> molten gold -> white-hot core.
    vec3 soot = mix(vec3(0.58, 0.04, 0.02), vec3(0.76, 0.04, 0.14), p2);
    vec3 flame = mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.32, 0.06), p2);
    vec3 gold = mix(vec3(1.0, 0.72, 0.14), vec3(1.0, 0.82, 0.28), p2);
    vec3 hot = vec3(1.0, 0.97, 0.84);

    vec3 light = soot * smoothstep(0.06, 0.62, density) * 0.95;
    light += flame * smoothstep(0.24, 0.92, density) * 1.05;
    light += gold * (smoothstep(0.55, 1.18, density) * 0.95 + smoothstep(0.22, 0.88, core) * 0.75);
    light += hot * (smoothstep(0.62, 1.15, core) * 1.05 + exp(-r * r * 5.2) * (0.42 + 0.35 * burst));

    // Incandescent flame tongues licking along the turbulent silhouette edge.
    float rim = abs(density - 0.56 + 0.24 * n3.g);
    light += mix(flame, gold, 0.55) * (0.55 + n2.b) * exp(-rim * 14.0);
    light *= plume;

    // Pressurized flame filaments streaming fast from throat to tip.
    float streakWave = n2.r * 16.0 + n3.b * 7.0;
    float s1 = exp(-pow((y - streakWave * (0.3 + 0.7 * u)) / (4.0 + 4.0 * u), 2.0));
    float s2 = exp(-pow((y + streakWave * (0.4 + 0.6 * u) * 0.8) / (3.2 + 3.5 * u), 2.0));
    light += mix(gold, hot, 0.5) * (s1 * 0.42 + s2 * 0.34) * smoothstep(0.0, 0.08, x) * headMask;

    // Hot embers & sparks shed from the turbulent fire envelope.
    vec2 cell = vec2(15.0 * x - 23.0 * t, (y + lift * 0.5) * 0.13);
    vec3 rnd = noiseAt(floor(cell));
    vec2 dp = (fract(cell) - 0.5 - rnd.rg * 0.64) * vec2(7.5, 9.0);
    float embers = smoothstep(0.20, 0.46, rnd.b) * exp(-dot(dp, dp));
    light += mix(gold, hot, smoothstep(0.32, 0.48, rnd.b)) * embers * plume * smoothstep(0.62, 1.35, r);

    // Jaw ignition blast (x = 0) & billowing tip fire splash (x = 0.95).
    vec2 jaw = vec2(x * 520.0, y);
    float dJaw = length(jaw);
    light += (flame * 0.65 + gold * 0.45) * exp(-dJaw * dJaw / 1280.0);
    light += (hot + burst * 0.75) * exp(-dJaw * dJaw / 240.0);

    vec2 tip = vec2((x - 0.94) * 440.0, y + lift * 0.35 + n1.g * 14.0);
    float dTip = length(tip);
    float tipPulse = 0.85 + 0.25 * sin(t * 24.0 + n2.r * 5.0);
    light += (soot * 0.6 + flame * 0.75 + gold * 0.35) * tipPulse * exp(-dTip * dTip / 1650.0);
    light += hot * 0.45 * tipPulse * exp(-dTip * dTip / 320.0);

    float envY = 1.0 - smoothstep(82.0, 103.0, abs(y));
    float envX = smoothstep(-0.11, -0.04, x) * (1.0 - smoothstep(1.06, 1.12, x));
    light *= envY * envX * fade;
    float a = max(light.r, max(light.g, light.b));
    gl_FragColor = vec4(light, min(a * 0.82, 0.94) * fade) * outTint.a;
}
`;

// 2. Ashvael (Corona / Archdemon) — Dark-Eclipse Abyssal Beam with converging
//    black-sun charge singularity and tearing crimson-violet / hellfire beam.
const ECLIPSE_BEAM_FRAG = `
void main() {
    float x = outTexCoord.x * 1.18 - 0.09;
    float y = (outTexCoord.y - 0.5) * 196.0;
    float t = uBeam.x;
    float style = uBeam.y; // 0: phase2 violet-crimson, 1: phase3 blood eclipse, 2: round2 hellfire archdemon
    float fade = uBeam.z;
    float charge = uBeam.w;
    float u = clamp(x, 0.0, 1.0);

    float hell = step(1.5, style);
    float p3 = step(0.5, style) * (1.0 - hell);

    vec3 rim = mix(vec3(0.46, 0.06, 0.72), vec3(0.62, 0.03, 0.26), max(p3, hell));
    vec3 flame = mix(vec3(0.95, 0.08, 0.36), vec3(1.0, 0.28, 0.06), hell);
    vec3 hot = mix(vec3(1.0, 0.66, 0.44), vec3(1.0, 0.86, 0.42), hell);
    vec3 coreCol = vec3(1.0, 0.97, 0.92);

    float envY = 1.0 - smoothstep(76.0, 96.0, abs(y));
    float envX = smoothstep(-0.085, -0.035, x) * (1.0 - smoothstep(1.045, 1.09, x));

    // ===== CHARGE TELEGRAPH: converging black-sun singularity + targeting laser =====
    if (charge >= 0.0) {
        float c = clamp(charge, 0.0, 1.0);
        float pulse = 0.72 + 0.28 * sin(t * 28.0);
        float span = smoothstep(-0.005, 0.015, x) * (1.0 - smoothstep(0.985, 1.02, x));

        // Narrowing plasma sightline + inward-rushing harmonic rings
        float lineW = mix(11.0, 3.6, c) * (0.9 + 0.15 * sin(t * 22.0));
        float sight = exp(-y * y / (lineW * lineW));
        float razor = exp(-abs(y) * (0.55 + 0.65 * c));
        float pullWave = 0.5 + 0.5 * sin(x * 34.0 + t * 26.0);
        vec3 light = (rim * 0.55 + flame * 0.85) * sight * (0.45 + 0.65 * c) * span;
        light += mix(hot, coreCol, c) * razor * (0.55 + 0.75 * c) * (0.75 + 0.25 * pullWave) * span;

        // Inward-streaming crimson energy needles sucked into the eclipse origin
        vec2 nCell = vec2(9.0 * x + t * 9.5, y * 0.11);
        vec3 rnd = noiseAt(floor(nCell));
        vec2 dp = (fract(nCell) - 0.5 - rnd.rg * 0.5) * vec2(3.5, 9.0);
        float needles = smoothstep(0.22, 0.46, rnd.b) * exp(-dot(dp, dp)) * exp(-abs(y) * 0.045) * span;
        light += hot * needles * (0.5 + 0.9 * c);

        // Growing Black-Sun Eclipse Singularity at x = 0
        vec2 o = vec2(x * 580.0, y);
        float d = length(o);
        float orbR = 11.0 + 17.0 * c;
        float ang = atan(o.y, o.x);
        float coronaNoise = noiseAt(vec2(ang * 24.0 + t * 7.0, d * 0.6 - t * 6.0)).r;
        float ring = exp(-pow((d - orbR) / (3.8 + 2.8 * c), 2.0));
        float outerGlow = exp(-d * d / (1400.0 + 1800.0 * c));
        float darkCenter = 1.0 - smoothstep(orbR * 0.55, orbR * 0.95, d);

        light += (rim * 0.7 + flame * 0.9) * outerGlow * (0.55 + 0.65 * c);
        light += (flame + hot * (0.85 + 0.4 * coronaNoise)) * ring * (0.9 + 0.7 * c) * pulse;
        // Horizontal diffraction flare as charge peaks
        light += coreCol * exp(-abs(y) * 0.55 - abs(o.x) * 0.025) * (0.25 + 1.15 * c * c);

        light = mix(light, vec3(0.05, 0.01, 0.08), darkCenter * (0.75 + 0.2 * c));
        light *= envY * envX;
        float a = max(max(light.r, max(light.g, light.b)) * 0.85, darkCenter * 0.92);
        gl_FragColor = vec4(light, min(a, 0.94)) * outTint.a;
        return;
    }

    // ===== ACTIVE ANNIHILATION BEAM =====
    vec2 flow = vec2(x * 10.5 - t * 20.0, y * 0.055);
    vec3 n1 = noiseAt(flow * 0.75 + vec2(0.0, t * 2.1));
    vec3 n2 = noiseAt(flow * 1.85 + n1.rg * 1.65);
    vec3 n3 = noiseAt(flow * vec2(3.8, 4.6) + n2.gb * 1.45);
    float turb = 0.52 * n1.r + 0.32 * n2.g + 0.16 * n3.b;

    float shockRipple = 1.0 + 0.15 * sin(x * 26.0 - t * 38.0);
    float width = (28.0 + 9.0 * smoothstep(0.0, 0.25, u) + 5.0 * u) * shockRipple;
    float sway = (n1.g * 0.26 + n2.r * 0.14) * width;
    float r = abs(y + sway) / width;

    float beamMask = smoothstep(-0.015, 0.02, x) * (1.0 - smoothstep(0.95, 1.045, x + turb * 0.14));

    // Deep violent violet-blood outer sheath + roaring crimson plasma body + blinding core
    float sheath = max(0.0, 1.05 - r * 0.62 + turb * 1.35);
    float coreBand = exp(-pow(abs(y + n2.r * 2.4) / (9.5 * shockRipple), 2.0));
    float innerLaser = exp(-pow(abs(y) / 4.2, 2.0));

    vec3 light = rim * (0.68 * sheath * sheath + 0.34 * exp(-0.72 * r * r));
    light += flame * (0.95 * smoothstep(0.28, 1.05, sheath) + 0.55 * exp(-1.2 * r * r));
    light += hot * (0.78 * coreBand + 0.65 * smoothstep(0.62, 1.18, sheath));
    light += coreCol * (1.15 * innerLaser + 0.38 * coreBand);

    // Dual fast counter-rotating helical arcs tearing along the beam envelope
    float a1 = x * 22.0 - t * 26.0;
    float h1 = sin(a1) * width * 0.86 + n2.g * 6.5;
    float h2 = -sin(a1 * 1.15 + 1.4) * width * 0.94 + n3.r * 5.5;
    float arc1 = 1.0 / (1.0 + pow((y - h1) / 2.6, 2.0));
    float arc2 = 1.0 / (1.0 + pow((y - h2) / 2.2, 2.0));
    light += (hot * 0.72 + coreCol * 0.52) * (arc1 + arc2 * 0.85);

    // High-speed traveling pressure rings along the beam shaft
    float pulseBand = pow(max(0.0, sin(x * 19.0 - t * 32.0)), 6.0);
    light += mix(flame, hot, 0.6) * pulseBand * exp(-r * r * 1.1) * 0.72;
    light *= beamMask;

    // Shed sparks / crimson shards peeling off the edges
    vec2 cell = vec2(17.0 * x - 31.0 * t, y * 0.14);
    vec3 rnd = noiseAt(floor(cell));
    vec2 dp = (fract(cell) - 0.5 - rnd.rg * 0.6) * vec2(7.0, 9.5);
    float shards = smoothstep(0.22, 0.47, rnd.b) * exp(-dot(dp, dp));
    light += mix(hot, coreCol, 0.4) * shards * beamMask * smoothstep(0.75, 1.45, r);

    // Origin eclipse corona muzzle (x = 0) & far-end blast flare (x = 0.98)
    vec2 orig = vec2(x * 560.0, y);
    float dOrig = length(orig);
    float darkEye = 1.0 - smoothstep(10.0, 18.0, dOrig);
    float eyeRing = exp(-pow((dOrig - 21.0) / 5.5, 2.0));
    light += (rim * 0.65 + flame * 0.85) * exp(-dOrig * dOrig / 2400.0);
    light += (hot + coreCol * 0.6) * eyeRing * 1.1;
    light += coreCol * exp(-abs(y) * 0.25 - abs(orig.x) * 0.015) * 0.75;

    vec2 tip = vec2((x - 0.98) * 460.0, y);
    float dTip = length(tip);
    light += (flame * 0.85 + hot * 0.75) * exp(-dTip * dTip / 1400.0);
    light += coreCol * 0.85 * exp(-dTip * dTip / 260.0);

    // Keep the black-sun eclipse pupil crisp at the firing muzzle
    light = mix(light, vec3(0.07, 0.01, 0.11), darkEye * 0.65);

    light *= envY * envX * fade;
    float a = max(max(light.r, max(light.g, light.b)) * 0.82, darkEye * 0.88 * fade);
    gl_FragColor = vec4(light, min(a, 0.95) * fade) * outTint.a;
}
`;

// 3. Ossian (Abyssal Beholder) — Razor-focused Necro-Eye Ray with twisting
//    psychic caustics and sizzling contact explosion at the ray endpoint (clip-aware!).
const EYE_BEAM_FRAG = `
void main() {
    float x = outTexCoord.x * 1.16 - 0.08;
    float y = (outTexCoord.y - 0.5) * 136.0;
    float t = uBeam.x;
    float p2 = uBeam.y;
    float fade = uBeam.z;
    float charge = uBeam.w;
    float u = clamp(x, 0.0, 1.0);

    vec3 outer = mix(vec3(0.05, 0.52, 1.0), vec3(0.56, 0.18, 1.0), p2);
    vec3 mid = mix(vec3(0.18, 0.94, 1.0), vec3(0.84, 0.52, 1.0), p2);
    vec3 core = vec3(0.95, 1.0, 1.0);

    float envY = 1.0 - smoothstep(52.0, 67.0, abs(y));
    float envX = smoothstep(-0.075, -0.025, x) * (1.0 - smoothstep(1.035, 1.078, x));

    if (charge >= 0.0) {
        float c = clamp(charge, 0.0, 1.0);
        float span = smoothstep(-0.005, 0.015, x) * (1.0 - smoothstep(0.99, 1.015, x));
        float line = exp(-abs(y) * mix(0.28, 0.72, c));
        float glow = exp(-y * y / (64.0 * (1.2 - 0.5 * c)));
        float shimmer = 0.75 + 0.25 * sin(x * 42.0 + t * 24.0);
        vec3 light = (outer * 0.65 * glow + mid * 0.95 * line * shimmer) * (0.45 + 0.7 * c) * span;
        light += core * exp(-abs(y) * 1.1) * c * span;

        vec2 eye = vec2(x * 440.0, y);
        float dEye = length(eye);
        float rRing = mix(28.0, 10.0, c);
        light += mid * exp(-pow((dEye - rRing) / 3.0, 2.0)) * (0.75 + 0.5 * c);
        light += (outer * 0.6 + core * 0.7 * c) * exp(-dEye * dEye / 420.0);

        vec2 tip = vec2((x - 1.0) * 440.0, y);
        light += mid * 0.7 * c * exp(-dot(tip, tip) / 180.0);

        light *= envY * envX;
        float a = max(light.r, max(light.g, light.b));
        gl_FragColor = vec4(light, min(a * 0.8, 0.9)) * outTint.a;
        return;
    }

    vec2 flow = vec2(x * 13.0 - t * 22.0, y * 0.08);
    vec3 n1 = noiseAt(flow * 0.8 + vec2(0.0, t * 2.5));
    vec3 n2 = noiseAt(flow * 2.2 + n1.rg * 1.5);
    float mist = 0.62 * n1.r + 0.38 * n2.g;

    float beamMask = smoothstep(-0.01, 0.015, x) * (1.0 - smoothstep(0.97, 1.025, x));
    float width = 12.5 + 3.5 * sin(x * 18.0 - t * 28.0) + 4.0 * u;
    float r = abs(y + n1.g * 3.8) / width;

    vec3 light = outer * (0.72 * exp(-0.85 * r * r) + 0.35 * max(0.0, 1.0 - r * 0.65 + mist * 1.1));
    light += mid * (0.95 * exp(-2.2 * r * r));
    light += core * (1.28 * exp(-pow(abs(y) / 3.4, 2.0)));

    // Tightly braided double psychic helices
    float phaseA = x * 28.0 - t * 24.0;
    float h1 = sin(phaseA) * (13.0 + 4.0 * u) + n2.r * 3.0;
    float h2 = -sin(phaseA + 0.7) * (13.0 + 4.0 * u) - n2.b * 3.0;
    float helix = 1.0 / (1.0 + pow((y - h1) / 1.9, 2.0)) + 1.0 / (1.0 + pow((y - h2) / 1.9, 2.0));
    light += mix(mid, core, 0.55) * helix * 0.88;
    light *= beamMask;

    // Eye muzzle bloom (x = 0)
    vec2 eye = vec2(x * 460.0, y);
    float dEye = length(eye);
    light += (outer * 0.7 + mid * 0.65) * exp(-dEye * dEye / 780.0);
    light += core * 0.95 * exp(-dEye * dEye / 130.0);

    // Sizzling impact eruption right at x = 1.0 (dramatic on floor OR clipped stone statue!)
    vec2 tip = vec2((x - 0.995) * 440.0, y);
    float dTip = length(tip);
    float tipAngle = atan(tip.y, tip.x);
    float rays = 0.65 + 0.55 * sin(tipAngle * 6.0 + t * 22.0 + n2.r * 4.0);
    light += (outer * 0.85 + mid * 0.95) * rays * exp(-dTip * dTip / 680.0);
    light += core * 1.35 * exp(-dTip * dTip / 145.0);
    light += mid * 0.85 * exp(-abs(y) * 0.28 - abs(tip.x) * 0.035);

    light *= envY * envX * fade;
    float a = max(light.r, max(light.g, light.b));
    gl_FragColor = vec4(light, min(a * 0.82, 0.94) * fade) * outTint.a;
}
`;

export type BossBeamShaderKind = 'dragon-flame-breath' | 'eclipse-abyss-beam' | 'ossian-eye-beam';

const shaders: Record<BossBeamShaderKind, string> = {
  'dragon-flame-breath': DRAGON_FLAME_FRAG,
  'eclipse-abyss-beam': ECLIPSE_BEAM_FRAG,
  'ossian-eye-beam': EYE_BEAM_FRAG,
};

export function createBossBeamShader(scene: Phaser.Scene, kind: BossBeamShaderKind): Phaser.GameObjects.Image {
  return createBeamShader(scene, kind, shaders[kind]);
}

export function createBeamShader(scene: Phaser.Scene, kind: string, fragment: string): Phaser.GameObjects.Image {
  const renderer = scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const { pipelines } = renderer;
  if (!pipelines.has(kind)) {
    class BeamPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
      override onBind(obj?: Phaser.GameObjects.Image) {
        if (!obj) return;
        // Two casters can use the same pipeline at different points in their cast.
        if (this.vertexCount) this.flush();
        const data = obj.pipelineData as { time?: number; style?: number; fade?: number; charge?: number } | undefined;
        this.set4f('uBeam', data?.time ?? 0, data?.style ?? 0, data?.fade ?? 1, data?.charge ?? -1);
      }
    }
    pipelines.add(kind, new BeamPipeline({ game: scene.game, fragShader: NOISE_GLSL + fragment }));
  }
  const noiseKey = ensureBeamNoiseTexture(scene);
  return scene.add.image(0, 0, noiseKey).setPipeline(kind);
}
