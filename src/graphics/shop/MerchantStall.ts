import { getAssetManifest, resolvePublicAssetUrl } from '../../assets/AssetManifest';
import { STAGE_DEFS } from '../../data/stages';
import { journeyRoutes } from '../../net/CoopProtocol';
import { CLASS_MAP } from '../../data/classes';
import { CHARMS, DAWN_SHARD } from '../../data/charms';
import { MAGE_SPELLS } from '../../data/mageSpells';
import {
  MERCHANTS,
  MERCHANT_STAGES,
  offerDetails,
  quoteOffer,
  type Merchant,
  type MerchantStage,
  type ShopOffer,
  type ShopTab,
} from '../../data/merchant';
import { getClassSkill } from '../../data/skills';
import { CURSE_BREAK_SWINGS } from '../../systems/HeroProgression';
import { ARMORY_COLUMNS, ARMORY_URL, getWeapon } from '../../data/weapons';
import type { ClassId, CarryoverState } from '../../types/game';
import type { BranchVoteResult, StageBranchId, TransitionMemberStatus } from '../../net/CoopProtocol';
import { journey, destinationTitle } from './Journey';
import { shopFrame, supplyFrame, type ShopSheet } from './ShopArt';
import './shop.css';

type Actions = {
  talk(): void;
  endTalk(): void;
  tab(tab: ShopTab): void;
  browse(dir: number): void;
  focus(index: number): void;
  confirm(): void;
  ready(): void;
  title(): void;
};

const provisions = {
  dagger: '단검',
  holy_water: '성수',
  burning_oil: '기름병',
  war_hammer: '전투 해머',
  potion: '물약',
  magic_scroll: '마법 두루마리',
} as const;
const gold = (n: number) => n.toLocaleString('ko-KR') + ' G';
// Vite extracts the stylesheet into assets/. Resolve CSS variable URLs against the page first.
const art = (name: MerchantStage | 'wares' | 'ledger' | 'relics') =>
  new URL(resolvePublicAssetUrl('assets/merchants/' + name + '.webp'), document.baseURI).href;

const customWares = [
  // 0: Burning Oil Flask (amber glass jug with burning wick)
  `<svg class="ware custom-ware" aria-hidden="true" width="40" height="40" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="oilGlow" cx="50%" cy="22%" r="36%"><stop offset="0%" stop-color="#fff4a8"/><stop offset="55%" stop-color="#ff7a18" stop-opacity=".7"/><stop offset="100%" stop-color="#ff4800" stop-opacity="0"/></radialGradient>
      <linearGradient id="oilBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffdc8c"/><stop offset="45%" stop-color="#d45e1e"/><stop offset="100%" stop-color="#4e1612"/></linearGradient>
    </defs>
    <circle cx="32" cy="14" r="16" fill="url(#oilGlow)"/>
    <path d="M29 18Q25 8 33 4Q39 11 35 19Z" fill="#ffe680" stroke="#c83c0c" stroke-width="1.6"/>
    <path d="M26 20H38V26L46 34Q50 45 42 54H22Q14 45 18 34L26 26Z" fill="url(#oilBody)" stroke="#1a0b0e" stroke-width="2.6"/>
    <path d="M20 39Q27 35 33 38T44 38L40 51H24Z" fill="#ff8a1f" opacity=".88"/>
    <rect x="24" y="19" width="16" height="6" rx="2" fill="#e6ba63" stroke="#2c160c" stroke-width="2"/>
    <path d="M22 36Q19 42 23 48" fill="none" stroke="#fff2cc" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>
  </svg>`,
  // 1: Throwing War Hammer (flanged steel & gold hammer)
  `<svg class="ware custom-ware" aria-hidden="true" width="40" height="40" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="hamSteel" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#404b68"/><stop offset="48%" stop-color="#eef6ff"/><stop offset="100%" stop-color="#353d56"/></linearGradient>
      <linearGradient id="hamGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff0a6"/><stop offset="55%" stop-color="#d4963c"/><stop offset="100%" stop-color="#693b14"/></linearGradient>
    </defs>
    <g transform="translate(32 32) rotate(42)">
      <rect x="-4" y="-12" width="8" height="36" rx="2" fill="#8b4d24" stroke="#1b0c0e" stroke-width="2.4"/>
      <path d="M-21 -22H21L18 -6H-18Z" fill="url(#hamSteel)" stroke="#161424" stroke-width="2.6"/>
      <path d="M-21 -22L-25 -14L-21 -6H-14V-22ZM21 -22L25 -14L21 -6H14V-22Z" fill="url(#hamGold)" stroke="#1b0e12" stroke-width="2.2"/>
      <rect x="-6" y="-23" width="12" height="18" rx="1.5" fill="url(#hamGold)" stroke="#1b0e12" stroke-width="2"/>
      <circle cx="0" cy="-14" r="3.8" fill="#ff6a1f" stroke="#fff2b3" stroke-width="1.2"/>
      <circle cx="0" cy="24" r="5" fill="url(#hamGold)" stroke="#1b0e12" stroke-width="2.2"/>
    </g>
  </svg>`,
];

