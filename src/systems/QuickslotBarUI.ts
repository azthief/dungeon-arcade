import Phaser from 'phaser';
import { UI_FONT } from './BattleHud';
import { RingItemId, WeaponId } from '../types/game';
import { WEAPON_MAP } from '../data/weapons';
import { applyIconToImage, getIconRenderScale } from '../assets/AssetManifest';
import { MAGE_SPELLS, spellTime, type SpellSlot } from '../data/mageSpells';
import { spellImage } from '../graphics/fx/SpellArt';

export interface QuickslotBarCallbacks {
  onQuickItem: (itemId: RingItemId) => void;
  onCycleWeapon: () => void;
  onCastSpell?: (slot: SpellSlot) => void;
}

export type QuickSlotKey = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface QuickslotNode {
  keyNum: QuickSlotKey;
  itemId?: RingItemId;
  isWeapon?: boolean;
  bg: Phaser.GameObjects.Rectangle;
  keyBadge: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  countTxt: Phaser.GameObjects.Text;
  flashMs: number;
}

export const QUICK_ITEMS: ReadonlyArray<{ keyNum: 1 | 2 | 3 | 4 | 5 | 6; itemId: RingItemId; shortKo: string; iconKey: string }> = [
  { keyNum: 1, itemId: 'dagger', shortKo: '단검', iconKey: 'icon_dagger' },
  { keyNum: 2, itemId: 'holy_water', shortKo: '성수', iconKey: 'icon_holy_water' },
  { keyNum: 3, itemId: 'burning_oil', shortKo: '기름', iconKey: 'icon_burning_oil' },
  { keyNum: 4, itemId: 'war_hammer', shortKo: '해머', iconKey: 'icon_war_hammer' },
  { keyNum: 5, itemId: 'potion', shortKo: '물약', iconKey: 'icon_potion' },
  { keyNum: 6, itemId: 'magic_scroll', shortKo: '마법', iconKey: 'icon_scroll' },
];

/**
 * Five spells for the mage, or four supplies and a weapon switch for other heroes.
 * Positioned directly below the score panel.
 */
export class QuickslotBarUI {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private nodes: QuickslotNode[] = [];

  constructor(scene: Phaser.Scene, centerX: number, topY: number, callbacks: QuickslotBarCallbacks) {
    this.scene = scene;
    this.container = scene.add.container(0, 0).setScrollFactor(0).setDepth(6004);

    const spells = callbacks.onCastSpell;
    const slotH = 36;
    const cy = topY + slotH / 2;

    if (spells) {
      const slotW = 55;
      const gap = 4;
      const totalW = slotW * 5 + gap * 4;
      const startX = centerX - totalW / 2 + slotW / 2;
      for (const spell of MAGE_SPELLS) {
        const x = startX + (spell.slot - 1) * (slotW + gap);
        const bg = scene.add.rectangle(x, cy, slotW, slotH, 0x101626, 0.93)
          .setStrokeStyle(1.5, spell.tint)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => spells(spell.slot));
        const icon = spellImage(scene, spell.icon, x + 3, cy - 5, 26, 23);
        if (spell.id === 'frost') icon.setTint(spell.tint);
        const textStyle = { fontFamily: UI_FONT, resolution: 2, fontSize: '10px', fontStyle: 'bold', stroke: '#060811', strokeThickness: 2 };
        const keyBadge = scene.add.text(x - 24, cy - 17, String(spell.slot), {
          ...textStyle, color: '#ffe5a5', fontSize: '11px',
        });
        const label = scene.add.text(x - 25, cy + 17, spell.shortKo, {
          ...textStyle, color: '#eaf6ff',
        }).setOrigin(0, 1);
        const countTxt = scene.add.text(x + 25, cy + 17, '◆', {
          ...textStyle, color: '#ffe5a5',
        }).setOrigin(1, 1);
        this.container.add([bg, icon, keyBadge, label, countTxt]);
        this.nodes.push({ keyNum: spell.slot, bg, icon, keyBadge, label, countTxt, flashMs: 0 });
      }
      return;
    }

    // 7 slots × 40px + 6 × 2px = 292px (exact width of top-center score plate)
    const slotW = 40;
    const gap = 2;
    const totalW = slotW * 7 + gap * 6;
    const startX = centerX - totalW / 2 + slotW / 2;

    QUICK_ITEMS.forEach((def, idx) => {
      const sx = startX + idx * (slotW + gap);
      const bg = scene.add
        .rectangle(sx, cy, slotW, slotH, 0x0b0d19, 0.9)
        .setStrokeStyle(1.5, 0x704156)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => callbacks.onQuickItem(def.itemId));

      const keyBadge = scene.add
        .text(sx - slotW / 2 + 2, cy - slotH / 2 + 1, `${def.keyNum}`, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '9.5px',
          fontStyle: 'bold',
          color: '#ffe066',
          backgroundColor: '#2c1122',
          padding: { x: 2, y: 0 },
        })
        .setOrigin(0, 0);

