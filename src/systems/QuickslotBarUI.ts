import Phaser from 'phaser';
import { UI_FONT } from './BattleHud';
import { RingItemId, WeaponId } from '../types/game';
import { WEAPON_MAP } from '../data/weapons';
import { applyIconToImage, getIconRenderScale } from '../assets/AssetManifest';

export interface QuickslotBarCallbacks {
  onQuickItem: (itemId: RingItemId) => void;
  onCycleWeapon: () => void;
}

interface QuickslotNode {
  keyNum: 1 | 2 | 3 | 4 | 5;
  itemId?: RingItemId;
  isWeapon?: boolean;
  bg: Phaser.GameObjects.Rectangle;
  keyBadge: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  countTxt: Phaser.GameObjects.Text;
  flashMs: number;
}

const QUICK_ITEMS: Array<{ keyNum: 1 | 2 | 3 | 4; itemId: RingItemId; shortKo: string; iconKey: string }> = [
  { keyNum: 1, itemId: 'dagger', shortKo: '단검', iconKey: 'icon_dagger' },
  { keyNum: 2, itemId: 'holy_water', shortKo: '성수', iconKey: 'icon_holy_water' },
  { keyNum: 3, itemId: 'potion', shortKo: '물약', iconKey: 'icon_potion' },
  { keyNum: 4, itemId: 'magic_scroll', shortKo: '마법', iconKey: 'icon_scroll' },
];

/**
 * Arcade Number-Key Quickslot Bar (Keys 1-4: tools/consumables, Key 5: cycle weapon).
 * Positioned directly below the score panel.
 */
export class QuickslotBarUI {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private nodes: QuickslotNode[] = [];

  constructor(scene: Phaser.Scene, centerX: number, topY: number, callbacks: QuickslotBarCallbacks) {
    this.scene = scene;
    this.container = scene.add.container(0, 0).setScrollFactor(0).setDepth(6004);

    const slotW = 55;
    const slotH = 36;
    const gap = 4;
    const totalW = slotW * 5 + gap * 4;
    const startX = centerX - totalW / 2 + slotW / 2;
    const cy = topY + slotH / 2;

    QUICK_ITEMS.forEach((def, idx) => {
      const sx = startX + idx * (slotW + gap);
      const bg = scene.add
        .rectangle(sx, cy, slotW, slotH, 0x0b0d19, 0.9)
        .setStrokeStyle(1.5, 0x704156)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => callbacks.onQuickItem(def.itemId));

      const keyBadge = scene.add
        .text(sx - slotW / 2 + 4, cy - slotH / 2 + 2, `${def.keyNum}`, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe066',
          backgroundColor: '#2c1122',
          padding: { x: 2, y: 0 },
        })
        .setOrigin(0, 0);

      const resolvedDefIcon = getIconRenderScale(scene, def.iconKey, 23, 0.72);
      const icon = scene.add.image(sx + 1, cy - 3, resolvedDefIcon.key).setScale(resolvedDefIcon.scale);

      const label = scene.add
        .text(sx - slotW / 2 + 4, cy + slotH / 2 - 2, def.shortKo, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '10px',
          color: '#e9dcce',
        })
        .setOrigin(0, 1);

      const countTxt = scene.add
        .text(sx + slotW / 2 - 3, cy + slotH / 2 - 2, '0', {
          fontFamily: UI_FONT, resolution: 2, fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffe8a8',
          stroke: '#0d050f',
          strokeThickness: 1,
        })
        .setOrigin(1, 1);

