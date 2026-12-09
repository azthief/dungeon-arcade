import * as THREE from 'three';
import { soundEngine } from '../audio/SoundEngine';
import { IntroAudio } from './IntroAudio';

export interface OpeningCinematicOptions {
  /** Container element (typically #game-shell) to mount the 16:9 cinematic frame into */
  mountTarget: HTMLElement;
  /** Called once the cinematic finishes or is skipped and all Three.js resources are disposed */
  onComplete: (skipped: boolean) => void;
}

interface TorchRig {
  flame: THREE.Mesh;
  halo: THREE.Sprite;
  light?: THREE.PointLight;
  baseY: number;
  phase: number;
  baseIntensity: number;
}

interface ShatterShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
}

interface SubtitleCue {
  start: number;
  end: number;
  ko: string;
  en: string;
}

const TOTAL_DURATION = 19.0;
const SKIP_FADE_MS = 420;

const SUBTITLES: SubtitleCue[] = [
  {
    start: 0.45,
    end: 4.75,
    ko: '백 년에 단 한 번, 붉은 일식의 밤이 찾아온다...',
    en: 'Once every century, the Night of the Blood Eclipse falls...',
  },
  {
    start: 5.35,
    end: 10.65,
    ko: '봉인된 성채 아슈바엘의 철문이 열리고, 망령 기사단이 깨어난다.',
    en: 'The iron gates of Ashvael unseal, and the Wraith Knights awaken.',
  },
  {
    start: 11.4,
    end: 14.75,
    ko: '동트기 전 여섯 시간 — 네 명의 모험가가 어둠 속으로 발을 들인다.',
    en: 'Six hours until dawn — four adventurers step into the darkness.',
  },
];

const CORONA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uTotality;
  uniform float uBeamBoost;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    // Multi-layered radial plasma streaks
    float n1 = noise(vec2(angle * 4.5 + uTime * 0.22, r * 5.0 - uTime * 0.45));
    float n2 = noise(vec2(angle * 9.0 - uTime * 0.35, r * 8.0 - uTime * 0.8));
    float n3 = sin(angle * 12.0 + uTime * 0.7) * 0.5 + 0.5;
    float rays = mix(n1, n2, 0.5) * 0.75 + n3 * 0.25;

    // Inner blazing ring around moon silhouette (~r = 0.275)
    float ringRadius = 0.278;
    float ringDist = abs(r - ringRadius);
    float tightRing = exp(-ringDist * 30.0) * (0.95 + 0.35 * rays);
    float softCorona = exp(-max(0.0, r - ringRadius) * (4.6 - 1.3 * uTotality)) * smoothstep(ringRadius - 0.04, ringRadius + 0.03, r);
    float outerStreaks = exp(-max(0.0, r - ringRadius) * 2.5) * smoothstep(ringRadius, ringRadius + 0.08, r) * pow(rays, 1.55);

    // Diamond-ring flare on upper-right edge during alignment
    vec2 flareDir = normalize(vec2(0.68, 0.73));
    float flareAlign = max(0.0, dot(normalize(p + vec2(0.0001)), flareDir));
    float diamondFlare = pow(flareAlign, 18.0) * exp(-abs(r - ringRadius) * 14.0) * (1.0 - abs(uTotality - 0.72) * 1.4);
    diamondFlare = max(0.0, diamondFlare);

    float intensity = (tightRing * 1.45 + softCorona * (0.72 + 0.55 * uTotality) + outerStreaks * (0.65 + 0.75 * uTotality) + diamondFlare * 1.35);
    intensity *= (0.7 + 0.55 * uTotality + uBeamBoost * 0.55);

    // Fade smoothly to zero before quad boundary
    float edgeMask = smoothstep(1.0, 0.62, r);
    intensity *= edgeMask;

    vec3 deepCrimson = vec3(0.55, 0.02, 0.07);
    vec3 brightBlood = vec3(0.98, 0.16, 0.14);
    vec3 moltenGold = vec3(1.0, 0.76, 0.42);

    vec3 col = mix(deepCrimson, brightBlood, clamp(intensity * 0.85, 0.0, 1.0));
    col = mix(col, moltenGold, clamp((tightRing + diamondFlare) * 0.75 + uBeamBoost * 0.25, 0.0, 1.0));

    float alpha = clamp(intensity * 0.92, 0.0, 1.0);
    gl_FragColor = vec4(col * intensity, alpha);
  }
