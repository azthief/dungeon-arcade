import Phaser from 'phaser';
import type { BossBase } from '../entities/BossBase';
import { BossIgnis } from '../entities/BossIgnis';
import { SecretMidBoss } from '../entities/SecretMidBoss';
import { drawHudPlate, UI_FONT } from '../systems/BattleHud';

export interface BossCaption {
  name: string;
  phaseLabel: string;
  color: number;
}

export function bossCaption(boss: BossBase, name: string): BossCaption {
  if (boss.countering) return { name, phaseLabel: '반격 임박!', color: 0xffad42 };
  if (boss.guarding) return { name, phaseLabel: '정면 가드', color: 0x8dd8ff };
  if (boss instanceof BossIgnis && boss.shardWindowMs !== undefined) {
    const left = (Math.ceil(boss.shardWindowMs / 100) / 10).toFixed(1);
    return { name, phaseLabel: `PHASE ${boss.phase} · 노심 파편 ${left}초`, color: 0xffad42 };
  }
  if (boss instanceof SecretMidBoss && boss.archetype === 'gargoyle') {
    const state = boss.getCurrentPatternName();
    const phaseLabel = state === 'stone_guard' ? '석화 · 타격당 1' : state === 'stone_break' ? '균열!' :
      boss.phase === 2 ? '광폭화' : '활성';
    return { name: boss.displayNameKo, phaseLabel, color: boss.hudBarColorPhase1 };
  }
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
  private labelWidth: number;

  constructor(scene: Phaser.Scene, title: string, side: -1 | 0 | 1 = 0) {
    const half = side ? 193 : 300;
    const inner = half - 16;
    this.labelWidth = inner * 2 - 68;
    const frame = scene.add.graphics();
    drawHudPlate(frame, -half, -22, half * 2, 44);
    frame.fillStyle(0x140a16).fillRect(-inner - 2, 1, inner * 2 + 4, 14);
    frame.lineStyle(1, 0x75404a).strokeRect(-inner - 2, 1, inner * 2 + 4, 14);
    for (const end of [-1, 1]) {
      const x = end * (half - 1);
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
    this.name = label(-inner, 0, '#ffe3c2').setText(title);
    this.phase = label(inner - 56, 1, '#ffcb83');
    this.percent = label(inner, 1, '#fff3db');
    this.trail = scene.add.rectangle(-inner, 8, inner * 2, 10, 0xffeede).setOrigin(0, 0.5);
    this.bar = scene.add.rectangle(-inner, 8, inner * 2, 10, 0xcf2548).setOrigin(0, 0.5);
    const trim = scene.add.graphics();
    trim.fillStyle(0xffffff, 0.28).fillRect(-inner, 3, inner * 2, 2);
    trim.fillStyle(0x140419, 0.37).fillRect(-inner, 11, inner * 2, 2);
    for (let i = 1; i < 10; i++) {
      const x = Math.round(-inner + i * inner / 5);
      trim.fillStyle(0x170922, 0.56).fillRect(x, 3, i === 5 ? 3 : 1, 10);
    }
    this.root = scene.add
      .container(scene.scale.width / 2 + side * (half + 14), scene.scale.height - 54, [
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
    this.name.setScale(Math.min(1, (this.labelWidth - this.phase.width) / Math.max(1, this.name.width)));
    this.percent.setText(Math.ceil(fill * 100) + '%');
  }
}
