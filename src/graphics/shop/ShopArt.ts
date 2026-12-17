import { MERCHANT_STAGES, type MerchantStage, type ShopOffer } from '../../data/merchant';
import type { ClassId, RingItemId, WeaponId } from '../../types/game';

// Both 4 × 4 sheets are read in row-major order. The first five packs and
// the next five charms on the wares sheet follow the merchant route order.
const column: Record<ClassId, number> = { paladin: 0, mercenary: 1, witchhunter: 2, cleric: 3, mage: 3 };
const row: Record<Exclude<WeaponId, 'iron_default'>, number> = { crimson_flame: 0, silver_storm: 1, eclipse_relic: 2 };
export const supplyFrame: Record<RingItemId, number> = { dagger: 12, holy_water: 13, potion: 14, magic_scroll: 15 };

export function shopFrame(
  offer: ShopOffer,
  stage: MerchantStage,
  hero: ClassId
): readonly ['wares' | 'relics', number] {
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
      return offer.weaponId === 'iron_default' ? ['wares', 15] : ['relics', row[offer.weaponId] * 4 + column[hero]];
    case 'goods':
      return offer.contents.length > 1
        ? ['wares', MERCHANT_STAGES.indexOf(stage)]
        : ['relics', supplyFrame[offer.contents[0][0]]];
  }
}
