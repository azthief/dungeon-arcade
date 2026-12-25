import Phaser from 'phaser';
import { BaseStageScene } from './BaseStageScene';
import type { BossCallbacks } from '../entities/BossBase';
import type { StageSceneInitData, WaveDefinition } from '../types/game';
import { STAGE_DEFS } from '../data/stages';
import { soundEngine } from '../audio/SoundEngine';
import { WaveDirector } from '../systems/WaveDirector';
import { SEGMENT } from '../systems/EclipseGauge';
import { drawHudPlate, UI_FONT } from '../systems/BattleHud';
import { type ArenaTrial, recordTrial, rollTrial, TRIAL_MS, TRIAL_FORMATIONS, trialScore } from '../systems/ArenaTrial';

const font = { fontFamily: UI_FONT, fontStyle: 'bold', resolution: 2 };
type Outcome = 'victory' | 'defeat' | 'timeout';

/** An isolated solo challenge using the same movement, enemies and hit resolution as the campaign. */
export class ArenaScene extends BaseStageScene {
  private trial!: ArenaTrial;
  private remainingMs = TRIAL_MS;
  private intermission = 0;
  private outcome?: Outcome;
  private clockText!: Phaser.GameObjects.Text;
  private clockBar!: Phaser.GameObjects.Rectangle;
  private lastSecond = -1;
  private panelShown = false;

  constructor() {
    super('ArenaScene', 'stage1');
  }

  protected override get guardianStageId() {
    return this.trial.guardian;
  }

  public override init(data?: StageSceneInitData): void {
    // Roll once before preload. Phaser reuses this scene on retry.
    this.trial = rollTrial(this.trial);
    const stageId = this.trial.background;
    super.init({ stageId, classId: data?.classId });
    this.stageDef = {
      ...STAGE_DEFS[stageId],
      stageCode: '투기장',
      worldWidth: 960,
      bossArenaMinX: 0,
      bossArenaMaxX: 960,
      waves: this.trial.waves,
      bossBgm: STAGE_DEFS[this.trial.guardian].bossBgm,
      stageMechanic: undefined,
      hazards: [],
      props: [],
      secretDoors: [],
      gimmicks: [],
    };
    this.remainingMs = TRIAL_MS;
    this.intermission = 0;
    this.outcome = undefined;
    this.panelShown = false;
    this.lastSecond = -1;
  }

  protected override onStageIntro(): void {
    this.player.x = 255;
    this.player.eclipse.restore(SEGMENT * 2);
    this.showGoBanner(false);
    const panel = this.add.graphics().setDepth(6030).setScrollFactor(0);
    drawHudPlate(panel, 20, 113, 161, 43);
    this.clockText = this.add
      .text(100, 132, '', { ...font, fontSize: '17px' })
      .setDepth(6031)
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.clockBar = this.add.rectangle(28, 148, 145, 3, 0xffdb82).setDepth(6031).setOrigin(0, 0).setScrollFactor(0);
    this.refreshTimer();
  }

  protected override createWaveDirector(wave: WaveDefinition) {
    return new WaveDirector(wave, TRIAL_FORMATIONS[wave.id - 1], false, false);
  }

  protected override createStageBoss(x: number, y: number, callbacks: BossCallbacks) {
    const guard = this.createGuardians(x, y, callbacks);
    this.bossMeter.name.setText('수문장    ◆    ' + guard.displayNameKo);
    this.showBanner(guard.introBannerKo, '#ffbc87', 1900);
    return guard;
  }

  private refreshTimer(): void {
    const seconds = Math.ceil(this.remainingMs / 1000);
    this.clockBar.scaleX = this.remainingMs / TRIAL_MS;
    if (this.lastSecond === seconds) return;
    this.lastSecond = seconds;
    if (seconds <= 10 && seconds > 0) soundEngine.playMenuTick();
    const urgent = seconds <= 10;
    this.clockBar.setFillStyle(urgent ? 0xff615a : 0xffdb82);
    this.clockText
      .setColor(urgent ? '#ff8675' : '#ffdf99')
      .setText(
        (this.currentWaveIdx < 3 ? this.currentWaveIdx + 1 + ' / 4' : '최종전') + '    ◆    ' + seconds + '초'
      );
  }

  protected override updateWaves(dtMs: number): void {
    if (this.outcome || this.stageEnded) return;
    // Simulation time pauses during hitstop, help, and the short round breaks.
    if (this.intermission > 0) {
      this.intermission -= dtMs;
      return;
    }
    const round = this.currentWaveIdx;
    super.updateWaves(dtMs);
    if (this.outcome) return;
    this.remainingMs = Math.max(0, this.remainingMs - dtMs);
    if (this.currentWaveIdx !== round) {
      this.intermission = 1950;
      this.showGoBanner(false);
      this.lastSecond = -1;
      this.player.eclipse.earn('parry');
      const heal = this.player.heal(15);
      if (heal > 0)
        this.spawnFloatingText(this.player.x, this.player.groundY - 92, '+' + heal + ' HP', '#92ffae', '16px');
    }
    this.refreshTimer();
    if (this.remainingMs === 0) this.settle('timeout');
  }

