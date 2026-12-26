import Phaser from 'phaser';
import type { SecretDoorVisualState } from '../assets/AssetManifest';
import { type CathedralSecrets, type SecretSite, hatchY } from '../systems/CathedralSecrets';
import { fixtureSprite } from './FixtureArt';
import { doorPrompt } from './SecretDoor';

const signs = {
  keeper: { w: 79, h: 128, text: '종지기 구출  ·  자물쇠 타격', light: 0xffc54c },
  wall: { w: 140, h: 146, text: '카르그  ·  금 간 벽 타격', light: 0xff601d },
  spirit: { w: 95, h: 120, text: '아즈라엘  ·  철퇴로 정화', light: 0x6efbff },
  seal: { w: 64, h: 84, text: '뼈바위를 봉인석으로 유도하라', light: 0xff5ddc },
};

function landmark(scene: Phaser.Scene, point: SecretSite) {
  const { kind, x, y } = point;
  if (kind === 'shade') {
    // Project the same carved frame and clapper towards the foreground.
    const supports = fixtureSprite(scene, 'arch', x - 42, y - 94, 110, 138)?.setDepth(16)
      .setFlipY(true).setOrigin(0.5, 0).setTintFill(0x10081c).setAlpha(0.63).setAngle(-24);
    const shadow = fixtureSprite(scene, 'bell', x - 3, y - 9, 51, 62)?.setDepth(17)
      .setFlipY(true).setTintFill(0x0d041b).setAlpha(0.85).setAngle(-24);
    const glint = scene.add.image(x, y, 'fx_soft_glow').setDepth(18)
      .setTint(0xde4489).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(89, 53);
    return {
      point,
      update: (_near: boolean, released: boolean) => glint.setVisible(released),
      destroy() { shadow?.destroy(); glint.destroy(); supports?.destroy(); },
    };
  }
  const { w, h, light, text } = signs[kind];
  const depth = kind === 'wall' ? 18 : y - 3;
  const shade = scene.add.image(x, y, 'fx_soft_glow').setDisplaySize(w * 1.4, 31)
    .setTintFill(0x080310).setDepth(depth - 1);
  const art = fixtureSprite(scene, kind, x, y, w, h)?.setDepth(depth).setOrigin(0.5, 1);
  const glow = scene.add.image(x, y - h * (kind === 'keeper' ? 0.11 : 0.43), 'fx_soft_glow')
    .setTint(light).setDisplaySize(w * 0.77, w * 0.7).setDepth(depth + 1).setBlendMode(Phaser.BlendModes.ADD);
  const pulse = scene.tweens.add({
    targets: glow, alpha: { from: 0.16, to: 0.49 }, duration: 720, yoyo: true, repeat: -1,
  });
  const drift = kind === 'spirit' && art ? scene.tweens.add({
    targets: art, y: y - 13, duration: 1300, ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
  }) : undefined;
  const label = doorPrompt(scene, x, y - h - 26, text, kind === 'seal' ? '#ffc6fc' : '#fff2c1');
  return {
    point,
    update: (near: boolean) => label.setVisible(near),
    destroy() { pulse.stop(); drift?.stop(); glow.destroy(); label.destroy(); art?.destroy(); shade.destroy(); },
  };
}

export class SecretLandmarks {
  private art: ReturnType<typeof landmark>[] = [];

  constructor(private scene: Phaser.Scene, private secrets: CathedralSecrets) {
    this.refresh();
  }

  refresh() {
    for (const node of this.art) node.destroy();
    this.art = this.secrets.sites.filter(p => this.secrets.available(p)).map(p => landmark(this.scene, p));
  }

  update(x: number, y: number, released: boolean) {
    for (const node of this.art) {
      const p = node.point;
      const near = Math.abs(x - p.x) < (p.kind === 'seal' ? 295 : 164) && Math.abs(y - p.y) < 120;
      node.update(near, released);
    }
  }
}

// Sylvia's trap opens in the floor, distinct from the wall portals.
export function mountHatch(scene: Phaser.Scene, x: number) {
  const glow = scene.add.image(x, hatchY, 'fx_soft_glow').setDepth(16)
    .setTint(0x54dcff).setDisplaySize(163, 90).setBlendMode(Phaser.BlendModes.ADD);
  const rim = fixtureSprite(scene, 'grate', x, hatchY, 122, 67)?.setDepth(17);
  const steps = scene.add.graphics().setDepth(18);
  steps.fillStyle(0x090819).fillEllipse(x, hatchY, 88, 38);
  for (let i = 0; i < 5; i++) {
    const half = 24 - i * 3;
    const sy = hatchY - 10 + i * 5;
    steps.lineStyle(2, 0x69d6f6, 1 - i * 0.19).lineBetween(x - half, sy, x + half, sy);
  }
  let state: SecretDoorVisualState = 'active';
  function setState(next: SecretDoorVisualState) {
    state = next;
    glow.setAlpha(next === 'open' ? 1 : next === 'sealed' ? 0 : 0.56);
    steps.setVisible(next !== 'sealed');
    rim?.setTint(next === 'sealed' ? 0x817785 : 0xb7efff);
  }
  setState(state);
  return { top: hatchY - 65, get state() { return state; }, setState };
}
