import Phaser from 'phaser';
import { getAssetManifest, finalizeManifestTextures, queueManifestPhaserLoads, resolvePublicAssetUrl } from './AssetManifest';
import { preloadRoutes } from '../graphics/RouteScenery';
import { preloadBossArt } from '../graphics/boss/BossArtwork';
import { stageEnemies, laterEnemies } from './StageEnemies';
import { registerSpellArt, loadSpellArt } from '../graphics/fx/SpellArt';
import { eyeTexture, sealTexture, trailTexture } from '../graphics/fx/CultistEye';
import { webTexture, silkTexture, burstTexture } from '../graphics/fx/MagmaWeb';
import { houndArt } from '../graphics/fx/HoundOrb';
import { trapArt } from '../graphics/fx/TrapArrow';
import { lichArt } from '../graphics/fx/LichSkull';
import { ossianArt } from '../graphics/fx/OssianSkull';
import { carmillaArt } from '../graphics/fx/CarmillaWave';
import { ignisArt } from '../graphics/fx/IgnisWave';
import { ignisOrbArt } from '../graphics/fx/IgnisOrb';
import { vesperArt } from '../graphics/boss/StormEye';
import { ashvaelArt } from '../graphics/fx/AshvaelSlash';
import { registerFixtureArt, loadFixtureArt } from '../graphics/FixtureArt';
import { ventFrames } from '../graphics/fx/FurnaceTrap';
import type { StageDefinition } from '../data/stages';
import type { ClassId } from '../types/game';
import { ARMORY_URL } from '../data/weapons';

// The texture manager is shared by every scene. Only queue missing textures,
// including when resuming the campaign after a secret room or a new run.
export function loadStageAssets(scene: Phaser.Scene, stage: StageDefinition, heroes: Set<ClassId>) {
  const enemies = stageEnemies(stage);
  queueManifestPhaserLoads(scene, getAssetManifest(), heroes, stage.id, enemies);
  const spells: string[] = [];
  const vents = new Set<string>();
  for (const { type } of stage.hazards) {
    if (type === 'flame_vent') vents.add('vent_fire');
    if (type === 'lava_geyser' || type === 'molten_slag') vents.add('vent_magma');
  }
  for (const key of vents) {
    if (!scene.textures.exists(key)) {
      scene.load.spritesheet(key, resolvePublicAssetUrl('assets/fixtures/' + key + '.webp'), ventFrames);
    }
  }
  if (enemies.has('cultist')) spells.push(eyeTexture, sealTexture, trailTexture);
  if (enemies.has('magma_spider')) spells.push(webTexture, silkTexture, burstTexture);
  if (enemies.has('hellhound')) spells.push(houndArt.orb, houndArt.trail, houndArt.burst);
  if (stage.props.some(prop => prop.trap === 'arrow_volley')) spells.push(trapArt.bolt, trapArt.burst);
  if (stage.bossType === 'lich') spells.push(lichArt.skull, lichArt.trail, lichArt.seal);
  if (stage.bossType === 'ossian') spells.push(ossianArt.skull, ossianArt.trail, ossianArt.rift);
  if (stage.bossType === 'carmilla') spells.push(carmillaArt.wave, carmillaArt.trail, carmillaArt.seal);
  if (stage.bossType === 'ignis') spells.push(...Object.values(ignisArt), ...Object.values(ignisOrbArt));
  if (stage.bossType === 'vesper') spells.push(...Object.values(vesperArt));
  if (stage.bossType === 'ashvael') spells.push(...Object.values(ashvaelArt));
  for (const key of spells) {
    if (!scene.textures.exists(key)) scene.load.image(key, resolvePublicAssetUrl('assets/spells/' + key + '.webp'));
  }
  if (!scene.textures.exists('armory')) {
    scene.load.spritesheet('armory', resolvePublicAssetUrl(ARMORY_URL), { frameWidth: 256, frameHeight: 256 });
  }
  if ((stage.stageMechanic === 'catacombs_darkness' || stage.id === 'stage1') && !scene.textures.exists('rolling_bones')) {
    scene.load.image('rolling_bones', resolvePublicAssetUrl('assets/monsters/rolling_bones.webp'));
  }
  if (stage.bossType === 'crimson_dragon') {
    preloadBossArt(scene, 'crimson_dragon');
  }
  loadSpellArt(scene);
  loadFixtureArt(scene, stage.id === 'stage1' || stage.id === 'stage2a');
}

// Begin the next downloads once the player has control. They are not needed
// until after at least one wave. Arena and secret rooms have no passages.
export function streamLaterEncounters(scene: Phaser.Scene, stage: StageDefinition) {
  const manifest = getAssetManifest();
  preloadRoutes(scene, stage.id);
  queueManifestPhaserLoads(scene, manifest, new Set(), stage.id, laterEnemies(stage), true);
  const forms = {
    malakor: null, lich: 'lich', ossian: 'ossian', carmilla: 'arachne',
    ignis: 'ignis', vesper: 'vesper', ashvael: 'archdemon', crimson_dragon: 'crimson_dragon',
  } as const;
  const form = forms[stage.bossType];
  if (form) preloadBossArt(scene, form);
  if (!scene.load.list.size) return;
  scene.load.once('complete', () => finalizeManifestTextures(scene, manifest));
  scene.load.start();
}

export function registerStageAssets(scene: Phaser.Scene, localHero: ClassId) {
  // A shared chest shows each party member the weapon they can pick up.
  scene.data.set('armoryHero', localHero);
  finalizeManifestTextures(scene, getAssetManifest());
  registerSpellArt(scene);
  registerFixtureArt(scene);
  for (const key of ['vent_fire', 'vent_magma']) {
    if (scene.textures.exists(key)) scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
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
