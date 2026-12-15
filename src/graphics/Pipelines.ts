import Phaser from 'phaser';

const ARCADE_POSTFX_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uMainSampler;
uniform float uTime;
uniform float uCrt;
uniform float uStageScroll;
uniform float uCrimson;
uniform vec2 uResolution;
uniform vec3 uLight0;
uniform vec3 uLight1;
uniform vec3 uLight2;
uniform vec3 uLight3;
uniform vec3 uLightColor;
uniform vec3 uVignetteColor;

varying vec2 outTexCoord;

vec3 evalTorch(vec2 uv, vec3 light, float idx, float aspect) {
  if (light.z <= 0.01) return vec3(0.0);
  vec2 d = uv - light.xy;
  d.x *= aspect;
  float d2 = dot(d, d);
  float flicker = 0.92 + 0.08 * sin(uTime * 11.0 + idx * 2.3) * cos(uTime * 6.7 + idx);
  float halo = 0.16 * exp(-d2 * 32.0) + 0.11 * exp(-d2 * 180.0);
  // Narrow, broken reflections below each flame on the stone.
  float floorBand = smoothstep(0.07, 0.22, uv.y) * (1.0 - smoothstep(0.33, 0.41, uv.y));
  float reflection = exp(-d.x*d.x*70.0) * floorBand * (0.065 + 0.016*sin(uv.y*645.0));
  return uLightColor * (halo + reflection) * light.z * flicker;
}

vec2 curveUV(vec2 uv) {
  vec2 centered = uv * 2.0 - 1.0;
  vec2 offset = centered.yx / 6.2;
  centered = centered + centered * offset * offset;
  return centered * 0.5 + 0.5;
}