      this.container.add([bg, keyBadge, icon, label, countTxt]);
      this.nodes.push({
        keyNum: def.keyNum,
        itemId: def.itemId,
        bg,
        keyBadge,
        icon,
        label,
        countTxt,
        flashMs: 0,
      });
    });

    // Slot 5: Cycle owned primary weapon
    const wx = startX + 4 * (slotW + gap);
    const wBg = scene.add
      .rectangle(wx, cy, slotW, slotH, 0x170d24, 0.9)
      .setStrokeStyle(1.5, 0x6c4c8c)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => callbacks.onCycleWeapon());

    const wKey = scene.add
      .text(wx - slotW / 2 + 4, cy - slotH / 2 + 2, '5', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: '#9ceeff',
        backgroundColor: '#1b1433',
        padding: { x: 2, y: 0 },
      })
      .setOrigin(0, 0);

    const resolvedWIcon = getIconRenderScale(scene, WEAPON_MAP.iron_default.iconKey, 23, 0.7);
    const wIcon = scene.add.image(wx + 1, cy - 3, resolvedWIcon.key).setScale(resolvedWIcon.scale);
    const wLabel = scene.add
      .text(wx - slotW / 2 + 4, cy + slotH / 2 - 2, '무기', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '10px',
        color: '#cabbe0',
      })
      .setOrigin(0, 1);
    const wCount = scene.add
      .text(wx + slotW / 2 - 3, cy + slotH / 2 - 2, '1', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: '#9ceeff',
        stroke: '#0d050f',
        strokeThickness: 1,
      })
      .setOrigin(1, 1);

    this.container.add([wBg, wKey, wIcon, wLabel, wCount]);
    this.nodes.push({
      keyNum: 5,
      isWeapon: true,
      bg: wBg,
      keyBadge: wKey,
      icon: wIcon,
      label: wLabel,
      countTxt: wCount,
      flashMs: 0,
    });
  }

  public flashSlot(keyNum: 1 | 2 | 3 | 4 | 5): void {
    const node = this.nodes.find((n) => n.keyNum === keyNum);
    if (!node) return;
    node.flashMs = 240;
    node.bg.setFillStyle(0x4a2038, 0.98).setStrokeStyle(2.5, 0xffe066);
  }

  public sync(
    items: Array<{ id: RingItemId; count: number }>,
    equippedWeaponId: WeaponId,
    ownedWeaponCount: number,
    daggerCooldownMs = 0
  ): void {
    for (const node of this.nodes) {
      if (node.isWeapon) {
        const wDef = WEAPON_MAP[equippedWeaponId] ?? WEAPON_MAP.iron_default;
        applyIconToImage(this.scene, node.icon, wDef.iconKey, 23, 0.7);
        node.countTxt.setText(ownedWeaponCount > 1 ? `↻${ownedWeaponCount}` : '1');
        node.countTxt.setColor(ownedWeaponCount > 1 ? '#7effa8' : '#8a829c');
        node.icon.setAlpha(1);
        if (node.flashMs <= 0) {
          node.bg.setStrokeStyle(1.5, wDef.rarityColor);
        }
      } else if (node.itemId) {
        const entry = items.find((it) => it.id === node.itemId);
        const count = entry?.count ?? 0;
        if (node.itemId === 'dagger' && daggerCooldownMs > 0) {
          node.countTxt.setText((Math.ceil(daggerCooldownMs / 100) / 10).toFixed(1) + '초').setColor('#ffc78c');
          node.icon.setAlpha(0.32);
          node.bg.setFillStyle(0x24182c, 0.98).setStrokeStyle(1.5, 0xd98756);
          continue;
        }
        node.countTxt.setText(`×${count}`);
        node.countTxt.setColor(count > 0 ? '#ffe8a8' : '#6c5662');
        node.icon.setAlpha(count > 0 ? 1 : 0.3);
        if (node.flashMs <= 0) {
          node.bg.setFillStyle(count > 0 ? 0x0b0d19 : 0x0d0610, 0.9);
          node.bg.setStrokeStyle(1.5, count > 0 ? 0x927158 : 0x452b38);
        }
      }
    }
  }

  public update(realDtMs: number): void {
    for (const node of this.nodes) {
      if (node.flashMs > 0) {
        node.flashMs = Math.max(0, node.flashMs - realDtMs);
        if (node.flashMs <= 0) {
          node.bg.setFillStyle(node.isWeapon ? 0x170d24 : 0x0b0d19, 0.9);
          node.bg.setStrokeStyle(1.5, node.isWeapon ? 0x6c4c8c : 0x927158);
        }
      }
    }
  }

  public destroy(): void {
    this.container.destroy();
  }
}
