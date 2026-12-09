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
  private usingExternalChest = false;

  constructor(
    scene: Phaser.Scene,
    type: PropType,
    x: number,
    groundY: number,
    guaranteedDrop?: PickupType
  ) {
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
    this.usingExternalChest = type === 'chest' && resolved.isExternal;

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
  }

  public takeHit(): boolean {
    if (this.broken) return false;
    this.hp--;
    this.sprite.setTintFill(0xffffff);
    this.sprite.scene.time.delayedCall(70, () => {
      if (this.sprite.active) this.sprite.clearTint();
    });
    if (this.hp <= 0) {
      this.broken = true;
      if (this.usingExternalChest) {
        const opened = resolvePropSprite(this.sprite.scene, 'pickup_chest_open', 'prop_chest', undefined, 0.92);
        if (opened.isExternal) {
          this.sprite
            .setTexture(opened.textureKey, 0)
            .setOrigin(opened.originX, opened.originY)
            .setScale(opened.scale)
            .setAlpha(0.95);
        } else {
          this.sprite.setAlpha(0.72);
        }
      } else {
        this.sprite.setFrame(1);
        this.sprite.setAlpha(0.75);
      }
      return true;
    }
    return false;
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}

export class FieldPickup {
  public sprite: Phaser.GameObjects.Image;
  public shadow: Phaser.GameObjects.Image;
  public glow?: Phaser.GameObjects.Arc;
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
    if (type === 'weapon' && this.weaponId) {
      const wDef = WEAPON_MAP[this.weaponId];
      this.glow = scene.add
        .circle(x, groundY - this.z - 16, 22, wDef.rarityColor, 0.28)
        .setStrokeStyle(2, wDef.rarityColor, 0.85)
        .setDepth(groundY + 7);
    }
    this.sprite = scene.add
      .image(x, groundY - this.z, resolved.textureKey)
      .setOrigin(resolved.originX, resolved.originY)
      .setScale(resolved.scale)
      .setDepth(groundY + 8);
  }

  public update(dtSec: number): void {
    if (!this.active) return;
    this.bobTime += dtSec;
    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dtSec;
      this.vz -= 780 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
      }
    }
    const hover = this.z === 0 ? Math.sin(this.bobTime * 5) * 2.5 : 0;
    const py = Math.round(this.groundY - this.z - hover);
    this.sprite.setPosition(Math.round(this.x), py);
    const zRatio = Phaser.Math.Clamp(1 - (this.z + Math.max(0, hover)) / 180, 0.45, 1);
    this.shadow.setPosition(Math.round(this.x), Math.round(this.groundY)).setScale(this.shadowBaseScale * zRatio);
    if (this.glow) {
      this.glow.setPosition(Math.round(this.x), py - 16);
      this.glow.setScale(0.92 + Math.sin(this.bobTime * 6) * 0.14);
    }
  }

  public destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.sprite.destroy();
    this.shadow.destroy();
    this.glow?.destroy();
  }
}
