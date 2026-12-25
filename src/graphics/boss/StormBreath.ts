import Phaser from 'phaser';

// One reusable noise tile, sampled in jaw-local coordinates. The light field
// follows the simulated ray; it never needs a full-screen pass or a readback.
const key = 'vesper-plasma';
const fragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec3 uCast; // elapsed seconds, awakened, wing gust
varying vec2 outTexCoord;
varying vec4 outTint;

vec3 noiseAt(vec2 p) {
    return texture2D(uMainSampler, (fract(p / 255.0) * 255.0 + 0.5) / 256.0).rgb - 0.5;
}

void main() {
    // x = 0 at the teeth, 1 at the tip. y is distance from the aim in pixels.
    float x = outTexCoord.x * 1.2 - 0.1;
    float y = (outTexCoord.y - 0.5) * 176.0;
    float t = uCast.x;
    float u = clamp(x, 0.0, 1.0);
    float widen = smoothstep(0.0, 0.42, u);
    float burst = exp(-t*7.5);
    float pressure = 1.0 + 0.21*burst - 0.18*uCast.z + 0.13*sin(t*16.0 - x*19.0);
    vec3 blue = mix(vec3(0.044,0.21,1.0), vec3(0.30,0.085,1.0), uCast.y);
    vec3 ice = mix(vec3(0.16,0.83,1.0), vec3(0.34,0.65,1.0), uCast.y);

    // Hot gas shears as it leaves the mouth. Warp the smaller eddies with
    // the larger ones so streamers stretch, curl and split as they travel.
    vec2 flow = vec2(x*10.0 - t*14.0, y*0.066);
    vec3 drift = noiseAt(flow*0.61 + vec2(0.0,t*1.6));
    vec3 wave = noiseAt(flow*1.51 + drift.rg*1.8);
    vec3 mist = noiseAt(flow*vec2(3.1,4.1) + wave.gb*1.7 + drift.bg*3.4);
    vec3 fine = noiseAt(flow*vec2(7.0,9.7) + mist.br*1.1);
    float cloud = 0.49*drift.g + 0.30*wave.r + 0.15*mist.b + 0.06*fine.g;
    float width = (13.0 + 17.0*widen + 9.0*u) * pressure;
    float r = abs(y + (drift.r*0.56 + wave.g*0.24)*width) / width;
    float end = 1.0 - smoothstep(0.82,1.055,x + cloud*0.37);
    float plume = smoothstep(-0.012,0.045,x) * end;
    float fog = max(0.0, 1.0 - r*0.57 + cloud*1.95);
    vec3 light = blue * (0.44*fog*fog + 0.15*exp(-0.57*r*r));
    light += ice * (0.51*smoothstep(0.3,1.16,fog) + 0.12*max(0.0,1.0-r));
    light += ice * smoothstep(0.53,1.18,fog) * smoothstep(0.06,0.28,mist.r + fine.b*0.4) * 0.81;
    // Thin, curled rims on the pockets of gas leaving the jet.
    float rim = abs(fog - 0.63 + 0.26*mist.r);
    light += ice * (0.46 + wave.b) * exp(-rim*17.0);
    light *= plume;

    // Three interlaced electric channels. Large bends travel down the jet;
    // fine branches reform much faster without teleporting the whole strand.
    vec2 v = vec2(x*12.0-t*8.0, t*4.0);
    vec3 arc = noiseAt(v) + 0.51*noiseAt(v*2.71) + 0.25*noiseAt(v*6.9)
             + 0.14*noiseAt(v*14.1) + 0.065*noiseAt(v*32.3);
    vec3 offset = arc * vec3(0.84,2.08,2.7) * (0.26+smoothstep(0.0,0.24,u)*0.74);
    vec3 gap = abs(vec3(y) - width*offset + (mist.g + fine.r)*2.4);
    vec3 nodes = noiseAt(v*0.8 + 80.0);
    vec3 energy = vec3(1.18,0.55,0.46) + nodes*vec3(0.66,1.29,1.24);
    energy = max(energy,vec3(0.0));
    vec3 scale = vec3(1.7,1.12,0.94) * (1.0 + 0.54*drift.g);
    vec3 bolts = energy / (1.0 + gap*gap / (scale*scale));
    float run = smoothstep(-0.006,0.014,x) * (1.0-smoothstep(0.93,1.02,x + cloud*0.16));
    light += run * (vec3(0.93,1.0,1.0)*dot(bolts,vec3(1.0)) + ice*dot(energy,exp(-gap*0.19))*0.37);

    // Fine flecks are shed from the edges into the wake.
    vec2 cell = vec2(18.0*x - 27.0*t, y*0.15);
    vec3 rnd = noiseAt(floor(cell));
    vec2 dp = (fract(cell)-0.5-rnd.rg*0.67) * vec2(8.5,10.0);
    float flecks = smoothstep(0.24,0.48,rnd.b)*exp(-dot(dp,dp));
    light += vec3(0.64,0.95,1.0)*flecks*plume*smoothstep(0.95,1.5,r)*(1.0-smoothstep(40.0,71.0,abs(y)));

    // Crackling contact corona and shock spray at the far termination tip.
    vec2 tip = vec2((x - 0.965)*520.0, y + drift.g*10.0);
    float dTip = length(tip);
    float tipFlicker = 0.8 + 0.25*sin(t*29.0 + wave.r*5.0);
    light += (blue*0.65 + ice*0.72)*tipFlicker*exp(-dTip*dTip/1250.0);
    light += vec3(0.92,1.0,1.0)*0.82*tipFlicker*exp(-dTip*dTip/210.0);
    light += ice*0.58*tipFlicker*exp(-abs(y)*0.22 - abs(tip.x)*0.028);

    // Reflected light on the jaw and a compression flash on release.
    vec2 jaw = vec2(x*650.0,y);
    float d = length(jaw);
    light += (blue*0.53 + ice*0.28)*exp(-d*d/975.0);
    light += (vec3(0.94,1.0,1.0) + burst*0.7) * exp(-d*d/121.0);
    light += ice * (0.45+burst)*exp(-abs(y)*0.39-abs(jaw.x)*0.017);
    light *= (1.0 - smoothstep(68.0,86.0,abs(y))) * smoothstep(-0.10,-0.045,x);
    light *= 1.0 - smoothstep(1.045,1.095,x);
    float a = max(light.r,max(light.g,light.b));
    gl_FragColor = vec4(light, min(a*0.74,0.92))*outTint.a;
}`;

export function createStormBreath(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const { pipelines } = scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (!pipelines.has(key)) {
    class Plasma extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
      override onBind(obj?: Phaser.GameObjects.Image) {
        if (!obj) return;
        const { time, phase, gale } = obj.pipelineData as { time: number; phase: number; gale: number };
        this.set3f('uCast', time, phase, gale);
      }
    }
    pipelines.add(key, new Plasma({ game: scene.game, fragShader: fragment }));
  }
  if (!scene.textures.exists(key)) {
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
  }
  return scene.add.image(0, 0, key).setPipeline(key).setDepth(4930);
}
