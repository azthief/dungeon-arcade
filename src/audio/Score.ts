export type BgmTrack =
  | 'none'
  | 'title'
  | 'stage'
  | 'boss'
  | 'stage2a'
  | 'boss2a'
  | 'stage2b'
  | 'boss2b'
  | 'stage3'
  | 'boss3'
  | 'stage4'
  | 'boss4'
  | 'stage5'
  | 'boss5'
  | 'shop'
  | 'secret'
  | 'victory'
  | 'ending';

export type Track = Exclude<BgmTrack, 'none'>;
export type Intensity = 0 | 1 | 2;
export type Instrument = 'reed' | 'flute' | 'brass' | 'organ' | 'strings' | 'lute' | 'bell' | 'bass';
type Rhythm = 'none' | 'stage' | 'boss' | 'crypt' | 'organ' | 'foundry' | 'eclipse' | 'metal';
type Theme = { bpm: number; lead: number[]; bass: number[]; arp: number[]; drums: Rhythm };

// Original themes. One step is an eighth note. Zero denotes a rest.
export const themes: Record<Track, Theme> = {
  title: {
    bpm: 102,
    lead: [62, 0, 65, 69, 68, 0, 65, 64, 62, 0, 61, 64, 65, 0, 64, 61],
    bass: [38, 38, 0, 38, 41, 41, 0, 41, 37, 37, 0, 37, 38, 0, 45, 0],
    arp: [50, 53, 57, 53, 50, 53, 56, 53, 49, 52, 57, 52, 50, 53, 57, 62],
    drums: 'none',
  },
  stage: {
    bpm: 136,
    lead: [
      64, 0, 67, 71, 72, 71, 67, 64, 66, 0, 67, 69, 67, 66, 63, 0, 64, 67, 71, 76, 75, 71, 67, 66, 64, 0, 63, 64, 67, 66,
      64, 0,
    ],
    bass: [
      40, 40, 47, 40, 40, 40, 48, 47, 43, 43, 50, 43, 39, 39, 47, 39, 40, 40, 47, 40, 45, 45, 52, 45, 47, 47, 42, 47, 40,
      40, 39, 39,
    ],
    arp: [52, 55, 59, 64, 52, 55, 60, 59, 55, 59, 62, 59, 51, 54, 59, 63],
    drums: 'stage',
  },
  boss: {
    bpm: 162,
    lead: [
      62, 63, 62, 0, 69, 68, 65, 63, 62, 65, 68, 70, 69, 0, 65, 62, 74, 73, 74, 70, 69, 68, 65, 63, 62, 63, 65, 68, 69,
      65, 63, 61,
    ],
    bass: [
      38, 38, 38, 39, 38, 38, 41, 39, 38, 38, 38, 44, 45, 45, 41, 38, 38, 38, 50, 38, 41, 41, 44, 41, 45, 45, 44, 41, 38,
      39, 37, 37,
    ],
    arp: [50, 53, 56, 62, 50, 53, 58, 62, 51, 55, 58, 63, 49, 52, 57, 61],
    drums: 'boss',
  },
  // Stage 2A: Catacombs — eerie phrygian-diminished crypt theme
  stage2a: {
    bpm: 124,
    lead: [
      57, 0, 58, 61, 64, 0, 63, 61, 58, 0, 57, 56, 57, 0, 61, 0, 64, 0, 65, 64, 61, 58, 57, 0, 56, 57, 58, 61, 60, 58, 57,
      0,
    ],
    bass: [
      33, 33, 0, 34, 33, 33, 40, 34, 33, 33, 0, 39, 40, 40, 34, 33, 33, 33, 45, 33, 38, 38, 41, 38, 37, 37, 40, 37, 33,
      33, 32, 32,
    ],
    arp: [57, 60, 64, 69, 58, 61, 64, 70, 57, 60, 63, 69, 56, 59, 64, 68],
    drums: 'crypt',
  },
  // Stage 2A Boss: Ossian, the Great Eye — frantic necromantic baroque synth
  boss2a: {
    bpm: 166,
    lead: [
      69, 70, 69, 64, 72, 70, 69, 68, 69, 72, 76, 75, 72, 0, 69, 64, 77, 76, 75, 72, 76, 72, 70, 69, 68, 69, 70, 72, 75,
      72, 70, 68,
    ],
    bass: [
      33, 33, 45, 33, 34, 34, 46, 34, 33, 33, 40, 33, 32, 32, 44, 32, 33, 33, 45, 33, 36, 36, 48, 36, 39, 39, 44, 39, 33,
      34, 32, 32,
    ],
    arp: [57, 61, 64, 69, 58, 61, 65, 70, 57, 60, 64, 69, 56, 59, 63, 68],
    drums: 'boss',
  },
  // Stage 2B: Crimson Cloister — solemn gothic pipe-organ anthem
  stage2b: {
    bpm: 132,
    lead: [
      62, 65, 69, 0, 70, 69, 67, 65, 64, 67, 70, 0, 69, 67, 65, 64, 62, 69, 74, 0, 73, 74, 76, 74, 70, 69, 67, 65, 64, 65,
      62, 0,
    ],
    bass: [
      38, 38, 45, 38, 34, 34, 41, 34, 36, 36, 43, 36, 33, 33, 40, 33, 38, 38, 45, 38, 41, 41, 48, 41, 39, 39, 43, 39, 37,
      37, 38, 38,
    ],
    arp: [50, 57, 62, 57, 46, 53, 58, 53, 48, 55, 60, 55, 45, 52, 57, 61],
    drums: 'organ',
  },
  // Stage 2B Boss: Archbishop Carmilla — aristocratic crimson opera frenzy
  boss2b: {
    bpm: 170,
    lead: [
      74, 0, 73, 74, 77, 76, 74, 70, 69, 70, 74, 73, 69, 0, 67, 65, 74, 77, 81, 79, 77, 76, 74, 73, 74, 70, 69, 67, 65,
      64, 65, 61,
    ],
    bass: [
      38, 38, 50, 38, 38, 38, 46, 45, 34, 34, 46, 34, 33, 33, 45, 33, 38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 46, 43, 45,
      45, 37, 37,
    ],
    arp: [50, 53, 57, 62, 58, 53, 50, 53, 49, 52, 57, 61, 50, 57, 62, 65],
    drums: 'boss',
  },
  // Stage 3: Blood Foundry — heavy industrial metallic forge march
  stage3: {
    bpm: 138,
    lead: [
      55, 0, 56, 55, 58, 0, 61, 60, 58, 56, 55, 0, 53, 55, 58, 0, 60, 0, 61, 60, 58, 56, 55, 0, 56, 58, 61, 60, 58, 56,
      55, 0,
    ],
    bass: [
      31, 31, 38, 31, 32, 32, 39, 32, 31, 31, 37, 31, 30, 30, 36, 30, 31, 31, 43, 31, 34, 34, 41, 34, 32, 32, 39, 32, 31,
      32, 30, 30,
    ],
    arp: [43, 46, 50, 55, 44, 48, 51, 56, 43, 46, 49, 55, 42, 46, 50, 54],
    drums: 'foundry',
  },
  // Stage 3 Boss: Ignis, The Ironblood Colossus — thunderous molten anvil metal frenzy
  boss3: {
    bpm: 168,
    lead: [
      60, 61, 60, 55, 63, 61, 60, 58, 60, 63, 66, 65, 63, 0, 60, 55, 67, 66, 67, 63, 61, 60, 58, 56, 55, 58, 60, 63, 65,
      63, 61, 59,
    ],
    bass: [
      31, 31, 31, 32, 31, 31, 34, 32, 31, 31, 37, 31, 32, 32, 38, 31, 31, 31, 43, 31, 34, 34, 46, 34, 36, 36, 43, 36, 31,
      32, 30, 30,
    ],
    arp: [43, 46, 50, 55, 44, 47, 51, 56, 46, 49, 53, 58, 42, 46, 49, 55],
    drums: 'foundry',
  },
  // Stage 4: Tempest Spire Bridge — high-altitude gale & lightning gothic rush
  stage4: {
    bpm: 150,
    lead: [
      64, 67, 71, 0, 72, 71, 67, 66, 64, 0, 71, 74, 76, 74, 71, 69, 76, 0, 79, 78, 76, 72, 71, 67, 66, 69, 71, 74, 72, 71,
      67, 0,
    ],
    bass: [
      40, 40, 47, 40, 36, 36, 43, 36, 35, 35, 42, 35, 39, 39, 47, 39, 40, 40, 52, 40, 43, 43, 50, 43, 41, 41, 48, 41, 39,
      39, 40, 40,
    ],
    arp: [52, 55, 59, 64, 48, 52, 55, 60, 47, 51, 54, 59, 52, 59, 64, 67],
    drums: 'stage',
  },
  // Stage 4 Boss: Vesper, The Storm Wyrm — soaring dragon battle metal
  boss4: {
    bpm: 172,
    lead: [
      76, 74, 71, 76, 79, 78, 76, 71, 72, 74, 76, 79, 78, 74, 71, 67, 76, 79, 83, 81, 79, 76, 74, 72, 71, 74, 78, 76, 74,
      71, 69, 67,
    ],
    bass: [
      40, 40, 40, 52, 36, 36, 36, 48, 38, 38, 38, 50, 35, 35, 47, 35, 40, 40, 52, 40, 43, 43, 55, 43, 45, 45, 48, 45, 47,
      47, 39, 39,
    ],
    arp: [52, 59, 64, 67, 60, 64, 67, 72, 59, 63, 66, 71, 52, 59, 64, 71],
    drums: 'metal',
  },
  // Stage 5: Throne of the Eclipse — grand final-assault gothic symphony
  stage5: {
    bpm: 144,
    lead: [
      62, 0, 65, 69, 70, 69, 65, 64, 62, 0, 69, 73, 74, 73, 70, 69, 74, 0, 77, 76, 74, 70, 69, 65, 64, 67, 70, 69, 65, 64,
      61, 0,
    ],
    bass: [
      38, 38, 45, 38, 34, 34, 41, 34, 33, 33, 40, 33, 37, 37, 45, 37, 38, 38, 50, 38, 41, 41, 48, 41, 39, 39, 46, 39, 37,
      37, 38, 38,
    ],
    arp: [50, 53, 57, 62, 46, 50, 53, 58, 45, 49, 52, 57, 50, 57, 62, 65],
    drums: 'eclipse',
  },
  // Final Boss: Ashvael, Sovereign of the Blood Eclipse — Pipe Organ + High-Tempo Metal
  boss5: {
    bpm: 176,
    lead: [
      74, 73, 74, 69, 77, 76, 74, 70, 69, 73, 76, 77, 76, 73, 69, 64, 74, 77, 81, 82, 81, 77, 76, 74, 73, 76, 79, 77, 76,
      74, 73, 69,
    ],
    bass: [
      38, 38, 38, 50, 34, 34, 34, 46, 33, 33, 33, 45, 37, 37, 45, 37, 38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 46, 43, 45,
      45, 37, 37,
    ],
    arp: [50, 57, 62, 65, 58, 62, 65, 70, 57, 61, 64, 69, 50, 57, 62, 69],
    drums: 'metal',
  },
  // Wandering Merchant Shop & Branch Route Select — warm gothic campfire lute
  shop: {
    bpm: 98,
    lead: [62, 0, 65, 69, 67, 0, 65, 64, 62, 0, 60, 62, 64, 0, 62, 0],
    bass: [38, 0, 45, 0, 41, 0, 45, 0, 36, 0, 43, 0, 38, 0, 45, 0],
    arp: [50, 57, 62, 57, 53, 57, 60, 57, 48, 55, 60, 55, 50, 57, 62, 57],
    drums: 'none',
  },
  // Secret Chamber Ambush — tense occult sanctum synth
  secret: {
    bpm: 146,
    lead: [
      64, 67, 70, 0, 69, 67, 64, 63, 64, 0, 71, 70, 67, 64, 63, 0, 76, 75, 71, 70, 67, 64, 63, 64, 67, 0, 70, 69, 67, 63,
      64, 0,
    ],
    bass: [40, 40, 47, 40, 46, 46, 40, 40, 43, 43, 50, 43, 39, 39, 46, 39],
    arp: [52, 55, 58, 64, 51, 54, 58, 63, 52, 55, 59, 64, 54, 58, 61, 66],
    drums: 'crypt',
  },
  victory: {
    bpm: 120,
    lead: [62, 66, 69, 74, 73, 74, 76, 0, 78, 76, 74, 73, 74, 0, 0, 0],
    bass: [38, 0, 45, 0, 43, 0, 45, 0, 47, 0, 45, 0, 38, 45, 50, 0],
    arp: [50, 54, 57, 62, 55, 59, 62, 67, 57, 61, 64, 69, 50, 54, 57, 62],
    drums: 'none',
  },
  // True Ending — Triumphant Dawn over Citadel of the Blood Eclipse (D Major / Lydian)
  ending: {
    bpm: 108,
    lead: [
      62, 0, 66, 69, 74, 0, 73, 71, 69, 0, 66, 67, 69, 0, 0, 0, 71, 0, 74, 76, 78, 0, 76, 74, 73, 0, 74, 76, 74, 0, 0, 0,
    ],
    bass: [
      38, 0, 45, 0, 42, 0, 47, 0, 43, 0, 50, 0, 45, 0, 52, 0, 47, 0, 54, 0, 43, 0, 50, 0, 45, 0, 52, 0, 38, 0, 45, 0,
    ],
    arp: [50, 54, 57, 62, 54, 57, 62, 66, 55, 59, 62, 67, 57, 61, 64, 69],
    drums: 'none',
  },
};

