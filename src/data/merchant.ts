import { CHARMS, DAWN_SHARD, charmBonuses, charmDescription } from './charms';
import { MERCHANT_STORIES, SERA_FAREWELL } from './merchantStories';
import { CLASS_LIST, CLASS_MAP } from './classes';
import { createInitialRingSlots } from './items';
import { getClassSkill } from './skills';
import { getWeapon } from './weapons';
import type { CarryoverState, ClassId, RingItemId, SkillId, StageDestination, StageId, WeaponId } from '../types/game';

export const MERCHANT_STAGES = ['stage1', 'stage2a', 'stage2b', 'stage3', 'stage4'] as const;
export type MerchantStage = (typeof MERCHANT_STAGES)[number];
export type ShopTab = 'combat' | 'supply';
type Stock = [RingItemId, number][];

export interface Merchant {
  name: string;
  sign: string;
  greeting: string;
  destination: StageDestination;
  bundle: { name: string; contents: Stock; price: number };
  special: WeaponId | SkillId;
  provisions: Stock;
  meal: [string, number, number];
}

export const MERCHANTS: Record<MerchantStage, Merchant> = {
  stage1: {
    name: '여우 행상 로렌',
    sign: '성문 앞 여우 장터',
    greeting: '갈림길 앞이야. 가벼운 여행 채비부터 어때?',
    destination: 'stage2_branch',
    bundle: {
      name: '여우의 여행 꾸러미',
      contents: [
        ['potion', 1],
        ['dagger', 2],
      ],
      price: 165,
    },
    special: 'stun_strike',
    provisions: [
      ['potion', 1],
      ['holy_water', 2],
      ['burning_oil', 2],
      ['dagger', 4],
    ],
    meal: ['모닥불 꼬치', 50, 100],
  },
  stage2a: {
    name: '까마귀 약제사 모르',
    sign: '납골당의 푸른 약방',
    greeting: '불꽃을 견디려면 이 푸른 병을 챙겨 가게.',
    destination: 'stage3',
    bundle: {
      name: '망자지기 약상자',
      contents: [
        ['holy_water', 2],
        ['potion', 1],
      ],
      price: 240,
    },
    special: 'silver_storm',
    provisions: [
      ['holy_water', 3],
      ['potion', 2],
      ['dagger', 4],
      ['magic_scroll', 1],
    ],
    meal: ['약초 닭구이', 65, 110],
  },
  stage2b: {
    name: '달빛 필경사 이레나',
    sign: '수도원의 비밀 서고',
    greeting: '용광로의 주인에겐 마법보다 비급이 잘 통해요.',
    destination: 'stage3',
    bundle: {
      name: '필경사의 봉인함',
      contents: [
        ['magic_scroll', 1],
        ['holy_water', 1],
      ],
      price: 285,
    },
    special: 'rising_launcher',
    provisions: [
      ['magic_scroll', 2],
      ['burning_oil', 2],
      ['holy_water', 2],
      ['potion', 1],
    ],
    meal: ['수도원 만찬', 85, 155],
  },
  stage3: {
    name: '화로지기 도른',
    sign: '잿불 대장간',
    greeting: '내 화로에서 막 꺼냈지. 아직 열기가 남아 있어!',
    destination: 'stage4_branch',
    bundle: {
      name: '대장장이의 배낭',
      contents: [
        ['dagger', 4],
        ['potion', 2],
      ],
      price: 320,
    },
    special: 'crimson_flame',
    provisions: [
      ['holy_water', 3],
      ['burning_oil', 3],
      ['potion', 2],
      ['dagger', 6],
    ],
    meal: ['화덕 통구이', 100, 170],
  },
  stage4: {
    name: '별을 읽는 세라',
    sign: '첨탑의 별빛 공방',
    greeting: '이곳이 마지막 쉼터. 별의 가호가 그대와 함께.',
    destination: 'stage5',
    bundle: {
      name: '새벽별의 축복',
      contents: [
        ['magic_scroll', 2],
        ['potion', 1],
      ],
      price: 540,
    },
    special: 'eclipse_relic',
    provisions: [
      ['magic_scroll', 3],
      ['potion', 3],
      ['burning_oil', 2],
      ['dagger', 6],
    ],
    meal: ['별빛 연회', 200, 210],
  },
};

export function previewMerchant(search: string): MerchantStage | undefined {
  const shop = new URLSearchParams(search).get('shop');
  return MERCHANT_STAGES.find(stage => stage === 'stage' + shop);
}