function ware(sheet: ShopSheet, index: number) {
  if (sheet === 'custom') return customWares[index] ?? customWares[0];
  const cols = sheet === 'armory' ? ARMORY_COLUMNS : 4;
  const x = ((index % cols) * 100) / (cols - 1);
  const y = (Math.floor(index / cols) * 100) / 3;
  return `<i class="ware" aria-hidden="true" style="background-image:var(--${sheet});background-size:${cols * 100}% 400%;background-position:${x}% ${y}%"></i>`;
}

const flourish = `<svg aria-hidden="true" width="74" height="16" viewBox="0 0 74 16" fill="currentColor">
  <path d="M0 8C24 7 46 6 64 8C42 10 23 9 0 8M37 5C53 5 47 -3 57 3L62 6Q54 4 51 5T37 5M37 11C53 11 47 19 57 13L62 10Q54 12 51 11T37 11M59 8L67 4 73 8 67 12Z"/>
</svg>`;

const corners = Array.from(
  { length: 4 },
  () => `<svg class="filigree" aria-hidden="true" viewBox="0 0 76 76">
  <path d="M2 74L2 2H74L54 5H33Q6 6 6 30V52Z M8 8H21L16 10 10 16 8 21ZM5 37L11 29Q9 51 5 55ZM36 5L30 11Q53 9 55 5Z"/>
  <path stroke="currentColor" fill="none" d="M9 48C13 25 30 26 25 15C18 6 8 25 15 28C23 31 23 18 17 22 M48 9Q19 15 8 48"/>
  <path d="M27 22L35 15 31 24 21 31Z M8 59L11 64 8 69 5 64ZM59 8L64 11 69 8 64 5Z"/>
</svg>`
).join('');

function booth(stage: MerchantStage, browsing: boolean) {
  const shop = MERCHANTS[stage];
  const flecks = Array.from(
    { length: 18 },
    (_, i) =>
      `<i style="left:${(i * 37 + 7) % 99}%;top:${42 + ((i * 11) % 49)}%;animation-delay:-${i * 0.73}s;animation-duration:${3 + (i % 5)}s"></i>`
  ).join('');
  return `<section class="booth" data-stage="${stage}" aria-label="${shop.sign}">
    <button data-action="portrait" aria-label="${shop.name} 대화하기" aria-controls="merchant-line">
      <img class="merchant" fetchpriority="high" alt="${shop.name}" src="${art(stage)}">
    </button>
    <div class="light" aria-hidden="true">${flecks}</div>
    <div class="merchant-gift" role="status" hidden></div>
    <div class="inscription">
      <div>${flourish}<strong>${shop.sign}</strong>${flourish}</div>
      <h1>${shop.name}</h1>
      <p id="merchant-line" aria-live="polite" aria-atomic="true">“${shop.greeting}”</p>
      <output class="notice" hidden></output>
    </div>
    <div class="conversation">
      <span class="page"></span>
      <button class="seal" data-action="talk" aria-label="대화하기" aria-keyshortcuts="T" aria-controls="merchant-line">
        <kbd>T</kbd><strong>대화하기</strong><b aria-hidden="true">›</b>
      </button>
      <button data-action="end-talk" hidden>닫기</button>
    </div>
    ${browsing ? '<button class="browse-arrow" data-action="prev" aria-label="이전 상점">‹</button><button class="browse-arrow" data-action="next" aria-label="다음 상점">›</button>' : ''}
    ${corners}
  </section>`;
}