// A stage and its boss answer their different opening themes with the same
// four-bar refrain. Each chord spans two beats. Negative roots are minor.
interface Refrain {
  chords: number[];
  melody: number[];
}
const cathedral: Refrain = {
  chords: [36, 43, 38, -40, -45, 36, 47, 47],
  melody: [
    72, 0, 71, 67, 74, 0, 71, 67, 66, 69, 74, 72, 71, 0, 67, 0, 69, 0, 72, 76, 79, 76, 72, 0, 78, 75, 71, 66, 63, 0, 71,
    0,
  ],
};
const catacombs: Refrain = {
  chords: [34, -33, -38, 40, 41, -38, 34, 40],
  melody: [
    65, 0, 62, 60, 57, 0, 0, 64, 65, 69, 65, 62, 64, 0, 68, 0, 69, 0, 72, 69, 74, 0, 72, 69, 70, 0, 65, 62, 64, 68, 71, 0,
  ],
};
const cloister: Refrain = {
  chords: [-43, -38, 39, 45, 34, 41, -43, 45],
  melody: [
    70, 0, 69, 67, 65, 0, 62, 0, 63, 67, 70, 75, 73, 0, 69, 0, 74, 0, 77, 74, 72, 0, 69, 65, 67, 70, 74, 79, 76, 73, 69,
    0,
  ],
};
const foundry: Refrain = {
  chords: [-36, -31, 32, 38, -36, 39, 32, 38],
  melody: [
    60, 0, 67, 63, 58, 0, 55, 0, 56, 60, 63, 68, 66, 0, 62, 0, 60, 63, 67, 72, 70, 67, 63, 0, 68, 0, 63, 60, 62, 66, 69,
    0,
  ],
};
const spire: Refrain = {
  chords: [-45, 38, 43, -40, 36, -45, 47, 47],
  melody: [
    76, 0, 72, 69, 74, 0, 78, 74, 79, 0, 78, 74, 76, 71, 67, 0, 72, 0, 76, 79, 81, 0, 79, 76, 78, 75, 71, 78, 75, 71, 66,
    0,
  ],
};
const throne: Refrain = {
  chords: [34, 36, -38, -38, -43, 34, 39, 45],
  melody: [
    74, 0, 77, 74, 76, 0, 72, 67, 69, 0, 74, 0, 77, 76, 74, 0, 79, 0, 77, 74, 70, 0, 74, 77, 75, 70, 67, 63, 64, 69, 73,
    0,
  ],
};
const dawn: Refrain = {
  chords: [43, 38, -40, 45, -47, 43, 45, 38],
  melody: [
    71, 0, 74, 79, 78, 0, 74, 0, 76, 0, 71, 67, 69, 0, 73, 0, 74, 0, 78, 74, 71, 0, 67, 0, 69, 73, 76, 0, 74, 0, 0, 0,
  ],
};

