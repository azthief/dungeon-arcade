import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { awakenings, type FateEvent } from '../systems/Awakening';
import { soundEngine } from '../audio/SoundEngine';
import { getPortraitAssetUrl } from './PortraitUI';
import './fate.css';

// The scene clock stops with combat. Use the browser clock for this overlay,
// including simultaneous fatal hits from the same attack.
export class FateCutIn {
  private queue: FateEvent[] = [];
  private overlay?: HTMLElement;
  private timer?: number;

  constructor(private scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.clearTimeout(this.timer);
      this.overlay?.remove();
      this.overlay = undefined;
      this.queue.length = 0;
    });
  }

  get playing(): boolean {
    return !!this.overlay;
  }

  show(event: FateEvent) {
    if (this.playing) {
      this.queue.push(event);
      return;
    }
    if (!this.scene.sys.isPaused()) this.scene.sys.pause();
    const { classId, awakened, slot } = event;
    const hero = CLASS_MAP[classId];
    const form = awakenings[classId];
    const layer = document.createElement('div');
    this.overlay = layer;
    layer.className = 'fate-cut' + (awakened ? '' : ' fallen');
    layer.style.setProperty('--fate-color', awakened ? hero.accentHex : '#eb5060');
    const duration = awakened ? 2500 : 1300;
    layer.style.setProperty('--fate-duration', duration + 'ms');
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
    (document.getElementById('game-shell') ?? document.body).append(layer);
    if (awakened) soundEngine.playMegaCrash();
    else soundEngine.playBodyThud();
    this.timer = window.setTimeout(() => {
      layer.remove();
      this.overlay = undefined;
      const next = this.queue.shift();
      if (next) this.show(next);
      else if (this.scene.sys.isPaused()) this.scene.sys.resume();
    }, duration);
  }
}
