import Phaser from 'phaser';
import { soundEngine } from '../audio/SoundEngine';
import { UI_FONT } from '../systems/BattleHud';
import type { RouteCue } from '../systems/RouteEncounter';
import { sporeArea } from '../systems/SporeClouds';
import { gold, Ink, obsidian } from './boss/Ink';
import { createSkyStrike } from './fx/Discharge';
import { spellImage } from './fx/SpellArt';

const add = Phaser.BlendModes.ADD;
const tau = Math.PI * 2;
type Layer = {
  objects: Phaser.GameObjects.GameObject[];
  draw(cue: RouteCue, seconds: number): void;
};

// Cache the painted parts at double resolution. Only their pose and light change.
function artwork(scene: Phaser.Scene, key: string, w: number, h: number, draw: (pen: Ink) => void) {
  if (!scene.textures.exists(key)) {
    const art = scene.textures.createCanvas(key, w * 2, h * 2)!;
    const c = art.getContext();
    c.setTransform(2, 0, 0, 2, w, h);
    c.lineJoin = c.lineCap = 'round';
    draw(new Ink(c));
    art.setFilter(Phaser.Textures.FilterMode.LINEAR);
    art.refresh();
  }
  return scene.add.image(0, 0, key).setDisplaySize(w, h);
}

function label(scene: Phaser.Scene, text: string, color: string, size: number) {
  return scene.add.text(0, 0, text, {
    fontFamily: UI_FONT, fontSize: size + 'px', fontStyle: 'bold', resolution: 2,
    color, stroke: '#140b21', strokeThickness: 4,
  }).setOrigin(0.5).setDepth(3042);
}

function captain(scene: Phaser.Scene): Layer {
  const crest = artwork(scene, 'route_captain', 106, 48, (pen) => {
    const gilt = pen.metal(-21, 22, gold);
    pen.pair(() => {
      pen.path('M25 0L51 -4L44 5L48 12L27 14Z', '#852234', '#f8b950', 1.4);
      pen.path('M0 0L0 -22L7 -9L17 -17L13 0Z', gilt);
      pen.stroke('M2 -12L7 -5L13 -10', '#fff2af');
    });
    pen.path('M-31 -3H31L36 6L31 16H-31L-36 6Z', pen.metal(-3, 22, ['#9d3434', '#421527', '#190e20']), '#ffd372', 1.5);
    pen.jewel(0, -7, 5, '#ff334e');
  }).setDepth(3040);
  const name = label(scene, '호위대장', '#fff4bc', 13);
  const glint = spellImage(scene, 'star', 0, 0, 23, 23).setBlendMode(add).setDepth(3041);
  let lastStance: RouteCue['stance'];
  return {
    objects: [crest, name, glint],
    draw({ x, y, stance }, t) {
      if (stance !== lastStance) {
        const guard = stance === 'guard';
        name.setText(guard ? '방어 중' : stance ? '반격!' : '호위대장')
          .setColor(guard ? '#9eeaff' : stance ? '#ffdb74' : '#fff4bc');
        crest.setTint(guard ? 0x72deff : stance ? 0xff7355 : 0xffffff);
        lastStance = stance;
      }
      // Leave space for the incoming-strike warning directly above the HP bar.
      crest.setPosition(x, y - 28);
      name.setPosition(x, y - 21);
      glint.setPosition(x - 1, y - 35).setAlpha(stance === 'counter' ? 1 : 0.2 + 0.7 * Math.sin(3 * t) ** 8);
    },
  };
}

function paintEye(pen: Ink) {
  const gilt = pen.metal(-21, 44, gold);
  pen.pair(() => {
    pen.path('M0 -22C22 -19 43 -8 62 -25L52 -9L70 -13L42 5L30 20L25 11L0 27Z', pen.metal(-24, 47, obsidian));
    pen.stroke('M5 -18Q35 -5 57 -20L48 -6L61 -10M12 19L32 10L38 4', gilt, 2);
    pen.path('M9 -21L23 -29L20 -17Z', gilt, '#200b18', 1);
  });
  pen.path('M-48 -4Q-29 -2 -13 -15Q0 -24 13 -15Q29 -2 48 -4Q0 40 -48 -4Z',
    pen.grad(0, -18, 0, 38, ['#5b0f3f', '#ec285f', '#ffc27c', '#8e163f', '#300d2e']), gilt, 2);
  pen.oval(0, 0, 17, 18, pen.metal(-18, 36, ['#fff9bd', '#ff863a', '#bd0e40']), '#500e30', 2);
  for (let i = 0; i < 24; i++) {
    pen.at(0, 0, tau * i / 24, () => pen.stroke('M0 10L1 16', '#fff2a5', 1));
  }
  pen.glow(0, 0, 25, '#ff671f');
  pen.path('M0 -17Q12 1 0 17Q-12 1 0 -17Z', '#13051c', '#ffef87', 1.3);
  pen.oval(-6, -7, 3.3, 2.5, '#fffbd7', null);
  pen.oval(-10, -4, 1.3, 1.1, '#ffffff', null);
}

