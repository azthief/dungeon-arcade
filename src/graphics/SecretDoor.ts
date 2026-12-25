import Phaser from 'phaser';
import { resolveSecretDoorSprite, type SecretDoorVisualState } from '../assets/AssetManifest';
import { drawHudPlate, UI_FONT } from '../systems/BattleHud';

export function doorPrompt(scene: Phaser.Scene, x: number, y: number, label: string, color: string) {
  const text = scene.add.text(0, 0, label, {
    fontFamily: UI_FONT, resolution: 2, fontSize: '13px', fontStyle: 'bold', color,
  }).setOrigin(0.5);
  const plate = scene.add.graphics();
  const half = Math.ceil(text.width / 2) + 16;
  drawHudPlate(plate, -half, -13, half * 2, 26);
  return scene.add.container(Math.max(half + 6, x), y, [plate, text]).setDepth(4500).setVisible(false);
}

// The two paintings share a silhouette. Fade just the open passage over the
// closed door so the stone jambs stay fixed even when a hero steps back.
export function mountSecretDoor(scene: Phaser.Scene, x: number, y: number, returning = false) {
  const activeArt = resolveSecretDoorSprite(scene, 'active', 146);
  const sealedArt = resolveSecretDoorSprite(scene, 'sealed', 146);
  const frame = (art: typeof activeArt, depth: number) => {
    return scene.add.sprite(x, y, art.textureKey, art.frameIndex)
      .setOrigin(art.originX, art.originY).setScale(art.scale).setDepth(depth);
  };
  const closed = frame(activeArt, 13);
  const passage = frame(resolveSecretDoorSprite(scene, 'open', 146), 14).setAlpha(0);
  const h = closed.displayHeight;
  const w = closed.displayWidth;
  const light = (dx: number, dy: number, width: number, height: number, tint: number, depth = 15) =>
    scene.add.image(x + dx, y + dy, 'fx_soft_glow').setDisplaySize(width, height)
      .setTint(tint).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);

  scene.add.image(x, y + 3, 'fx_soft_glow').setDisplaySize(w * 1.45, 24)
    .setTint(0x050208).setAlpha(0.8).setDepth(10);
  const halo = light(0, -h * 0.46, w * 1.6, h * 1.25, 0xd9365e, 12);
  const spill = light(0, 9, w, 33, 0xff8436, 11);
  const seam = light(0, -h * 0.33, 16, h * 0.69, 0xff9a3c);
  const crest = light(0, -h * 0.82, 42, 42, 0xff3e20);
  const torches = [-1, 1].map(side => {
    const flame = light(side * w * 0.353, -h * 0.49, 45, 46, 0xff9b35).setAlpha(0.32);
    scene.tweens.add({
      targets: flame, alpha: 0.56, scaleY: flame.scaleY * 1.18, duration: 310 + side * 63,
      ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
    });
    return flame;
  });
  const lamps = [halo, spill, seam, crest, ...torches];
  scene.tweens.add({
    targets: [crest, halo], alpha: { from: 0.14, to: 0.38 }, duration: 1050,
    ease: 'Sine.easeInOut', yoyo: true, repeat: -1,
  });

  let state: SecretDoorVisualState;
  function setState(next: SecretDoorVisualState) {
    if (next === state) return;
    state = next;
    const sealed = state === 'sealed';
    const open = state === 'open';
    lamps.forEach(lamp => lamp.setVisible(!sealed));
    scene.tweens.killTweensOf(passage);
    const art = sealed ? sealedArt : activeArt;
    closed.setTexture(art.textureKey, art.frameIndex).setScale(art.scale)
      .setOrigin(art.originX, art.originY).clearTint();
    if (sealed) {
      if (art.isExternal) closed.setTint(art.textureKey === activeArt.textureKey ? 0x817789 : 0xc1becf);
      passage.setAlpha(0);
      return;
    }
    const color = returning ? 0x60ffbc : 0xffc45c;
    halo.setTint(open ? color : 0xd9365e);
    spill.setTint(open ? color : 0xff8436).setAlpha(open ? 0.68 : 0.28)
      .setDisplaySize(w * (open ? 1.35 : 0.82), open ? 46 : 24);
    seam.setTint(open ? color : 0xff9a3c).setAlpha(open ? 0.39 : 0.25)
      .setDisplaySize(open ? w * 0.48 : 16, h * 0.69);
    if (open || passage.alpha > 0) {
      scene.tweens.add({ targets: passage, alpha: open ? 1 : 0, duration: 165, ease: 'Sine.easeOut' });
    }
  }
  setState(returning ? 'sealed' : 'active');
  return { get state() { return state; }, top: y - h, setState };
}