export class MerchantStall {
  private root = document.createElement('div');
  private rows: HTMLButtonElement[] = [];
  private current?: ShopOffer[];
  private find<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  constructor(
    private stage: MerchantStage,
    destination: Merchant['destination'],
    cls: ClassId,
    browsing: boolean,
    coop: boolean,
    private actions: Actions
  ) {
    const hero = CLASS_MAP[cls];
    const portrait = getAssetManifest().portraits?.[cls]?.path ?? 'assets/portraits/' + cls + '.png';
    const ready = coop ? '<button class="ready seal"><kbd>R</kbd> <span>준비</span></button>' : '';
    const root = this.root;
    root.id = 'waystation';
    root.style.setProperty('--cover', `url("${art('ledger')}")`);
    root.style.setProperty('--relics', `url("${art('relics')}")`);
    const armory = new URL(resolvePublicAssetUrl(ARMORY_URL), document.baseURI).href;
    root.style.setProperty('--armory', `url("${armory}")`);
    root.style.setProperty('--wares', `url("${art('wares')}")`);
    // Only local catalog data and markup are interpolated. Party updates use textContent.
    root.innerHTML = `<div class="interior">
      <header>
        <img class="cameo" src="${resolvePublicAssetUrl(portrait)}" alt="">
        <div class="hero">
          <div><strong>${hero.heroNameKo}</strong><span>${hero.nameKo}</span></div>
          <div class="vitality"><i><b></b></i><span></span></div>
        </div>
        <div class="gear"><div>무기 <strong></strong></div><div>비급 <span></span></div></div>
        <div class="pack">${cls === 'mage' ? MAGE_SPELLS.map(spell =>
          `<span class="incantation" title="${spell.nameKo}" style="color:#${spell.tint.toString(16)}">${spell.shortKo}</span>`
        ).join('') : Object.entries(provisions)
          .map(
            ([id, name]) =>
              `<span title="${name}" aria-label="${name}">${ware(...supplyFrame[id as keyof typeof provisions])}<b data-slot="${id}"></b></span>`
          )
          .join('')}</div>
        <div class="purse">${ware('wares', 14)}<strong></strong></div>
      </header>
      <div class="market">
        ${booth(stage, browsing)}
        <section class="ledger" aria-label="판매 물품">
          <nav><button data-tab="combat"><kbd>1 / Q</kbd><strong>${cls === 'mage' ? '부적' : '특산품'} · 비급 · 무기</strong></button>
          <button data-tab="supply"><kbd>2 / E</kbd><strong>${cls === 'mage' ? '식사' : '보급품'} · 체력 강화</strong></button></nav>
          <div class="stock"></div>
          <div class="actions"><div class="balance"></div>
            <button class="depart seal"><span>${destinationTitle(destination, coop)}</span><b>›</b></button>${ready}
          </div>
        </section>
      </div>
      ${journey(destination, coop, ready, flourish, corners)}
      <footer>
        ${browsing ? `<button data-action="title">‹ 영웅 선택</button><span class="browse"><kbd>3</kbd><kbd>4</kbd> 상점 이동　${MERCHANT_STAGES.indexOf(stage) + 1} / ${MERCHANT_STAGES.length}</span>` : ''}
        ${coop ? '<div class="party" aria-live="polite"></div>' : ''}
        <div class="shopping"><span><kbd>↑ ↓</kbd> 선택</span><span><kbd>← →</kbd> 분류</span><span><kbd>Enter / J</kbd> 구매·장착</span><span><kbd>Tab / Esc</kbd> 다음 여정</span></div>
        <div class="reading" hidden><span><kbd>T / Enter / J</kbd> 다음 이야기</span><span><kbd>Esc</kbd> 대화 종료</span></div>
        <div class="travel"><span><kbd>방향키</kbd> 선택</span><span><kbd>Enter / J</kbd> ${coop ? (journeyRoutes(destination).length === 2 ? '투표' : '준비 전환') : '출발'}</span><span><kbd>Esc</kbd> 상점</span></div>
      </footer>
    </div>`;
    const painting = this.find<HTMLImageElement>('.merchant');
    painting.onerror = () => {
      painting.onerror = null;
      const bg = getAssetManifest().backgrounds?.[stage];
      if (bg?.enabled) painting.src = resolvePublicAssetUrl(bg.path);
      else painting.hidden = true;
    };
    this.find('[data-tab=combat]').onclick = () => actions.tab('combat');
    this.find('[data-tab=supply]').onclick = () => actions.tab('supply');
    this.find('[data-action=portrait]').onclick = actions.talk;
    this.find('[data-action=talk]').onclick = actions.talk;
    this.find('[data-action=end-talk]').onclick = actions.endTalk;
    if (browsing) {
      this.find('[data-action=prev]').onclick = () => actions.browse(-1);
      this.find('[data-action=next]').onclick = () => actions.browse(1);
      this.find('[data-action=title]').onclick = actions.title;
    }
    this.bind(this.find('.depart'), () => this.rows.length);
    this.bind(this.find('.back'), () => 2);
    root.querySelectorAll<HTMLButtonElement>('.route').forEach((button, i) => this.bind(button, () => i));
    root.querySelectorAll<HTMLButtonElement>('.ready').forEach((button) => (button.onclick = actions.ready));
    // Phaser owns Enter / Space. Keep focus on the game after a pointer purchase.
    root.onmousedown = (e) => e.preventDefault();
    (document.getElementById('game-shell') ?? document.body).appendChild(root);
  }