const orchestration: Record<Track, [Instrument, Instrument, Refrain]> = {
  title: ['organ', 'brass', throne],
  stage: ['reed', 'strings', cathedral],
  boss: ['brass', 'organ', cathedral],
  stage2a: ['flute', 'bell', catacombs],
  boss2a: ['reed', 'organ', catacombs],
  stage2b: ['organ', 'strings', cloister],
  boss2b: ['strings', 'brass', cloister],
  stage3: ['brass', 'reed', foundry],
  boss3: ['organ', 'brass', foundry],
  stage4: ['flute', 'strings', spire],
  boss4: ['reed', 'brass', spire],
  stage5: ['strings', 'organ', throne],
  boss5: ['organ', 'strings', throne],
  secret: ['bell', 'flute', cathedral],
  shop: ['lute', 'flute', throne],
  victory: ['brass', 'brass', dawn],
  ending: ['flute', 'strings', dawn],
};

export type Drum = 'kick' | 'snare' | 'hat' | 'tom' | 'anvil' | 'crash';
export interface DrumHit {
  drum: Drum;
  gain: number;
  offset: number;
  pitch: number;
}
export interface Note {
  voice: Instrument;
  pitch: number;
  gain: number;
  length: number;
  channel: 'center' | 'left' | 'right';
  offset: number;
}