      const resolvedDefIcon = getIconRenderScale(scene, def.iconKey, 20, 0.62);
      const icon = scene.add.image(sx + 2, cy - 4, resolvedDefIcon.key).setScale(resolvedDefIcon.scale);

      const label = scene.add
        .text(sx - slotW / 2 + 2, cy + slotH / 2 - 1, def.shortKo, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '9px',
          color: '#e9dcce',
        })
        .setOrigin(0, 1);

      const countTxt = scene.add
        .text(sx + slotW / 2 - 2, cy + slotH / 2 - 1, '0', {
          fontFamily: UI_FONT, resolution: 2, fontSize: '9.5px',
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

    // Slot 7: Cycle owned primary weapon
    const wx = startX + 6 * (slotW + gap);
    const wBg = scene.add
      .rectangle(wx, cy, slotW, slotH, 0x170d24, 0.9)
      .setStrokeStyle(1.5, 0x6c4c8c)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => callbacks.onCycleWeapon());

    const wKey = scene.add
      .text(wx - slotW / 2 + 2, cy - slotH / 2 + 1, '7', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#9ceeff',
        backgroundColor: '#1b1433',
        padding: { x: 2, y: 0 },
      })
      .setOrigin(0, 0);

    const resolvedWIcon = getIconRenderScale(scene, WEAPON_MAP.iron_default.iconKey, 20, 0.62);
    const wIcon = scene.add.image(wx + 2, cy - 4, resolvedWIcon.key, resolvedWIcon.frame).setScale(resolvedWIcon.scale);
    const wLabel = scene.add
      .text(wx - slotW / 2 + 2, cy + slotH / 2 - 1, '무기', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '9px',
        color: '#cabbe0',
      })
      .setOrigin(0, 1);
    const wCount = scene.add
      .text(wx + slotW / 2 - 2, cy + slotH / 2 - 1, '1', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#9ceeff',
        stroke: '#0d050f',
        strokeThickness: 1,
      })
      .setOrigin(1, 1);

    this.container.add([wBg, wKey, wIcon, wLabel, wCount]);
    this.nodes.push({
      keyNum: 7,
      isWeapon: true,
      bg: wBg,
      keyBadge: wKey,
      icon: wIcon,
      label: wLabel,
      countTxt: wCount,
      flashMs: 0,
    });
  }

  public flashSlot(keyNum: QuickSlotKey): void {
    const node = this.nodes.find((n) => n.keyNum === keyNum);
    if (!node) return;
    node.flashMs = 240;
    node.bg.setFillStyle(0x4a2038, 0.98).setStrokeStyle(2.5, 0xffe066);
  }

  public syncSpells(remainingMs: readonly number[]): void {
    for (const node of this.nodes) {
      const ms = remainingMs[node.keyNum - 1];
      const spell = MAGE_SPELLS[node.keyNum - 1];
      const ready = ms <= 0;
      const label = ready ? '◆' : spellTime(ms);
      if (node.countTxt.text !== label) {
        node.countTxt.setText(label).setColor(ready ? '#ffe5a5' : '#c9c3d5');
      }
      node.icon.setAlpha(ready ? 1 : 0.33);
      if (node.flashMs <= 0) {
        node.bg.setFillStyle(ready ? 0x101626 : 0x100d18, 0.93);
        node.bg.setStrokeStyle(1.5, ready ? spell.tint : 0x534360);
      }
    }
  }

  public sync(
    items: Array<{ id: RingItemId; count: number }>,
    equippedWeaponId: WeaponId,
    ownedWeaponCount: number,
    daggerCooldownMs = 0,
    hammerCooldownMs = 0
  ): void {
    for (const node of this.nodes) {
      if (node.isWeapon) {
        const wDef = WEAPON_MAP[equippedWeaponId] ?? WEAPON_MAP.iron_default;
        applyIconToImage(this.scene, node.icon, wDef.iconKey, 20, 0.62);
        node.countTxt.setText(ownedWeaponCount > 1 ? `↻${ownedWeaponCount}` : '1');
        node.countTxt.setColor(ownedWeaponCount > 1 ? '#7effa8' : '#8a829c');
        node.icon.setAlpha(1);
        if (node.flashMs <= 0) {
          node.bg.setStrokeStyle(1.5, wDef.rarityColor);
        }
      } else if (node.itemId) {
        const entry = items.find((it) => it.id === node.itemId);
        const count = entry?.count ?? 0;
        const cdMs = node.itemId === 'dagger' ? daggerCooldownMs : node.itemId === 'war_hammer' ? hammerCooldownMs : 0;
        if (cdMs > 0) {
          node.countTxt.setText((Math.ceil(cdMs / 100) / 10).toFixed(1)).setColor('#ffc78c');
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