void main() {
  vec2 uv = outTexCoord;
  if (uCrt > 0.5) {
    uv = curveUV(uv);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.02, 0.01, 0.02, 1.0);
      return;
    }
  }

  vec4 base = texture2D(uMainSampler, uv);
  vec3 color = base.rgb;

  // Subtle bloom / bright-pass glow from neighbor taps
  vec2 px = 1.15 / uResolution;
  vec3 bloom = vec3(0.0);
  vec3 s1 = texture2D(uMainSampler, uv + vec2(px.x, 0.0)).rgb;
  vec3 s2 = texture2D(uMainSampler, uv - vec2(px.x, 0.0)).rgb;
  vec3 s3 = texture2D(uMainSampler, uv + vec2(0.0, px.y)).rgb;
  vec3 s4 = texture2D(uMainSampler, uv - vec2(0.0, px.y)).rgb;
  bloom += max(s1 - 0.72, 0.0);
  bloom += max(s2 - 0.72, 0.0);
  bloom += max(s3 - 0.72, 0.0);
  bloom += max(s4 - 0.72, 0.0);


  // Dynamic torch / wisp / candelabra lighting
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec3 torchAdd = vec3(0.0);
  torchAdd += evalTorch(uv, uLight0, 0.0, aspect);
  torchAdd += evalTorch(uv, uLight1, 1.0, aspect);
  torchAdd += evalTorch(uv, uLight2, 2.0, aspect);
  torchAdd += evalTorch(uv, uLight3, 3.0, aspect);
  // Keep the top status strip and bottom key legend clear of light spill.
  float world = smoothstep(0.045, 0.102, uv.y) * (1.0 - smoothstep(0.78, 0.81, uv.y));
  if (uStageScroll >= 0.0) {
    // Narrow bands of light split by window tracery. A slower parallax rate
    // than the floor keeps their origin anchored to the far architecture.
    float ray = (uv.x + uStageScroll + 0.31 * uv.y + 0.009*sin(uTime*0.38)) * 2.54;
    float dx = fract(ray) - 0.5;
    float fan = exp(-dx*dx*36.0) * (0.48 + 0.29*cos(dx*64.0) + 0.17*cos(dx*125.0));
    float depth = smoothstep(0.03, 0.48, uv.y) * (1.0 - smoothstep(0.65, 0.84, uv.y));
    float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
    vec3 shade = mix(vec3(0.74, 0.88, 1.14), vec3(1.08, 1.02, 0.97), smoothstep(0.02, 0.58, lum));
    color *= mix(vec3(1.0), shade, world);
    color += world * depth * fan * mix(vec3(0.34, 0.59, 1.0), uLightColor, 0.15) * 0.19;
  }
  color += (bloom * 0.105 + torchAdd) * world * (1.0 - 0.6*base.rgb);

  // Stage vignette + boss phase atmospheric edge pulse
  vec2 v = uv - 0.5;
  float r2 = dot(v, v);
  float vig = smoothstep(0.09, 0.52, r2);
  color *= 1.0 - vig * (0.06 + 0.29*world);

  if (uCrimson > 0.01) {
    float pulse = 0.5 + 0.5 * sin(uTime * 5.2);
    float edge = smoothstep(0.12, 0.56, r2);
    color += uVignetteColor * edge * uCrimson * (0.65 + 0.35 * pulse);
  }

  // Toggleable Arcade CRT Scanline + Phosphor Grille
  if (uCrt > 0.5) {
    float scan = sin(uv.y * uResolution.y * 3.14159265) * 0.5 + 0.5;
    color *= mix(0.84, 1.05, scan);
    // Subtle RGB chroma shift at screen edges
    float chroma = 0.0014 * (0.4 + r2);
    float rCh = texture2D(uMainSampler, uv + vec2(chroma, 0.0)).r;
    float bCh = texture2D(uMainSampler, uv - vec2(chroma, 0.0)).b;
    color.r = mix(color.r, rCh, 0.28);
    color.b = mix(color.b, bCh, 0.28);
  }

  gl_FragColor = vec4(color, base.a);
}
`;

export const ARCADE_PIPELINE_KEY = 'ArcadePostFX';

export class ArcadePostFXPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  public stageScroll = -1;
  public crtEnabled = false;
  public crimsonIntensity = 0;
  public torchLights: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  public lightColor: [number, number, number] = [1.0, 0.56, 0.22];
  public vignetteColor: [number, number, number] = [0.42, 0.04, 0.09];

  constructor(game: Phaser.Game) {
    super({
      game,
      name: ARCADE_PIPELINE_KEY,
      fragShader: ARCADE_POSTFX_FRAG,
    });
  }

  public setThemeColors(lightRgb: [number, number, number], vignetteRgb: [number, number, number]): void {
    this.lightColor = lightRgb;
    this.vignetteColor = vignetteRgb;
  }

  public setTorches(lights: Array<{ nx: number; ny: number; intensity: number }>): void {
    for (let i = 0; i < 4; i++) {
      const l = lights[i];
      if (l) {
        this.torchLights[i * 3] = l.nx;
        this.torchLights[i * 3 + 1] = l.ny;
        this.torchLights[i * 3 + 2] = l.intensity;
      } else {
        this.torchLights[i * 3] = 0;
        this.torchLights[i * 3 + 1] = 0;
        this.torchLights[i * 3 + 2] = 0;
      }
    }
  }

  override onPreRender(): void {
    this.set1f('uTime', this.game.loop.time * 0.001);
    this.set1f('uStageScroll', this.stageScroll);
    this.set1f('uCrt', this.crtEnabled ? 1.0 : 0.0);
    this.set1f('uCrimson', this.crimsonIntensity);
    this.set2f('uResolution', this.renderer.width, this.renderer.height);
    this.set3f('uLight0', this.torchLights[0], this.torchLights[1], this.torchLights[2]);
    this.set3f('uLight1', this.torchLights[3], this.torchLights[4], this.torchLights[5]);
    this.set3f('uLight2', this.torchLights[6], this.torchLights[7], this.torchLights[8]);
    this.set3f('uLight3', this.torchLights[9], this.torchLights[10], this.torchLights[11]);
    this.set3f('uLightColor', this.lightColor[0], this.lightColor[1], this.lightColor[2]);
    this.set3f('uVignetteColor', this.vignetteColor[0], this.vignetteColor[1], this.vignetteColor[2]);
  }
}

export function getArcadePostFX(camera: Phaser.Cameras.Scene2D.Camera): ArcadePostFXPipeline | null {
  const pipeline = camera.getPostPipeline(ARCADE_PIPELINE_KEY);
  if (Array.isArray(pipeline)) {
    return (pipeline[0] as ArcadePostFXPipeline) ?? null;
  }
  return (pipeline as ArcadePostFXPipeline) ?? null;
}
