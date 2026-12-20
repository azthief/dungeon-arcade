import Phaser from 'phaser';
import { selectionArt } from '../graphics/select/HeroSelection';
import { CLASS_LIST, CLASS_MAP } from '../data/classes';
import { STAGE_DEFS } from '../data/stages';
import { difficultyConfig, loadArcadeRecords, type RunDifficulty } from '../systems/ArcadeRun';
import { ClassId, StageId } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { soundEngine } from '../audio/SoundEngine';
import { getExternalBackgroundKey, hasExternalBackground } from '../assets/AssetManifest';
import { coopManager } from '../net/CoopManager';
import { resolveDefaultRelayUrl, RoomState } from '../net/CoopProtocol';

const COOP_STAGE_CHOICES: Array<{ id: StageId; label: string }> = [
  { id: 'stage1', label: 'STAGE 1 · 대성당 (처음부터)' },
  { id: 'stage2a', label: 'STAGE 2A · 지하 납골당' },
  { id: 'stage2b', label: 'STAGE 2B · 핏빛 수도원' },
  { id: 'stage3', label: 'STAGE 3 · 피의 용광로' },
  { id: 'stage4', label: 'STAGE 4A · 폭풍의 첨탑 다리' },
  { id: 'stage4b', label: 'STAGE 4B · 마안의 공중 회랑' },
  { id: 'stage5', label: 'STAGE 5 · 심연의 알현실' },
];

function normalizeRoomCode(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
}

export class LobbyScene extends Phaser.Scene {
  private overlayEl: HTMLDivElement | null = null;
  private unsubs: Array<() => void> = [];
  private selectedClass: ClassId = 'paladin';
  private selectedStage: StageId = 'stage1';
  private selectedDifficulty: RunDifficulty = 'normal';
  private relayUrlInput = resolveDefaultRelayUrl();
  private playerName = '모험가';
  private roomCodeInput = '';
  private statusMsg = '';
  private statusOk = false;
  private busy = false;
  private transitioning = false;

  constructor() {
    super('LobbyScene');
  }

  public init(data?: { classId?: ClassId; difficulty?: RunDifficulty }): void {
    this.selectedClass = data?.classId ?? 'paladin';
    this.selectedStage = 'stage1';
    this.selectedDifficulty = data?.difficulty ?? 'normal';
    this.relayUrlInput = coopManager.relayUrl || resolveDefaultRelayUrl();
    this.statusMsg = '';
    this.statusOk = false;
    this.busy = false;
    this.transitioning = false;

    try {
      const params = new URLSearchParams(window.location.search);
      const qRoom = params.get('room');
      if (qRoom) {
        this.roomCodeInput = normalizeRoomCode(qRoom);
      }
    } catch {
      // ignore
    }
  }