export function merchantStage(id?: StageId): MerchantStage {
  // Both sky bridges meet at Sera’s last workshop before the throne.
  if (id === 'stage4b') return 'stage4';
  return id && id !== 'stage5' ? id : 'stage1';
}

// Dorn works the party's shards on arrival, before purchases or ready votes.
// The forged effect belongs to the hero, independent of the equipped weapon.
export const SHARD_TRADE_GOLD = 150;
export function forgeCoreShard(state: CarryoverState): CarryoverState {
  if (state.ignisGear !== 'core_shard') return state;
  if (state.classId === 'paladin') return { ...state, ignisGear: 'sun_shield' };
  if (state.classId === 'mercenary') return { ...state, ignisGear: 'ember_axe' };
  return { ...state, ignisGear: undefined, gold: state.gold + SHARD_TRADE_GOLD };
}

// Only the first empty visit receives starting gold. Every trip between
// stalls takes an isolated copy of the current purchases and progression.
export function prepareShopState(incoming?: CarryoverState, fallback: ClassId = 'paladin'): CarryoverState {
  const fallbackClass = CLASS_MAP[fallback] ?? CLASS_MAP.paladin;
  if (incoming) {
    const owned: WeaponId[] = incoming.ownedWeapons?.length
      ? Array.from(new Set<WeaponId>(['iron_default', ...incoming.ownedWeapons]))
      : ['iron_default'];
    const equipped: WeaponId =
      incoming.equippedWeaponId && owned.includes(incoming.equippedWeaponId)
        ? incoming.equippedWeaponId
        : 'iron_default';
    return {
      ...incoming,
      charms: [...new Set(incoming.charms ?? [])],
      ringSlots: incoming.ringSlots.filter(s => POUCHES.get(incoming.classId)?.has(s.id)).map(s => ({ ...s })),
      hpUpgradesPurchased: incoming.hpUpgradesPurchased ?? 0,
      unlockedSkills: [...new Set(incoming.unlockedSkills ?? [])],
      ownedWeapons: owned,
      equippedWeaponId: equipped,
    };
  } else {
    return {
      classId: fallbackClass.id,
      hp: fallbackClass.stats.hp,
      maxHp: fallbackClass.stats.hp,
      score: 0,
      gold: 850,
      kills: 0,
      maxCombo: 0,
      elapsedSeconds: 0,
      ringSlots: createInitialRingSlots(fallbackClass).map((s) => ({ id: s.id as RingItemId, count: s.count })),
      hpUpgradesPurchased: 0,
      unlockedSkills: [],
      ownedWeapons: ['iron_default'],
      equippedWeaponId: 'iron_default',
    };
  }
}

export function nextStall(current: MerchantStage, direction: number, carryover: CarryoverState) {
  const i = MERCHANT_STAGES.indexOf(current);
  const preview = MERCHANT_STAGES[(i + Math.sign(direction) + MERCHANT_STAGES.length) % MERCHANT_STAGES.length];
  return { preview, carryover };
}

// A conversation belongs to this visit. Only the gift travels with the hero.
export function talkToMerchant(stage: MerchantStage, previousTurn: number, state: CarryoverState) {
  const lines = MERCHANT_STORIES[stage];
  const turn = (previousTurn % lines.length) + 1;
  const farewell = stage === 'stage4' && turn === 10;
  const grant = farewell && !state.charms?.includes(DAWN_SHARD);
  return {
    turn, total: lines.length, grant,
    text: farewell && !grant ? SERA_FAREWELL : lines[turn - 1],
    state: grant ? { ...state, charms: [...(state.charms ?? []), DAWN_SHARD] } : state,
  };
}

interface Listing {
  id: string;
  titleKo: string;
  descKo: string;
  price: number;
  iconKey: string;
  badge?: string;
}

export type ShopOffer = Listing &
  (
    | { kind: 'skill'; skillId: SkillId }
    | { kind: 'weapon'; weaponId: WeaponId }
    | { kind: 'goods'; contents: Stock }
    | { kind: 'charm'; stageId: MerchantStage }
    | { kind: 'meal'; heal: number }
    | { kind: 'boost' }
  );

