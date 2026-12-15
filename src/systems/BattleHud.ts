import Phaser from 'phaser';
import { type EclipseAction, EclipseGauge, MAX_ECLIPSE, SEGMENT } from './EclipseGauge';

export const UI_FONT = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

export function drawHudPlate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  const r = x + w, b = y + h;
  const points = [
    {x: x+7, y}, {x: r-7, y}, {x: r, y: y+7}, {x: r, y: b-7},
    {x: r-7, y: b}, {x: x+7, y: b}, {x, y: b-7}, {x, y: y+7},
  ];
  g.fillStyle(0x0b0c18, 0.94).fillPoints(points, true);
  g.lineStyle(1, 0x8c6b56).strokePoints(points, true);
  g.fillStyle(0x473246, 0.35).fillRect(x+5, y+3, w-10, 19);
  g.fillStyle(0xebc386, 0.85);
  for (const dx of [x+7, r-7]) {
    g.fillRect(dx-1, y+2, 3, 3);
    g.fillRect(dx-1, b-4, 3, 3);
  }
  g.fillRect(x+10, y, 35, 1);
  g.fillRect(r-45, y, 35, 1);
}

/** Static metalwork is drawn only on creation. Energy segments change on hit or spend. */
export class EclipseHud {
  private bars: Phaser.GameObjects.Graphics;
  private status: Phaser.GameObjects.Text;
  private step: Phaser.GameObjects.Text;
  private release: Phaser.GameObjects.Text;
  private previous = -1;

  constructor(
    scene: Phaser.Scene,
    frame: Phaser.GameObjects.Graphics,
    private x: number,
    onAction: (action: EclipseAction) => void,
  ) {
    drawHudPlate(frame, x, 10, 172, 96);
    const text = (dx: number, y: number, label: string, color: string, size = 12) =>
      scene.add.text(x + dx, y, label, {
        fontFamily: UI_FONT, fontSize: size + 'px', resolution: 2, fontStyle: 'bold', color,
      }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(6002);
    frame.fillStyle(0xff9357).fillCircle(x+20, 23, 8);
    frame.fillStyle(0x27182c).fillCircle(x+23, 21, 6.5);
    text(34, 23, '일식', '#ffe5b2', 14);
    this.status = text(158, 23, '', '#a4edff').setOrigin(1, 0.5);
    this.bars = scene.add.graphics().setDepth(6001).setScrollFactor(0);
    // The full row is a target, including the shortcut and charge cost.
    const actionRow = (y: number, action: EclipseAction, color: number) => {
      const row = scene.add.rectangle(x + 86, y, 156, 20, color, 0.055)
        .setScrollFactor(0).setDepth(6001).setStrokeStyle(1, color, 0.22)
        .setInteractive({ useHandCursor: true });
      row.on('pointerover', () => row.setFillStyle(color, 0.18));
      row.on('pointerout', () => row.setFillStyle(color, 0.055));
      row.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        if (pointer.leftButtonDown()) onAction(action);
      });
    };
    actionRow(66, 'step', 0x72dfff);
    actionRow(88, 'release', 0xffc363);
    text(14, 66, 'R', '#9ee9ff');
    text(14, 88, '가드 + R', '#ffdb8e');
    this.step = text(69, 66, '섬광 돌파', '#ffffff');
    this.release = text(69, 88, '일식 해방', '#ffffff');
    text(159, 66, '1칸', '#a9c8df', 11).setOrigin(1, 0.5);
    text(159, 88, '3칸', '#e8bc84', 11).setOrigin(1, 0.5);
  }

  sync(gauge: EclipseGauge): void {
    const { points, activeMs } = gauge;
    const active = activeMs > 0;
    const full = points === MAX_ECLIPSE;
    const key = points + (active ? MAX_ECLIPSE + 1 : 0);
    this.status.setText(active ? '해방 ' + (Math.ceil(activeMs / 100) / 10).toFixed(1) + '초'
      : full ? '해방 준비' : Math.floor(points / SEGMENT) + ' / 3');
    if (this.previous === key) return;
    this.previous = key;
    this.status.setColor(active || full ? '#ffcf77' : '#a4edff');
    this.step.setColor(points >= SEGMENT ? '#defbff' : '#87869a');
    this.release.setColor(full && !active ? '#ffdb91' : '#9897a7');
    const g = this.bars.clear();
    for (let i = 0; i < 3; i++) {
      const x = this.x + 13 + i * 51;
      const n = Phaser.Math.Clamp(points - i * SEGMENT, 0, SEGMENT);
      const color = full ? 0xff9a38 : n === SEGMENT ? 0x38caf6 : 0x547bbb;
      g.fillStyle(0x212139).fillRect(x, 39, 44, 12);
      g.lineStyle(1, n === SEGMENT ? color : 0x5b526a).strokeRect(x - 1, 38, 46, 14);
      if (n) {
        g.fillStyle(color).fillRect(x, 39, n * 11, 12);
        g.fillStyle(0xffffff, 0.46).fillRect(x, 40, n * 11, 3);
        g.fillStyle(0x120922, 0.35).fillRect(x, 48, n * 11, 3);
      }
      for (let j = 1; j < SEGMENT; j++) g.fillStyle(0x070919, 0.46).fillRect(x+j*11, 39, 1, 12);
    }
  }
}
