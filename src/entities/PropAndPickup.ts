import Phaser from 'phaser';
import { PickupType, PropType, WeaponId } from '../types/game';
import { WEAPON_MAP } from '../data/weapons';

export class DestructibleProp {
  public sprite: Phaser.GameObjects.Sprite;
  public shadow: Phaser.GameObjects.Image;
  public type: PropType;
  public x: number;
  public groundY: number;
  public hp: number;
  public broken = false;
  public guaranteedDrop?: PickupType;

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

    const key = type === 'chest' ? 'prop_chest' : 'prop_urn';
    this.shadow = scene.add.image(x, groundY + 2, 'fx_shadow').setScale(0.85).setDepth(groundY - 1);
    this.sprite = scene.add
      .sprite(x, groundY, key, 0)
      .setOrigin(0.5, 0.92)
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
      this.sprite.setFrame(1);
      this.sprite.setAlpha(0.75);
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

    let texKey = 'pickup_gold';
    if (type === 'weapon' && this.weaponId) {
      texKey = WEAPON_MAP[this.weaponId]?.iconKey ?? 'icon_weapon_storm';
    } else if (type !== 'weapon') {
      const keyMap: Record<Exclude<PickupType, 'weapon'>, string> = {
        gold: 'pickup_gold',
        meat: 'pickup_meat',
        scroll: 'pickup_scroll',
        dagger_pack: 'pickup_dagger_pack',
        holy_water_pack: 'pickup_holy_water_pack',
      };
      texKey = keyMap[type];
    }

    this.shadow = scene.add.image(x, groundY + 2, 'fx_shadow').setScale(type === 'weapon' ? 0.65 : 0.5).setDepth(groundY - 1);
    if (type === 'weapon' && this.weaponId) {
      const wDef = WEAPON_MAP[this.weaponId];
      this.glow = scene.add
        .circle(x, groundY - this.z - 12, 22, wDef.rarityColor, 0.28)
        .setStrokeStyle(2, wDef.rarityColor, 0.85)
        .setDepth(groundY + 7);
    }
    this.sprite = scene.add
      .image(x, groundY - this.z, texKey)
      .setOrigin(0.5, 0.85)
      .setScale(type === 'weapon' ? 1.2 : 1.0)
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
    const hover = this.z === 0 ? Math.sin(this.bobTime * 5) * 3 : 0;
    const py = Math.round(this.groundY - this.z - hover);
    this.sprite.setPosition(Math.round(this.x), py);
    if (this.glow) {
      this.glow.setPosition(Math.round(this.x), py - 14);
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
