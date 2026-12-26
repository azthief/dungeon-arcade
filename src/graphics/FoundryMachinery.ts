import type Phaser from 'phaser';
import { Ink, gold, ink, steel } from './boss/Ink';
import { LIFT, type LiftCue } from '../systems/FoundryLift';

const bronze = ['#f4c078', '#995b36', '#562824', '#c87939', '#411d21'];
const iron = ['#997777', '#4e3c43', '#241f2b', '#58434c', '#251b23'];

// All the bevels, wear and fasteners are baked once, not redrawn every frame.
function paint(scene: Phaser.Scene, part: string, w: number, h: number, draw: (d: Ink) => void) {
  const key = 'foundry-' + part;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, w * 2, h * 2)!;
    const ctx = tex.getContext();
    ctx.scale(2, 2);
    ctx.lineJoin = ctx.lineCap = 'round';
    draw(new Ink(ctx));
    tex.refresh();
  }
  return key;
}

function bolt(d: Ink, x: number, y: number, r: number) {
  d.oval(x, y + 1, r + 1, r * .85, '#150f17', null);
  d.oval(x, y, r, r * .72, d.grad(0, y - r, 0, r * 2, bronze), ink, .7);
  d.oval(x, y - .55 * r, r * .55, r * .15, '#ffe1a5', null);
}

function treads(d: Ink) {
  const c = d.c;
  c.fillStyle = d.grad(0, 0, 0, 170, ['#120d18', '#e05817', '#431827', '#d54214', '#170f16']);
  c.fillRect(0, 0, 512, 170);
  // The front edges project slightly left of the back. Repeat the first
  // plate at the far seam to make the whole painted strip wrap cleanly.
  c.transform(1, 0, -.09, 1, 0, 0);
  for (let i = 0; i <= 8; i++) d.at(64 * i, 0, 0, () => {
    const k = i % 8;
    const face = ['#473640', '#4f3d40', '#504042', '#42343a'][k % 4];
    d.path('M1 2H63V168H1Z', d.grad(0, 0, 64, 0, ['#9c7570', face, '#352834', face, '#261b25']), '#160f17', 1);
    d.path('M6 19L12 13H52L58 19V149L52 156H12L6 149Z', d.grad(0, 12, 0, 146,
      ['#291a1d', '#664a45', face, '#362836', '#614444', '#322028']), '#211721', 2);
    d.stroke('M7 149L13 155H51L57 149M3 19V149', '#ac8070', .9);
    for (const x of [12, 52]) for (const y of [22, 147]) bolt(d, x, y, 3);
    for (const y of [38, 52, 115, 129]) {
      d.stroke('M14 ' + y + 'h36', '#261c26', 5);
      d.stroke('M14 ' + (y + 2) + 'h36', '#906559', 1.35);
    }
    if (k % 3 === 1 || k === 5) {
      for (const x of [12, 30]) d.at(x, 84, 0, () => {
        d.path('M0 0L16 -16H25L10 0L25 16H16Z', d.grad(0, -16, 0, 32, ['#bd612f', '#f9b547', '#af5123']), '#25141b', 1);
      });
    } else {
      d.path('M9 67H55V102H9Z', '#24192290', '#816064', .8);
      for (let j = 0; j < 5; j++) d.at(14 + 8.5 * j, 72, 0, () => {
        d.path('M0 0H4V25H0Z', d.grad(0, 0, 0, 25, ['#1a0d10', '#7c2e1b', '#1c0f14']), ink, 1);
      });
    }
    // Fixed wear patterns move with the individual links.
    let seed = k + 932;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let j = 0; j < 530; j++) {
      c.fillStyle = j % 4 ? '#0d0b162f' : '#ffe1a02c';
      c.fillRect(3 + rand() * 51, 12 + rand() * 142, rand() * (j % 6 ? 2 : 8), rand() * 1.6);
    }
    for (const y of [1, 157]) {
      c.fillStyle = d.grad(0, y, 0, 12, bronze);
      c.fillRect(1, y, 62, 12);
      for (const x of [7, 27, 47]) d.poly([x, y + 11, x + 6, y + 1, x + 15, y + 1, x + 9, y + 11], '#231920', null);
    }
  });
}