  protected override finishBossEncounter(): void {
    if (this.outcome || !this.boss) return;
    this.bossDefeated = true;
    this.kills++;
    this.score += this.boss.scoreValue;
    this.cameras.main.flash(300, 255, 202, 119);
    this.settle('victory');
  }

  protected override finishStage(victory: boolean): void {
    this.settle(victory ? 'victory' : 'defeat');
  }

  private settle(outcome: Outcome): void {
    if (this.outcome) return;
    this.outcome = outcome;
    this.stageEnded = true;
    this.player.invulnTimer = 5000;
    this.pendingResultVictory = null;
  }

  public override update(time: number, delta: number): void {
    if (this.panelShown) return;
    super.update(time, delta);
    if (!this.outcome && this.stageEnded) this.settle('defeat'); // poison damage
    if (this.outcome) {
      this.panelShown = true;
      this.showResult(this.outcome);
    }
  }

  private showResult(outcome: Outcome): void {
    this.clockText.setText('종료    ◆    ' + Math.floor(this.remainingMs / 1000) + '초');
    soundEngine.stopBgm();
    soundEngine.stopVoice();
    if (outcome === 'victory') soundEngine.playTreasureFanfare();
    else soundEngine.playBodyThud();
    const { seconds, total, bonus } = trialScore(this.score, outcome === 'victory', this.remainingMs);
    const record = recordTrial('eclipse.arena.v1.' + this.stageDef.id + '.' + this.classId, total);
    const board = this.add.container(480, 270).setDepth(9800).setScrollFactor(0);
    board.add(this.add.rectangle(0, 0, 1000, 580, 0x050511, 0.76).setInteractive());
    const trim = this.add.graphics();
    drawHudPlate(trim, -231, -153, 462, 306);
    trim.fillStyle(0xb99460, 0.5).fillRect(-188, -62, 376, 1).fillRect(-188, 82, 376, 1);
    board.add(trim);
    const text = (x: number, y: number, msg: string, size: number, color: string) => {
      const obj = this.add.text(x, y, msg, { ...font, fontSize: size + 'px', color }).setOrigin(0.5);
      board.add(obj);
      return obj;
    };
    text(
      0,
      -126,
      this.stageDef.titleKo + '    ◆    ' + this.player.classDef.nameKo + '    ◆    90초 투기장',
      14,
      '#d8bdab'
    );
    const headings = { victory: '수문장 격파', defeat: '도전 종료', timeout: '시간 초과' };
    text(0, -90, headings[outcome], 29, outcome === 'victory' ? '#ffdf8f' : '#ffa394');
    text(
      0,
      -36,
      '처치 ' +
        this.kills +
        '     ·     최대 ' +
        this.maxCombo +
        '연타     ·     시간 보너스 +' +
        bonus.toLocaleString(),
      14,
      '#bfe8ff'
    );
    text(0, 0, total.toLocaleString() + ' PT', 31, '#ffdb83');
    const detail =
      outcome === 'victory' ? '남은 ' + seconds + '초 × 100점' : '진행 ' + (this.currentWaveIdx + 1) + ' / 4';
    const best = record
      ? (record.improved ? '신기록  ' : '최고  ') + record.best.toLocaleString()
      : '기록 저장 불가';
    text(0, 49, detail + '      ◆      ' + best, 15, record?.improved ? '#9ff5cc' : '#e2c5bc');
    const restart = () => this.scene.restart({ classId: this.classId });
    const title = () => this.scene.start('TitleScene');
    const button = (x: number, label: string, run: () => void) => {
      const box = this.add
        .rectangle(x, 115, 182, 39, 0x392333)
        .setStrokeStyle(1, 0xc79364)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => box.setFillStyle(0x774138))
        .on('pointerout', () => box.setFillStyle(0x392333))
        .on('pointerdown', run);
      board.add(box);
      text(x, 115, label, 15, '#ffdc93');
    };
    button(-99, '새 조합으로 도전 [Enter]', restart);
    button(99, '영웅 선택   [Esc]', title);
    this.input.keyboard?.once('keydown-ENTER', restart);
    this.input.keyboard?.once('keydown-ESC', title);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ENTER', restart);
      this.input.keyboard?.off('keydown-ESC', title);
    });
    this.tweens.add({ targets: board, alpha: { from: 0, to: 1 }, duration: 230 });
  }
}
