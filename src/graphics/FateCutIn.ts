import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { awakenings, type BossPhaseEvent, type FateEvent } from '../systems/Awakening';
import { soundEngine } from '../audio/SoundEngine';
import { getPortraitAssetUrl } from './PortraitUI';
import { bossPhaseBand } from './BossPhaseCutIn';
import './fate.css';

type CutIn = FateEvent | BossPhaseEvent;

// One real-time queue owns the pause, even when a single hit triggers
// multiple transformations and a hero's last stand in the same frame.
export class FateCutIn {
  private queue: CutIn[] = [];
  private seen = new Set<string>();
  private afterPause: (() => void)[] = [];
  private overlay?: HTMLElement;
  private timer?: number;
  private shake?: Animation;

  constructor(private scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.clearTimeout(this.timer);
      this.shake?.cancel();
      this.overlay?.remove();
      this.overlay = undefined;
      this.queue.length = this.afterPause.length = 0;
    });
  }

  get playing(): boolean {
    return !!this.overlay;
  }

  show(event: CutIn, onResume?: () => void) {
    const key = event.kind + (event.kind === 'fate' ? event.slot : event.id);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    if (onResume) this.afterPause.push(onResume);
    if (this.playing) {
      this.queue.push(event);
      return;
    }
    this.present(event);
  }

  private present(event: CutIn) {
    if (!this.scene.sys.isPaused()) this.scene.sys.pause();
    const layer = document.createElement('div');
    this.overlay = layer;
    layer.className = 'fate-cut';
    const duration = event.kind === 'boss_phase'
      ? bossPhaseBand(this.scene, layer, event)
      : this.heroBand(layer, event);
    layer.style.setProperty('--fate-duration', duration + 'ms');
    const shell = document.getElementById('game-shell') ?? document.body;
    shell.append(layer);
    // A Phaser camera shake would wait for the paused scene to resume.
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.shake = shell.animate({
        translate: ['0', '-3px 2px', '3px -1px', '-2px 1px', '1px -1px', '0'],
      }, 180);
    }
    if (event.kind === 'boss_phase') soundEngine.playBossSlam();
    else soundEngine.playFate(event.awakened);
    this.timer = window.setTimeout(() => {
      layer.remove();
      this.overlay = undefined;
      const next = this.queue.shift();
      if (next) return this.present(next);
      if (this.scene.sys.isPaused()) this.scene.sys.resume();
      for (const enter of this.afterPause.splice(0)) enter();
    }, duration);
  }

  private heroBand(layer: HTMLElement, { classId, awakened, slot }: FateEvent): number {
    const hero = CLASS_MAP[classId];
    const form = awakenings[classId];
    if (!awakened) layer.classList.add('fallen');
    layer.style.setProperty('--fate-color', awakened ? hero.accentHex : '#eb5060');
    const band = document.createElement('div');
    band.className = 'fate-band';
    const portrait = document.createElement('img');
    portrait.src = getPortraitAssetUrl(classId);
    portrait.alt = '';
    const text = document.createElement('div');
    text.className = 'fate-lines';
    const line = (tag: string, value: string) => {
      const el = document.createElement(tag);
      el.textContent = value;
      text.append(el);
    };
    line('small', (slot < 0 ? '' : 'P' + (slot + 1) + '   /   ') + hero.heroNameKo + '    ◆    죽음의 문턱');
    line('strong', awakened ? form.name : '전투 불능');
    if (awakened) {
      line('b', form.boon);
      line('span', form.burden + '    ·    생명력 1 고정');
    }
    band.append(portrait, text);
    layer.append(band);
    return awakened ? 2500 : 1300;
  }
}
