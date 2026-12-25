import { getAssetManifest, resolvePublicAssetUrl } from '../../assets/AssetManifest';
import { CLASS_LIST } from '../../data/classes';
import { MAGE_SPELLS } from '../../data/mageSpells';
import { awakenings, AWAKENING_CHANCE } from '../../systems/Awakening';
import { STAGE_DEFS } from '../../data/stages';
import { difficultyConfig, type HeroArcadeRecord, type RunDifficulty } from '../../systems/ArcadeRun';
import type { ClassId, StageId } from '../../types/game';
import { getPortraitAssetUrl } from '../PortraitUI';
import { Forecourt } from './Forecourt';
import './selection.css';

export const destinations: ReadonlyArray<StageId | 'shop' | 'dragon_lair'> = [
  'stage1',
  'shop',
  'stage2a',
  'stage2b',
  'stage3',
  'stage4',
  'stage4b',
  'stage5',
  'dragon_lair',
];

export function selectionArt(name: ClassId | 'bastion'): string {
  return resolvePublicAssetUrl('assets/procession/' + name + '.webp');
}

const summaries: Record<ClassId, string> = {
  paladin: '방패로 막고 성화로 반격합니다.',
  mercenary: '체력이 낮아질수록 강해집니다.',
  witchhunter: '두 번 뛰어올라 은화살을 쏩니다.',
  cleric: '적을 쓰러뜨려 체력을 회복합니다.',
  mage: '숫자 키 1~5로 주문을 펼칩니다.',
};

// Coordinate the full-body illustrations, floor shadows and player cursor on a
// common 960 x 540 stage. Each painting is anchored at the soles of the boots.
const marks = [
  { x: 107, h: 282, dx: -5, tip: [51, 25] },
  { x: 293, h: 283, dx: -7, tip: [17, 7] },
  { x: 480, h: 275, dx: 3, tip: [79, 11] },
  { x: 667, h: 276, dx: 4, tip: [74, 14] },
  { x: 853, h: 282, dx: 3, tip: [81, 12] },
];

export type Command = 'play' | 'arena' | 'coop' | 'intro' | 'ending' | 'mute' | 'crt' | 'difficulty' | 'guide' | 'destinations' | 'close';
type Actions = {
  chooseHero(index: number): void;
  chooseStage(index: number): void;
  command(key: Command): void;
};

function labelFor(id: StageId | 'shop' | 'dragon_lair') {
  if (id === 'shop') return ['SHOP', '행상인 상점'];
  if (id === 'dragon_lair') return ['HIDDEN', '홍련룡의 둥지'];
  return [STAGE_DEFS[id].stageCode, STAGE_DEFS[id].titleKo];
}

const star =
  '<svg viewBox="0 0 22 22" aria-hidden="true"><path d="M11 0 14 8 22 11 14 14 11 22 8 14 0 11 8 8Z" fill="currentColor"/><path d="M11 5 13 11 11 17 9 11Z" fill="#803321"/></svg>';

function ornament() {
  return `<svg viewBox="0 0 120 40" aria-hidden="true">
    <path d="M0 6 Q58 0 93 19 L114 20 92 21 Q48 14 0 6 M36 15 87 23 Q72 28 36 15 M60 26 93 25 Q85 32 60 26" fill="#f6c375"/>
    <path d="M63 6 Q87 5 98 19 L108 20 99 22 Q90 35 76 34 M72 9 Q81 12 86 18" fill="none" stroke="#ffcd88" stroke-width="1.5"/>
    <path d="M92 20 103 14 115 20 103 26Z" stroke="#ffdf8a" fill="#661821"/>
    <path d="M97 20 103 16 109 20 103 23Z" fill="#ff532a"/>
  </svg>`;
}

