import Phaser from 'phaser';
import type { BossBase } from '../entities/BossBase';
import { drawHudPlate, UI_FONT } from '../systems/BattleHud';

export interface BossCaption {
  name: string;
  phaseLabel: string;
  color: number;
}

export function bossCaption(boss: BossBase, name: string): BossCaption {
  const phaseLabel =
    boss.phase === 3 ? (boss.phase3LabelKo ?? 'PHASE 3') : boss.phase === 2 ? boss.phase2LabelKo : 'PHASE 1';
  const color =
    boss.phase === 3
      ? (boss.hudBarColorPhase3 ?? boss.hudBarColorPhase2)
      : boss.phase === 2
        ? boss.hudBarColorPhase2
        : boss.hudBarColorPhase1;
  return { name, phaseLabel, color };
}

export class BossMeter {
  readonly root: Phaser.GameObjects.Container;
  readonly name: Phaser.GameObjects.Text;
  private phase: Phaser.GameObjects.Text;
  private percent: Phaser.GameObjects.Text;
  private trail: Phaser.GameObjects.Rectangle;
  private bar: Phaser.GameObjects.Rectangle;
  constructor(scene: Phaser.Scene, title: string) {
    const frame = scene.add.graphics();
    drawHudPlate(frame, -300, -22, 600, 44);
    frame.fillStyle(0x140a16).fillRect(-286, 1, 572, 14);
    frame.lineStyle(1, 0x75404a).strokeRect(-286, 1, 572, 14);
    for (const side of [-1, 1]) {
      const x = side * 299;
      const diamond = (radius: number, color: number) => {
        frame.fillStyle(color).fillPoints(
          [
            { x, y: -radius * 1.6 },
            { x: x + radius, y: 0 },
            { x, y: radius * 1.6 },
            { x: x - radius, y: 0 },
          ],
          true
        );
      };
      diamond(11, 0x211021);
      diamond(9, 0xd69f62);
      diamond(7, 0x5c163a);
      diamond(4, 0xe83959);
      frame.fillStyle(0xffedbe).fillTriangle(x - 3, -2, x, -6, x, -1);
    }
    const label = (x: number, align: number, color: string) =>
      scene.add
        .text(x, -10, '', {
          fontFamily: UI_FONT,
          fontStyle: 'bold',
          fontSize: '13px',
          resolution: 2,
          color,
        })
        .setOrigin(align, 0.5);
    this.name = label(-285, 0, '#ffe3c2').setText(title);
    this.phase = label(228, 1, '#ffcb83');
    this.percent = label(284, 1, '#fff3db');
    this.trail = scene.add.rectangle(-284, 8, 568, 10, 0xffeede).setOrigin(0, 0.5);
    this.bar = scene.add.rectangle(-284, 8, 568, 10, 0xcf2548).setOrigin(0, 0.5);
    const trim = scene.add.graphics();
    trim.fillStyle(0xffffff, 0.28).fillRect(-284, 3, 568, 2);
    trim.fillStyle(0x140419, 0.37).fillRect(-284, 11, 568, 2);
    for (let i = 1; i < 10; i++) {
      const x = Math.round(-284 + i * 56.8);
      trim.fillStyle(0x170922, 0.56).fillRect(x, 3, i === 5 ? 3 : 1, 10);
    }
    this.root = scene.add
      .container(scene.scale.width / 2, scene.scale.height - 54, [
        frame,
        this.name,
        this.phase,
        this.percent,
        this.trail,
        this.bar,
        trim,
      ])
      .setScrollFactor(0)
      .setDepth(6015)
      .setVisible(false);
  }

  sync(hp: number, trail: number, phase: number, caption?: BossCaption): void {
    if (caption) this.name.setText(caption.name);
    const fill = Phaser.Math.Clamp(hp, 0, 1);
    this.trail.setScale(Phaser.Math.Clamp(Math.max(fill, trail), 0, 1), 1);
    this.bar.setScale(fill, 1).setFillStyle(caption?.color ?? 0xcf2548);
    this.phase
      .setText(caption?.phaseLabel ?? 'PHASE ' + phase)
      .setColor(phase === 3 ? '#ff7691' : phase === 2 ? '#ffd066' : '#ffc081');
    this.name.setScale(Math.min(1, (500 - this.phase.width) / Math.max(1, this.name.width)));
    this.percent.setText(Math.ceil(fill * 100) + '%');
  }
}
