import type Phaser from 'phaser';
import type { Ink } from '../boss/Ink';
import { createBeamShader } from '../boss/BossBeams';
import { SERPENT_BREATH, SERPENT_LEAP, serpentBreathReach, serpentLeapHeight } from '../../systems/EnemyTactics';

const { forward, height, length, throat, tip, frames } = SERPENT_BREATH;
const width = length * 1.25;
const span = (tip + 32) * 2;

// Sample earlier points on the leap so the shed embers follow its arc in
// both renderers. No particle history needs to survive an interruption.
export function syncSerpentLeap(
  trail: Phaser.GameObjects.Graphics, actor: { x: number; groundY: number; z: number; facing: number },
  { frame, dx, dy }: { frame: number; dx: number; dy: number }
) {
  const t = frame / SERPENT_LEAP.frames;
  trail.clear().setVisible(true).setDepth(actor.groundY + 9)
    .setPosition(actor.x - actor.facing * 42, actor.groundY - actor.z - 15);
  for (let i = 0; i < 22; i++) {
    const p = (i * 0.618 + t * 3) % 1;
    const age = p * 0.33;
    if (age > t) continue;
    const x = -age * dx + 7 * Math.sin(i * 2.5);
    const y = serpentLeapHeight(t) - serpentLeapHeight(t - age) - age * dy
      + (4 + p * 13) * Math.sin(i * 1.87) - 12 * p * p;
    const alpha = (1 - p) * Math.min(1, (1 - t) * 7);
    trail.fillStyle(0xff4a08, alpha * 0.25).fillCircle(x, y, 4);
    trail.fillStyle(i % 3 ? 0xff9316 : 0xffeb82, alpha).fillCircle(x, y, i % 3 ? 1.3 : 2.1);
  }
}

// Sparks pull straight into the open jaws, then the flow reverses at ignition.
export function paintSerpentCharge(d: Ink, u: number) {
  const heat = 0.22 + 0.78 * u;
  d.glow(0, 0, 16 + 19 * u, '#ff4006', heat);
  for (let i = 0; i < 16; ++i) {
    const travel = 1 - (i * 0.618 + u * 1.35) % 1;
    const dy = 30 * Math.sin(4.1 * i);
    const dx = 28 + 13 * Math.cos(2.7 * i);
    d.at(dx * travel, dy * travel, Math.atan2(dy, dx), () => {
      d.c.globalAlpha = Math.sin(travel * Math.PI) * heat;
      d.glow(0, 0, 4, '#ff770c');
      d.path('M-1 0Q-1 -2 10 0Q-1 2 -1 0', d.grad(0, 0, 10, 0, ['#fffdb0', '#ff520000']), null);
    });
  }
  d.at(1, 0, 0, () => {
    d.glow(0, 0, 1, '#ff8d17', heat);
    d.oval(0, 0, 0.44, 0.32, '#fff7c4', null);
  }, 6 + 15 * u ** 3, 5 + 7 * u);
}