  public create(): void {
    const { width, height } = this.scale;

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = 0.22;
        fx.setThemeColors([1.0, 0.56, 0.22], [0.42, 0.04, 0.09]);
        fx.setTorches([
          { nx: 0.12, ny: 0.34, intensity: 1.0 },
          { nx: 0.88, ny: 0.34, intensity: 1.0 },
        ]);
      }
    }

    if (hasExternalBackground(this, 'stage1')) {
      this.add.image(width / 2, height / 2, getExternalBackgroundKey('stage1')).setDisplaySize(width, height);
    } else {
      this.add.image(width / 2, 170, 'bg_sky').setDisplaySize(width, 340);
      this.add.tileSprite(width / 2, 170, width, 340, 'bg_far_arches').setAlpha(0.75);
      this.add.tileSprite(width / 2, 430, width, 220, 'bg_floor').setAlpha(0.85);
    }
    this.add.rectangle(width / 2, height / 2, width, height, 0x09040d, 0.62);
    this.add.sprite(115, 180, 'fx_torch').play('torch_burn').setScale(1.1);
    this.add.sprite(width - 115, 180, 'fx_torch').play('torch_burn').setScale(1.1);

    if (this.input.keyboard) {
      this.input.keyboard.enabled = false;
    }

    this.unsubs = [
      coopManager.on('room_state', ({ room }) => {
        const me = room.members.find((m) => m.slot === coopManager.mySlot);
        if (me) {
          this.selectedClass = me.classId;
        }
        this.selectedStage = room.startStageId;
        this.renderOverlay();
      }),
      coopManager.on('game_start', ({ stageId, room }) => {
        this.launchCoopStage(stageId, room);
      }),
      coopManager.on('host_left', ({ reason }) => {
        this.returnToTitleWithNotice(reason);
      }),
      coopManager.on('error', ({ message }) => {
        this.busy = false;
        this.statusOk = false;
        this.statusMsg = message;
        this.renderOverlay();
      }),
      coopManager.on('disconnected', ({ reason }) => {
        if (!this.transitioning) {
          this.busy = false;
          this.statusOk = false;
          this.statusMsg = reason;
          this.renderOverlay();
        }
      }),
    ];

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup());

    this.mountOverlay();
    this.renderOverlay();
  }

  private cleanup(): void {
    for (const u of this.unsubs) {
      u();
    }
    this.unsubs = [];
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
    if (this.input.keyboard) {
      this.input.keyboard.enabled = true;
      this.input.keyboard.resetKeys();
    }
    const canvas = this.game?.canvas;
    if (canvas) {
      canvas.focus({ preventScroll: true });
    }
  }

  private mountOverlay(): void {
    const existing = document.getElementById('coop-lobby-overlay');
    existing?.remove();

    const el = document.createElement('div');
    el.id = 'coop-lobby-overlay';
    el.setAttribute('data-testid', 'coop-lobby-overlay');
    // Phaser's window listener still cancels captured keys when the scene keyboard is disabled.
    // Keep native editing and navigation inside the lobby, including after a room change.
    el.addEventListener('keydown', event => event.stopPropagation());
    el.addEventListener('keyup', event => event.stopPropagation());
    const host = document.getElementById('game-shell') ?? document.body;
    host.appendChild(el);
    this.overlayEl = el;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private renderOverlay(): void {
    if (!this.overlayEl) return;

    const room = coopManager.room;
    if (!room) {
      this.renderEntryView();
    } else {
      this.renderWaitingRoom(room);
    }
  }

  private renderEntryView(): void {
    if (!this.overlayEl) return;

    // Keep the active input, its selection and any IME composition across relay updates.
    if (!this.overlayEl.querySelector('#coop-player-name')) this.mountEntryView();
    const status = this.overlayEl.querySelector<HTMLElement>('[data-testid="lobby-status"]')!;
    status.textContent = this.statusMsg;
    status.classList.toggle('ok', this.statusOk);
    const create = this.overlayEl.querySelector<HTMLButtonElement>('[data-testid="btn-create-room"]')!;
    const join = this.overlayEl.querySelector<HTMLButtonElement>('[data-testid="btn-join-room"]')!;
    create.disabled = join.disabled = this.busy;
    create.textContent = this.busy ? '연결 중...' : '방 만들기 (Host)';
    join.textContent = this.busy ? '참가 중...' : '방 참가 (Guest)';
  }

  private mountEntryView(): void {
    if (!this.overlayEl) return;

    const stageOptionsHtml = COOP_STAGE_CHOICES.map(
      (s) =>
        `<option value="${s.id}" ${s.id === this.selectedStage ? 'selected' : ''}>${this.escapeHtml(s.label)}</option>`
    ).join('');

    const diffOptions: RunDifficulty[] = loadArcadeRecords().loop2Unlocked
      ? ['normal', 'nightmare', 'loop2']
      : ['normal', 'nightmare'];
    const diffSelectHtml = diffOptions
      .map((d) => `<option value="${d}" ${d === this.selectedDifficulty ? 'selected' : ''}>난이도: ${difficultyConfig(d).labelKo}</option>`)
      .join('');

    this.overlayEl.innerHTML = `
      <div class="coop-panel">
        <div class="coop-header">
          <div>
            <div class="coop-title">ONLINE CO-OP LOBBY · 온라인 협동 (최대 4인)</div>
            <div class="coop-sub">호스트(방장) 권위 시뮬레이션 · WebSocket 릴레이 실시간 협동 전투</div>
          </div>
          <button class="coop-btn" data-testid="btn-back-title">← 타이틀 (SOLO PLAY)</button>
        </div>

        <div class="coop-card" style="margin-bottom: 12px;">
          <div style="display:grid; grid-template-columns: 2fr 1fr; gap: 12px;">
            <div>
              <label class="coop-label" for="coop-relay-url">릴레이 서버 URL (VITE_RELAY_URL / 기본 자동 감지)</label>
              <input id="coop-relay-url" class="coop-input" data-testid="relay-url-input" value="${this.escapeHtml(this.relayUrlInput)}" placeholder="ws://localhost:8787" />
            </div>
            <div>
              <label class="coop-label" for="coop-player-name">플레이어 닉네임</label>
              <input id="coop-player-name" class="coop-input" data-testid="player-name-input" maxlength="14" value="${this.escapeHtml(this.playerName)}" placeholder="닉네임 입력" />
            </div>
          </div>
        </div>

        <div class="coop-row">
          <div class="coop-card">
            <h3>👑 방 만들기 (Host)</h3>
            <label class="coop-label" for="coop-start-stage">시작 스테이지</label>
            <select id="coop-start-stage" class="coop-select" data-testid="host-stage-select">
              ${stageOptionsHtml}
            </select>
            <p style="font-size:11px; color:#cbb8c4; margin-bottom:10px; line-height:1.45;">
              6자리 방 코드를 발급받아 최대 4명이 함께 성채를 공략합니다.<br/>
              방장이 적/보스/드롭/HP를 권위적으로 시뮬레이션합니다.
            </p>
            <button class="coop-btn coop-btn-primary" style="width:100%;" data-testid="btn-create-room"></button>
          </div>

          <div class="coop-card">
            <h3>⚔️ 방 참가 (Guest)</h3>
            <label class="coop-label" for="coop-room-code">방 코드 (영문·숫자 6자리)</label>
            <input id="coop-room-code" class="coop-input" data-testid="room-code-input" maxlength="6" autocomplete="off" spellcheck="false" autocapitalize="characters" value="${this.escapeHtml(this.roomCodeInput)}" placeholder="예: A7K9P2" style="text-transform:uppercase; letter-spacing:0.18em; font-weight:800;" />
            <p style="font-size:11px; color:#cbb8c4; margin-bottom:10px; line-height:1.45;">
              호스트에게 받은 6자리 방 코드를 입력하고 참가하세요.<br/>
              로비에서 직업을 선택하고 준비 완료 후 함께 출정합니다.
            </p>
            <button class="coop-btn coop-btn-primary" style="width:100%;" data-testid="btn-join-room"></button>
          </div>
        </div>

        <div class="coop-status-msg" data-testid="lobby-status" role="status"></div>
      </div>
    `;

    const urlEl = this.overlayEl.querySelector<HTMLInputElement>('[data-testid="relay-url-input"]');
    const nameEl = this.overlayEl.querySelector<HTMLInputElement>('[data-testid="player-name-input"]');
    const codeEl = this.overlayEl.querySelector<HTMLInputElement>('[data-testid="room-code-input"]')!;
    const stageEl = this.overlayEl.querySelector<HTMLSelectElement>('[data-testid="host-stage-select"]');

    urlEl?.addEventListener('input', () => {
      this.relayUrlInput = urlEl.value.trim();
    });
    nameEl?.addEventListener('input', () => {
      this.playerName = nameEl.value;
    });
    const syncCode = () => {
      const raw = codeEl.value;
      this.roomCodeInput = normalizeRoomCode(raw);
      if (raw === this.roomCodeInput) return;
      const caret = normalizeRoomCode(raw.slice(0, codeEl.selectionStart ?? raw.length)).length;
      codeEl.value = this.roomCodeInput;
      codeEl.setSelectionRange(caret, caret);
    };
    codeEl.addEventListener('compositionend', syncCode);
    codeEl.addEventListener('input', event => {
      if (!(event instanceof InputEvent && event.isComposing)) syncCode();
    });
    stageEl?.addEventListener('change', () => {
      this.selectedStage = stageEl.value as StageId;
    });

    this.overlayEl.querySelector('[data-testid="btn-back-title"]')?.addEventListener('click', () => {
      soundEngine.playMenuTick();
      coopManager.disconnectToSolo();
      this.scene.start('TitleScene');
    });

    this.overlayEl.querySelector('[data-testid="btn-create-room"]')?.addEventListener('click', async () => {
      soundEngine.unlock();
      soundEngine.playMenuTick();
      this.relayUrlInput = urlEl?.value.trim() || resolveDefaultRelayUrl();
      this.playerName = nameEl?.value.trim() || 'P1';
      this.busy = true;
      this.statusMsg = '릴레이 서버에 연결하여 방을 생성 중...';
      this.statusOk = true;
      this.renderOverlay();
      try {
        await coopManager.createRoom(this.relayUrlInput, this.playerName, this.selectedClass, this.selectedStage);
        this.busy = false;
        this.statusOk = true;
        this.statusMsg = `방이 생성되었습니다! 코드 [${coopManager.getRoomCode()}]를 팀원에게 공유하세요.`;
        this.renderOverlay();
      } catch (err) {
        this.busy = false;
        this.statusOk = false;
        this.statusMsg = err instanceof Error ? err.message : '방 생성에 실패했습니다.';
        this.renderOverlay();
      }
    });

    this.overlayEl.querySelector('[data-testid="btn-join-room"]')?.addEventListener('click', async () => {
      soundEngine.unlock();
      soundEngine.playMenuTick();
      this.relayUrlInput = urlEl?.value.trim() || resolveDefaultRelayUrl();
      this.playerName = nameEl?.value.trim() || 'P2';
      syncCode();
      if (this.roomCodeInput.length !== 6) {
        this.statusOk = false;
        this.statusMsg = '6자리 방 코드를 입력해 주세요.';
        this.renderOverlay();
        codeEl.focus();
        return;
      }
      this.busy = true;
      this.statusMsg = `방 [${this.roomCodeInput}]에 참가 중...`;
      this.statusOk = true;
      this.renderOverlay();
      try {
        await coopManager.joinRoom(this.relayUrlInput, this.roomCodeInput, this.playerName, this.selectedClass);
        this.busy = false;
        this.statusOk = true;
        this.statusMsg = `방 [${coopManager.getRoomCode()}]에 참가했습니다! 직업을 선택하고 준비해 주세요.`;
        this.renderOverlay();
      } catch (err) {
        this.busy = false;
        this.statusOk = false;
        this.statusMsg = err instanceof Error ? err.message : '방 참가에 실패했습니다.';
        this.renderOverlay();
      }
    });
  }

  private renderHeroThumbHtml(classId: ClassId, sizePx: number, alt: string): string {
    const safeUrl = this.escapeHtml(selectionArt(classId));
    return `<img src="${safeUrl}" alt="${this.escapeHtml(alt)}" style="width:${sizePx}px; height:${Math.round(sizePx * 1.35)}px; flex-shrink:0; object-fit:contain; filter:drop-shadow(0 2px 3px #000c);" />`;
  }

  private renderWaitingRoom(room: RoomState): void {
    if (!this.overlayEl) return;
    const isHost = coopManager.isHost();
    const myMember = room.members.find((m) => m.slot === coopManager.mySlot);
    const myReady = myMember?.ready ?? false;
    const allReady = room.members.every((m) => m.isHost || m.ready);

    const rosterHtml = [0, 1, 2, 3]
      .map((slot) => {
        const m = room.members.find((x) => x.slot === slot);
        if (!m) {
          return `
            <div class="coop-slot is-empty" data-testid="lobby-slot-${slot}">
              <div class="coop-slot-tag">P${slot + 1}</div>
              <div class="coop-slot-name">빈 슬롯</div>
              <div class="coop-slot-class" style="color:#857080;">참가 대기 중</div>
              <span class="coop-badge coop-badge-wait">OPEN</span>
            </div>
          `;
        }
        const cls = CLASS_MAP[m.classId] ?? CLASS_MAP.paladin;
        const isMe = m.slot === coopManager.mySlot;
        const heroThumbHtml = this.renderHeroThumbHtml(m.classId, 38, cls.nameKo);
        return `
          <div class="coop-slot ${isMe ? 'is-me' : ''}" data-testid="lobby-slot-${slot}">
            <div class="coop-slot-tag">P${slot + 1} ${m.isHost ? '★ HOST' : ''} ${isMe ? '(나)' : ''}</div>
            ${
              heroThumbHtml
                ? `<div style="display:flex; align-items:center; gap:8px; margin:2px 0;">
                    ${heroThumbHtml}
                    <div>
                      <div class="coop-slot-name">${this.escapeHtml(m.name)}</div>
                      <div class="coop-slot-class" style="color:${cls.accentHex};">${cls.nameKo} · ${cls.heroNameKo}</div>
                    </div>
                  </div>`
                : `<div class="coop-slot-name">${this.escapeHtml(m.name)}</div>
                   <div class="coop-slot-class" style="color:${cls.accentHex};">${cls.nameKo} · ${cls.heroNameKo}</div>`
            }
            <span class="coop-badge ${m.ready || m.isHost ? 'coop-badge-ready' : 'coop-badge-wait'}">
              ${m.isHost ? 'HOST READY' : m.ready ? 'READY' : '준비 대기'}
            </span>
          </div>
        `;
      })
      .join('');

    const classButtonsHtml = CLASS_LIST.map((cls) => {
      const active = cls.id === this.selectedClass;
      const thumbHtml = this.renderHeroThumbHtml(cls.id, 38, cls.nameKo);
      return `
        <button class="coop-class-btn ${active ? 'active' : ''}" data-testid="class-btn-${cls.id}" data-class-id="${cls.id}" title="${cls.weaponKo} · 이동 속도 ${cls.stats.spd}" style="display:flex; align-items:center; gap:6px; text-align:left;">
          ${thumbHtml}
          <div>
            <div style="font-size:13px; font-weight:800; color:${cls.accentHex};">${cls.nameKo}</div>
            <div style="font-size:11px; color:#f4e3cc; margin:2px 0;">${cls.heroNameKo}</div>
            <div style="font-size:10px; color:#c8b6c4;">HP ${cls.stats.hp} · ATK ${cls.stats.atk}</div>
          </div>
        </button>
      `;
    }).join('');

    const stageOptionsHtml = COOP_STAGE_CHOICES.map(
      (s) =>
        `<option value="${s.id}" ${s.id === room.startStageId ? 'selected' : ''}>${this.escapeHtml(s.label)}</option>`
    ).join('');

    const diffOptions: RunDifficulty[] = loadArcadeRecords().loop2Unlocked
      ? ['normal', 'nightmare', 'loop2']
      : ['normal', 'nightmare'];
    const diffSelectHtml = diffOptions
      .map((d) => `<option value="${d}" ${d === this.selectedDifficulty ? 'selected' : ''}>난이도: ${difficultyConfig(d).labelKo}</option>`)
      .join('');

    this.overlayEl.innerHTML = `
      <div class="coop-panel">
        <div class="coop-header">
          <div>
            <div class="coop-title">CO-OP 대기실 · PARTY (${room.members.length}/${room.maxPlayers})</div>
            <div class="coop-sub">릴레이: ${this.escapeHtml(coopManager.relayUrl)} · 각자 직업을 선택하세요</div>
          </div>
          <button class="coop-btn" data-testid="btn-leave-room">방 나가기</button>
        </div>

        <div class="coop-room-banner">
          <div>
            <div style="font-size:11px; color:#e6c4a8;">방 코드 (ROOM CODE)</div>
            <div class="coop-code-badge" data-testid="room-code-display">${this.escapeHtml(room.code)}</div>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            ${
              isHost
                ? `<select class="coop-select" style="width:195px; margin-bottom:0;" data-testid="lobby-stage-select">${stageOptionsHtml}</select>
                   <select class="coop-select" style="width:140px; margin-bottom:0;" data-testid="lobby-diff-select">${diffSelectHtml}</select>`
                : `<span style="font-size:12px; color:#ffd98a; font-weight:700;">출정 구역: ${this.escapeHtml(STAGE_DEFS[room.startStageId]?.stageCode ?? 'STAGE 1')} ${this.escapeHtml(STAGE_DEFS[room.startStageId]?.titleKo ?? '')}</span>`
            }
            <button class="coop-btn" data-testid="btn-copy-code">코드 복사</button>
          </div>
        </div>

        <div class="coop-roster" data-testid="lobby-roster">
          ${rosterHtml}
        </div>

        <div style="font-size:11.5px; font-weight:700; color:#e5c8b0; margin-bottom:6px;">내 직업 선택 (${CLASS_LIST.length}직업)</div>
        <div class="coop-classes">
          ${classButtonsHtml}
        </div>

        <div class="coop-status-msg ${this.statusOk ? 'ok' : ''}" data-testid="lobby-status">
          ${this.escapeHtml(this.statusMsg)}
        </div>

        <div class="coop-actions">
          <div style="font-size:11.5px; color:#cbb8c4;">
            ${
              isHost
                ? allReady
                  ? '★ 전원 준비 완료! 지금 바로 게임을 시작할 수 있습니다.'
                  : '게스트 준비 대기 중 (방장은 언제든 시작할 수 있습니다)'
                : myReady
                  ? '✓ 준비 완료! 호스트가 게임을 시작할 때까지 대기 중...'
                  : '직업을 선택한 뒤 [준비 완료]를 눌러 주세요.'
            }
          </div>
          <div style="display:flex; gap:10px;">
            ${
              isHost
                ? `<button class="coop-btn coop-btn-primary" data-testid="btn-start-coop">▶ 게임 시작 (START CO-OP)</button>`
                : `<button class="coop-btn ${myReady ? 'coop-btn-ready' : 'coop-btn-primary'}" data-testid="btn-toggle-ready">${myReady ? '✓ READY (취소)' : '준비 완료 (READY)'}</button>`
            }
          </div>
        </div>
      </div>
    `;

    this.overlayEl.querySelector('[data-testid="btn-leave-room"]')?.addEventListener('click', () => {
      soundEngine.playMenuTick();
      coopManager.disconnectToSolo();
      this.statusMsg = '';
      this.renderOverlay();
    });

    this.overlayEl.querySelector('[data-testid="btn-copy-code"]')?.addEventListener('click', () => {
      soundEngine.playMenuTick();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(room.code).catch(() => {});
      }
      this.statusOk = true;
      this.statusMsg = `방 코드 [${room.code}]를 복사했습니다!`;
      this.renderOverlay();
    });

    this.overlayEl.querySelector<HTMLSelectElement>('[data-testid="lobby-stage-select"]')?.addEventListener('change', (ev) => {
      const stageId = (ev.target as HTMLSelectElement).value as StageId;
      this.selectedStage = stageId;
      coopManager.updateMember({ startStageId: stageId });
    });

    this.overlayEl.querySelector<HTMLSelectElement>('[data-testid="lobby-diff-select"]')?.addEventListener('change', (ev) => {
      this.selectedDifficulty = (ev.target as HTMLSelectElement).value as RunDifficulty;
    });

    this.overlayEl.querySelectorAll<HTMLButtonElement>('[data-class-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const clsId = btn.dataset.classId as ClassId;
        this.selectedClass = clsId;
        soundEngine.playMenuTick();
        coopManager.updateMember({ classId: clsId });
        this.renderOverlay();
      });
    });

    this.overlayEl.querySelector('[data-testid="btn-toggle-ready"]')?.addEventListener('click', () => {
      soundEngine.playMenuTick();
      coopManager.updateMember({ ready: !myReady });
    });

    this.overlayEl.querySelector('[data-testid="btn-start-coop"]')?.addEventListener('click', () => {
      soundEngine.unlock();
      soundEngine.playGoChime();
      coopManager.startGame(this.selectedStage);
    });
  }

  private launchCoopStage(stageId: StageId, room: RoomState): void {
    if (this.transitioning) return;
    this.transitioning = true;
    const def = STAGE_DEFS[stageId] ?? STAGE_DEFS.stage1;
    const myMember = room.members.find((m) => m.slot === coopManager.mySlot);
    const myClassId: ClassId = myMember?.classId ?? this.selectedClass;
    soundEngine.playGoChime();
    this.scene.start(def.sceneKey, {
      stageId: def.id,
      classId: myClassId,
      difficulty: coopManager.isHost() ? this.selectedDifficulty : undefined,
    });
  }

  private returnToTitleWithNotice(reason: string): void {
    if (this.transitioning) return;
    this.transitioning = true;
    coopManager.disconnectNotice = reason;
    this.scene.start('TitleScene');
  }
}