export class HeroSelection {
  private root = document.createElement('div');
  private fx: Forecourt;
  private buttons: HTMLButtonElement[];
  private index = 0;
  private stage = 0;
  private panel?: 'guide' | 'destinations';
  private find<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  constructor(private actions: Actions) {
    const root = this.root;
    root.id = 'hero-select';
    root.setAttribute('aria-label', '영웅 선택');
    // Fixed markup and local game data only. Network status is assigned via textContent.
    root.innerHTML = `<div class="roster">
      <div class="court"></div>
      <div class="selection-tools">
        <button data-cmd="intro"><kbd>O</kbd> 오프닝</button>
        <button data-cmd="ending" title="선택한 영웅의 엔딩 감상"><kbd>E</kbd> 엔딩</button>
        <button data-cmd="guide"><kbd>H</kbd> 전투 안내</button>
        <span class="tools-spacer"></span>
        <button data-cmd="difficulty" title="난이도 전환 (표준 / 악몽 / 2회차 루프)"><kbd>G</kbd> <b>표준</b></button>
        <button data-cmd="crt" aria-label="CRT 화면 전환"><kbd>F2</kbd> CRT</button>
        <button data-cmd="mute" aria-label="소리 전환"><kbd>M</kbd><span>소리</span></button>
      </div>
      <div class="record-pill" hidden></div>
      <header>
        <h1 data-caption="붉은 일식의 성채">붉은 일식의 성채</h1>
        <div>${ornament()}<b>PLAYER SELECT</b>${ornament()}</div>
      </header>
      <div class="heroes" role="group" aria-label="좌우 키로 영웅 선택">
        ${CLASS_LIST.map((hero, i) => {
          const mark = marks[i];
          return `<button type="button" class="champion" data-hero="${hero.id}"
            aria-label="${hero.heroNameKo} · ${hero.nameKo}" style="left:${mark.x / 10}em;--shine:${hero.accentHex};--tall:${mark.h / 10}em;--dx:${mark.dx / 10}em">
            <span class="shade"></span>
            <span class="summon"></span>
            <span class="painting"><img alt="" draggable="false"/><i style="left:${mark.tip[0]}%;top:${mark.tip[1]}%"></i></span>
            <span class="cursor" aria-hidden="true"><b>1P</b></span>
            ${hero.id === 'mage' ? '<span class="new-hero">신규 · 대마법사</span>' : ''}
            <span class="plate"><em>${hero.heroNameKo}</em></span>
          </button>`;
        }).join('')}
      </div>
      <canvas aria-hidden="true" width="1440" height="618"></canvas>
      <footer>
        <button class="profile" data-cmd="guide" aria-label="선택한 영웅의 기술 및 전투 안내">
          <span class="cameo"><img alt="" draggable="false"/></span>
          <span class="biography" aria-live="polite"><strong></strong><span></span><em></em></span>
        </button>
        <div class="ratings">${['체력', '공격', '방어', '속도', '점프'].map((name) => `<div><span>${name}</span><i><b></b></i><strong></strong></div>`).join('')}</div>
        <div class="destination">
          <button data-cmd="destinations" aria-label="시작 지점 목록"><small>시작 지점</small><b></b><strong></strong></button>
          <button class="earlier" aria-label="이전 시작 지점">▲</button>
          <button class="later" aria-label="다음 시작 지점">▼</button>
        </div>
        <div class="quests">
          <button data-cmd="play">${star}<b>모험 시작</b><kbd>Enter</kbd></button>
          <button data-cmd="arena" title="도전할 때마다 배경, 몬스터, 수문장이 바뀝니다"><span>90초 투기장</span><kbd>T</kbd></button>
          <button data-cmd="coop"><span>온라인 협동</span><kbd>N</kbd></button>
        </div>
      </footer>
      <div class="hints"><span>◀ &nbsp; ▶　영웅 선택</span>${star}<span>▲ &nbsp; ▼　시작 지점</span>${star}<span>Enter / J　선택 확정</span></div>
      <div class="notice" role="status" hidden></div>
      <div class="veil" hidden><section role="dialog" aria-modal="true" aria-labelledby="codex-title">
        <h2 id="codex-title"></h2>
        <button class="dismiss" data-cmd="close" aria-label="닫기">×</button>
        <div class="codex"></div>
      </section></div>
    </div>`;
    this.find('.court').style.backgroundImage = 'url("' + selectionArt('bastion') + '")';
    this.fx = new Forecourt(this.find('canvas'));
    this.buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.champion'));
    this.buttons.forEach((button, i) => {
      const img = button.querySelector('img')!;
      img.onerror = () => {
        img.onerror = null;
        img.src = getPortraitAssetUrl(CLASS_LIST[i].id);
        img.classList.add('substitute');
      };
      img.src = selectionArt(CLASS_LIST[i].id);
      button.onclick = () => this.actions.chooseHero(i);
      button.ondblclick = () => this.actions.command('play');
    });
    root.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach((button) => {
      button.onclick = () => this.actions.command(button.dataset.cmd as Command);
    });
    this.find('.earlier').onclick = () => this.actions.chooseStage(this.stage - 1);
    this.find('.later').onclick = () => this.actions.chooseStage(this.stage + 1);
    this.find('.veil').onclick = (e) => {
      if (e.target === e.currentTarget) this.actions.command('close');
    };
    (document.getElementById('game-shell') ?? document.body).appendChild(root);
  }