// Work in the expanding cone's coordinates so filaments separate as they
// stream away from the fangs. uBeam.y is the same moving front used for hits.
const flame = `
void main() {
    float t = uBeam.x;
    float reach = uBeam.y;
    float x = (outTexCoord.x - 0.1) * 1.25;
    float y = (outTexCoord.y - 0.5) * ${span.toFixed(1)};
    float u = clamp(x, 0.0, 1.0);
    float width = mix(${throat.toFixed(1)}, ${tip.toFixed(1)}, u);
    float lane = (y + 5.0*u*u) / width;
    vec2 flow = vec2(x*5.2 - t*9.0, lane*3.0);
    vec3 curl = noiseAt(flow*0.65 + vec2(0.0, t*1.15));
    vec3 wave = noiseAt(flow*1.42 + curl.gb*1.85);
    vec3 fold = noiseAt(flow*vec2(2.9,3.7) + curl.rg*2.8 + wave.bg*1.4);
    vec3 fleck = noiseAt(flow*vec2(6.6,8.4) + fold.rb*1.36 + wave.gb*1.7);
    float turbulence = dot(vec4(curl.r,wave.g,fold.b,fleck.r),vec4(.44,.32,.16,.08));

    float ray = lane + (curl.b*.36 + wave.r*.17 + fold.g*.10) * (.42 + u*.58);
    float r = abs(ray);
    float radius = length(vec2(x, y / ${length.toFixed(1)}));
    float tongues = sin(14.*ray + wave.r*2. + fold.g + 2.*u - 5.*t);
    float head = radius + u*(.046 - .38*turbulence - .055*tongues + .083*fold.r);
    float front = 1. - smoothstep(reach-.085,reach+.028,head);
    front *= 1. - smoothstep(reach,reach+.08,x);
    float jet = front * smoothstep(-.03,.035,x);
    float pressure = 1.0 + .07*sin(16.0*t - 12.0*x);
    float fuel = pressure - r*.84 + turbulence*1.52 + .13*tongues - .095*u;
    float density = smoothstep(-.02,.31,fuel) * jet;
    float heat = fuel + .43*wave.b + .32*fold.r + .24*fleck.g - .37*u;

    // Charred red edges, translucent amber folds and a narrow white core.
    vec3 red = vec3(.51,.021,.006);
    vec3 orange = vec3(1.,.255,.012);
    vec3 gold = vec3(1.,.79,.13);
    vec3 white = vec3(1.,.98,.85);
    vec3 color = mix(red, orange, smoothstep(-.02,.42,heat));
    color = mix(color, gold, smoothstep(.38,.87,heat));
    color = mix(color, white, smoothstep(.8,1.13,heat));
    float rim = exp(-abs(fuel - .29 + .12*fold.g)*15.);
    float veins = exp(-abs(heat - .54 + .21*wave.r)*22.);
    vec3 light = density * (color + gold * (.69*rim + .38*veins));
    float thread = exp(-abs(ray + .17*wave.r - .23*sin(13.*x-20.*t+curl.r))*32.);
    light += thread * gold * jet * .77;
    light += white * jet * exp(-r*r*18.) * (1.-smoothstep(.10,.69,u));
    light += orange * jet * exp(-r*r*1.1) * .21;

    // Faster sparks spill from the jet. Clamp the soft glow inside the quad.
    vec2 cell = vec2(x*9.-t*19.,lane*5.);
    vec3 seed = noiseAt(floor(cell));
    vec2 dp = (fract(cell)-.5-seed.rg*.52) * vec2(6.,8.);
    float spark = exp(-dot(dp,dp)) * smoothstep(.1,.46,seed.b);
    float haze = smoothstep(.0,.14,x) * (1.-smoothstep(reach-.06,reach+.095,x));
    float shed = smoothstep(.18,.64,x) * (1.-smoothstep(reach+.04,reach+.12,x));
    light += shed * (orange*.9 + gold*1.35) * spark * smoothstep(.5,.94,r) * (1.-smoothstep(1.15,1.58,r));
    light += haze * red * .39 * exp(-r*r*.55);

    vec2 jaw = vec2(x * ${length.toFixed(1)}, y);
    float d = dot(jaw,jaw);
    light += (white*1.3*exp(-d/66.) + orange*.86*exp(-d/400.)) * (1.0 + .22*sin(t*36.));
    float edge = smoothstep(-.12,-.05,x) * (1.-smoothstep(.85,1.,abs(outTexCoord.y*2.-1.)));
    float alpha = max(density*.94, .56*max(light.r,max(light.g,light.b)));
    gl_FragColor = vec4(light, min(.97,alpha)) * edge * uBeam.z * outTint.a;
}`;

export function createSerpentBreath(scene: Phaser.Scene) {
  return createBeamShader(scene, 'serpent-breath', flame).setOrigin(0.1, 0.5);
}

export function syncSerpentBreath(
  jet: Phaser.GameObjects.Image, actor: { x: number; groundY: number; z: number; facing: number }, frame: number
) {
  const { x, groundY, z, facing } = actor;
  jet.setPosition(x + facing * forward, groundY - z - height)
    .setScale(facing * width / jet.width, span / jet.height)
    .setDepth(groundY + 11).setVisible(true)
    .setPipelineData('time', frame / frames)
    .setPipelineData('style', serpentBreathReach(frame) / length)
    .setPipelineData('fade', Math.min(1, (frames - frame) / 4));
}