`;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class OpeningCinematic {
  private mountTarget: HTMLElement;
  private onComplete: (skipped: boolean) => void;

  private rootEl: HTMLDivElement | null = null;
  private stageEl: HTMLDivElement | null = null;
  private subtitleBoxEl: HTMLDivElement | null = null;
  private subtitleKoEl: HTMLDivElement | null = null;
  private subtitleEnEl: HTMLDivElement | null = null;
  private titleOverlayEl: HTMLDivElement | null = null;
  private flashEl: HTMLDivElement | null = null;
  private cutFadeEl: HTMLDivElement | null = null;
  private progressBarEl: HTMLDivElement | null = null;
  private audioBtnEl: HTMLButtonElement | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private fog: THREE.FogExp2 | null = null;

  // Dynamic scene references
  private coronaMaterial: THREE.ShaderMaterial | null = null;
  private blackMoonMesh: THREE.Mesh | null = null;
  private eclipseHaloRing: THREE.Mesh | null = null;
  private eclipseLight: THREE.DirectionalLight | null = null;
  private ambientLight: THREE.HemisphereLight | null = null;
  private leftGatePivot: THREE.Group | null = null;
  private rightGatePivot: THREE.Group | null = null;
  private sealRingsGroup: THREE.Group | null = null;
  private altarOrb: THREE.Mesh | null = null;
  private altarLight: THREE.PointLight | null = null;
  private beamGroup: THREE.Group | null = null;
  private beamCoreMat: THREE.MeshBasicMaterial | null = null;
  private beamOuterMat: THREE.MeshBasicMaterial | null = null;
  private shockwaveRings: THREE.Mesh[] = [];
  private wraithEyes: THREE.MeshBasicMaterial[] = [];
  private torches: TorchRig[] = [];
  private shatterShards: ShatterShard[] = [];
  private embersPoints: THREE.Points | null = null;
  private emberSpeeds: Float32Array | null = null;
  private ashPoints: THREE.Points | null = null;
  private ashSpeeds: Float32Array | null = null;
  private starPoints: THREE.Points | null = null;

  private disposableTextures: THREE.Texture[] = [];
  private audio = new IntroAudio();

  private rafId: number | null = null;
  private startPerfMs = 0;
  private lastPerfMs = 0;
  private elapsedSec = 0;
  private exiting = false;
  private disposed = false;
  private sealShattered = false;
  private prevPadButtons: boolean[] = [];
  private padInitialized = false;
  private lastSubtitleIdx = -1;
  private exitTimer: number | null = null;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundResize: () => void;
  private boundStageClick: (e: MouseEvent) => void;

  constructor(options: OpeningCinematicOptions) {
    this.mountTarget = options.mountTarget;
    this.onComplete = options.onComplete;
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundResize = this.handleResize.bind(this);
    this.boundStageClick = this.handleStageClick.bind(this);
  }

  public start(): void {
    if (this.disposed) return;

    this.buildDomOverlay();

    try {
      this.initThree();
    } catch {
      // Fallback cleanly if WebGL context cannot be created
      this.finishImmediately(true);
      return;
    }

    // Attempt Web Audio unlock (may stay suspended until first gesture per browser policy)
    this.audio.tryUnlock();
    this.updateAudioButton();

    window.addEventListener('keydown', this.boundKeyDown, true);
    window.addEventListener('resize', this.boundResize);

    // Hide arcade footer while cinematic plays so framing is clean
    const footer = document.getElementById('arcade-footer');
    if (footer) footer.style.opacity = '0';

    this.startPerfMs = performance.now();
    this.lastPerfMs = this.startPerfMs;
    this.loop(this.startPerfMs);
  }

  private buildDomOverlay(): void {
    const root = document.createElement('div');
    root.id = 'intro-cinematic-layer';
    root.innerHTML = `
      <div class="intro-stage" role="region" aria-label="붉은 일식의 성채 오프닝 시네마틱">
        <div class="intro-canvas-host"></div>
        <div class="intro-vignette"></div>
        <div class="intro-red-flash"></div>
        <div class="intro-cut-fade"></div>
        <div class="intro-letterbox intro-letterbox-top"></div>
        <div class="intro-letterbox intro-letterbox-bottom">
          <div class="intro-progress-track"><div class="intro-progress-bar"></div></div>
        </div>
        <button type="button" class="intro-audio-btn" title="사운드 켜기/끄기 [M]">🔇 사운드 켜기 [M]</button>
        <button type="button" class="intro-skip-btn" title="오프닝 스킵 [Enter / Space / Esc / Click]">SKIP [ENTER / SPACE] ▶</button>
        <div class="intro-subtitles" aria-live="polite">
          <div class="intro-subtitle-ko"></div>
          <div class="intro-subtitle-en"></div>
        </div>
        <div class="intro-title-overlay">
          <div class="intro-title-super">CITADEL OF THE BLOOD ECLIPSE</div>
          <div class="intro-title-main">붉은 일식의 성채</div>
          <div class="intro-title-rule"></div>
          <div class="intro-title-sub">DARK FANTASY ARCADE ACTION</div>
        </div>
      </div>
    `;

    this.mountTarget.appendChild(root);
    this.rootEl = root;
    this.stageEl = root.querySelector('.intro-stage');
    this.subtitleBoxEl = root.querySelector('.intro-subtitles');
    this.subtitleKoEl = root.querySelector('.intro-subtitle-ko');
    this.subtitleEnEl = root.querySelector('.intro-subtitle-en');
    this.titleOverlayEl = root.querySelector('.intro-title-overlay');
    this.flashEl = root.querySelector('.intro-red-flash');
    this.cutFadeEl = root.querySelector('.intro-cut-fade');
    this.progressBarEl = root.querySelector('.intro-progress-bar');
    this.audioBtnEl = root.querySelector('.intro-audio-btn');

    const skipBtn = root.querySelector<HTMLButtonElement>('.intro-skip-btn');
    if (skipBtn) {
      skipBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.tryUnlock();
        this.requestExit(true);
      });
    }

    if (this.audioBtnEl) {
      this.audioBtnEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.toggleAudio();
      });
    }

    if (this.stageEl) {
      this.stageEl.addEventListener('click', this.boundStageClick);
    }
  }

  private toggleAudio(): void {
    const running = soundEngine.isRunning();
    if (!running) {
      if (soundEngine.isMuted()) {
        soundEngine.toggleMute();
      }
      this.audio.tryUnlock();
    } else {
      soundEngine.toggleMute();
      this.audio.syncMute();
    }
    this.updateAudioButton();
  }

  private updateAudioButton(): void {
    if (!this.audioBtnEl) return;
    const active = this.audio.isRunning();
    if (active) {
      this.audioBtnEl.textContent = '🔊 사운드 ON [M]';
      this.audioBtnEl.classList.add('is-active');
    } else if (soundEngine.isMuted()) {
      this.audioBtnEl.textContent = '🔇 음소거됨 [M]';
      this.audioBtnEl.classList.remove('is-active');
    } else {
      this.audioBtnEl.textContent = '🔇 클릭하여 사운드 켜기 [M]';
      this.audioBtnEl.classList.remove('is-active');
    }
  }

  private handleStageClick(e: MouseEvent): void {
    if (this.exiting || this.disposed) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('.intro-audio-btn')) return;
    e.preventDefault();
    e.stopPropagation();
    this.audio.tryUnlock();
    this.requestExit(true);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.disposed) return;

    if (e.code === 'KeyM') {
      e.preventDefault();
      e.stopPropagation();
      this.toggleAudio();
      return;
    }

    const skipCodes = new Set(['Enter', 'Space', 'Escape', 'KeyZ', 'KeyJ']);
    if (skipCodes.has(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      this.audio.tryUnlock();
      this.requestExit(true);
    }
  }

  private pollGamepadSkip(): void {
    if (this.exiting || this.disposed || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const pad = pads ? Array.from(pads).find((p) => p && p.connected) : null;
    if (!pad) {
      this.prevPadButtons = [];
      this.padInitialized = false;
      return;
    }

    const current = pad.buttons.map((b) => b.pressed);
    if (!this.padInitialized) {
      this.prevPadButtons = current;
      this.padInitialized = true;
      return;
    }

    const newlyPressed = current.some((pressed, i) => pressed && !this.prevPadButtons[i]);
    this.prevPadButtons = current;
    if (newlyPressed) {
      this.audio.tryUnlock();
      this.requestExit(true);
    }
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera || !this.stageEl) return;
    const rect = this.stageEl.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(180, Math.floor(rect.height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // ==================== THREE.JS SCENE CONSTRUCTION ====================

  private initThree(): void {
    const host = this.rootEl?.querySelector<HTMLDivElement>('.intro-canvas-host');
    if (!host || !this.stageEl) throw new Error('Missing intro canvas host');

    const rect = this.stageEl.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || 960));
    const height = Math.max(180, Math.floor(rect.height || 540));

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06020a);
    const fog = new THREE.FogExp2(0x10040e, 0.014);
    scene.fog = fog;
    this.scene = scene;
    this.fog = fog;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 260);
    camera.position.set(0, 6.2, 42);
    this.camera = camera;

    // Base lighting
    const ambient = new THREE.HemisphereLight(0x4c1836, 0x0a040c, 0.72);
    scene.add(ambient);
    this.ambientLight = ambient;

    const eclipseLight = new THREE.DirectionalLight(0x88243c, 1.35);
    eclipseLight.position.set(0, 32, -80);
    scene.add(eclipseLight);
    this.eclipseLight = eclipseLight;

    // Procedural textures
    const stoneTex = this.createStoneTexture();
    const glowTex = this.createGlowTexture();
    const emberTex = this.createEmberTexture();
    const moonTex = this.createMoonTexture();

    this.buildStarfield(scene);
    this.buildBloodEclipse(scene, moonTex, glowTex);
    this.buildHorizonRidge(scene);
    this.buildGothicCathedral(scene, stoneTex, glowTex);
    this.buildAltarAndBeam(scene);
    this.buildParticles(scene, emberTex);
  }

  private createStoneTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#1d1622';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const rowH = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * 32;
      for (let x = -64; x < 256; x += 64) {
        const shade = 26 + Math.floor(Math.random() * 20);
        const warm = Math.floor(Math.random() * 8);
        ctx.fillStyle = `rgb(${shade + warm}, ${shade - 3}, ${shade + 7})`;
        ctx.fillRect(x + offset + 2, r * rowH + 2, 60, rowH - 4);

        // Subtle stone speckle
        ctx.fillStyle = 'rgba(255, 220, 210, 0.04)';
        ctx.fillRect(x + offset + 4, r * rowH + 3, 56, 3);
      }
    }

    // Grime & crimson moss hints
    for (let i = 0; i < 320; i++) {
      const gx = Math.random() * 256;
      const gy = Math.random() * 256;
      const sz = 1 + Math.random() * 3;
      ctx.fillStyle = Math.random() > 0.86 ? 'rgba(95, 16, 30, 0.22)' : 'rgba(6, 3, 10, 0.28)';
      ctx.fillRect(gx, gy, sz, sz);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTextures.push(tex);
    return tex;
  }

  private createGlowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255, 245, 220, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 145, 72, 0.85)');
    grad.addColorStop(0.55, 'rgba(195, 28, 48, 0.32)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTextures.push(tex);
    return tex;
  }

  private createEmberTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(255, 248, 220, 1.0)');
    grad.addColorStop(0.35, 'rgba(255, 110, 62, 0.85)');
    grad.addColorStop(0.75, 'rgba(170, 16, 38, 0.25)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTextures.push(tex);
    return tex;
  }

  private createMoonTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#09040b';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle dark lunar maria / craters
    for (let i = 0; i < 65; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 128;
      const rad = 3 + Math.random() * 14;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, rad);
      g.addColorStop(0, 'rgba(38, 12, 22, 0.42)');
      g.addColorStop(1, 'rgba(8, 3, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.disposableTextures.push(tex);
    return tex;
  }

  private buildStarfield(scene: THREE.Scene): void {
    const count = 650;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = (Math.random() - 0.5) * Math.PI * 1.4;
      const phi = Math.random() * Math.PI * 0.48 + 0.04;
      const dist = 145 + Math.random() * 45;
      positions[i * 3] = Math.sin(theta) * Math.cos(phi) * dist;
      positions[i * 3 + 1] = Math.sin(phi) * dist + 6;
      positions[i * 3 + 2] = -Math.cos(theta) * Math.cos(phi) * dist;

      const tint = Math.random();
      colors[i * 3] = tint > 0.65 ? 1.0 : 0.85;
      colors[i * 3 + 1] = tint > 0.65 ? 0.55 : 0.78;
      colors[i * 3 + 2] = tint > 0.65 ? 0.62 : 0.95;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.05,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      fog: false,
      depthWrite: false,
    });
    const stars = new THREE.Points(geo, mat);
    scene.add(stars);
    this.starPoints = stars;
  }

  private buildBloodEclipse(
    scene: THREE.Scene,
    moonTex: THREE.CanvasTexture,
    glowTex: THREE.CanvasTexture
  ): void {
    const eclipseGroup = new THREE.Group();
    eclipseGroup.position.set(0, 28, -112);

    // Blazing crimson sun disc behind the eclipsing black moon
    const sunGeo = new THREE.SphereGeometry(7.2, 36, 36);
    const sunMat = new THREE.MeshBasicMaterial({
      color: 0xff2b36,
      fog: false,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.z = -1.2;
    eclipseGroup.add(sunMesh);

    // Real-time GLSL animated crimson corona plane
    const coronaMat = new THREE.ShaderMaterial({
      vertexShader: CORONA_VERTEX_SHADER,
      fragmentShader: CORONA_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uTotality: { value: 0.15 },
        uBeamBoost: { value: 0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const coronaPlane = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), coronaMat);
    coronaPlane.position.z = -0.3;
    eclipseGroup.add(coronaPlane);
    this.coronaMaterial = coronaMat;

    // 3D outer glowing crimson torus halo ring
    const haloRingGeo = new THREE.TorusGeometry(9.6, 0.18, 12, 72);
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: 0xff3c4c,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
    haloRing.position.z = -0.2;
    eclipseGroup.add(haloRing);
    this.eclipseHaloRing = haloRing;

    // Soft atmospheric wide blood glow sprite
    const outerGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xb8102a,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    outerGlow.scale.set(78, 78, 1);
    outerGlow.position.z = -2.2;
    eclipseGroup.add(outerGlow);

    // The Black Eclipsing Moon (glides over sun disc in Scene 1)
    const moonGeo = new THREE.SphereGeometry(7.35, 36, 36);
    const moonMat = new THREE.MeshStandardMaterial({
      map: moonTex,
      color: 0x160a14,
      roughness: 0.92,
      metalness: 0.08,
      emissive: new THREE.Color(0x1e030a),
      emissiveIntensity: 0.4,
      fog: false,
    });
    const blackMoon = new THREE.Mesh(moonGeo, moonMat);
    blackMoon.position.set(-4.6, 1.5, 1.1);
    eclipseGroup.add(blackMoon);
    this.blackMoonMesh = blackMoon;

    scene.add(eclipseGroup);
  }

  private buildHorizonRidge(scene: THREE.Scene): void {
    const ridgeGroup = new THREE.Group();
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: 0x0c0711,
      roughness: 0.95,
      metalness: 0.05,
    });

    // Jagged dark mountain peaks flanking the distant horizon
    const peaks: Array<[number, number, number, number, number]> = [
      [-68, 10, -88, 22, 32],
      [-44, 8, -82, 18, 26],
      [-24, 6, -78, 13, 18],
      [25, 6, -78, 14, 19],
      [48, 9, -84, 19, 28],
      [72, 11, -90, 24, 34],
    ];

    for (const [x, y, z, r, h] of peaks) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), ridgeMat);
      cone.position.set(x, y - 3, z);
      cone.rotation.y = x * 0.13;
      ridgeGroup.add(cone);
    }

    scene.add(ridgeGroup);
  }

  private buildGothicCathedral(
    scene: THREE.Scene,
    stoneTex: THREE.CanvasTexture,
    glowTex: THREE.CanvasTexture
  ): void {
    const floorTex = stoneTex.clone();
    floorTex.needsUpdate = true;
    floorTex.repeat.set(9, 20);
    this.disposableTextures.push(floorTex);

    const pillarTex = stoneTex.clone();
    pillarTex.needsUpdate = true;
    pillarTex.repeat.set(1.5, 4);
    this.disposableTextures.push(pillarTex);

    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      color: 0x3b2c38,
      roughness: 0.82,
      metalness: 0.14,
    });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(76, 128), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -4);
    scene.add(floor);

    // Central blood-tinted carpet / ancient stone runner leading to the iron gate
    const runnerMat = new THREE.MeshStandardMaterial({
      color: 0x2c0d17,
      roughness: 0.9,
      metalness: 0.08,
    });
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 72), runnerMat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.03, 6);
    scene.add(runner);

    const stoneMat = new THREE.MeshStandardMaterial({
      map: pillarTex,
      color: 0x524250,
      roughness: 0.88,
      metalness: 0.12,
    });

    const darkIronMat = new THREE.MeshStandardMaterial({
      color: 0x1b1620,
      roughness: 0.45,
      metalness: 0.82,
    });

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.92,
    });

    // Colonnade of ruined Gothic pillars + overhead broken arches + flickering torches
    const pillarZs = [28, 20, 12, 4, -4, -12, -20];
    const shaftGeo = new THREE.CylinderGeometry(0.95, 1.12, 12.2, 8);
    const brokenShaftGeo = new THREE.CylinderGeometry(0.95, 1.12, 7.6, 8);
    const plinthGeo = new THREE.BoxGeometry(2.7, 1.4, 2.7);
    const capitalGeo = new THREE.BoxGeometry(2.5, 0.9, 2.5);
    const archGeo = new THREE.TorusGeometry(8.2, 0.55, 8, 22, Math.PI);
    const halfArchGeo = new THREE.TorusGeometry(8.2, 0.55, 8, 12, Math.PI * 0.46);
    const sconceGeo = new THREE.CylinderGeometry(0.14, 0.08, 0.95, 6);
    const flameGeo = new THREE.ConeGeometry(0.24, 0.72, 6);

    pillarZs.forEach((z, rowIdx) => {
      const isLeftBroken = rowIdx === 1;
      const isRightBroken = rowIdx === 3;

      for (const side of [-1, 1] as const) {
        const px = side * 8.2;
        const broken = (side === -1 && isLeftBroken) || (side === 1 && isRightBroken);

        const plinth = new THREE.Mesh(plinthGeo, stoneMat);
        plinth.position.set(px, 0.7, z);
        scene.add(plinth);

        const shaft = new THREE.Mesh(broken ? brokenShaftGeo : shaftGeo, stoneMat);
        shaft.position.set(px, broken ? 4.5 : 6.8, z);
        scene.add(shaft);

        if (!broken) {
          const cap = new THREE.Mesh(capitalGeo, stoneMat);
          cap.position.set(px, 13.0, z);
          scene.add(cap);
        } else {
          // Fallen rubble blocks beside broken column
          for (let k = 0; k < 3; k++) {
            const rubble = new THREE.Mesh(
              new THREE.DodecahedronGeometry(0.55 + k * 0.18, 0),
              stoneMat
            );
            rubble.position.set(px - side * (1.8 + k * 0.85), 0.45, z + (k - 1) * 1.1);
            rubble.rotation.set(k * 0.7, k * 1.3, 0.4);
            scene.add(rubble);
          }
        }

        // Wall-mounted iron torches on alternating/key pillars
        if (rowIdx <= 5) {
          const tx = px - side * 1.25;
          const ty = 4.35;
          const sconce = new THREE.Mesh(sconceGeo, darkIronMat);
          sconce.position.set(tx, ty - 0.35, z);
          sconce.rotation.z = side * 0.25;
          scene.add(sconce);

          const flame = new THREE.Mesh(flameGeo, flameMat);
          flame.position.set(tx - side * 0.08, ty + 0.35, z);
          scene.add(flame);

          const halo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0xff7c2e,
              transparent: true,
              opacity: 0.85,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          halo.position.set(tx - side * 0.08, ty + 0.42, z);
          halo.scale.set(2.8, 2.8, 1);
          scene.add(halo);

          // Real-time dynamic PointLights on 6 key torches along the fly-through path
          let light: THREE.PointLight | undefined;
          const attachLight =
            (rowIdx === 0 && side === -1) ||
            (rowIdx === 1 && side === 1) ||
            (rowIdx === 2 && side === -1) ||
            (rowIdx === 3 && side === 1) ||
            (rowIdx === 4 && side === -1) ||
            (rowIdx === 5 && side === 1);

          if (attachLight) {
            light = new THREE.PointLight(0xff7728, 14, 24, 1.65);
            light.position.set(tx - side * 0.5, ty + 0.5, z);
            scene.add(light);
          }

          this.torches.push({
            flame,
            halo,
            light,
            baseY: ty + 0.35,
            phase: rowIdx * 1.7 + (side > 0 ? 3.1 : 0),
            baseIntensity: 14,
          });
        }
      }

      // Overhead gothic stone arch rib
      if (!isLeftBroken && !isRightBroken) {
        const arch = new THREE.Mesh(archGeo, stoneMat);
        arch.position.set(0, 12.7, z);
        scene.add(arch);
      } else {
        const intactSide = isLeftBroken ? 1 : -1;
        const halfArch = new THREE.Mesh(halfArchGeo, stoneMat);
        halfArch.position.set(0, 12.7, z);
        if (intactSide === -1) {
          halfArch.rotation.z = Math.PI * 0.54;
        }
        scene.add(halfArch);
      }
    });

    // Grand Cathedral Facade & Twin Bell Towers at z = -25.5
    const towerGeo = new THREE.BoxGeometry(6.6, 26, 6.6);
    const spireGeo = new THREE.ConeGeometry(4.4, 14, 4);
    for (const side of [-1, 1] as const) {
      const tower = new THREE.Mesh(towerGeo, stoneMat);
      tower.position.set(side * 10.6, 13, -25.5);
      scene.add(tower);

      const spire = new THREE.Mesh(spireGeo, stoneMat);
      spire.position.set(side * 10.6, 33, -25.5);
      spire.rotation.y = Math.PI / 4;
      scene.add(spire);
    }

    // Upper facade lintel above the massive cathedral iron gate
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(15.2, 6.2, 3.2), stoneMat);
    lintel.position.set(0, 14.5, -25.5);
    scene.add(lintel);

    // Rose window gothic ring frame above the gate
    const roseRing = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.28, 8, 24), darkIronMat);
    roseRing.position.set(0, 14.8, -23.8);
    scene.add(roseRing);

    const roseGlow = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 20),
      new THREE.MeshBasicMaterial({
        color: 0xa8122c,
        transparent: true,
        opacity: 0.42,
      })
    );
    roseGlow.position.set(0, 14.8, -23.85);
    scene.add(roseGlow);

    // Twin Giant Iron Gate Doors (hinged at x = ±4.6 so they visibly swing open!)
    const buildGateLeaf = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 4.6, 0, -25.0);

      const leafW = 4.5;
      const leafH = 11.2;
      const offsetX = -side * (leafW / 2);

      // Solid dark wrought-iron backing frame
      const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.36), darkIronMat);
      frameOuter.position.set(offsetX, leafH / 2, 0);
      pivot.add(frameOuter);

      // Vertical relief iron bars
      for (let b = 0; b < 4; b++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, leafH + 0.4, 6), darkIronMat);
        bar.position.set(-side * (0.65 + b * 1.05), leafH / 2, 0.22);
        pivot.add(bar);
      }

      // Glowing crimson seal sigil strip near inner door seam
      const sigil = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 4.4, 0.44),
        new THREE.MeshBasicMaterial({ color: 0xe61c3c })
      );
      sigil.position.set(-side * (leafW - 0.38), 5.6, 0.04);
      pivot.add(sigil);

      return pivot;
    };

    this.leftGatePivot = buildGateLeaf(-1);
    this.rightGatePivot = buildGateLeaf(1);
    scene.add(this.leftGatePivot);
    scene.add(this.rightGatePivot);

    // Awakening Wraith Knight silhouettes flanking the sanctuary threshold
    const wraithMat = new THREE.MeshStandardMaterial({
      color: 0x0b0712,
      roughness: 0.9,
      metalness: 0.3,
    });
    const wraithCoords: Array<[number, number]> = [
      [-6.1, -21.5],
      [6.1, -21.5],
      [-5.2, -27.2],
      [5.2, -27.2],
    ];
    for (const [wx, wz] of wraithCoords) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0, wz);

      const cloak = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.6, 7), wraithMat);
      cloak.position.y = 1.8;
      wGroup.add(cloak);

      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), wraithMat);
      helm.position.y = 3.85;
      wGroup.add(helm);

      const eyeMat = new THREE.MeshBasicMaterial({
        color: 0xff1e3a,
        transparent: true,
        opacity: 0.0,
      });
      this.wraithEyes.push(eyeMat);

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
      const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), eyeMat);
      eyeL.position.set(-0.15, 3.88, 0.42);
      eyeR.position.set(0.15, 3.88, 0.42);
      wGroup.add(eyeL, eyeR);

      scene.add(wGroup);
    }
  }

  private buildAltarAndBeam(scene: THREE.Scene): void {
    const altarZ = -32.5;
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x261a28,
      roughness: 0.85,
      metalness: 0.15,
    });

    // Stepped cathedral altar dais behind the iron gates
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.7, 8), daisMat);
    step1.position.set(0, 0.35, altarZ);
    scene.add(step1);

    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.0, 0.7, 8), daisMat);
    step2.position.set(0, 1.0, altarZ);
    scene.add(step2);

    // Floating crimson seal orb + rotating arcane seal rings
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xff2846 });
    const altarOrb = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 1), orbMat);
    altarOrb.position.set(0, 4.2, altarZ);
    scene.add(altarOrb);
    this.altarOrb = altarOrb;

    const ringsGroup = new THREE.Group();
    ringsGroup.position.set(0, 4.2, altarZ);

    const ringSpecs: Array<[number, number, number]> = [
      [2.5, 0.1, 0xff2a44],
      [3.3, 0.08, 0xff7448],
      [4.2, 0.07, 0xc41434],
    ];
    for (const [rad, tube, col] of ringSpecs) {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(rad, tube, 10, 40),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
        })
      );
      ringsGroup.add(rMesh);
    }
    scene.add(ringsGroup);
    this.sealRingsGroup = ringsGroup;

    // Altar dynamic point light (flares explosively during Scene 3)
    const altarLight = new THREE.PointLight(0xff1c3c, 10, 58, 1.35);
    altarLight.position.set(0, 5.2, altarZ + 1.5);
    scene.add(altarLight);
    this.altarLight = altarLight;

    // Shattered seal rune fragments (hidden until t = 11.2s)
    const shardGeo = new THREE.OctahedronGeometry(0.45, 0);
    const shardMat = new THREE.MeshBasicMaterial({
      color: 0xff4658,
      transparent: true,
      opacity: 0.95,
    });
    for (let i = 0; i < 28; i++) {
      const mesh = new THREE.Mesh(shardGeo, shardMat);
      mesh.position.set(0, 4.2, altarZ);
      mesh.visible = false;
      const angle = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const speed = 7 + Math.random() * 14;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        4 + Math.random() * 12,
        Math.sin(angle) * speed + 4.5
      );
      const rotVel = new THREE.Vector3(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9
      );
      scene.add(mesh);
      this.shatterShards.push({ mesh, vel, rotVel });
    }

    // Colossal Crimson Light Pillar (Beam) erupting toward the Blood Eclipse
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, 0, altarZ);
    beamGroup.visible = false;

    const beamCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffd2cc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const beamCore = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.45, 160, 18, 1, true), beamCoreMat);
    beamCore.position.y = 80;
    beamGroup.add(beamCore);
    this.beamCoreMat = beamCoreMat;

    const beamOuterMat = new THREE.MeshBasicMaterial({
      color: 0xe61434,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const beamOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.8, 160, 20, 1, true), beamOuterMat);
    beamOuter.position.y = 80;
    beamGroup.add(beamOuter);
    this.beamOuterMat = beamOuterMat;

    // Expanding horizontal shockwave rings at altar base
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.2, 0.16, 10, 48),
        new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xff9a88 : 0xe81c3e,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.6 + i * 0.4;
      beamGroup.add(ring);
      this.shockwaveRings.push(ring);
    }

    scene.add(beamGroup);
    this.beamGroup = beamGroup;
  }

  private buildParticles(scene: THREE.Scene, emberTex: THREE.CanvasTexture): void {
    // 1. Rising glowing crimson embers
    const emberCount = 460;
    const ePos = new Float32Array(emberCount * 3);
    const eCol = new Float32Array(emberCount * 3);
    const eSpd = new Float32Array(emberCount);

    for (let i = 0; i < emberCount; i++) {
      ePos[i * 3] = (Math.random() - 0.5) * 34;
      ePos[i * 3 + 1] = Math.random() * 26;
      ePos[i * 3 + 2] = -42 + Math.random() * 82;
      eSpd[i] = 1.4 + Math.random() * 2.8;

      const hot = Math.random();
      eCol[i * 3] = 1.0;
      eCol[i * 3 + 1] = hot > 0.5 ? 0.45 + hot * 0.35 : 0.14;
      eCol[i * 3 + 2] = hot > 0.7 ? 0.25 : 0.12;
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    emberGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
    const emberMat = new THREE.PointsMaterial({
      size: 0.58,
      map: emberTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const embers = new THREE.Points(emberGeo, emberMat);
    scene.add(embers);
    this.embersPoints = embers;
    this.emberSpeeds = eSpd;

    // 2. Slanted falling crimson ash / blood rain motes
    const ashCount = 580;
    const aPos = new Float32Array(ashCount * 3);
    const aSpd = new Float32Array(ashCount);
    for (let i = 0; i < ashCount; i++) {
      aPos[i * 3] = (Math.random() - 0.5) * 42;
      aPos[i * 3 + 1] = Math.random() * 28;
      aPos[i * 3 + 2] = -38 + Math.random() * 80;
      aSpd[i] = 2.6 + Math.random() * 3.8;
    }

    const ashGeo = new THREE.BufferGeometry();
    ashGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
    const ashMat = new THREE.PointsMaterial({
      size: 0.26,
      color: 0xd9485e,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const ash = new THREE.Points(ashGeo, ashMat);
    scene.add(ash);
    this.ashPoints = ash;
    this.ashSpeeds = aSpd;
  }

  // ==================== ANIMATION LOOP & TIMELINE ====================

  private loop = (nowMs: number): void => {
    if (this.disposed) return;

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastPerfMs) / 1000));
    this.lastPerfMs = nowMs;
    this.elapsedSec = (nowMs - this.startPerfMs) / 1000;

    this.pollGamepadSkip();
    this.audio.update(this.elapsedSec);
    this.updateScene(this.elapsedSec, dt);
    this.updateHud(this.elapsedSec);

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }

    if (!this.exiting && this.elapsedSec >= TOTAL_DURATION - 0.85) {
      this.requestExit(false, 850);
    }

    if (!this.disposed) {
      this.rafId = window.requestAnimationFrame(this.loop);
    }
  };

  private updateScene(t: number, dt: number): void {
    const cam = this.camera;
    if (!cam) return;

    // 1. Blood Eclipse alignment (0s -> 4.3s)
    const totality = smoothstep(0.2, 4.3, t);
    const beamActive = t >= 11.2;
    const beamElapsed = Math.max(0, t - 11.2);
    const beamBoost = beamActive ? clamp01(beamElapsed * 2.2) * (1.0 - smoothstep(15.0, 18.8, t) * 0.45) : 0;

    if (this.blackMoonMesh) {
      this.blackMoonMesh.position.x = lerp(-4.8, 0.0, totality);
      this.blackMoonMesh.position.y = lerp(1.6, 0.0, totality);
      this.blackMoonMesh.rotation.y = t * 0.03;
    }

    if (this.coronaMaterial) {
      this.coronaMaterial.uniforms.uTime.value = t;
      this.coronaMaterial.uniforms.uTotality.value = totality;
      this.coronaMaterial.uniforms.uBeamBoost.value = beamBoost;
    }

    if (this.eclipseHaloRing) {
      this.eclipseHaloRing.rotation.z = t * 0.14;
      const pulse = 1.0 + Math.sin(t * 2.6) * 0.025 + beamBoost * 0.16;
      this.eclipseHaloRing.scale.set(pulse, pulse, 1);
    }

    if (this.starPoints) {
      this.starPoints.rotation.z = t * 0.008;
    }

    // Dynamic crimson lighting & FogExp2 transition
    if (this.fog && this.eclipseLight && this.ambientLight) {
      const crimsonFactor = clamp01(totality * 0.72 + beamBoost * 0.4);
      this.fog.color.setRGB(
        lerp(0.035, 0.14, crimsonFactor),
        lerp(0.02, 0.016, crimsonFactor),
        lerp(0.07, 0.048, crimsonFactor)
      );
      this.fog.density = t < 5.0 ? lerp(0.011, 0.014, totality) : t < 15.0 ? 0.021 : 0.015;
      this.eclipseLight.intensity = lerp(0.7, 2.35, totality) + beamBoost * 1.4;
      this.eclipseLight.color.setRGB(
        lerp(0.45, 0.95, totality),
        lerp(0.28, 0.14, totality),
        lerp(0.55, 0.22, totality)
      );
      this.ambientLight.intensity = 0.65 + totality * 0.25 + beamBoost * 0.3;
    }

    // 2. Flickering 3D Wall Torches & Dynamic PointLights
    for (const torch of this.torches) {
      const flick =
        0.84 +
        Math.sin(t * 11.5 + torch.phase) * 0.11 +
        Math.sin(t * 23.0 + torch.phase * 1.7) * 0.06;
      torch.flame.scale.set(0.9 + flick * 0.18, 0.85 + flick * 0.35, 0.9 + flick * 0.18);
      torch.flame.position.y = torch.baseY + (flick - 0.9) * 0.12;
      torch.halo.scale.set(2.5 + flick * 0.65, 2.5 + flick * 0.65, 1);
      if (torch.light) {
        torch.light.intensity = torch.baseIntensity * flick;
      }
    }

    // 3. Cathedral Iron Gates opening & Wraith Eyes igniting (Scene 2: 6.8s -> 10.6s)
    const gateOpen = smoothstep(6.8, 10.5, t);
    if (this.leftGatePivot && this.rightGatePivot) {
      const openRad = gateOpen * (Math.PI * 0.42);
      this.leftGatePivot.rotation.y = openRad;
      this.rightGatePivot.rotation.y = -openRad;
    }

    const eyeGlow = smoothstep(7.4, 9.8, t) * (1.0 - smoothstep(15.2, 16.5, t));
    for (const eyeMat of this.wraithEyes) {
      eyeMat.opacity = eyeGlow;
    }

    // 4. Altar seal spin & Scene 3 eruption (11.2s)
    if (this.sealRingsGroup && this.altarOrb && this.altarLight) {
      if (!beamActive) {
        const spinAccel = 1.0 + smoothstep(7.0, 11.2, t) * 8.0;
        const rings = this.sealRingsGroup.children;
        if (rings[0]) rings[0].rotation.set(t * 0.9 * spinAccel, t * 1.2 * spinAccel, 0);
        if (rings[1]) rings[1].rotation.set(t * 1.4 * spinAccel, 0, t * 0.8 * spinAccel);
        if (rings[2]) rings[2].rotation.set(0, t * 1.1 * spinAccel, t * 1.5 * spinAccel);
        const orbScale = 1.0 + Math.sin(t * 8) * 0.08 + smoothstep(9.5, 11.2, t) * 0.55;
        this.altarOrb.scale.setScalar(orbScale);
        this.altarLight.intensity = 9 + smoothstep(7.5, 11.2, t) * 18;
      } else {
        if (!this.sealShattered) {
          this.sealShattered = true;
          this.sealRingsGroup.visible = false;
          this.altarOrb.visible = false;
          for (const shard of this.shatterShards) {
            shard.mesh.visible = true;
          }
        }
        // Animate flying shattered rune shards
        for (const shard of this.shatterShards) {
          shard.mesh.position.addScaledVector(shard.vel, dt);
          shard.vel.y -= 9.5 * dt;
          if (shard.mesh.position.y < 0.25) {
            shard.mesh.position.y = 0.25;
            shard.vel.multiplyScalar(0.5);
          }
          shard.mesh.rotation.x += shard.rotVel.x * dt;
          shard.mesh.rotation.y += shard.rotVel.y * dt;
          shard.mesh.rotation.z += shard.rotVel.z * dt;
        }

        // Colossal Crimson Beam eruption
        if (this.beamGroup && this.beamCoreMat && this.beamOuterMat) {
          this.beamGroup.visible = true;
          const eruptScale = smoothstep(0.0, 0.35, beamElapsed);
          const settle = 1.0 - smoothstep(15.0, 18.8, t) * 0.35;
          const pulse = 1.0 + Math.sin(t * 18.0) * 0.08;
          this.beamGroup.scale.set(eruptScale * pulse * settle, Math.max(0.05, eruptScale), eruptScale * pulse * settle);
          this.beamCoreMat.opacity = (0.88 + Math.sin(t * 24) * 0.08) * settle;
          this.beamOuterMat.opacity = (0.52 + Math.sin(t * 15) * 0.1) * settle;
          this.beamGroup.rotation.y = t * 1.4;

          this.shockwaveRings.forEach((ring, idx) => {
            const localT = (beamElapsed * 0.95 - idx * 0.22) % 2.4;
            if (localT > 0) {
              const s = 1.0 + localT * 9.5;
              ring.scale.set(s, s, 1);
              const mat = ring.material as THREE.MeshBasicMaterial;
              mat.opacity = Math.max(0, (1.0 - localT / 2.2) * 0.85 * settle);
            }
          });
        }

        const impactFlare = Math.exp(-beamElapsed * 1.8) * 34;
        this.altarLight.intensity = 22 + impactFlare;
      }
    }

    // 5. 3D Particles: Embers & Blood Ash
    if (this.embersPoints && this.emberSpeeds) {
      const posAttr = this.embersPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const boostMul = beamActive ? 2.6 : 1.0;
      for (let i = 0; i < this.emberSpeeds.length; i++) {
        const idx = i * 3;
        arr[idx] += Math.sin(t * 1.6 + i) * 0.42 * dt;
        arr[idx + 1] += this.emberSpeeds[i] * boostMul * dt;
        if (arr[idx + 1] > 27) {
          arr[idx + 1] = 0.2;
          arr[idx] = (Math.random() - 0.5) * 32;
        }
      }
      posAttr.needsUpdate = true;
    }

    if (this.ashPoints && this.ashSpeeds) {
      const posAttr = this.ashPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < this.ashSpeeds.length; i++) {
        const idx = i * 3;
        arr[idx] -= 1.35 * dt;
        arr[idx + 1] -= this.ashSpeeds[i] * dt;
        if (arr[idx + 1] < 0) {
          arr[idx + 1] = 27;
          arr[idx] = (Math.random() - 0.5) * 40 + 6;
        }
      }
      posAttr.needsUpdate = true;
    }

    // 6. Four-Cut Camera Choreography
    if (t < 5.0) {
      // Cut 1 (0~5s): Gaze upward across the dark spires toward the Blood Eclipse
      const p = smoothstep(0.0, 5.0, t);
      cam.fov = lerp(46, 40, p);
      cam.updateProjectionMatrix();
      cam.position.set(Math.sin(t * 0.25) * 0.9, lerp(7.2, 9.8, p), lerp(44, 34, p));
      cam.lookAt(0, lerp(25.5, 27.5, p), -110);
      cam.rotation.z = Math.sin(t * 0.3) * 0.012;
    } else if (t < 11.0) {
      // Cut 2 (5~11s): Low-angle gothic cathedral colonnade tracking zoom toward Iron Gates
      const p = clamp01((t - 5.0) / 6.0);
      const ease = smoothstep(0, 1, p);
      cam.fov = lerp(52, 46, ease);
      cam.updateProjectionMatrix();
      const swayX = Math.sin(p * Math.PI * 2.0) * 1.15 * (1 - p * 0.65);
      const bobY = Math.sin(t * 2.4) * 0.12;
      cam.position.set(swayX, lerp(2.5, 3.6, ease) + bobY, lerp(31, -11.5, ease));
      cam.lookAt(swayX * 0.2, lerp(4.8, 5.6, ease), -32);
      cam.rotation.z = -swayX * 0.025;
    } else if (t < 15.0) {
      // Cut 3 (11~15s): Seal shatter & skyward crimson beam eruption with camera shake
      const p = clamp01((t - 11.0) / 4.0);
      const ease = smoothstep(0, 1, p);
      cam.fov = lerp(48, 56, ease);
      cam.updateProjectionMatrix();

      const shakeDecay = t >= 11.2 ? Math.exp(-(t - 11.2) * 1.45) : 0;
      const shakeAmt = shakeDecay * 0.62;
      const sx = (Math.sin(t * 57.0) + Math.cos(t * 83.0) * 0.5) * shakeAmt;
      const sy = (Math.cos(t * 63.0) + Math.sin(t * 91.0) * 0.5) * shakeAmt;

      cam.position.set(sx, lerp(3.4, 5.8, ease) + sy, lerp(-11.0, -16.5, ease));
      cam.lookAt(sx * 0.4, lerp(6.0, 20.5, ease) + sy * 0.4, lerp(-32.5, -52, ease));
      cam.rotation.z = sx * 0.04;
    } else {
      // Cut 4 (15~19s): Grand symmetrical pull-back framing the Eclipse, Beam & Title Emblem
      const p = smoothstep(15.0, 19.0, t);
      cam.fov = lerp(46, 42, p);
      cam.updateProjectionMatrix();
      cam.position.set(0, lerp(10.5, 13.0, p), lerp(14, 24, p));
      cam.lookAt(0, lerp(18.5, 22.0, p), -80);
      cam.rotation.z = 0;
    }
  }

  private updateHud(t: number): void {
    // Progress hairline
    if (this.progressBarEl) {
      this.progressBarEl.style.width = `${clamp01(t / TOTAL_DURATION) * 100}%`;
    }

    // Subtle cut transition pulse at 5.0s and 15.0s + opening fade-in
    if (this.cutFadeEl) {
      let fadeAlpha = 0;
      if (t < 0.7) {
        fadeAlpha = 1.0 - smoothstep(0.0, 0.7, t);
      } else if (t > 4.75 && t < 5.3) {
        fadeAlpha = Math.sin(clamp01((t - 4.75) / 0.55) * Math.PI) * 0.85;
      } else if (t > 14.75 && t < 15.3) {
        fadeAlpha = Math.sin(clamp01((t - 14.75) / 0.55) * Math.PI) * 0.72;
      }
      this.cutFadeEl.style.opacity = fadeAlpha.toFixed(3);
    }

    // Crimson flash pulse when the seal shatters at 11.2s
    if (this.flashEl) {
      let flashAlpha = 0;
      if (t >= 11.2 && t < 12.6) {
        const dtFlash = t - 11.2;
        flashAlpha = Math.exp(-dtFlash * 3.8) * 0.88;
      }
      this.flashEl.style.opacity = flashAlpha.toFixed(3);
    }

    // Subtitles
    if (this.subtitleBoxEl && this.subtitleKoEl && this.subtitleEnEl) {
      let activeIdx = -1;
      for (let i = 0; i < SUBTITLES.length; i++) {
        if (t >= SUBTITLES[i].start && t <= SUBTITLES[i].end) {
          activeIdx = i;
          break;
        }
      }
      if (activeIdx !== this.lastSubtitleIdx) {
        this.lastSubtitleIdx = activeIdx;
        if (activeIdx >= 0) {
          this.subtitleKoEl.textContent = SUBTITLES[activeIdx].ko;
          this.subtitleEnEl.textContent = SUBTITLES[activeIdx].en;
          this.subtitleBoxEl.classList.add('is-visible');
        } else {
          this.subtitleBoxEl.classList.remove('is-visible');
        }
      }
    }

    // Scene 4 Title Emblem Reveal (15.1s -> 19.0s)
    if (this.titleOverlayEl) {
      if (t >= 15.15) {
        this.titleOverlayEl.classList.add('is-visible');
      } else {
        this.titleOverlayEl.classList.remove('is-visible');
      }
    }
  }

  // ==================== EXIT & CLEANUP ====================

  private requestExit(skipped: boolean, fadeMs = SKIP_FADE_MS): void {
    if (this.exiting || this.disposed) return;
    this.exiting = true;

    this.audio.fadeOutAndDispose(fadeMs / 1000);

    if (this.rootEl) {
      this.rootEl.style.transition = `opacity ${fadeMs}ms ease-out`;
      this.rootEl.style.opacity = '0';
    }

    this.exitTimer = window.setTimeout(() => {
      this.finishImmediately(skipped);
    }, fadeMs + 20);
  }

  private finishImmediately(skipped: boolean): void {
    if (this.disposed) return;
    this.dispose();
    this.onComplete(skipped);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.exitTimer !== null) {
      window.clearTimeout(this.exitTimer);
      this.exitTimer = null;
    }

    this.audio.fadeOutAndDispose(0.08);

    window.removeEventListener('keydown', this.boundKeyDown, true);
    window.removeEventListener('resize', this.boundResize);
    if (this.stageEl) {
      this.stageEl.removeEventListener('click', this.boundStageClick);
    }

    // Thoroughly dispose every Three.js geometry, material, texture, and renderer
    if (this.scene) {
      this.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh | THREE.Points | THREE.Sprite;
        if ('geometry' in mesh && mesh.geometry) {
          mesh.geometry.dispose();
        }
        if ('material' in mesh && mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            for (const val of Object.values(mat)) {
              if (val && typeof val === 'object' && 'isTexture' in val) {
                (val as THREE.Texture).dispose();
              }
            }
            mat.dispose();
          }
        }
      });
      this.scene.clear();
      this.scene = null;
    }

    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    this.disposableTextures = [];

    if (this.renderer) {
      this.renderer.renderLists.dispose();
      this.renderer.dispose();
      // Release WebGL context cleanly without triggering browser warnings
      const canvas = this.renderer.domElement;
      canvas.width = 1;
      canvas.height = 1;
      canvas.remove();
      this.renderer = null;
    }

    this.camera = null;
    this.fog = null;
    this.torches = [];
    this.shatterShards = [];
    this.shockwaveRings = [];
    this.wraithEyes = [];

    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }

    const footer = document.getElementById('arcade-footer');
    if (footer) footer.style.opacity = '1';
  }
}