function gaze(scene: Phaser.Scene): Layer {
  // The scenery has a blue eye on a separate parallax layer. Eclipse its
  // pupil as the live eye opens so there's only one direction to read.
  const shadow = artwork(scene, 'route_shadow', 220, 132, ({ c }) => {
    c.scale(1, 0.6);
    const shade = c.createRadialGradient(0, 0, 40, 0, 0, 110);
    shade.addColorStop(0, '#14081f');
    shade.addColorStop(0.3, '#260f29eb');
    shade.addColorStop(1, '#17091f00');
    c.fillStyle = shade;
    c.fillRect(-110, -110, 220, 220);
  }).setDepth(3036);
  const glow = spellImage(scene, 'light', 0, 0, 332, 146).setTint(0xff1753).setDepth(3037).setBlendMode(add);
  const eye = artwork(scene, 'route_gaze', 146, 64, paintEye).setDepth(3038);
  const flash = spellImage(scene, 'star', 0, 0, 1, 1).setTint(0xffbc89).setDepth(3039).setBlendMode(add);
  const arrows = scene.add.graphics().setDepth(3039);
  const warn = label(scene, '마안에 등을 돌리세요!', '#ffe5a6', 17);
  return {
    objects: [shadow, glow, eye, flash, arrows, warn],
    draw({ x, y, progress: p, active }, t) {
      const open = active ? 1 : p;
      const fade = active ? 1 - p ** 2 : 1;
      shadow.setPosition(x, y - 4).setAlpha(fade);
      glow.setPosition(x, y).setAlpha(fade * (0.35 + 0.65 * open));
      eye.setPosition(x, y).setDisplaySize(146, 14 + 50 * Math.sqrt(open)).setAlpha(fade);
      flash.setPosition(x, y).setDisplaySize(active ? 460 : 80, active ? 128 : 23)
        .setAlpha(active ? (1 - p) ** 2 : 0.3 * p ** 3);
      warn.setPosition(x, y + 41).setVisible(!active);
      arrows.clear().setPosition(x, y);
      if (active) return;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const dx = side * (75 + 13 * i + 4 * Math.sin(8 * t));
          const pulse = 0.6 + 0.4 * Math.sin(12 * t - i * 1.9);
          arrows.lineStyle(7, 0x280e24, 0.95).beginPath().moveTo(dx, -10).lineTo(dx + 9 * side, 0).lineTo(dx, 10).strokePath();
          arrows.lineStyle(4, 0xffd083, pulse).strokePath();
        }
      }
    },
  };
}

function paintSpores(pen: Ink) {
  pen.oval(0, 0, 68, 31, pen.metal(-31, 62, ['#5d2d63', '#20182e', '#39243f']), '#a9ed48');
  pen.path('M-54 -10Q-17 -34 22 -21C-33 -18 14 -8 44 -14Q77 -9 46 12Q57 -7 35 -5C-35 7 -7 20 26 14Q36 13 16 26C-18 27 -30 21 -20 5Q-17 -6 -51 4Q-61 6 -60 14C-74 -6 -33 -13 -24 -16Q-31 -18 -54 -10Z',
    pen.metal(-25, 47, ['#bddf44', '#2f7c29', '#5ba532', '#314621']), '#b8fc6f', 0.7);
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 19);
    const x = Math.cos(a) * 57 * r, y = Math.sin(a) * 24 * r;
    const size = 1.5 + 7 * Math.cos(7 * i) ** 4;
    pen.glow(x, y, size * 2, '#98f440', 0.65);
    pen.oval(x, y, size, size * 0.7, pen.grad(x, y - size, 0, size * 2, ['#d9f881', '#307120', '#161b23']), '#a1d93b', 0.8);
    pen.oval(x - size * 0.25, y - size * 0.24, size * 0.33, 0.8, '#e7ffae', null);
  }
}

