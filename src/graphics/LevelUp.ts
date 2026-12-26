import Phaser from 'phaser';
import { resolvePublicAssetUrl } from '../assets/AssetManifest';
import { soundEngine } from '../audio/SoundEngine';
import { CLASS_MAP } from '../data/classes';
import { levelBonuses, MAX_HERO_LEVEL, xpProgress, type HeroGrowth } from '../systems/HeroProgression';
import type { ClassId } from '../types/game';
import './level-up.css';

function levelArt(classId: ClassId) {
  return resolvePublicAssetUrl('assets/level-up/' + classId + '.webp');
}

// The reveal starts immediately. Warm only the active party's art
// during play, without holding up the stage loader or creating GPU textures.
export function preloadLevelArt(heroes: { classId: ClassId }[]) {
  for (const id of new Set(heroes.map(hero => hero.classId))) {
    const img = new Image();
    img.fetchPriority = 'low';
    img.src = levelArt(id);
  }
}

function element(parent: HTMLElement, style: string, text = '') {
  const el = document.createElement('div');
  el.className = style;
  el.textContent = text;
  parent.append(el);
  return el;
}

function heroPanel(parent: HTMLElement, growth: HeroGrowth, i: number, solo: boolean) {
  const { from, to, xp, startXp, classId, slot } = growth;
  const hero = CLASS_MAP[classId];
  const panel = element(parent, 'rush-hero');
  panel.style.setProperty('--ink', hero.accentHex);
  panel.style.setProperty('--delay', i * 40 + 'ms');
  const art = element(panel, 'rush-art');
  art.dataset.hero = classId;
  const img = document.createElement('img');
  img.addEventListener('error', () => {
    img.src = resolvePublicAssetUrl('assets/procession/' + classId + '.webp');
  }, { once: true });
  img.src = levelArt(classId);
  img.alt = '';
  art.append(img);
  const info = element(panel, 'rush-info');
  const name = element(info, 'rush-name');
  element(name, 'rush-job', solo ? hero.nameKo : 'P' + (slot + 1));
  element(name, '', hero.heroNameKo);
  const change = element(info, 'rush-change');
  element(change, 'rush-old', 'LV. ' + from);
  if (to > from) {
    element(change, 'rush-arrows');
    element(change, 'rush-new', String(to));
  } else {
    if (to === MAX_HERO_LEVEL) element(change, 'rush-same', 'MAX');
  }
  const labels = element(info, 'rush-numbers');
  const earned = element(labels, '');
  const progress = element(labels, '');
  const meter = element(info, 'rush-meter');
  const fill = element(meter, '');
  const stats = element(info, 'rush-stats');
  const before = levelBonuses(from);
  const after = levelBonuses(to);
  if (to > from) {
    const hp = element(stats, '', '최대 HP');
    element(hp, '', '+' + (after.maxHpBonus - before.maxHpBonus));
    const atk = element(stats, '', '공격력');
    element(atk, '', '+' + (after.atkBonus - before.atkBonus));
  }
  const notes: string[] = [];
  if (from < 3 && to >= 3) notes.push('절명타 피해 +15%');
  if (from < 5 && to >= 5) notes.push('공격 속도 +8%');
  if (to === MAX_HERO_LEVEL) notes.push(from === to ? '최고 레벨 유지' : '최고 레벨 달성');
  else if (to === from) {
    const { currentIntoLevel, neededForNext } = xpProgress(xp);
    notes.push('다음 레벨까지 ' + (neededForNext - currentIntoLevel) + ' EXP');
  }
  if (notes.length) element(info, 'rush-note', notes.join('  ·  '));

  // Roll through every crossed threshold, including multiple levels in one clear.
  let last = -1;
  return (t: number) => {
    const gain = Math.round((xp - startXp) * t);
    if (gain === last) return;
    last = gain;
    const bar = xpProgress(startXp + gain);
    earned.textContent = 'EXP +' + gain.toLocaleString('ko-KR');
    progress.textContent = bar.maxLevel ? 'MAX' : bar.currentIntoLevel + ' / ' + bar.neededForNext;
    fill.style.transform = 'scaleX(' + bar.ratio + ')';
  };
}

// Runs before both results and the ending. All four heroes settle in parallel.
// The host advances the entire party after the players have read their rewards.
export function showLevelUp(scene: Phaser.Scene, heroes: HeroGrowth[], stage: string, canConfirm: boolean, next: () => void) {
  const leveled = heroes.some(h => h.to > h.from);
  const capped = heroes.every(h => h.from === MAX_HERO_LEVEL);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('div');
  layer.className = 'level-rush ' + (heroes.length === 1 ? 'rush-solo' : 'rush-party');
  layer.style.setProperty('--backdrop', 'url("' + resolvePublicAssetUrl('assets/procession/bastion.webp') + '")');
  layer.style.setProperty('--ink', CLASS_MAP[heroes[0].classId].accentHex);
  const header = element(layer, 'rush-head');
  element(header, 'rush-stage', stage + '   ◆   CLEAR');
  element(header, 'rush-title', leveled ? 'LEVEL UP!' : capped ? 'MAX LEVEL' : 'EXP GAIN');
  const party = element(layer, 'rush-lineup');
  const roll = [...heroes].sort((a, b) => a.slot - b.slot)
    .map((h, i) => heroPanel(party, h, i, heroes.length === 1));
  const count = heroes[0].midBossCount;
  if (count !== undefined) {
    element(layer, 'rush-seals', '중간보스 ' + count + '/5   ◆   ' +
      (count === 5 ? '최고 레벨 개방' : '모두 격파 후 최종 스테이지 클리어 시 LV.8'));
  }
  element(layer, 'rush-skip', canConfirm ? 'Enter / J  또는 클릭  ▶  계속' : '방장의 확인을 기다리는 중');
  (document.getElementById('game-shell') ?? document.body).append(layer);

  const start = performance.now();
  let beat = -1;
  let done = false;
  const cleanup = () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    layer.remove();
    done = true;
  };
  const finish = () => {
    if (done) return;
    cleanup();
    next();
  };
  const confirm = () => {
    // Ignore a stray press left over from combat. Guests receive the host's
    // explicit confirmation, possibly in the same frame as the result.
    if (!canConfirm || performance.now() - start >= 300) finish();
  };
  const tick = () => {
    const ms = performance.now() - start;
    const t = Math.min(1, Math.max(0, (ms - 120) / 470));
    for (const update of roll) update(reduced ? 1 : t);
    const pulse = Math.floor(t * 5);
    if (pulse > beat) {
      beat = pulse;
      if (beat === 5 && leveled) soundEngine.playTreasureFanfare();
      else soundEngine.playCoinTick(beat);
    }
    if (t >= 1) scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
  };
  if (canConfirm) layer.addEventListener('pointerdown', confirm);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  tick();
  return confirm;
}