  selectHero(index: number) {
    this.index = index;
    this.buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    const cls = CLASS_LIST[index];
    const stats = cls.stats;
    this.root.style.setProperty('--accent', cls.accentHex);
    const face = this.find<HTMLImageElement>('.cameo img');
    const portrait = getAssetManifest().portraits?.[cls.id];
    face.onerror = () => {
      face.onerror = null;
      face.src = selectionArt(cls.id);
    };
    face.src = portrait?.enabled ? resolvePublicAssetUrl(portrait.path) : getPortraitAssetUrl(cls.id);
    this.find('.biography strong').textContent = cls.nameKo;
    this.find('.biography span').textContent = summaries[cls.id];
    this.find('.biography em').textContent = 'U　' + cls.specialNameKo;
    const ratings = [stats.hpRating, stats.atkRating, stats.defRating, stats.spdRating, stats.jmpRating];
    this.root.querySelectorAll<HTMLElement>('.ratings div').forEach((bar, i) => {
      bar.querySelector('b')!.style.width = ratings[i] * 10 + '%';
      bar.querySelector('strong')!.textContent = String(ratings[i]);
    });
    this.fx.focus(marks[index].x, cls.accentHex);
    if (this.panel === 'guide') this.showGuide();
  }

  selectStage(index: number) {
    this.stage = index;
    const id = destinations[index];
    const [number, name] = labelFor(id);
    const bgSlot = id === 'shop' ? 'stage1' : id === 'dragon_lair' ? 'stage3' : id;
    const backdrop = getAssetManifest().backgrounds?.[bgSlot];
    const thumb = this.find('[data-cmd=destinations]');
    thumb.style.backgroundImage = backdrop?.enabled ? 'url("' + resolvePublicAssetUrl(backdrop.thumbnail ?? backdrop.path) + '")' : '';
    this.find('.destination b').textContent = number;
    this.find('.destination strong').textContent = name;
    this.root
      .querySelectorAll<HTMLButtonElement>('.codex button')
      .forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }

  refresh(crt: boolean, muted: boolean, difficulty: RunDifficulty = 'normal', record?: HeroArcadeRecord, loop2Unlocked = false) {
    this.root.classList.toggle('crt', crt);
    this.find('[data-cmd=crt]').setAttribute('aria-pressed', String(crt));
    this.find('[data-cmd=mute]').setAttribute('aria-pressed', String(!muted));
    this.find('[data-cmd=mute] span').textContent = muted ? '음소거' : '소리';
    const cfg = difficultyConfig(difficulty);
    const diffBtn = this.find<HTMLButtonElement>('[data-cmd=difficulty]');
    diffBtn.style.color = cfg.colorHex;
    diffBtn.title = `${cfg.labelKo} · ${cfg.descKo}${loop2Unlocked ? ' (2회차 해금)' : ''}`;
    diffBtn.querySelector('b')!.textContent = cfg.labelKo;
    const pill = this.find('.record-pill');
    if (record && (record.bestScore > 0 || record.best1CC || record.dragonSlain)) {
      const tags = [
        record.best1CC ? '★ 1CC' : null,
        record.dragonSlain ? '🐉 용살자' : null,
        record.nightmareClear ? '악몽 클리어' : null,
        record.loop2Clear ? '2회차 클리어' : null,
        record.bestScore > 0 ? `BEST ${record.bestScore.toLocaleString()}` : null,
      ].filter(Boolean);
      pill.textContent = tags.join(' · ');
      pill.hidden = false;
    } else {
      pill.textContent = loop2Unlocked ? '★ 2회차 루프 해금' : '';
      pill.hidden = !loop2Unlocked;
    }
  }

  notice(msg: string) {
    const toast = this.find('.notice');
    toast.textContent = msg;
    toast.hidden = false;
  }

  get activePanel() {
    return this.panel;
  }
  toggle(panel?: 'guide' | 'destinations') {
    this.panel = this.panel === panel ? undefined : panel;
    this.find('.veil').hidden = !this.panel;
    if (this.panel === 'guide') this.showGuide();
    else if (this.panel === 'destinations') {
      this.find('h2').textContent = '시작 지점 선택';
      const book = this.find('.codex');
      book.innerHTML = destinations
        .map((id, i) => {
          const [number, name] = labelFor(id);
          return `<button aria-pressed="${i === this.stage}"><kbd>${i + 1}</kbd><b>${number}</b>${name}</button>`;
        })
        .join('');
      book.querySelectorAll('button').forEach(
        (b, i) =>
          (b.onclick = () => {
            this.actions.chooseStage(i);
            this.toggle();
          })
      );
    }
  }

  private showGuide() {
    const hero = CLASS_LIST[this.index];
    this.find('h2').textContent = hero.heroNameKo + ' · ' + hero.nameKo;
    const form = awakenings[hero.id];
    const moves = [
      ['무장', hero.weaponKo],
      ['특성', hero.passiveNameKo + '　' + hero.passiveSummaryKo],
      ['공중', hero.jumpTraitKo],
      ['연속기', hero.combatTraitKo],
      ['기술', 'U  ' + hero.specialNameKo + '　 /　 J + K  ' + hero.megaCrashNameKo +
        (hero.id === 'mage' ? '' : '　 /　 마법  ' + hero.magicNameKo)],
      ['조작', 'J  공격　 K  점프　 L  방어　 Shift  대시　 가드+↓  앉기'],
      ['고급', '낙법(피격 중 K) · 다운 추격(↓+J/앉아 베기) · 벽 튕김 콤보'],
      ['일식', 'R  섬광 돌파　　 L + R  일식 해방'],
    ];
    if (hero.id === 'mage') {
      moves.push(['주문', MAGE_SPELLS.map((s) => s.slot + '  ' + s.nameKo).join('　 /　 ')]);
    }
    moves.push(
      ['각성', `스테이지 첫 치명상 때 ${Math.round(AWAKENING_CHANCE * 100)}% 확률로 HP 1로 버팁니다. 다음 피해에 쓰러집니다.`],
      [form.name, form.boon + '　 /　 ' + form.burden]
    );
    this.find('.codex').innerHTML =
      moves.map(([label, value]) => `<p><b>${label}</b><span>${value}</span></p>`).join('') +
      '<small>◀　▶　다른 영웅 보기　　　H / Esc　닫기</small>';
  }

  update(time: number) {
    this.fx.paint(time);
  }
  destroy() {
    this.root.remove();
  }
}
