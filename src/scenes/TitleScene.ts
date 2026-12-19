import Phaser from 'phaser';
import { CLASS_LIST } from '../data/classes';
import { createInitialRingSlots } from '../data/items';
import { STAGE_DEFS } from '../data/stages';
import { HeroSelection, destinations, type Command } from '../graphics/select/HeroSelection';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { isIntroPlaying, triggerIntroReplay } from '../intro/introController';
import { coopManager } from '../net/CoopManager';

export class TitleScene extends Phaser.Scene {
  private view!: HeroSelection;
  private inputMgr!: InputManager;
  private selectedIdx = 0;
  private selectedStageIdx = 0;
  private navCooldown = 0;
  private inputGuardMs = 0;
  private leaving = false;

  constructor() {
    super('TitleScene');
  }

  public create(): void {
    this.inputMgr = new InputManager(this);
    const wanted = new URLSearchParams(window.location.search).get('hero');
    this.selectedIdx = Math.max(0, CLASS_LIST.findIndex(hero => hero.id === wanted));
    this.selectedStageIdx = this.navCooldown = 0;
    this.inputGuardMs = 260;
    this.leaving = false;
    this.view = new HeroSelection({
      chooseHero: (idx) => this.selectClass(idx),
      chooseStage: (idx) => this.selectStage(idx),
      command: (key) => this.command(key),
    });
    this.view.selectHero(this.selectedIdx);
    this.view.selectStage(0);
    this.refreshBadges();
    const notice = coopManager.consumeDisconnectNotice();
    if (notice) this.view.notice(notice);
    if (this.input.keyboard) {
      this.input.keyboard.enabled = true;
      this.input.keyboard.on('keydown', this.onKey, this);
    }
    if (!isIntroPlaying() && soundEngine.isRunning()) soundEngine.playBgm('title');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', this.onKey, this);
      this.inputMgr.destroy();
      this.view.destroy();
      this.game.canvas.focus({ preventScroll: true });
    });
  }

  public onReturnedFromIntro(): void {
    this.inputGuardMs = 300;
    this.refreshBadges();
    if (!isIntroPlaying() && soundEngine.isRunning()) soundEngine.playBgm('title');
  }

  private unlock(): void {
    if (soundEngine.isRunning()) return;
    soundEngine.unlock();
    soundEngine.playBgm('title');
  }

  private onKey(e: KeyboardEvent): void {
    if (this.leaving || e.repeat || e.altKey || e.metaKey || e.ctrlKey || this.inputGuardMs > 0 || isIntroPlaying())
      return;
    if (e.code === 'KeyO') this.command('intro');
    else if (e.code === 'KeyE') this.command('ending');
    else if (e.code === 'KeyN') this.command('coop');
    else if (e.code === 'KeyT') this.command('arena');
    else if (e.code === 'KeyH') this.command('guide');
    else if (e.code === 'KeyM') this.command('mute');
    else if (e.code === 'F2') this.command('crt');
    else if (e.code === 'Escape' || e.code === 'Backspace') this.command('close');
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') this.command('play');
    else if (/^(?:Digit|Numpad)[1-8]$/.test(e.code)) this.selectStage(Number(e.code.slice(-1)) - 1);
    else {
      // Capture short taps even when both key events occur in one frame.
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.selectClass(this.selectedIdx - 1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.selectClass(this.selectedIdx + 1);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.selectStage(this.selectedStageIdx - 1);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.selectStage(this.selectedStageIdx + 1);
      else return;
      this.navCooldown = 290;
    }
  }

  private selectClass(idx: number): void {
    if (this.leaving || isIntroPlaying() || this.view.activePanel === 'destinations') return;
    this.unlock();
    const index = Phaser.Math.Wrap(idx, 0, CLASS_LIST.length);
    if (this.selectedIdx !== index) soundEngine.playMenuTick();
    this.selectedIdx = index;
    this.view.selectHero(index);
  }

  private selectStage(idx: number): void {
    if (this.leaving || isIntroPlaying() || this.view.activePanel === 'guide') return;
    this.unlock();
    this.selectedStageIdx = Phaser.Math.Wrap(idx, 0, destinations.length);
    soundEngine.playMenuTick();
    this.view.selectStage(this.selectedStageIdx);
  }

  private refreshBadges(): void {
    this.view.refresh(Boolean(this.registry.get('crtEnabled')), soundEngine.isMuted());
  }

  private command(key: Command): void {
    if (this.leaving || isIntroPlaying()) return;
    if (key === 'intro' || key === 'ending') {
      if (!this.view.activePanel) triggerIntroReplay(key === 'ending' ? CLASS_LIST[this.selectedIdx].id : undefined);
      return;
    }
    this.unlock();
    if (key === 'mute') soundEngine.toggleMute();
    else if (key === 'crt') this.registry.set('crtEnabled', !this.registry.get('crtEnabled'));
    else if (key === 'guide' || key === 'destinations') {
      this.view.toggle(key);
      soundEngine.playMenuOpen();
    } else if (key === 'close' || this.view.activePanel) {
      if (!this.view.activePanel) return;
      this.view.toggle();
      soundEngine.playMenuTick();
      this.inputGuardMs = 160;
    } else {
      if (this.inputGuardMs > 0) return;
      this.leaving = true;
      if (key === 'coop') this.openCoopLobby();
      else if (key === 'arena') this.startArena();
      else this.startGame();
      return;
    }
    this.refreshBadges();
  }

  public openCoopLobby(): void {
    soundEngine.unlock();
    soundEngine.playMenuOpen();
    this.scene.start('LobbyScene', { classId: CLASS_LIST[this.selectedIdx].id });
  }

  private startArena(): void {
    coopManager.disconnectToSolo();
    soundEngine.playGoChime();
    const stage = destinations[this.selectedStageIdx];
    this.scene.start('ArenaScene', {
      classId: CLASS_LIST[this.selectedIdx].id,
      stageId: stage === 'shop' ? 'stage1' : stage,
    });
  }

  private startGame(): void {
    coopManager.disconnectToSolo();
    soundEngine.playGoChime();
    const chosen = CLASS_LIST[this.selectedIdx];
    const stageId = destinations[this.selectedStageIdx];
    const gold = { stage1: 0, shop: 850, stage2a: 450, stage2b: 450, stage3: 750, stage4: 950, stage4b: 950, stage5: 1200 }[
      stageId
    ];
    const carryover =
      stageId === 'stage1'
        ? undefined
        : {
            classId: chosen.id,
            hp: chosen.stats.hp,
            maxHp: chosen.stats.hp,
            score: 0,
            gold,
            kills: 0,
            maxCombo: 0,
            elapsedSeconds: 0,
            ringSlots: createInitialRingSlots(chosen),
            hpUpgradesPurchased: 0,
            unlockedSkills: [],
            ownedWeapons: ['iron_default'],
            equippedWeaponId: 'iron_default',
          };
    if (stageId === 'shop') this.scene.start('StageTransitionScene', { carryover });
    else this.scene.start(STAGE_DEFS[stageId].sceneKey, { stageId, classId: chosen.id, carryover });
  }

  public override update(time: number, delta: number): void {
    if (this.leaving || isIntroPlaying()) return;
    this.view.update(time);
    const snap = this.inputMgr.sample(time);
    this.navCooldown -= delta;
    if (this.inputGuardMs > 0) {
      this.inputGuardMs -= delta;
      return;
    }
    if (this.navCooldown <= 0 && (snap.moveX || snap.moveY)) {
      if (snap.moveX) this.selectClass(this.selectedIdx + Math.sign(snap.moveX));
      else this.selectStage(this.selectedStageIdx + Math.sign(snap.moveY));
      this.navCooldown = 190;
    }
    if (snap.specialPressed) this.command('guide');
    else if (snap.cancelPressed && this.view.activePanel) this.command('close');
    else if (snap.confirmPressed) this.command('play');
  }
}
