import { MERCHANT_STAGES, type MerchantStage, type ShopOffer } from '../../data/merchant';
import { weaponFrame } from '../../data/weapons';
import type { ClassId, RingItemId } from '../../types/game';

export type ShopSheet = 'wares' | 'relics' | 'armory' | 'custom';
export const supplyFrame: Record<RingItemId, readonly [ShopSheet, number]> = {
  dagger: ['relics', 12],
  holy_water: ['relics', 13],
  burning_oil: ['custom', 0],
  war_hammer: ['custom', 1],
  potion: ['relics', 14],
  magic_scroll: ['relics', 15],
};

export function shopFrame(
  offer: ShopOffer,
  stage: MerchantStage,
  hero: ClassId
): readonly [ShopSheet, number] {
  switch (offer.kind) {
    case 'charm':
      return ['wares', 5 + MERCHANT_STAGES.indexOf(offer.stageId)];
    case 'skill':
      return ['wares', offer.skillId === 'stun_strike' ? 10 : 11];
    case 'meal':
      return ['wares', 12];
    case 'boost':
      return ['wares', 13];
    case 'weapon':
      return ['armory', weaponFrame(offer.weaponId, hero)];
    case 'goods':
      return offer.contents.length > 1
        ? ['wares', MERCHANT_STAGES.indexOf(stage)]
        : supplyFrame[offer.contents[0][0]];
  }
}
