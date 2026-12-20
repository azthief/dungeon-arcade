import Phaser from 'phaser';
import { ClassId, RingItemId, RingSlotState, WeaponId } from '../types/game';
import { getWeapon } from '../data/weapons';
import { soundEngine } from '../audio/SoundEngine';
import { getIconRenderScale } from '../assets/AssetManifest';
import { MAGE_SPELLS, spellCooldown, spellTime } from '../data/mageSpells';
import { spellImage } from '../graphics/fx/SpellArt';

export class RingMenuUI {
  private scene: Phaser.Scene;
  private container: Phaser.GameObjects.Container;
  private ringGfx: Phaser.GameObjects.Graphics;
  private slotNodes: Array<{
    bg: Phaser.GameObjects.Arc;
    icon: Phaser.GameObjects.Image;
    iconBaseScale: number;
    iconBaseScaleY: number;
    countText: Phaser.GameObjects.Text;
  }> = [];
  private labelBg: Phaser.GameObjects.Rectangle;
  private titleText: Phaser.GameObjects.Text;
  private descText: Phaser.GameObjects.Text;
  private hintText: Phaser.GameObjects.Text;
  private itemSlots: RingSlotState[] = [];
  private weaponSlots: RingSlotState[] = [];
  private slots: RingSlotState[] = [];
  private selectedIndex = 0;
  private open = false;
  private openedBy: 'tab' | 'q' | 'e' | null = null;
  private openGuardFrames = 0;
  private daggerTenths = 0;
  private hammerTenths = 0;
  private classId: ClassId = 'paladin';
  private spellCooldowns: readonly number[] = [];
  private spellTenths: number[] = [];
  private animAngle = 0;
  private targetAngle = 0;
  private expandProgress = 0;

  constructor(
    scene: Phaser.Scene,
    initialItemSlots: RingSlotState[],
    ownedWeapons: WeaponId[] = ['iron_default'],
    equippedWeaponId: WeaponId = 'iron_default',
    classId: ClassId = 'paladin'
  ) {
    this.scene = scene;
    this.itemSlots = initialItemSlots.map((s) => ({ ...s, kind: 'item' }));

    this.container = scene.add.container(0, 0).setDepth(5000).setVisible(false);
    this.ringGfx = scene.add.graphics();
    this.container.add(this.ringGfx);

    this.labelBg = scene.add
      .rectangle(0, 118, 332, 62, 0x120814, 0.95)
      .setStrokeStyle(1.5, 0xd4a454);
    this.titleText = scene.add
      .text(0, 99, '', {
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#ffe39e',
      })
      .setOrigin(0.5);
    this.descText = scene.add
      .text(0, 117, '', {
        fontSize: '10.5px',
        color: '#dfd0c4',
      })
      .setOrigin(0.5);
    this.hintText = scene.add
      .text(0, 136, '', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#9ce6ff',
      })
      .setOrigin(0.5);

