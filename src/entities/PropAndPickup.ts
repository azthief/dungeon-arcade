import { setUrn } from '../graphics/FixtureArt';
import Phaser from 'phaser';
import { ChestTrapType, PickupType, PropType, WeaponId } from '../types/game';
import { WEAPON_MAP } from '../data/weapons';
import { resolvePickupVisual, resolvePropSprite } from '../assets/AssetManifest';

const TRAP_BADGE_INFO: Record<ChestTrapType, { label: string; color: string; tint: number }> = {
  poison_gas: { label: '⚠ 독가스 함정 [↑/E 해제]', color: '#7dff8a', tint: 0x4cff68 },
  arrow_volley: { label: '⚠ 화살 함정 [↑/E 해제]', color: '#ff96a6', tint: 0xff4c66 },
  fire_blast: { label: '⚠ 폭발 함정 [↑/E 해제]', color: '#ffb85c', tint: 0xff7b24 },
};

// A chest owns only the drops it released, even when other loot lands on top of it.
export class OpenChest {
  public empty = false;
  private remaining = 0;

  constructor(
    private readonly sprite: Phaser.GameObjects.Sprite,
    private readonly grandGlow?: Phaser.GameObjects.Ellipse
  ) {
    this.grandGlow?.setFillStyle(0xffe066, 0.14);
    this.render();
  }

  public addDrop(): void {
    this.remaining++;
  }

  public collectDrop(): void {
    if (--this.remaining === 0) this.setEmpty();
  }

  public setEmpty(): void {
    if (this.empty) return;
    this.empty = true;
    if (this.grandGlow) {
      this.sprite.scene.tweens.killTweensOf(this.grandGlow);
      this.grandGlow.setVisible(false);
    }
    this.render();
  }

  private render(): void {
    const art = resolvePropSprite(
      this.sprite.scene,
      this.empty ? 'pickup_chest_empty' : 'pickup_chest_open',
      this.grandGlow ? 'prop_grand_chest' : 'prop_chest',
      this.grandGlow ? 70 : undefined,
      0.92
    );
    this.sprite
      .setTexture(art.textureKey, art.isExternal ? 0 : this.empty ? 2 : 1)
      .setOrigin(art.originX, art.originY)
      .setScale(art.scale);
  }
}

export class DestructibleProp {
  public sprite: Phaser.GameObjects.Sprite;
  public shadow: Phaser.GameObjects.Image;
  public type: PropType;
  public x: number;
  public groundY: number;
  public hp: number;
  public broken = false;
  public openChest?: OpenChest;
  public guaranteedDrop?: PickupType;
  public trap?: ChestTrapType;
  public trapDetected = false;
  public trapDisarmed = false;
  private trapHalo?: Phaser.GameObjects.Image;
  private trapLabel?: Phaser.GameObjects.Text;
  private trapPulse = 0;
  private impact?: Phaser.Tweens.Tween;