function paintFume(pen: Ink): void {
  const c = pen.c;
  // Soft edges and a bright upper rim on each lobe. The cloud is made of
  // independently drifting puffs, so this texture only needs painting once.
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const x = Math.cos(a) * (i < 9 ? 20 : 7), y = Math.sin(a) * (i < 9 ? 12 : 5);
    const r = 15 + 8 * Math.cos(2.2 * i) ** 2;
    const shade = c.createRadialGradient(x - r * 0.15, y - r * 0.34, 0, x, y, r);
    shade.addColorStop(0, '#cbfb78a6');
    shade.addColorStop(0.46, '#78c1459c');
    shade.addColorStop(0.79, '#32743376');
    shade.addColorStop(1, '#19372500');
    pen.oval(x, y, r, r, shade, null);
  }
  pen.stroke('M-34 -1Q-27 -16 -16 -12C-10 -29 16 -27 19 -9Q15 -15 5 -10',
    '#d0ff9385', 1.5);
  pen.stroke('M10 -2C24 -7 25 10 15 10Q8 8 14 5', '#e0ff957a', 1.2);
}

// Both hazards contract onto the exact hit ellipse. Keep the pool visible
// through its last damage tick, while the lightning leaves only a short flash.
function hazard(scene: Phaser.Scene, storm: boolean): Layer {
  const color = storm ? 0x54caff : 0xaeef45;
  const seal = (storm ? spellImage(scene, 'storm', 0, 0, 142, 73)
    : artwork(scene, 'route_spores', 144, 72, paintSpores)).setDepth(308);
  const rim = spellImage(scene, 'wave', 0, 0, 1, 1).setTint(color).setBlendMode(add).setDepth(309);
  const floor = scene.add.graphics().setDepth(310);
  const motes = scene.add.graphics().setBlendMode(add);
  const smoke = storm ? [] : Array.from({ length: 11 }, () =>
    artwork(scene, 'mite_fume', 92, 76, paintFume));
  const objects: Phaser.GameObjects.GameObject[] = [seal, rim, floor, motes, ...smoke];
  let bolt: ReturnType<typeof createSkyStrike> | undefined;
  return {
    objects,
    draw({ x, y, id, progress: p, active, inGarden }, t) {
      const { rx, ry } = storm ? { rx: 62, ry: 32 } : sporeArea(inGarden);
      const closing = active ? 1 : 1 + 0.45 * (1 - p);
      const fade = !active ? 1 : storm ? 1 - p : Math.min(1, (1 - p) * 7);
      seal.setPosition(x, y).setAlpha((active ? fade : 0.3 + 0.35 * p) * (storm || inGarden ? 1 : 0.38));
      if (!storm) {
        seal.setDisplaySize(rx * 2.12, ry * 2.32);
        const pressure = active ? 1 : 0.22 + 0.78 * p;
        smoke.forEach((puff, i) => {
          const angle = i * 2.4 + id * 1.2;
          const f = (i * 0.618 + (active ? 0.5 + p * 1.55 : p * 0.5)) % 1;
          const r = pressure * (0.25 + f * 0.4);
          const w = rx * (0.75 + f * 0.55) * Math.sqrt(pressure);
          puff.setPosition(x + rx * r * Math.cos(angle + f), y + ry * r * Math.sin(angle) - 6 - f * pressure * 68)
            .setDepth(y + (i % 3 === 0 ? 1 : -1))
            .setRotation(Math.sin(angle + f * 3) * 0.42)
            .setDisplaySize(w, w * 0.72)
            .setAlpha(Math.sin(f * Math.PI) * fade * pressure * (active ? 0.76 : 0.5));
        });
      }
      rim.setPosition(x, y).setDisplaySize(2.22 * rx * closing, 2.22 * ry * closing).setAlpha(fade);
      floor.clear().setPosition(x, y).setAlpha(fade);
      floor.fillStyle(color, active ? 0.08 : 0.12 + p * 0.12).fillEllipse(0, 0, rx * 2, ry * 2);
      floor.lineStyle(2, color, 0.96).strokeEllipse(0, 0, rx * 2, ry * 2);
      motes.clear().setPosition(x, y).setDepth(y + 2).setAlpha(fade);
      if (active && storm) {
        if (!bolt) {
          bolt = createSkyStrike(scene, x, y, rx, 0xe2fbff, 0x38c8ff);
          objects.push(...bolt.layers);
        }
        bolt.render(p);
        return;
      }
      for (let i = 0; i < 15; i++) {
        const f = (i * 0.618 + t * (storm ? 2 : 0.9)) % 1;
        const a = i * 2.4, r = 0.3 + (i % 5) * 0.14;
        const dx = rx * r * Math.sin(a), dy = ry * r * Math.cos(a);
        if (storm) {
          const height = (1 - f) * (36 + 75 * p);
          motes.lineStyle(1.5, color, f).lineBetween(dx, dy - height - 14, dx, dy - height);
        } else {
          const bx = dx + 4 * Math.sin(i + f * 5), by = dy - f * (active ? 52 : 23);
          const size = (1 + i % 4) * Math.sin(f * Math.PI);
          motes.lineStyle(1.2, color, 1 - f).strokeCircle(bx, by, size);
          motes.fillStyle(color, 0.75 * (1 - f)).fillCircle(bx - size / 3, by - size / 3, size * 0.52);
        }
      }
    },
  };
}

