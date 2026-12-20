import { getBackgroundConfig, resolvePublicAssetUrl } from '../../assets/AssetManifest';
import type { Merchant } from '../../data/merchant';
import { STAGE_DEFS } from '../../data/stages';
import { journeyRoutes } from '../../net/CoopProtocol';
import { layouts } from '../boss/BossFrames';

type Destination = Merchant['destination'];

const routes = {
  stage2a: [
    'lich',
    '성화의 불꽃 무기는 시야 반경을 1.5배로 넓힙니다.',
    '리치는 주기적으로 망자를 불러냅니다. 마법을 피하며 소환된 적을 먼저 처치하세요.',
  ],
  stage2b: [
    'arachne',
    '피의 제단을 무너뜨리고 샹들리에를 떨어뜨리세요.',
    '카밀라는 거미로 변신합니다. 높은 난이도에 도전해 골드와 두루마리를 챙기세요.',
  ],
  stage3: [
    'ignis',
    '냉각 밸브를 열어 용암을 억제하세요. 분출구로 적을 밀어 넣으면 피해를 줄 수 있습니다.',
    '이그니스는 마법에 면역입니다. 양손을 부수고 열린 노심에 물리 공격을 가하세요.',
  ],
  stage4: [
    'vesper',
    '강풍은 가드로 버티고, 피뢰침을 쳐서 방전시키세요.',
    '베스페르가 날개를 펴면 밀려날 준비를 하고, 뇌전 숨결은 위아래로 피하세요.',
  ],
  stage4b: [
    'ossian',
    '등을 보이면 석상이 돌진합니다. 잠든 석상은 광선을 막아 줍니다.',
    '석화의 시선에는 멀리서도 등을 돌리세요.',
  ],
  stage5: [
    'archdemon',
    '붉은 일식이 오면 태양 문양으로 피하고 태양의 종을 울리세요.',
    '일식의 군주를 쓰러뜨리면 마룡 각성 최종전이 이어집니다.',
  ],
} as const;

export function destinationTitle(id: Destination, coop: boolean) {
  if (id === 'stage2_branch' || id === 'stage4_branch') {
    const chapter = id === 'stage2_branch' ? '2장' : '4장';
    return chapter + (coop ? ' 경로 투표' : ' 갈림길 선택');
  }
  return (id === 'stage5' ? '최종장' : id.slice(-1) + '장') + ' · ' + STAGE_DEFS[id].titleKo;
}

function portrait(boss: (typeof routes)[keyof typeof routes][0]) {
  const grid = layouts[boss];
  return `<i class="guardian ${boss}" style="aspect-ratio:${grid.width} / ${grid.height}">
    <img alt="" fetchpriority="low" src="${resolvePublicAssetUrl('assets/monsters/' + boss + '.webp')}" style="width:${grid.columns * 100}%">
  </i>`;
}

// Load the next encounter at low priority while the shop is visible.
// A hidden CSS background would wait for the player to open the map.
function route(id: keyof typeof routes, vote: boolean, corners: string) {
  const stage = STAGE_DEFS[id];
  const [boss, tip, tactic] = routes[id];
  const difficulty = { stage2a: 2, stage2b: 3, stage3: 4, stage4: 4, stage4b: 4, stage5: 5 }[id];
  const bg = getBackgroundConfig(id);
  const scenery = bg?.enabled ? resolvePublicAssetUrl(bg.path) : '';
  return `<button class="route" data-route="${id}" style="--tone:${stage.bannerColor}">
    <span class="scene" style="background-image:url('${scenery}')">
      ${portrait(boss)}
      <span class="chapter">${stage.stageCode}　<span aria-label="난이도 ${difficulty}">${'★'.repeat(difficulty)}</span></span>
      <strong>${stage.titleKo}</strong>
    </span>
    <span class="brief"><b>${stage.bossNameKo}</b>${vote ? '<span class="votes"></span>' : ''}
      <span>${tip}</span><span>${tactic}</span>
    </span>${corners}
  </button>`;
}

function dragonLairCard(corners: string): string {
  const bg = getBackgroundConfig('stage3');
  const scenery = bg?.enabled ? resolvePublicAssetUrl(bg.path) : '';
  const grid = layouts.vesper;
  return `<button class="route dragon-lair" data-route="dragon_lair" style="--tone:#ff9b42">
    <span class="scene" style="background-image:url('${scenery}')">
      <i class="guardian vesper dragon-tint" style="aspect-ratio:${grid.width} / ${grid.height}">
        <img alt="" fetchpriority="low" src="${resolvePublicAssetUrl('assets/monsters/vesper.webp')}" style="width:${grid.columns * 100}%">
      </i>
      <span class="chapter">HIDDEN　<span aria-label="위험도 5">★★★★★</span></span>
      <strong>홍련룡의 둥지</strong>
    </span>
    <span class="brief"><b>선택형 히든 보스 · 홍련룡 신나스</b>
      <span>+2,500 G, 여명의 전설 무기, 공격력 +15% 용살자의 축복!</span>
      <span>고위험 결전 뒤 최종 결전 Stage 5로 직행합니다.</span>
    </span>${corners}
  </button>`;
}

export function journey(dest: Destination, coop: boolean, ready: string, flourish: string, corners: string) {
  const choices = journeyRoutes(dest);
  const hasDragon = dest === 'stage5';
  const fork = choices.length === 2;
  return `<section class="journey">
    <h2>${flourish}${fork ? (coop ? '갈림길 투표' : '갈림길 선택') : hasDragon ? '최종 결전 / 히든 루트' : '다음 여정'}${flourish}</h2>
    <div class="paths">${choices.map(id => route(id, fork && coop, corners)).join('')}${hasDragon ? dragonLairCard(corners) : ''}</div>
    <p class="decision">${coop ? '전원이 준비하면 출발합니다.' : hasDragon ? '정규 결전으로 바로 가거나, 고위험 홍련룡에게 도전할 수 있습니다.' : '지금까지 모은 장비와 물품을 가지고 출발합니다.'}</p>
    <output class="notice" hidden></output>
    <div class="travel-actions"><button class="back seal">‹　상점으로 돌아가기</button>${ready}</div>
  </section>`;
}