  constructor(
    scene: Phaser.Scene,
    type: PropType,
    x: number,
    groundY: number,
    guaranteedDrop?: PickupType,
    trap?: ChestTrapType
  ) {
    this.type = type;
    this.x = x;
    this.groundY = groundY;
    this.guaranteedDrop = guaranteedDrop;
    this.trap = type === 'chest' ? trap : undefined;
    this.hp = type === 'chest' ? 2 : 1;

    const fallbackKey = type === 'chest' ? 'prop_chest' : 'prop_urn';
    const resolved =
      type === 'chest'
        ? resolvePropSprite(scene, 'pickup_chest', fallbackKey, undefined, 0.92)
        : { textureKey: fallbackKey, isExternal: false, scale: 1.0, originX: 0.5, originY: 0.92, displayHeight: 48 };

    this.shadow = scene.add
      .image(x, groundY, 'fx_shadow')
      .setScale(type === 'chest' ? 0.92 : 0.78)
      .setAlpha(0.76)
      .setDepth(groundY - 1);
    this.sprite = scene.add
      .sprite(x, groundY, resolved.textureKey, 0)
      .setOrigin(resolved.originX, resolved.originY)
      .setScale(resolved.scale)
      .setDepth(groundY + 5);
    if (type === 'urn') setUrn(this.sprite, false);
    if (this.trap) {
      const info = TRAP_BADGE_INFO[this.trap];
      this.trapHalo = scene.add
        .image(x, groundY - 22, 'fx_soft_glow')
        .setDisplaySize(54, 42)
        .setTint(info.tint)
        .setAlpha(0.08)
        .setDepth(groundY + 4);
      this.trapLabel = scene.add
        .text(x, groundY - 62, info.label, {
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: info.color,
          backgroundColor: 'rgba(18, 6, 16, 0.88)',
          padding: { x: 5, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(4450)
        .setVisible(false);
    }
  }

  public update(dtSec: number): void {
    if (!this.trap || this.broken || this.trapDisarmed || !this.trapHalo) return;
    this.trapPulse += dtSec;
    if (this.trapDetected) {
      const pulse = 0.28 + 0.14 * Math.sin(this.trapPulse * 7);
      this.trapHalo.setAlpha(pulse).setDisplaySize(72, 54);
      this.trapLabel?.setVisible(true).setY(this.groundY - 62 + Math.sin(this.trapPulse * 4) * 2);
    } else {
      // Subtle lock-clasp warning tell for observant players even without Sylvia
      const wave = Math.sin(this.trapPulse * 2.4);
      this.trapHalo.setAlpha(wave > 0.72 ? 0.24 : 0.04);
    }
  }

  public markTrapDetected(): boolean {
    if (!this.trap || this.broken || this.trapDisarmed || this.trapDetected) return false;
    this.trapDetected = true;
    this.trapLabel?.setVisible(true);
    return true;
  }

  public disarmAndOpen(): boolean {
    if (!this.trap || this.broken || this.trapDisarmed) return false;
    this.trapDisarmed = true;
    this.trapDetected = true;
    this.hideTrapVisuals();
    return this.syncState(0, true, true, true);
  }

  private hideTrapVisuals(): void {
    this.trapHalo?.setVisible(false);
    this.trapLabel?.setVisible(false);
  }

  public takeHit(): boolean {
    return this.syncState(this.hp - 1, this.hp <= 1);
  }

  // Damage is monotonic. Replaying the same snapshot must not repeat the
  // opening effect or turn an already broken urn back into a solid prop.
  public syncState(hp: number, broken: boolean, detected?: boolean, disarmed?: boolean): boolean {
    if (detected && !this.trapDetected) {
      this.trapDetected = true;
      if (!this.broken && !this.trapDisarmed) this.trapLabel?.setVisible(true);
    }
    if (disarmed && !this.trapDisarmed) {
      this.trapDisarmed = true;
      this.hideTrapVisuals();
    }
    if (this.broken || (!broken && hp >= this.hp)) return false;
    this.impact?.stop();
    this.hp = Math.max(0, hp);
    if (this.hp > 0 && !broken) {
      const { sprite } = this;
      sprite.setTintFill(0xffd995);
      this.impact = sprite.scene.tweens.add({
        targets: sprite,
        scaleX: sprite.scaleX * 1.1,
        scaleY: sprite.scaleY * 0.84,
        duration: 64,
        yoyo: true,
        ease: 'Quad.easeOut',
        onYoyo: () => sprite.clearTint(),
        onComplete: () => {
          this.impact = undefined;
        },
      });
      return false;
    }

    this.broken = true;
    this.hp = 0;
    this.hideTrapVisuals();
    this.sprite.clearTint();
    if (this.type === 'chest') {
      this.openChest = new OpenChest(this.sprite);
      this.sprite.setAlpha(0.95);
    } else {
      if (!setUrn(this.sprite, true)) this.sprite.setFrame(1);
      this.sprite.setAlpha(0.8);
      this.shadow.setAlpha(0.48);
    }
    if (this.sprite.visible) this.playBreak();
    return true;
  }

  private playBreak(): void {
    const scene = this.sprite.scene;
    const chest = this.type === 'chest';
    const bits = Array.from({ length: 6 }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const sprite = scene.add
        .image(this.x, this.groundY - 25, chest ? 'fx_loot_glint' : 'fx_urn_chip')
        .setDepth(this.groundY + 7)
        .setScale(0.75);
      return { sprite, dx: side * (14 + 8 * i), lift: 17 + ((i * 13) % 31), spin: side * (3 + i) };
    });
    const cleanup = () => {
      for (const bit of bits) bit.sprite.destroy();
    };
    // One clock drives the whole burst. Pottery falls back to its lane,
    // while treasure sparkles drift upwards and fade before becoming loot.
    this.impact = scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: chest ? 390 : 470,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        const arc = 4 * t * (1 - t);
        for (const { sprite, dx, lift, spin } of bits) {
          const z = chest ? 25 + lift * t + 8 * arc : 25 * (1 - t) + lift * arc;
          sprite
            .setPosition(this.x + dx * t, this.groundY - z)
            .setRotation(t * spin)
            .setScale(chest ? 0.4 + arc * 0.65 : 0.88 - t * 0.28)
            .setAlpha(Math.min(1, (1 - t) * 3));
        }
      },
      onStop: cleanup,
      onComplete: () => {
        cleanup();
        this.impact = undefined;
      },
    });
  }

  public destroy(): void {
    this.impact?.stop();
    this.trapHalo?.destroy();
    this.trapLabel?.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
  }
}