  private bind(button: HTMLElement, index: () => number) {
    button.onpointermove = (e) => {
      if (e.pointerType !== 'touch') this.actions.focus(index());
    };
    button.onclick = () => {
      this.actions.focus(index());
      this.actions.confirm();
    };
  }

  hero(state: CarryoverState, receivedGift = false) {
    const gift = this.find('.merchant-gift');
    if (this.stage === 'stage4' && state.charms?.includes(DAWN_SHARD) && gift.hidden) {
      const charm = CHARMS[DAWN_SHARD];
      gift.hidden = false;
      gift.innerHTML = `<svg viewBox="-20 -20 40 40" aria-hidden="true"><circle r="18"/>
        <path fill="${charm.gem}" fill-rule="evenodd" d="${charm.symbol}"/></svg>
        <span><strong>${charm.nameKo} ${receivedGift ? '획득' : '보유'}</strong><small>${charm.descKo}</small></span>`;
    }
    const weapon = getWeapon(state.equippedWeaponId ?? 'iron_default', state.classId);
    const skills = (state.unlockedSkills ?? []).map((s) => getClassSkill(state.classId, s).shortTagKo);
    const heroCls = CLASS_MAP[state.classId];
    const lv = Math.max(1, state.heroLevel ?? 1);
    this.find('.hero > div span').textContent = `LV.${lv} · ${heroCls.nameKo}`;
    this.find('.vitality b').style.width = (100 * state.hp) / state.maxHp + '%';
    this.find('.vitality span').textContent = `${state.hp} / ${state.maxHp}`;
    this.find('.gear strong').textContent = weapon.cursed
      ? `${weapon.nameKo} (해방 ${state.cursedSwings ?? 0}/${CURSE_BREAK_SWINGS})`
      : weapon.nameKo + '  ·  공격 +' + weapon.atkBonus;
    this.find('.gear span').textContent = skills.join(' · ') || '미습득';
    for (const slot of this.root.querySelectorAll<HTMLElement>('[data-slot]')) {
      slot.textContent = String(state.ringSlots.find((s) => s.id === slot.dataset.slot)?.count ?? 0);
    }
    const purse = this.find('.purse strong');
    if (purse.textContent && purse.textContent !== gold(state.gold)) {
      purse.animate([{ color: '#fffad6', transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 350 });
    }
    purse.textContent = gold(state.gold);
  }

  stock(state: CarryoverState, tab: ShopTab, offers: ShopOffer[], index: number) {
    if (this.current !== offers) {
      this.current = offers;
      this.root
        .querySelectorAll<HTMLElement>('[data-tab]')
        .forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tab === tab)));
      const shelf = this.find('.stock');
      this.rows = offers.map((offer, i) => {
        const row = document.createElement('button');
        row.className = 'offer';
        row.dataset.offer = offer.id;
        row.innerHTML = `<span class="item">${ware(...shopFrame(offer, this.stage, state.classId))}</span>
          <span class="details"><span><strong>${offer.titleKo}</strong><em></em></span><small></small></span>
          <b class="price"></b>`;
        this.bind(row, () => i);
        return row;
      });
      shelf.replaceChildren(...this.rows);
    }
    const balance = this.find('.balance');
    balance.classList.remove('poor');
    this.rows.forEach((row, i) => {
      const offer = offers[i];
      const q = quoteOffer(state, offer);
      const left = state.gold - q.price;
      row.classList.toggle('chosen', i === index);
      row.classList.toggle('poor', left < 0);
      row.classList.toggle('owned', !!q.blocked);
      row.classList.toggle('named', !!q.label);
      row.setAttribute('aria-disabled', String(!!q.blocked || left < 0));
      row.setAttribute('aria-current', String(i === index));
      row.querySelector('em')!.textContent = q.partial ? '일부 구매' : q.label ? '' : (offer.badge ?? '');
      row.querySelector('small')!.textContent = offerDetails(state, offer, q);
      row.querySelector('.price')!.textContent = q.label ?? gold(q.price);
      if (i === index) {
        balance.classList.toggle('poor', left < 0);
        balance.textContent = q.blocked
          ? q.label!
          : left < 0
            ? gold(-left) + ' 부족'
            : q.label
              ? '추가 비용 없음'
              : '구매 후  ' + gold(left);
      }
    });
    const leaving = index === offers.length;
    this.find('.depart').classList.toggle('chosen', leaving);
    if (leaving) balance.textContent = '다음 여정';
  }

  mode(mode: 'shop' | 'branch') {
    this.root.dataset.mode = mode;
  }

  dialogue(story?: { text: string; turn: number; total: number }) {
    this.root.classList.toggle('talking', !!story);
    this.find('.reading').hidden = !story;
    this.find('.shopping').hidden = !!story;
    this.find('[data-action=end-talk]').hidden = !story;
    this.find('.conversation .page').textContent = story ? `${story.turn} / ${story.total}` : '';
    const line = this.find('#merchant-line');
    line.textContent = `“${story?.text ?? MERCHANTS[this.stage].greeting}”`;
    if (story && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      line.animate([{ opacity: 0.55, transform: 'translateY(0.2em)' }, { opacity: 1, transform: 'none' }], { duration: 160 });
    }
  }
  branchFocus(index: number) {
    this.root.querySelectorAll('.route').forEach((button, i) => button.classList.toggle('chosen', i === index));
    this.find('.back').classList.toggle('chosen', index === 2);
  }

  party(members: TransitionMemberStatus[], ready: boolean, vote?: StageBranchId, decision?: BranchVoteResult) {
    const count = members.filter((m) => m.ready).length;
    const party = this.find('.party');
    party.replaceChildren(
      ...members.map((m) => {
        const label = document.createElement('span');
        label.classList.toggle('prepared', m.ready);
        label.textContent = `P${m.slot + 1} ${m.ready ? '준비' : '대기'}${m.vote ? ' · ' + STAGE_DEFS[m.vote].stageCode.replace('STAGE ', '') : ''}`;
        return label;
      })
    );
    this.root.querySelectorAll<HTMLButtonElement>('.ready').forEach((b) => {
      b.setAttribute('aria-pressed', String(ready));
      b.querySelector('span')!.textContent =
        (ready ? '준비 취소' : '준비') + (members.length ? ' ' + count + '/' + members.length : '');
    });
    this.root.querySelectorAll<HTMLElement>('.route').forEach((b) => {
      const id = b.dataset.route;
      const voters = members.filter((m) => m.vote === id);
      const badge = b.querySelector<HTMLElement>('.votes');
      if (badge) badge.textContent = (vote === id ? '내 선택　' : '') + voters.length + '표';
    });
    if (decision)
      this.find('.decision').textContent =
        (decision.isTie ? '동률 · 방장 선택' : '다수결') +
        '　' +
        decision.votesA +
        ' 대 ' +
        decision.votesB +
        '　·　' +
        STAGE_DEFS[decision.winner].titleKo +
        ' 출발 예정';
  }

  notice(value: string, color = '') {
    this.root.querySelectorAll<HTMLElement>('.notice').forEach((el) => {
      el.textContent = value;
      el.style.color = color;
      el.hidden = !value;
    });
    this.root.classList.toggle('notifying', !!value);
  }
  crt(on: boolean) {
    this.root.classList.toggle('crt', on);
  }
  destroy() {
    this.root.remove();
  }
}