// Distinct downbeats. Raised intensity adds syncopation, not a faster clock.
const kicks: Record<Rhythm, number[]> = {
  none: [],
  stage: [0, 4],
  boss: [0, 3, 4],
  crypt: [0, 4],
  organ: [0, 4],
  foundry: [0, 4, 7],
  eclipse: [0, 4, 5],
  metal: [0, 2, 3, 4, 6, 7],
};

function drums(rhythm: Rhythm, step: number, level: Intensity): DrumHit[] {
  const hits: DrumHit[] = [];
  if (rhythm === 'none') return hits;
  const beat = step % 8;
  const phrase = step % 32;
  const down = beat % 4 === 0;
  const full = level === 2 || rhythm === 'metal';
  const add = (drum: Drum, gain: number, offset = 0, pitch = 1) => hits.push({ drum, gain, offset, pitch });
  if (kicks[rhythm].includes(beat) || (level && beat === 3 && step % 16 > 8)) {
    add('kick', down ? 0.23 : 0.15);
  }
  if (phrase >= 29 && level) {
    // Staggered tom turnaround in the last beat and a half of a phrase.
    add('tom', 0.14, 0, 1.35 - (phrase - 29) * 0.24);
    if (full) add('tom', 0.1, 0.5, 1.23 - (phrase - 29) * 0.24);
  } else if (beat === 6 || (beat === 2 && rhythm !== 'crypt')) {
    add('snare', 0.135);
    if (rhythm === 'foundry') add('anvil', 0.072, 0.03, beat === 6 ? 0.92 : 1);
  }
  if (phrase === 0 && level) add('crash', 0.09);
  else if (beat % 2 || full) add('hat', down ? 0.046 : 0.032, 0.012, beat % 2 ? 1.1 : 0.95);
  return hits;
}