const pickupColors: Record<PickupType, number> = {
  gold: 0xffb42a,
  meat: 0xff7440,
  holy_water_pack: 0x56dfff,
  oil_pack: 0xff8524,
  hammer_pack: 0xf4c85d,
  scroll: 0xca79ff,
  dagger_pack: 0x9ccaff,
  weapon: 0xffce63,
};

export class FieldPickup {
  public sprite: Phaser.GameObjects.Image;
  public shadow: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private glint: Phaser.GameObjects.Image;
  public type: PickupType;
  public weaponId?: WeaponId;
  public goldValue: number;
  public x: number;
  public groundY: number;
  public z = 22;
  public vz = 210;
  public active = true;
  private readonly chest?: OpenChest;
  private bobTime = 0;
  private shadowBaseScale = 0.55;

  constructor(
    scene: Phaser.Scene,
    type: PickupType,
    x: number,
    groundY: number,
    options?: { weaponId?: WeaponId; goldValue?: number; chest?: OpenChest }
  ) {
    this.type = type;
    this.weaponId = options?.weaponId;
    this.goldValue = options?.goldValue ?? 150;
    this.chest = options?.chest;
    this.chest?.addDrop();
    this.x = x;
    this.groundY = groundY;

    let fallbackKey = 'pickup_gold';
    if (type === 'weapon' && this.weaponId) {
      fallbackKey = WEAPON_MAP[this.weaponId]?.iconKey ?? 'icon_weapon_storm';
    } else if (type !== 'weapon') {
      const keyMap: Record<Exclude<PickupType, 'weapon'>, string> = {
        gold: 'pickup_gold',
        meat: 'pickup_meat',
        scroll: 'pickup_scroll',
        dagger_pack: 'pickup_dagger_pack',
        holy_water_pack: 'pickup_holy_water_pack',
        oil_pack: 'pickup_oil_pack',
        hammer_pack: 'pickup_hammer_pack',
      };
      fallbackKey = keyMap[type];
    }

    const resolved = resolvePickupVisual(scene, type, fallbackKey, type === 'weapon' ? 1.2 : 1.0);
    this.shadowBaseScale = type === 'weapon' ? 0.66 : type === 'gold' || type === 'meat' ? 0.58 : 0.5;
    this.shadow = scene.add
      .image(x, groundY, 'fx_shadow')
      .setScale(this.shadowBaseScale)
      .setAlpha(0.74)
      .setDepth(groundY - 1);
    const tint = type === 'weapon' && options?.weaponId ? WEAPON_MAP[options.weaponId]?.rarityColor : undefined;
    this.glow = scene.add
      .image(x, groundY - this.z - 16, 'fx_soft_glow')
      .setTint(tint ?? pickupColors[type])
      .setDepth(groundY + 7);
    this.glint = scene.add.image(x, groundY - this.z - 28, 'fx_loot_glint').setDepth(groundY + 9);
    this.sprite = scene.add
      .image(x, groundY - this.z, resolved.textureKey, resolved.frame)
      .setOrigin(resolved.originX, resolved.originY)
      .setScale(resolved.scale)
      .setDepth(groundY + 8);
    this.render(0);
  }

  public update(dtSec: number): void {
    if (!this.active) return;
    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dtSec;
      this.vz -= 780 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
      }
    }
    this.render(dtSec);
  }

  // Guests interpolate the host's xyz instead of applying launch gravity twice.
  public render(dtSec: number): void {
    this.bobTime += dtSec;
    const hover = this.z < 0.5 ? Math.sin(this.bobTime * 5) * 2.5 : 0;
    const x = Math.round(this.x);
    const py = Math.round(this.groundY - this.z - hover);
    this.sprite.setPosition(x, py);
    const zRatio = Phaser.Math.Clamp(1 - (this.z + Math.max(0, hover)) / 180, 0.45, 1);
    this.shadow.setPosition(x, Math.round(this.groundY)).setScale(this.shadowBaseScale * zRatio);
    const rare = this.type === 'weapon';
    const pulse = Math.sin(this.bobTime * 5 + x * 0.1);
    this.glow
      .setPosition(x, py - 16)
      .setScale(rare ? 0.85 : 0.63)
      .setAlpha((rare ? 0.64 : 0.4) + pulse * 0.1);
    const cycle = (this.bobTime * 0.68 + Math.abs(x) * 0.013) % 1;
    const gleam = Math.sin(Math.min(1, cycle * 4) * Math.PI);
    this.glint.setVisible(gleam > 0.01);
    if (this.glint.visible) {
      this.glint
        .setPosition(x + 9, py - 26)
        .setScale(gleam * (rare ? 0.9 : 0.64))
        .setRotation(cycle * 3);
    }
  }

  public collect(): void {
    if (!this.active) return;
    this.chest?.collectDrop();
    this.destroy();
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.sprite.destroy();
    this.shadow.destroy();
    this.glow.destroy();
    this.glint.destroy();
  }
}
