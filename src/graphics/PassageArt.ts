import Phaser from 'phaser';
import { UI_FONT } from '../systems/BattleHud';
import type { Exit } from '../systems/StageRoute';

type Ctx = CanvasRenderingContext2D;
function polygon(c: Ctx, points: number[], fill: string | CanvasGradient, stroke = '#160f0d') {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = stroke;
  c.stroke();
}
function plaque(c: Ctx, up: boolean, light: string) {
  c.translate(110, 29);
  polygon(c, [-108, 0, -95, -25, 95, -25, 108, 0, 95, 25, -95, 25], '#170f10ed', '#caa16b');
  polygon(c, [-103, 0, -92, -22, 92, -22, 103, 0, 92, 22, -92, 22], up ? '#0b171d' : '#211310', '#765331');
  polygon(c, [-94, 0, -77, -17, -60, 0, -77, 17], '#080808', light);
  if (!up) c.scale(1, -1);
  polygon(c, [-85, 5, -77, -7, -69, 5], light, light);
}

export class PassageArt {
  private rows: {
    base: Phaser.GameObjects.Container;
    glow: Phaser.GameObjects.Image;
    sign: Phaser.GameObjects.Container;
    bar: Phaser.GameObjects.Rectangle;
  }[] = [];
  private guide: Phaser.GameObjects.Container;
  constructor(scene: Phaser.Scene, exits: readonly Exit[], party: boolean) {
    const { textures, add, scale } = scene;
    const legend =
      exits.length === 1 ? (exits[0].direction === 'up' ? '↑ 또는 W' : '↓ 또는 S') : '오르기 ↑ W    ·    내려가기 ↓ S';
    const prompt = '입구에서 길게 누르기     ◆     ' + legend + (party ? '     ◆     파티 전원 이동' : '');
    const caption = add
      .text(0, 0, prompt, { fontFamily: UI_FONT, color: '#ffe7ac', fontSize: '15px', fontStyle: 'bold', resolution: 2 })
      .setOrigin(0.5);
    this.guide = add
      .container(scale.width / 2, scale.height - 18, [
        add.rectangle(0, 0, scale.width, 32, 0x130d14).setStrokeStyle(1, 0x976c35),
        caption,
      ])
      .setDepth(6050)
      .setScrollFactor(0);
    for (const e of exits) {
      const up = e.direction === 'up',
        light = up ? '#80edff' : '#ffac4d',
        id = 'passage_' + e.direction;
      if (!textures.exists(id + '_sign')) {
        const sign = textures.createCanvas(id + '_sign', 220, 58)!;
        plaque(sign.context, up, light);
        sign.refresh();
      }

      const base = add.container(e.x, e.y).setDepth(307);
      base.add(add.ellipse(0, up ? 2 : -5, up ? 135 : 203, up ? 16 : 53, 0x0b080c, 0.75));
      const sheet = 'passages-gates';
      if (textures.exists(sheet)) {
        const page = textures.get(sheet);
        if (!page.has('up')) {
          page.add('up', 0, 28, 0, 394, 670);
          page.add('down', 0, 424, 142, 596, 399);
          page.setFilter(Phaser.Textures.FilterMode.LINEAR);
        }
        base.add(
          add
            .image(0, up ? 7 : 32, sheet, e.direction)
            .setOrigin(0.5, 1)
            .setDisplaySize(up ? 115 : 195, up ? 155 : 111)
        );
      }
      const glow = add
        .image(0, up ? -14 : -28, 'fx_soft_glow')
        .setDisplaySize(180, 79)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(up ? 0x50ffff : 0xff8825);
      base.add(glow);
      if (!up) {
        const pointer = add.graphics();
        for (const y of [-112, -103]) {
          pointer
            .lineStyle(5, 0x271008)
            .beginPath()
            .moveTo(-10, y)
            .lineTo(0, y + 6)
            .lineTo(10, y)
            .strokePath();
          pointer
            .lineStyle(3, 0xffcf7d)
            .beginPath()
            .moveTo(-10, y)
            .lineTo(0, y + 6)
            .lineTo(10, y)
            .strokePath();
        }
        base.add(pointer);
      }
      const title = (y: number, copy: string, size: number, color: string) => {
        const text = add
          .text(16, y, copy, { fontFamily: UI_FONT, fontSize: size + 'px', fontStyle: 'bold', color, resolution: 2 })
          .setOrigin(0.5);
        if (text.width > 154) text.setScale(154 / text.width);
        return text;
      };
      const bar = add
        .rectangle(-89, 23, 178, 3, up ? 0x80edff : 0xffac4d)
        .setOrigin(0, 0.5)
        .setVisible(false);
      const sign = add
        .container(e.x, up ? 202 : 268, [
          add.image(0, 0, id + '_sign'),
          title(-9, e.name, 17, '#fff0c0'),
          title(10, e.hint, 13, light),
          bar,
        ])
        .setDepth(5980);
      this.rows.push({ base, glow, sign, bar });
    }
  }
  update(index: number, progress: number) {
    this.rows.forEach(({ base, glow, sign, bar }, i) => {
      const active = i === index;
      bar.setVisible(active).setScale(Phaser.Math.Clamp(progress, 0, 1), 1);
      sign.setScale(active ? 1.06 : 1);
      glow.setAlpha(active ? 0.8 : 0.32 + 0.15 * Math.sin(base.scene.time.now * 0.005 + i));
    });
  }
  destroy() {
    for (const row of this.rows) {
      row.base.destroy();
      row.sign.destroy();
    }
    this.guide.destroy();
  }
}