function wheel(d: Ink) {
  d.at(23, 23, 0, () => {
    const rim = d.metal(-22, 44, bronze);
    for (let i = 0; i < 12; i++) d.at(0, 0, i * Math.PI / 6, () => {
      d.path('M-4 -17L-3 -22H3L4 -17Z', rim, ink, 1);
    });
    d.oval(0, 0, 18.5, 18.5, rim);
    d.oval(0, 0, 14, 14, '#211824', '#f0b16f', .7);
    for (let i = 0; i < 6; i++) d.at(0, 0, i * Math.PI / 3, () => {
      d.path('M-2 0L-3 -14H3L2 0Z', d.grad(-3, 0, 6, 0, bronze), null);
    });
    d.oval(0, 0, 7, 7, d.metal(-7, 14, steel));
    d.oval(0, 0, 3, 3, rim, ink, 1);
  });
}

function girder(d: Ink) {
  const c = d.c;
  c.fillStyle = d.grad(0, 0, 0, 46, ['#150e13', '#4e1a18', '#d84310', '#581717', '#150b10']);
  c.fillRect(0, 0, 960, 46);
  for (let x = 0; x < 960; x += 32) d.at(x, 0, 0, () => {
    d.path('M0 0H13L32 46H19Z', d.grad(0, 0, 11, 0, iron));
    d.stroke('M2 1L20 44', '#a75e39', 1.2);
  });
  for (const y of [0, 34]) {
    c.fillStyle = d.grad(0, y, 0, 12, bronze);
    c.fillRect(0, y, 960, 12);
    for (let i = 10; i < 960; i += 20) bolt(d, i, y + 6, 2.7);
  }
}

function ramp(scene: Phaser.Scene, x: number, y: number, depth: number) {
  const key = paint(scene, 'girder', 960, 46, girder);
  return scene.add.image(x, y, key).setOrigin(0).setScale(.5).setDepth(depth);
}

export function shaft(scene: Phaser.Scene) {
  const key = paint(scene, 'shaft', 960, 576, d => {
    const c = d.c;
    for (let y = 0; y < 576; y += 192) d.at(0, y, 0, () => {
      c.fillStyle = d.grad(0, 0, 0, 25, iron);
      c.fillRect(0, 0, 960, 25);
      c.fillStyle = '#1b0f1b';
      c.fillRect(0, 5, 960, 13);
      for (let x = 20; x < 960; x += 32) bolt(d, x, 11, 3.5);
      d.stroke('M0 21H960', '#ec9846', 1);
      for (const x of [40, 920]) d.at(x, 0, 0, () => {
        d.pair(() => {
          d.path('M4 25H80L4 93Z', d.grad(0, 25, 0, 64, iron));
          d.path('M17 34H55L17 69Z', '#1b111b');
          d.stroke('M14 80L73 27', '#b86839', 1.5);
          bolt(d, 23, 42, 3.6);
        });
        for (let i = 0; i < 8; i++) d.at(0, i * 24, 0, () => {
          const outline = i % 2 ? 'M0 0V34' : 'M-8 7A8 8 0 0 1 8 7V26A8 8 0 0 1 -8 26Z';
          d.stroke(outline, '#110c17', 10);
          d.stroke(outline, d.grad(0, 0, 0, 34, bronze), 6);
          d.stroke(i % 2 ? 'M-2 1V16' : 'M-10 12V6L-7 2', '#ffebac', 1.1);
        });
      });
    });
  });
  return scene.add.image(0, 0, key).setOrigin(0, 1 / 3).setScale(.5).setDepth(-22).setScrollFactor(0);
}

export class FoundryBelt {
  private readonly deck: Phaser.GameObjects.TileSprite;
  private readonly gears: Phaser.GameObjects.Image[] = [];
  private readonly parts: Phaser.GameObjects.GameObject[];

