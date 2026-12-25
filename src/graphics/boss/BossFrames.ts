import { VESPER_GALE } from '../../data/vesper';
import { CARMILLA_SNARE } from '../../systems/BossTactics';
import type { BossPose } from './Pose';

export type IllustratedKind = Exclude<BossPose['kind'], 'corona' | 'malakor'>;

// The atlas is rendered at half size. The pivot stays fixed in all attack poses.
const standard = { width: 704, height: 480, feet: 444, columns: 3 };
export const layouts = {
  minotaur: standard,
  mimic: standard,
  gargoyle: standard,
  cerberus: standard,
  griffin: standard,
  chimera: standard,
  lich: standard,
  ossian: standard,
  arachne: standard,
  vesper: { width: 848, height: 520, feet: 486, columns: 3 },
  crimson_dragon: { width: 848, height: 520, feet: 486, columns: 3 },
  archdemon: { width: 896, height: 608, feet: 574, columns: 3 },
  ignis: { width: 640, height: 800, feet: 732, columns: 2 },
} satisfies Record<IllustratedKind, typeof standard>;

// 0 = fully raised, 1 = down. Both renderers use the host's attack clock
// for a fast power stroke and a slower return to the raised pose.
export function vesperWingStroke(p: BossPose): number | undefined {
  if (p.kind !== 'vesper') return;
  if (p.state === 'wing_charge') return 1 - (p.windup ?? 0);
  if (p.state !== 'wing_flap') return;
  const beat = ((p.gale?.elapsedMs ?? 0) / VESPER_GALE.beatMs) % 1;
  const u = beat < 0.3 ? beat / 0.3 : (1 - beat) / 0.7;
  return u * u * (3 - 2 * u);
}

// Centre each downward snap on the damage/heal tick, never on the idle animation clock.
export function biteBeat(p: BossPose): number {
  return (p.windup ?? 0) * CARMILLA_SNARE.biteMs / CARMILLA_SNARE.tickMs;
}

// Use only host-supplied state and time. A guest that joins halfway through
// a move sees the same pose even if the previous animation never played.
export function bossFrame(p: BossPose): number {
  const { state, t, kind, flash } = p;
  const step = (fps: number) => Math.floor(t * fps) % 2;
  const idle = step(p.phase === 1 ? 3 : 4);
  if (kind === 'ignis') return p.open ? 1 : 0;
  if (kind === 'gargoyle' && (state === 'stone_guard' || state === 'stone_break')) return 7;
  if (flash && (state === 'stalk' || state === 'recover' || state === 'float_stalk' || state === 'idle')) {
    return kind === 'archdemon' ? 7 : 8;
  }
  switch (kind) {
    case 'minotaur':
      if (state === 'bull_charge_windup') return 4;
      if (state === 'bull_charge') return 5;
      if (state === 'earth_cleave_windup') return 7;
      if (state === 'earth_cleave') return 6;
      if (state === 'axe_whirlwind') return step(10) ? 6 : 7;
      break;
    case 'mimic':
      if (state === 'intro' || state === 'swallow') return 7;
      if (state === 'tongue_windup') return 4;
      if (state === 'tongue_lash') return 5;
      if (state === 'coin_spit') return 6;
      if (state === 'chest_hop') return 2 + step(7);
      break;
    case 'gargoyle':
      if (state === 'takeoff') return 2 + step(7);
      if (state === 'sky_dive_rise') return 4;
      if (state === 'sky_dive') return 5;
      if (state === 'blood_cross') return 6;
      break;
    case 'cerberus':
      if (state === 'hound_pounce') return p.moving ? 5 : 4;
      if (state === 'tri_breath') return 6;
      if (state === 'magma_eruption') return 7;
      break;
    case 'griffin':
      if (state === 'storm_swoop_rise') return 4;
      if (state === 'storm_swoop') return 5;
      if (state === 'gale_flap') return step(9) ? 2 : 6;
      if (state === 'thunder_call') return 7;
      break;
    case 'chimera':
      if (state === 'lion_roar_windup') return 4;
      if (state === 'lion_roar') return 5;
      if (state === 'serpent_venom') return 6;
      if (state === 'abyss_blink_strike') return 7;
      break;
    case 'lich':
      if (state === 'raise_dead') return 4;
      if (state === 'soul_volley') return 5;
      if (state === 'grave_curse') return 6;
      if (state === 'phase2_roar') return 7;
      if (p.drift === 'advance') return 2;
      if (p.drift === 'retreat') return 3;
      return idle;
    case 'ossian':
      if (state === 'eyebeam_windup') return 3;
      if (state === 'eyebeam_sweep') return 4;
      if (state.startsWith('petrify')) return 5;
      if (state.startsWith('barrage')) return 6;
      if (state.endsWith('_cast') || state === 'phase2_roar') return 7;
      return [0, 1, 0, 2][Math.floor(t * 4) % 4];
    case 'arachne':
      if (state === 'dash_windup') return 4;
      if (state === 'dash_slash') return 5;
      if (state === 'snare_windup') return 6;
      if (state === 'snare_flight') return 5;
      if (state === 'web_pull') return 1;
      if (state === 'devour') {
        const beat = biteBeat(p);
        const cycle = beat % 1;
        if (cycle > 0.83 || (beat >= 1 && cycle < 0.21)) return 5;
        return cycle > 0.57 ? 1 : 0;
      }
      if (state.startsWith('wave_') || state.endsWith('_cast') || state === 'phase2_roar') return 6;
      if (state.startsWith('dive_')) return 7;
      break;
    case 'vesper':
      if (state === 'landed_recover' || (flash && state === 'hover_stalk')) return 8;
      if (state === 'breath_windup' || state === 'swoop_rise') return 3;
      if (state === 'storm_eye' && p.eye) {
        if (p.eye.elapsedMs < p.eye.warningMs * 0.52) return [0, 1, 2, 1][Math.floor(t * 9) % 4];
        return p.eye.elapsedMs < p.eye.warningMs ? 3 : 7;
      }
      if (state === 'breath_fire' || state === 'wing_charge' || state === 'wing_flap') return 4;
      if (state === 'swoop_rush' || state === 'wing_rush') return 5;
      if (state === 'wing_windup') return 0;
      if (state.startsWith('tail_')) return 6;
      if (state === 'phase2_roar' || state === 'storm_call') return 7;
      return [0, 1, 2, 1][Math.floor(t * 7) % 4];
    case 'crimson_dragon':
      if (state === 'landed_recover' || (flash && state === 'hover_stalk')) return 8;
      if (state === 'breath_windup' || state === 'swoop_rise') return 3;
      if (state === 'breath_fire') return 4;
      if (state === 'swoop_rush') return 5;
      if (state === 'wing_windup') return 0;
      if (state === 'wing_flap') return 2;
      if (state.startsWith('tail_')) return 6;
      if (state === 'phase2_roar' || state === 'meteor_roar') return 7;
      return [0, 1, 2, 1][Math.floor(t * (state === 'wing_buffet' ? 12 : 7)) % 4];
    case 'archdemon':
      if (state.includes('windup')) return 4;
      if (state.startsWith('combo_hit') || state === 'teleport_ambush') return 5;
      if (state === 'chain_dash_rush') return 8;
      if (state.endsWith('_cast') || state.endsWith('_fire') || state === 'phase_roar' || state === 'nova_burst')
        return 6;
      if (state === 'stalk') return 2 + step(6);
      break;
  }
  if ('moving' in p && p.moving) return 2 + step(7);
  return idle;
}
