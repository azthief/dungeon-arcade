import Phaser from 'phaser';
import { getAssetManifest, finalizeManifestTextures, queueManifestPhaserLoads, resolvePublicAssetUrl } from './AssetManifest';
import { registerSpellArt, loadSpellArt } from '../graphics/fx/SpellArt';
import { registerFixtureArt, loadFixtureArt } from '../graphics/FixtureArt';
import type { StageDefinition } from '../data/stages';
import type { ClassId } from '../types/game';

export function stageEnemies(stage: StageDefinition) {
  const kinds = new Set<string>([stage.bossType, 'shadow_thief']);
  for (const wave of stage.waves) for (const spawn of wave.spawns) kinds.add(spawn.type);
  for (const door of stage.secretDoors) for (const enemy of door.enemies) kinds.add(enemy.type);
  if (stage.gimmicks.some(g => g.type === 'blood_altar')) {
    kinds.add('blood_bat');
    kinds.add('cultist');
  }
  if (stage.bossType === 'ossian') ['ghoul', 'wraith', 'blood_bat'].forEach(k => kinds.add(k));
  if (stage.bossType === 'carmilla') kinds.add('blood_bat');
  if (stage.bossType === 'ashvael') kinds.add('wraith');
  return kinds;
}

// The texture manager is shared by every scene. Only queue missing textures,
// including when resuming the campaign after a secret room or a new run.
export function loadStageAssets(scene: Phaser.Scene, stage: StageDefinition, heroes: Set<ClassId>) {
  queueManifestPhaserLoads(scene, getAssetManifest(), heroes, stage.id, stageEnemies(stage));
  loadSpellArt(scene);
  loadFixtureArt(scene);
}

export function registerStageAssets(scene: Phaser.Scene) {
  finalizeManifestTextures(scene, getAssetManifest());
  registerSpellArt(scene);
  registerFixtureArt(scene);
}

export function stageLoadingScreen(scene: Phaser.Scene, stage: StageDefinition) {
  if (scene.load.list.size === 0) return;
  const screen = document.createElement('div');
  screen.className = 'game-loading stage-loading';
  screen.setAttribute('role', 'status');
  screen.style.backgroundImage =
    'linear-gradient(#0e0613ad,#100812f5),url("' + resolvePublicAssetUrl('assets/procession/bastion.webp') + '")';
  screen.innerHTML = '<span></span><strong></strong><progress max="100" value="0"></progress><small></small>';
  screen.querySelector('span')!.textContent = stage.stageCode;
  screen.querySelector('strong')!.textContent = stage.titleKo;
  const bar = screen.querySelector('progress')!;
  const label = screen.querySelector('small')!;
  const progress = (ratio: number) => {
    bar.value = Math.round(100 * ratio);
    label.textContent = '전투 준비 중  ' + bar.value + '%';
  };
  progress(0);
  document.getElementById('game-shell')?.append(screen);
  const cleanup = () => {
    scene.load.off('progress', progress);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    screen.remove();
  };
  scene.load.on('progress', progress);
  scene.load.once('complete', cleanup);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
}