  constructor(scene: Phaser.Scene, x: number) {
    const key = paint(scene, 'links', 512, 256, treads);
    this.deck = scene.add.tileSprite(x, 318, 1920, 340, key).setScale(.5).setOrigin(0).setDepth(-12);
    const shadow = paint(scene, 'shade', 960, 174, d => {
      const c = d.c;
      c.fillStyle = d.grad(0, 0, 0, 174, ['#0d051098', '#f98b1512', '#33161e12', '#f163191f', '#09040b8a']);
      c.fillRect(0, 0, 960, 174);
      c.fillStyle = d.grad(0, 0, 960, 0, ['#120910cc', '#640d1001', '#bd6c3512', '#8d290405', '#120910cc']);
      c.fillRect(0, 0, 960, 174);
      for (const y of [0, 167]) {
        c.fillStyle = d.grad(0, y, 0, 7, bronze);
        c.fillRect(0, y, 960, 7);
      }
      for (const x of [4, 955]) {
        c.fillStyle = d.grad(x - 5, 0, 10, 0, iron);
        c.fillRect(x - 5, 0, 10, 174);
        for (let y = 9; y < 174; y += 16) bolt(d, x, y, 3);
      }
    });
    const rim = scene.add.image(x, 317, shadow).setOrigin(0).setScale(.5).setDepth(-11);
    const gear = paint(scene, 'sprocket', 46, 46, wheel);
    for (let i = 0; i < 10; i++) this.gears.push(scene.add.image(x + 48 + 96 * i, 511, gear).setDepth(-9).setScale(.5));
    this.parts = [this.deck, ramp(scene, x, 488, -10), rim, ...this.gears];
  }

  update(distance: number) {
    this.deck.tilePositionX = distance * 2;
    // The upper circumference moves left at belt speed. Exactly four turns
    // per texture repeat keeps even the asymmetric reflections continuous.
    for (const gear of this.gears) gear.rotation = -distance * 8 * Math.PI / 512;
  }

  destroy() { for (const part of this.parts) part.destroy(); }
}

function switchBase(d: Ink) {
  d.at(45, 86, 0, () => {
    d.oval(0, 0, 42, 8, '#0e0915aa', null);
    d.path('M-32 -2L-22 -14L-19 -49L-11 -58H11L19 -49L22 -14L32 -2V3H-32Z', d.grad(-26, 0, 52, 0, iron));
    d.path('M-35 -4H35L32 3H-32Z', d.grad(-34, 0, 68, 0, bronze));
    d.pair(() => {
      d.path('M14 -41L20 -45L24 -33L22 -14L32 -6H12Z', d.grad(12, 0, 16, 0, bronze));
      for (const y of [-31, -27, -23]) d.stroke('M16 ' + y + 'h6', '#311e27', 1.3);
      bolt(d, 25, -7, 3);
    });
    d.oval(0, -32, 18, 18, d.metal(-50, 36, bronze));
    d.oval(0, -32, 14, 14, '#120e1a', '#ffc35b', 1);
    d.path('M-12 -8H12L9 -3H-9Z', d.metal(-8, 5, gold));
  });
}

function handle(d: Ink, off: boolean) {
  const gem = off ? '#ff2611' : '#16ffc7';
  d.at(45, 63, 0, () => {
    d.path('M-5 0L-3 -42H3L5 0Z', d.grad(-4, 0, 8, 0, steel));
    d.path('M-11 -28L-7 -38H7L11 -28L4 -23H-4Z', d.grad(-10, 0, 20, 0, bronze));
    d.oval(0, -42, 13, 13, d.metal(-55, 26, gold));
    d.oval(0, -42, 10, 10, d.grad(0, -52, 0, 20, ['#ffffee', gem, '#270b24']));
    d.oval(0, 0, 9, 9, d.metal(-9, 18, gold));
    d.jewel(0, 0, 6, gem);
    d.glow(0, -42, 25, gem, .75);
  });
}

// The deck and target are fixed in world space while the shaft travels. All
// movement cues use host time, including a lever seized midway up the shaft.
export class LiftPlatform {
  private readonly lever: Phaser.GameObjects.Image;
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly status: Phaser.GameObjects.Text;
  private readonly images: Phaser.GameObjects.Image[];
  private readonly on: string;
  private readonly off: string;

