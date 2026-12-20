import { setUrn } from '../graphics/FixtureArt';
import Phaser from 'phaser';
import { PickupType, PropType, WeaponId } from '../types/game';
import { WEAPON_MAP } from '../data/weapons';
import { resolvePickupVisual, resolvePropSprite } from '../assets/AssetManifest';

export class DestructibleProp {
  public sprite: Phaser.GameObjects.Sprite;
  public shadow: Phaser.GameObjects.Image;
  public type: PropType;
  public x: number;
  public groundY: number;
  public hp: number;
  public broken = false;
  public guaranteedDrop?: PickupType;
  private impact?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, type: PropType, x: number, groundY: number, guaranteedDrop?: PickupType) {
    this.type = type;
    this.x = x;
    this.groundY = groundY;
    this.guaranteedDrop = guaranteedDrop;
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
  }

  public takeHit(): boolean {
    return this.syncState(this.hp - 1, this.hp <= 1);
  }

  // Damage is monotonic. Replaying the same snapshot must not repeat the
  // opening effect or turn an already broken urn back into a solid prop.
  public syncState(hp: number, broken: boolean): boolean {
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
    this.sprite.clearTint();
    if (this.type === 'chest') {
      const open = resolvePropSprite(this.sprite.scene, 'pickup_chest_open', 'prop_chest', undefined, 0.92);
      this.sprite
        .setTexture(open.textureKey, open.isExternal ? 0 : 1)
        .setOrigin(open.originX, open.originY)
        .setScale(open.scale)
        .setAlpha(0.95);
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
    this.sprite.destroy();
    this.shadow.destroy();
  }
}

const pickupColors: Record<PickupType, number> = {
  gold: 0xffb42a,
  meat: 0xff7440,
  holy_water_pack: 0x56dfff,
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
  private bobTime = 0;
  private shadowBaseScale = 0.55;

  constructor(
    scene: Phaser.Scene,
    type: PickupType,
    x: number,
    groundY: number,
    options?: { weaponId?: WeaponId; goldValue?: number }
  ) {
    this.type = type;
    this.weaponId = options?.weaponId;
    this.goldValue = options?.goldValue ?? 150;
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

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.sprite.destroy();
    this.shadow.destroy();
    this.glow.destroy();
    this.glint.destroy();
  }
}