const UNIT_PRICE: Record<RingItemId, number> = {
  dagger: 30,
  holy_water: 80,
  burning_oil: 90,
  potion: 150,
  magic_scroll: 300,
};
const ITEM_NAMES: Record<RingItemId, string> = {
  dagger: '단검',
  holy_water: '성수병',
  burning_oil: '기름병',
  potion: '치유 물약',
  magic_scroll: '마법 두루마리',
};
const POUCHES = new Map(
  CLASS_LIST.map((cls) => [cls.id, new Map(createInitialRingSlots(cls).map((s) => [s.id, s.maxCount]))])
);
const stockCap = (state: CarryoverState, id: RingItemId) => POUCHES.get(state.classId)!.get(id)!;
const stockText = (items: Stock) => items.map(([id, n]) => ITEM_NAMES[id] + ' ×' + n).join('  +  ');
const stockCost = (items: Stock) => items.reduce((sum, [id, n]) => sum + UNIT_PRICE[id] * n, 0);

export function shopCatalog(stage: MerchantStage, classId: ClassId): Record<ShopTab, ShopOffer[]> {
  const merchant = MERCHANTS[stage];
  const slots = createInitialRingSlots(CLASS_MAP[classId]);
  const icon = (id: RingItemId) => slots.find((slot) => slot.id === id)!.iconKey;
  const { bundle, special, meal } = merchant;
  const combat: ShopOffer[] = classId === 'mage' ? [] : [
    {
      kind: 'goods',
      id: 'bundle_' + stage,
      titleKo: bundle.name,
      contents: bundle.contents,
      descKo: stockText(bundle.contents),
      iconKey: icon(bundle.contents[0][0]),
      price: bundle.price,
      badge: '특산품',
    },
  ];
  const charm = CHARMS[stage];
  combat.push({
    id: 'charm_' + stage,
    kind: 'charm',
    stageId: stage,
    titleKo: charm.nameKo,
    price: charm.price,
    iconKey: charm.iconKey,
    descKo: charmDescription(stage, classId),
    badge: '여정 부적',
  });
  const deal = (id: SkillId | WeaponId, price: number) =>
    special === id ? { price: Math.round(price * 0.8), badge: '20% 할인' } : { price };
  for (const id of ['stun_strike', 'rising_launcher'] as const) {
    const skill = getClassSkill(classId, id);
    combat.push({
      id: 'skill_' + id,
      kind: 'skill',
      skillId: id,
      titleKo: skill.nameKo,
      iconKey: skill.iconKey,
      descKo: skill.shopDescKo,
      ...deal(id, skill.price),
    });
  }
  const omitted: Record<MerchantStage, WeaponId> = {
    stage1: 'eclipse_relic',
    stage2a: 'eclipse_relic',
    stage2b: 'crimson_flame',
    stage3: 'silver_storm',
    stage4: 'crimson_flame',
  };
  for (const id of ['crimson_flame', 'silver_storm', 'eclipse_relic'] as const) {
    if (id === omitted[stage]) continue;
    const weapon = getWeapon(id, classId);
    combat.push({
      id: 'weapon_' + id,
      kind: 'weapon',
      weaponId: id,
      titleKo: weapon.nameKo,
      descKo: weapon.shortDescKo,
      iconKey: weapon.iconKey,
      ...deal(id, weapon.price),
    });
  }
  const supply: ShopOffer[] = merchant.provisions
    .filter(([id]) => POUCHES.get(classId)!.has(id))
    .map(([id, count]) => ({
      kind: 'goods',
      id,
      titleKo: stockText([[id, count]]),
      contents: [[id, count]],
      descKo: slots.find((slot) => slot.id === id)!.shortDescKo,
      iconKey: icon(id),
      price: UNIT_PRICE[id] * count,
    }));
  supply.push(
    {
      id: 'heal_50',
      kind: 'meal',
      titleKo: meal[0],
      descKo: '지금 HP를 최대 ' + meal[1] + ' 회복합니다.',
      heal: meal[1],
      price: meal[2],
      iconKey: 'pickup_meat',
    },
    {
      id: 'max_hp_boost',
      kind: 'boost',
      titleKo: '생명의 성유',
      descKo: '최대 HP +15 및 완전 회복 · 여정 중 두 번',
      price: 250,
      iconKey: 'pickup_gold',
    }
  );
  return { combat, supply };
}

interface Quote {
  price: number;
  blocked?: string;
  label?: string;
  received?: Stock;
  partial?: boolean;
}

