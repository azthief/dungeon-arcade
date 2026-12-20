import { Ink } from './Ink';
import { illustrate } from './Illustrations';
import { eclipse } from './Anatomy';
import type { BossPose } from './Pose';
import { minotaur, mimic, gargoyle } from './Guardians';
import { beast } from './Beasts';
import { ossian, arachne, vesper, crimsonDragon } from './Monsters';
import { ashvael, malakor } from './Eclipse';
import { ignis } from './Forge';
import { lich } from './Lich';

export function paintBoss(d: Ink, p: BossPose, art?: HTMLImageElement): void {
  if ('tongue' in p && p.phase === 2) {
    // Keep the rage tell attached to the body during jumps.
    const shade = p.kind === 'gargoyle' && p.azure ? '#80ccff' : '#ff2942';
    d.glow(0, -53, 84, shade, 0.48);
    for (let i = 0; i < 12; i++) {
      const rise = (p.t * 0.72 + i * 0.37) % 1;
      const x = (43 + Math.sin(i * 5 + p.t * 3) * 16) * (i % 2 ? 1 : -1);
      d.at(x, -11 - rise * 114, Math.sin(i + p.t) * 0.25, () => {
        d.c.globalAlpha *= Math.sin(rise * Math.PI);
        d.poly([-2, 0, 0, -10, 2, 0, 0, 4], shade, null);
        d.glow(0, 0, 7, shade);
      });
    }
  }
  if (art) return illustrate(d, p, art);
  switch (p.kind) {
    case 'malakor':
      if (p.phase < 2) return;
      return malakor(d, p);
    case 'minotaur':
      return minotaur(d, p);
    case 'mimic':
      return mimic(d, p);
    case 'gargoyle':
      return gargoyle(d, p);
    case 'cerberus':
    case 'griffin':
    case 'chimera':
      return beast(d, p);
    case 'lich':
      return lich(d, p);
    case 'ossian':
      return ossian(d, p);
    case 'arachne':
      return arachne(d, p);
    case 'vesper':
      return vesper(d, p);
    case 'crimson_dragon':
      return crimsonDragon(d, p);
    case 'corona':
      if (p.phase < 2) return;
      // Both wings are already painted in the human emperor's sheet.
      return eclipse(d, 0, -141, 57, p.t, p.phase === 3 ? '#ff2859' : '#c157ff');
    case 'archdemon':
      return ashvael(d, p);
    case 'ignis':
      return ignis(d, p);
  }
}
