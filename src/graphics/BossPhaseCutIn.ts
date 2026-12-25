import type Phaser from 'phaser';
import { getExternalSpriteKey } from '../assets/AssetManifest';
import type { BossPhaseEvent } from '../systems/Awakening';

// Frame, centre of the crop in frame coordinates (fractions), width of
// the crop. Keep the eyes and the leading edge of the weapon in the band.
type Portrait = [frame: number, x: number, y: number, span: number];
type Theme = { title: string; color: string; portrait: Portrait };
const themes: Record<BossPhaseEvent['boss'], Theme> = {
  malakor: { title: '붉은 일식 각성', color: '#ff493b', portrait: [8, .54, .46, .46] },
  lich: { title: '망자의 군단', color: '#61e5b2', portrait: [4, .52, .32, .54] },
  carmilla: { title: '혈거미 여왕 각성', color: '#ff366f', portrait: [11, .51, .42, .42] },
  ignis: { title: '용광로 노심 폭주', color: '#ff8731', portrait: [1, .5, .35, .96] },
  vesper: { title: '천둥의 해골룡 폭주', color: '#5dc8ff', portrait: [7, .54, .37, .69] },
  crimson_dragon: { title: '홍련의 역린', color: '#ff652c', portrait: [3, .65, .39, .62] },
  ossian: { title: '심연 대마안 개안', color: '#d579ff', portrait: [4, .55, .625, .76] },
  ashvael: { title: '심연 마룡 각성', color: '#c26bff', portrait: [8, .52, .42, .48] },
  minotaur: { title: '미궁의 광기', color: '#ff9640', portrait: [3, .615, .455, .56] },
  mimic: { title: '끝없는 탐식', color: '#f6ab33', portrait: [5, .51, .61, .6] },
  gargoyle: { title: '혈옥의 분노', color: '#ff4364', portrait: [6, .55, .475, .68] },
  cerberus: { title: '지옥불의 포효', color: '#ff6b31', portrait: [2, .63, .55, .68] },
  griffin: { title: '폭풍의 날개', color: '#70dfff', portrait: [7, .53, .41, .63] },
  chimera: { title: '심연의 본능', color: '#e662bd', portrait: [2, .54, .46, .68] },
};

function portrait(scene: Phaser.Scene, key: string, [index, cx, cy, span]: Portrait) {
  const canvas = document.createElement('canvas');
  canvas.className = 'phase-portrait';
  canvas.width = 960;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;
  if (!scene.textures.exists(key)) return canvas;
  const f = scene.textures.getFrame(key, index);
  if (!f) return canvas;
  const w = canvas.width / span, h = w * f.cutHeight / f.cutWidth;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight,
    canvas.width / 2 - w * cx, canvas.height / 2 - h * cy, w, h);
  return canvas;
}

export function bossPhaseBand(scene: Phaser.Scene, layer: HTMLElement, event: BossPhaseEvent): number {
  const { boss, name, azure, enthralled } = event;
  const theme = themes[boss];
  const color = azure ? '#65ceff' : enthralled ? '#e88aff' : theme.color;
  const title = azure ? '창공의 심판' : enthralled ? '마안의 속박' : theme.title;
  const human = boss === 'malakor' || boss === 'carmilla' || boss === 'ashvael';
  const key = human ? getExternalSpriteKey('enemy_' + boss) : 'encounter_' + boss;
  layer.classList.add('boss-awakening');
  layer.style.setProperty('--fate-color', color);
  const band = document.createElement('div');
  band.className = 'fate-band';
  const seal = document.createElement('div');
  seal.className = 'phase-seal';
  const face = portrait(scene, key, theme.portrait);
  if (azure || enthralled) face.classList.add(azure ? 'azure' : 'enthralled');
  band.append(seal, face);
  if (boss === 'carmilla' && scene.textures.exists('encounter_arachne')) {
    const spider = portrait(scene, 'encounter_arachne', [6, .53, .55, .7]);
    face.classList.add('vanish');
    spider.classList.add('reveal');
    band.append(spider);
  }

  const lines = document.createElement('div');
  lines.className = 'fate-lines';
  const badge = document.createElement('small');
  badge.textContent = 'PHASE Ⅱ';
  const heading = document.createElement('strong');
  heading.textContent = title;
  const who = document.createElement('b');
  who.textContent = name;
  lines.append(badge, heading, who);
  band.append(lines);
  layer.append(band);
  return 1850;
}