  constructor(scene: Phaser.Scene, x: number) {
    const left = x - LIFT.switchOffset;
    this.floor = scene.add.graphics().setDepth(307);
    this.marks = scene.add.graphics().setDepth(4600);
    this.status = scene.add.text(480, 175, '', {
      fontSize: '14px', resolution: 2, fontStyle: 'bold', stroke: '#1a0a11', strokeThickness: 3,
      backgroundColor: '#120b18df', padding: { x: 12, y: 5 },
    }).setDepth(4601).setScrollFactor(0).setOrigin(.5);
    const base = paint(scene, 'switch', 90, 96, switchBase);
    this.on = paint(scene, 'lever-on', 90, 80, d => handle(d, false));
    this.off = paint(scene, 'lever-off', 90, 80, d => handle(d, true));
    const stand = scene.add.image(x, LIFT.switchY, base).setOrigin(.5, 86 / 96).setScale(.5).setDepth(LIFT.switchY);
    this.lever = scene.add.image(x, LIFT.switchY - 32, this.on).setOrigin(.5, 63 / 80).setScale(.5).setDepth(LIFT.switchY + 1);
    this.images = [stand, this.lever, ramp(scene, left, 494, -11), ramp(scene, left, 302, -11).setScale(.5, .42)];
  }

  update(cue: LiftCue) {
    const { x, stopped, attacker, falling, progress } = cue;
    const y = LIFT.switchY;
    const color = stopped ? 0xff4334 : attacker ? 0xffb44e : 0x56ffd3;
    const hex = stopped ? '#ff856e' : attacker ? '#ffd677' : '#8bffde';
    const f = this.floor.clear(), m = this.marks.clear();
    const center = x - LIFT.switchOffset + 480;
    const msg = progress >= 1 ? '도착  ◆  남은 적을 처치하라' : stopped ? '정지  ◆  붉은 스위치를 쳐서 재가동'
      : attacker ? '습격  ◆  사냥개를 저지하라' : '▲  승강기 상승 중';
    this.status.setColor(hex).setText(msg + '    ' + Math.floor(progress * 100) + '%');
    const w = this.status.width;
    m.fillStyle(0x130c14, .96).fillRect(center - w / 2, 189, w, 5);
    m.fillStyle(color).fillRect(center - w / 2 + 1, 190, (w - 2) * progress, 3);
    this.lever.setTexture(stopped ? this.off : this.on).setRotation(stopped ? 1.25 : -.46);
    f.fillStyle(color, .15).fillEllipse(x, y, 88, 33);
    f.lineStyle(2, color, .85).strokeEllipse(x, y, 88, 33);
    if (stopped || attacker) {
      const top = y - 100;
      m.fillStyle(0x140b10, .9).fillTriangle(x - 15, top - 3, x + 15, top - 3, x, top + 17);
      m.fillStyle(color).fillTriangle(x - 12, top, x + 12, top, x, top + 13);
      m.lineStyle(2, color, .7).strokeEllipse(x, y, 108, 40);
      if (stopped) {
        // A cluster of enemies can stand in front of the switch. Keep a
        // bright repair target visible at the displaced lever's actual tip.
        const tx = x + 40, ty = y - 45;
        m.fillStyle(color, .55).fillCircle(tx, ty, 12);
        m.lineStyle(2, 0xffd892, .95).strokeCircle(tx, ty, 13);
        m.lineStyle(2, 0xfff8dc).lineBetween(tx - 5, ty - 5, tx + 5, ty + 5).lineBetween(tx - 5, ty + 5, tx + 5, ty - 5);
      }
    }
    if (falling) {
      const { x: tx, y: ty, z } = falling;
      const r = 34 + z / 11;
      f.lineStyle(2, 0xff8f32, .9).strokeEllipse(tx, ty, 2 * r, .66 * r);
      f.lineStyle(1.5, 0xffd98f, .8).strokeEllipse(tx, ty, 66, 21);
      for (const side of [-1, 1]) {
        f.lineStyle(2, 0xffbe62, .75).lineBetween(tx + side * 27, ty - z - 24, tx + side * 27, ty - z - 108);
      }
    }
    if (attacker) {
      const { x: tx, y: ty, windup } = attacker;
      f.lineStyle(2, color, .86).lineBetween(tx, ty, x, y);
      f.lineStyle(1.5, color, .93).strokeEllipse(tx, ty, 75, 25);
      const by = ty - 94;
      m.fillStyle(0x1f0711, .95).fillRect(tx - 27, by, 54, 6);
      m.fillStyle(0xff6120).fillRect(tx - 26, by + 1, 52 * windup, 4);
      m.fillStyle(0xffb937).fillTriangle(tx - 8, by - 13, tx + 8, by - 13, tx, by - 3);
    }
  }

  destroy() {
    for (const part of this.images) part.destroy();
    this.floor.destroy();
    this.marks.destroy();
    this.status.destroy();
  }
}