function sanctuary(scene: Phaser.Scene): Layer {
  const light = spellImage(scene, 'light', 0, 0, 342, 160).setTint(0x398dff).setDepth(308).setBlendMode(add);
  const seal = spellImage(scene, 'seal', 0, 0, 206, 96).setDepth(309);
  const ring = scene.add.graphics().setDepth(310);
  const progress = label(scene, '', '#fff5bf', 14);
  const glint = spellImage(scene, 'star', 0, 0, 32, 32).setBlendMode(add).setDepth(311);
  return {
    objects: [light, seal, ring, glint, progress],
    draw({ x, y, active, progress: p }, t) {
      const fraction = active ? 1 : p;
      light.setPosition(x, y).setAlpha(0.75 + 0.24 * Math.sin(3 * t));
      seal.setPosition(x, y).setAlpha(0.6 + 0.4 * fraction);
      ring.clear().setPosition(x, y);
      ring.lineStyle(4, 0x143266, 0.85).strokeEllipse(0, 0, 192, 90, 64);
      ring.lineStyle(2, 0x73e6ff).strokeEllipse(0, 0, 192, 90, 64);
      if (fraction > 0) {
        ring.lineStyle(4, 0xffdf72).beginPath().moveTo(0, -45);
        for (let i = 1; i <= Math.ceil(64 * fraction); i++) {
          const a = tau * Math.min(fraction, i / 64);
          ring.lineTo(96 * Math.sin(a), -45 * Math.cos(a));
        }
        ring.strokePath();
      }
      glint.setPosition(x + 96 * Math.sin(fraction * tau), y - 45 * Math.cos(fraction * tau));
      progress.setVisible(!active).setPosition(x, y + 54).setText('성역 수호  ' + Math.floor(fraction * 100) + '%');
    },
  };
}

const createLayer = {
  captain, gaze, sanctuary,
  spores: (scene: Phaser.Scene) => hazard(scene, false),
  storm: (scene: Phaser.Scene) => hazard(scene, true),
};

/** Gameplay owns the lifetime and progress of each cue, including during co-op. */
export class RouteEffects {
  private layers = new Map<number, Layer & { type: RouteCue['type']; struck: boolean }>();
  private seconds = 0;

  constructor(private scene: Phaser.Scene) {}

  update(fx: readonly RouteCue[], dtSec: number): void {
    this.seconds += dtSec;
    for (const [id, layer] of this.layers) {
      if (fx.some(c => c.id === id && c.type === layer.type)) continue;
      for (const obj of layer.objects) obj.destroy();
      this.layers.delete(id);
    }
    for (const cue of fx) {
      let layer = this.layers.get(cue.id);
      const audible = cue.type === 'storm' || cue.type === 'gaze';
      if (!layer) {
        layer = { type: cue.type, struck: false, ...createLayer[cue.type](this.scene) };
        this.layers.set(cue.id, layer);
        if (audible && !cue.active) soundEngine.playTrapTelegraph();
      }
      // A guest may see the same snapshot for several frames or join mid-strike.
      if (audible && cue.active && !layer.struck) {
        layer.struck = true;
        if (cue.type === 'storm') soundEngine.playLightning();
        else soundEngine.playMagic();
      }
      layer.draw(cue, this.seconds);
    }
  }

  destroy(): void {
    this.update([], 0);
  }
}