// Leave purchases atomic. Only charge for units that fit, preserving the
// merchant's discount for bundles so a full pouch never wastes a purchase.
export function quoteOffer(state: CarryoverState, offer: ShopOffer): Quote {
  const { price } = offer;
  switch (offer.kind) {
    case 'charm':
      if (state.charms?.includes(offer.stageId))
        return { price: 0, label: '소지 중', blocked: '이미 이 부적의 가호가 깃들어 있습니다.' };
      break;
    case 'skill':
      if (state.unlockedSkills?.includes(offer.skillId))
        return { price: 0, label: '습득 완료', blocked: '이미 배운 비급입니다.' };
      break;
    case 'weapon':
      if (state.equippedWeaponId === offer.weaponId)
        return { price: 0, label: '장착 중', blocked: '지금 장착하고 있습니다.' };
      if (state.ownedWeapons?.includes(offer.weaponId)) return { price: 0, label: '장착하기' };
      break;
    case 'meal':
      if (state.hp >= state.maxHp) return { price: 0, label: 'HP 가득', blocked: '이미 체력이 가득 찼습니다.' };
      break;
    case 'boost':
      if ((state.hpUpgradesPurchased ?? 0) >= 2)
        return { price: 0, label: '강화 완료', blocked: '체력 보강을 두 번 모두 받았습니다.' };
      break;
    case 'goods': {
      if (offer.contents.some(([id]) => !POUCHES.get(state.classId)!.has(id))) {
        return { price: 0, blocked: '이 영웅은 해당 물품을 사용할 수 없습니다.' };
      }
      const received: Stock = [];
      for (const [id, n] of offer.contents) {
        const owned = state.ringSlots.find((slot) => slot.id === id)?.count ?? 0;
        const count = Math.min(n, stockCap(state, id) - owned);
        if (count > 0) received.push([id, count]);
      }
      if (!received.length) return { price: 0, label: '가득 참', blocked: '소지 한도에 도달했습니다.' };
      const cost = stockCost(received),
        fullCost = stockCost(offer.contents);
      return { price: Math.ceil((price * cost) / fullCost), received, partial: cost < fullCost };
    }
  }
  return { price };
}

export function offerDetails(state: CarryoverState, offer: ShopOffer, quote: Quote): string {
  if (quote.partial) return '빈칸만 구매  ·  ' + stockText(quote.received!);
  if (offer.kind === 'goods' && offer.contents.length === 1) {
    const id = offer.contents[0][0];
    const count = state.ringSlots.find((slot) => slot.id === id)?.count ?? 0;
    const effect =
      id === 'potion'
        ? '즉시 HP ' + Math.round(charmBonuses(state.charms ?? []).potionRatio * 100) + '% 회복'
        : offer.descKo;
    return effect + '  ·  보유 ' + count + '/' + stockCap(state, id);
  }
  if (offer.kind === 'boost') return '최대 HP +15 및 완전 회복  ·  강화 ' + (state.hpUpgradesPurchased ?? 0) + '/2';
  return offer.descKo;
}

export function purchaseOffer(state: CarryoverState, offer: ShopOffer) {
  const quote = quoteOffer(state, offer);
  if (quote.blocked) return { ok: false, message: quote.blocked } as const;
  if (quote.price > state.gold)
    return { ok: false, message: '골드가 ' + (quote.price - state.gold) + ' G 부족합니다.' } as const;
  const next: CarryoverState = { ...state, gold: state.gold - quote.price };
  let message = offer.titleKo;
  switch (offer.kind) {
    case 'charm':
      next.charms = [...(state.charms ?? []), offer.stageId];
      message += ' 획득';
      break;
    case 'skill':
      next.unlockedSkills = [...(state.unlockedSkills ?? []), offer.skillId];
      message += ' 습득';
      break;
    case 'weapon':
      if (quote.price) next.ownedWeapons = [...(state.ownedWeapons ?? ['iron_default']), offer.weaponId];
      next.equippedWeaponId = offer.weaponId;
      message += ' 장착';
      break;
    case 'meal':
      next.hp = Math.min(state.maxHp, state.hp + offer.heal);
      message += '  HP +' + (next.hp - state.hp);
      break;
    case 'boost':
      next.hpUpgradesPurchased = (state.hpUpgradesPurchased ?? 0) + 1;
      next.maxHp += 15;
      next.hp = next.maxHp;
      message += '  최대 HP +15';
      break;
    case 'goods':
      next.ringSlots = state.ringSlots.map((slot) => ({ ...slot }));
      for (const [id, count] of quote.received!) {
        const slot = next.ringSlots.find((item) => item.id === id);
        if (slot) slot.count += count;
        else next.ringSlots.push({ id, count });
      }
      message = stockText(quote.received!);
      break;
  }
  return { ok: true, state: next, message: message + (quote.price ? '    −' + quote.price + ' G' : '') } as const;
}