    this.container.add([this.labelBg, this.titleText, this.descText, this.hintText]);
    this.syncWeapons(ownedWeapons, equippedWeaponId, classId);
  }

  public syncWeapons(ownedWeapons: WeaponId[], equippedWeaponId: WeaponId, classId: ClassId): void {
    this.classId = classId;
    const prevSelectedId = this.slots[this.selectedIndex]?.id;
    const uniqueWeapons: WeaponId[] = ownedWeapons.includes('iron_default')
      ? [...new Set(ownedWeapons)]
      : ['iron_default', ...new Set(ownedWeapons)];

    this.weaponSlots = uniqueWeapons.map((wId) => {
      const def = getWeapon(wId, classId);
      const equipped = wId === equippedWeaponId;
      return {
        id: wId,
        kind: 'weapon',
        weaponId: wId,
        equipped,
        rarityHex: def.rarityHex,
        nameKo: def.nameKo,
        nameEn: def.nameEn,
        shortDescKo: def.shortDescKo,
        count: 1,
        maxCount: 1,
        iconKey: def.iconKey,
        tint: def.rarityColor,
      };
    });

    const spells: RingSlotState[] = classId === 'mage' ? MAGE_SPELLS.map(spell => ({
      id: spell.id,
      kind: 'spell',
      spellSlot: spell.slot,
      nameKo: spell.nameKo,
      nameEn: spell.nameEn,
      shortDescKo: spell.shortDescKo,
      count: 1,
      maxCount: 1,
      iconKey: spell.icon,
      tint: spell.tint,
    })) : [];
    this.hintText.setText(classId === 'mage'
      ? '[←/→] 회전 · [Tab/Q/E] 닫기 · [J/Enter] 시전/장착'
      : '[←/→] 회전 · [Tab/Q/E] 닫기 · [J/Enter] 사용/장착');
    this.slots = [...spells, ...this.itemSlots, ...this.weaponSlots];
    const keptIdx = prevSelectedId ? this.slots.findIndex((s) => s.id === prevSelectedId) : 0;
    this.selectedIndex = keptIdx >= 0 ? keptIdx : 0;
    this.rebuildSlotNodes();
    this.animAngle = -(this.selectedIndex * Math.PI * 2) / Math.max(1, this.slots.length);
    this.targetAngle = this.animAngle;
    this.refreshTexts();
  }

  private rebuildSlotNodes(): void {
    for (const node of this.slotNodes) {
      node.bg.destroy();
      node.icon.destroy();
      node.countText.destroy();
    }
    this.slotNodes = [];

    this.slots.forEach((slot) => {
      const isWeapon = slot.kind === 'weapon';
      const bg = this.scene.add
        .circle(0, 0, 21, isWeapon ? 0x1e1329 : 0x1a0e1d, 0.93)
        .setStrokeStyle(2, isWeapon ? slot.tint : 0x7e5468);
      let icon: Phaser.GameObjects.Image;
      if (slot.spellSlot) {
        const spell = MAGE_SPELLS[slot.spellSlot - 1];
        icon = spellImage(this.scene, spell.icon, 0, -2, 34, 34);
        if (spell.id === 'frost') icon.setTint(spell.tint);
      } else {
        const resolvedIcon = getIconRenderScale(this.scene, slot.iconKey, 29, 0.95);
        icon = this.scene.add.image(0, -2, resolvedIcon.key, resolvedIcon.frame).setScale(resolvedIcon.scale);
      }
      const countText = this.scene.add
        .text(13, 12, '', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe8a8',
          stroke: '#0c060c',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
      this.container.add([bg, icon, countText]);
      this.slotNodes.push({ bg, icon, iconBaseScale: icon.scaleX, iconBaseScaleY: icon.scaleY, countText });
    });

    // Keep label box on top of slot nodes
    this.container.bringToTop(this.labelBg);
    this.container.bringToTop(this.titleText);
    this.container.bringToTop(this.descText);
    this.container.bringToTop(this.hintText);
  }

  public isOpen(): boolean {
    return this.open;
  }

  public getOpenedBy(): 'tab' | 'q' | 'e' | null {
    return this.openedBy;
  }

  public canAcceptCloseInput(): boolean {
    return this.open && this.openGuardFrames <= 0;
  }

  public getSlots(): RingSlotState[] {
    return this.slots;
  }

  public getItemSlots(): Array<{ id: RingItemId; count: number }> {
    return this.itemSlots.map((s) => ({ id: s.id as RingItemId, count: s.count }));
  }

  public getSelectedSlot(): RingSlotState {
    return this.slots[this.selectedIndex] ?? this.slots[0];
  }

  public openMenu(rotateDir: -1 | 0 | 1 = 0, openedBy: 'tab' | 'q' | 'e' = 'tab'): void {
    if (!this.open) {
      this.open = true;
      this.openedBy = openedBy;
      this.openGuardFrames = 1;
      this.expandProgress = 0.15;
      this.container.setVisible(true);
      soundEngine.playMenuOpen();
    }
    if (rotateDir !== 0) {
      this.rotate(rotateDir);
    } else {
      this.refreshTexts();
    }
  }

  public closeMenu(playSfx = false): void {
    const wasOpen = this.open;
    this.open = false;
    this.openedBy = null;
    this.openGuardFrames = 0;
    this.container.setVisible(false);
    if (wasOpen && playSfx) {
      soundEngine.playMenuTick();
    }
  }

  public rotate(dir: -1 | 1): void {
    const n = this.slots.length;
    if (n <= 0) return;
    this.selectedIndex = (this.selectedIndex + dir + n) % n;
    this.targetAngle -= (dir * Math.PI * 2) / n;
    soundEngine.playMenuTick();
    this.refreshTexts();
  }

  public addItem(id: RingItemId, amount: number): void {
    const slot = this.itemSlots.find((s) => s.id === id);
    if (!slot) return;
    slot.count = Math.min(slot.maxCount, slot.count + amount);
    this.refreshTexts();
  }

  public getItemCount(id: RingItemId): number {
    return this.itemSlots.find((s) => s.id === id)?.count ?? 0;
  }

  public consumeItem(id: RingItemId): boolean {
    const slot = this.itemSlots.find((s) => s.id === id);
    if (!slot || slot.count <= 0) {
      soundEngine.playGuard(false);
      return false;
    }
    slot.count--;
    this.refreshTexts();
    return true;
  }

  public setItemCounts(saved: Array<{ id: RingItemId; count: number }>): void {
    if (!this.itemSlots.length) return;
    for (const s of saved) {
      const slot = this.itemSlots.find((it) => it.id === s.id);
      if (slot) {
        slot.count = Phaser.Math.Clamp(s.count, 0, slot.maxCount);
      }
    }
    this.refreshTexts();
  }

  private refreshTexts(): void {
    this.slots.forEach((slot, i) => {
      const node = this.slotNodes[i];
      if (!node) return;
      if (slot.spellSlot) {
        const ms = this.spellCooldowns[slot.spellSlot - 1] ?? 0;
        node.countText.setText(ms > 0 ? String(Math.ceil(ms / 1000)) : '◆').setColor(ms > 0 ? '#f7c1b7' : '#ffe8a8');
        node.icon.setAlpha(ms > 0 ? 0.35 : 1);
      } else if (slot.kind === 'weapon') {
        const wDef = getWeapon(slot.weaponId ?? 'iron_default', this.classId);
        node.countText.setText(slot.equipped ? 'E' : wDef.atkBonus > 0 ? `+${wDef.atkBonus}` : 'W');
        node.countText.setColor(slot.equipped ? '#7effa8' : wDef.rarityHex);
        node.icon.setAlpha(1);
      } else {
        node.countText.setText(`${slot.count}`);
        node.countText.setColor(slot.count > 0 ? '#ffe8a8' : '#7a5c66');
        node.icon.setAlpha(slot.count > 0 ? 1 : 0.35);
      }
    });
    const cur = this.slots[this.selectedIndex];
    if (cur) {
      if (cur.spellSlot) {
        const ms = this.spellCooldowns[cur.spellSlot - 1] ?? 0;
        const spell = MAGE_SPELLS[cur.spellSlot - 1];
        const staff = this.weaponSlots.find(slot => slot.equipped)?.weaponId ?? 'iron_default';
        const cooldown = spellCooldown(spell, getWeapon(staff, this.classId));
        const status = ms > 0 ? '남은 시간 ' + spellTime(ms) : '재사용 ' + spellTime(cooldown);
        this.titleText.setText(`[${cur.spellSlot}] ${cur.nameKo} · ${status}`).setColor(ms > 0 ? '#ffc78c' : '#ffe39e');
        this.descText.setText(cur.shortDescKo);
      } else if (cur.kind === 'weapon') {
        this.titleText
          .setText(`[무기] ${cur.nameKo}${cur.equipped ? ' (장착 중)' : ''}`)
          .setColor(cur.rarityHex ?? '#ffe39e');
        this.descText.setText(cur.shortDescKo);
      } else if (cur.id === 'dagger' && this.daggerTenths > 0) {
        this.titleText.setText(`${cur.nameKo} (${cur.count}/${cur.maxCount})`).setColor('#ffc78c');
        this.descText.setText(`재사용까지 ${(this.daggerTenths / 10).toFixed(1)}초`);
      } else if (cur.id === 'war_hammer' && this.hammerTenths > 0) {
        this.titleText.setText(`${cur.nameKo} (${cur.count}/${cur.maxCount})`).setColor('#ffc78c');
        this.descText.setText(`재사용까지 ${(this.hammerTenths / 10).toFixed(1)}초`);
      } else {
        this.titleText.setText(`${cur.nameKo} (${cur.count}/${cur.maxCount})`).setColor('#ffe39e');
        this.descText.setText(cur.count > 0 ? `${cur.shortDescKo} [J/Enter 사용]` : '잔여 수량 없음');
      }
    }
  }

  public update(
    anchorX: number,
    anchorY: number,
    realDeltaSec: number,
    daggerCooldownMs = 0,
    spellCooldowns: readonly number[] = [],
    hammerCooldownMs = 0
  ): void {
    if (!this.open) return;
    this.spellCooldowns = spellCooldowns;
    const tenths = Math.ceil(daggerCooldownMs / 100);
    const hTenths = Math.ceil(hammerCooldownMs / 100);
    if (
      tenths !== this.daggerTenths ||
      hTenths !== this.hammerTenths ||
      spellCooldowns.some((ms, i) => Math.ceil(ms / 100) !== this.spellTenths[i])
    ) {
      this.spellTenths = spellCooldowns.map(ms => Math.ceil(ms / 100));
      this.daggerTenths = tenths;
      this.hammerTenths = hTenths;
      this.refreshTexts();
    }

    if (this.openGuardFrames > 0) {
      this.openGuardFrames--;
    }

    const cam = this.scene.cameras.main;
    const clampedX = Phaser.Math.Clamp(anchorX, cam.scrollX + 178, cam.scrollX + cam.width - 178);
    const clampedY = Phaser.Math.Clamp(anchorY - 56, 110, cam.height - 178);
    this.container.setPosition(clampedX, clampedY);

    this.expandProgress = Math.min(1, this.expandProgress + realDeltaSec * 7.5);
    this.animAngle += (this.targetAngle - this.animAngle) * Math.min(1, realDeltaSec * 14);

    const n = this.slots.length;
    const baseRadius = n >= 7 ? 64 : 58;
    const radius = baseRadius * this.expandProgress;
    this.ringGfx.clear();
    this.ringGfx.lineStyle(2, 0xd4a454, 0.55);
    this.ringGfx.strokeCircle(0, 0, radius);
    this.ringGfx.lineStyle(1, 0x9e2440, 0.45);
    this.ringGfx.strokeCircle(0, 0, radius + 7);

    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / n + this.animAngle;
      const sx = Math.cos(angle) * radius;
      const sy = Math.sin(angle) * radius;
      const node = this.slotNodes[i];
      const slot = this.slots[i];
      const isSelected = i === this.selectedIndex;
      const isWeapon = slot.kind === 'weapon';

      node.bg.setPosition(sx, sy);
      node.bg.setScale(isSelected ? 1.2 : 0.9);
      const borderColor = isSelected ? 0xffd56b : isWeapon ? (slot.equipped ? 0x7effa8 : slot.tint) : 0x6b455a;
      const fillColor = isSelected ? 0x3b182a : isWeapon ? 0x20122e : 0x190e1c;
      node.bg.setStrokeStyle(isSelected ? 3 : slot.equipped ? 2.2 : 1.5, borderColor);
      node.bg.setFillStyle(fillColor, 0.95);
      const size = isSelected ? 1.18 : 0.9;
      node.icon.setPosition(sx, sy - 2).setScale(node.iconBaseScale * size, node.iconBaseScaleY * size);
      node.countText.setPosition(sx + 14, sy + 13);
    }
  }
}
