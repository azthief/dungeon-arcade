import type { SpellArt } from '../graphics/fx/SpellArt';
import type { WeaponDefinition } from './weapons';

export type SpellSlot = 1 | 2 | 3 | 4 | 5;

export const MAGE_SPELLS = [
  {
    slot: 1, id: 'flame', nameKo: '불기둥', shortKo: '화염', nameEn: 'Pyre',
    shortDescKo: '전방에 불기둥을 솟구쳐 화상을 입힙니다.',
    cooldownMs: 2600, icon: 'inferno', tint: 0xff7942,
  },
  {
    slot: 2, id: 'frost', nameKo: '서리 고리', shortKo: '서리', nameEn: 'Frost Ring',
    shortDescKo: '주변 적을 밀어내고 잠시 기절시킵니다.',
    cooldownMs: 4800, icon: 'star', tint: 0x70efff,
  },
  {
    slot: 3, id: 'ward', nameKo: '별빛 장막', shortKo: '장막', nameEn: 'Starlight Veil',
    shortDescKo: '자신과 가까운 아군을 1.5초간 보호합니다.',
    cooldownMs: 12000, icon: 'lily', tint: 0xe4a2ff,
  },
  {
    slot: 4, id: 'chain', nameKo: '연쇄 번개', shortKo: '뇌전', nameEn: 'Chain Lightning',
    shortDescKo: '번개가 적을 따라 최대 네 명까지 튕깁니다.',
    cooldownMs: 6800, icon: 'storm', tint: 0x729fff,
  },
  {
    slot: 5, id: 'meteor', nameKo: '유성 낙하', shortKo: '유성', nameEn: 'Falling Star',
    shortDescKo: '가까운 적에게 유성을 떨어뜨려 주변을 불태웁니다.',
    cooldownMs: 14500, icon: 'eclipse', tint: 0xffbb4b,
  },
] as const satisfies readonly {
  slot: SpellSlot;
  id: string;
  nameKo: string;
  shortKo: string;
  nameEn: string;
  shortDescKo: string;
  cooldownMs: number;
  icon: SpellArt;
  tint: number;
}[];

export type MageSpell = (typeof MAGE_SPELLS)[number];

export function spellCooldown(spell: MageSpell, staff: WeaponDefinition): number {
  return Math.round(spell.cooldownMs * staff.spellCooldownMult);
}

export function spellTime(ms: number): string {
  return (Math.ceil(ms / 100) / 10).toFixed(1) + '초';
}