// Sixteen bars: theme, refrain, theme with inner strings, refrain and a
// two-bar return. Offsets and lengths are relative to the eighth-note pulse.
export function scoreStep(track: Track, step: number, intensity: Intensity) {
  const cfg = themes[track];
  const [voice, answer, refrain] = orchestration[track];
  const final = track === 'victory';
  const i = step % 128;
  const reply = !final && ((i >= 32 && i < 64) || (i >= 96 && i < 112));
  const beat = i % 4;
  const bar = Math.floor((i % 32) / 4);
  const boss = track.startsWith('boss');
  const level = cfg.drums === 'none' ? 0 : boss && !intensity ? 1 : intensity;
  const notes: Note[] = [];
  const add = (
    voice: Instrument,
    pitch: number,
    gain: number,
    length: number,
    channel: Note['channel'] = 'center',
    offset = 0
  ) => {
    if (pitch > 0) notes.push({ voice, pitch, gain, length, channel, offset });
  };
  const line = reply ? refrain.melody : cfg.lead;
  const lead = line[i % line.length];
  const held = !line[(i + 1) % line.length];
  if (lead) {
    const length = final && i === 12 ? 3.7 : held ? 1.68 : beat === 3 ? 0.66 : 0.89;
    add(reply ? answer : voice, lead, beat ? 0.105 : 0.132, length);
    if (
      lead >= 64 &&
      (level === 2 || (boss && !beat) || track === 'stage2b' || track === 'stage4' || track === 'stage5')
    ) {
      add('strings', lead - 12, 0.046, length, 'left', 0.018);
    } else if (track === 'ending' && !beat) {
      add('bell', lead + 12, 0.042, length, 'right');
    }
  }
  const root = reply ? Math.abs(refrain.chords[bar]) : cfg.bass[(i - beat) % cfg.bass.length];
  const third = refrain.chords[bar] < 0 ? 3 : 4;
  const bass = reply
    ? [root, level ? root : 0, root + 7, level === 2 ? root + 12 : 0][beat]
    : cfg.bass[i % cfg.bass.length];
  const arp = reply ? root + [12, 12 + third, 19, 24][beat] : cfg.arp[i % cfg.arp.length];
  if (!final || i < 14) {
    add('bass', bass, beat ? 0.136 : 0.173, 0.84);
    if (beat || level || cfg.drums === 'none') {
      const pluck = track === 'stage2a' || track === 'secret' || track === 'ending' ? 'bell' : 'lute';
      add(pluck, arp, beat === 2 ? 0.072 : 0.052, 0.74, 'right', 0.025);
    }
    if (!beat && root && (reply || i >= 64 || level === 2 || !level)) {
      add('strings', root + 12, 0.042, 3.7, 'left');
      add('strings', root + (reply ? 12 + third : 19), 0.032, 3.6, 'right', 0.035);
    }
    if (level === 2 && (beat === 1 || beat === 3)) {
      add('lute', arp + 12, 0.042, 0.43, 'left', 0.5);
    }
  }
  return { notes, drums: drums(cfg.drums, i, level) };
}
