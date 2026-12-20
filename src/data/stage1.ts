import { PropPlacement, WaveDefinition } from '../types/game';

export const STAGE1_CONFIG = {
  worldWidth: 4320,
  screenWidth: 960,
  screenHeight: 540,
  walkMinY: 318,
  walkMaxY: 488,
  bossArenaMinX: 3360,
  bossArenaMaxX: 4320,
};

export const STAGE1_TORCHES: Array<{ x: number; y: number }> = [
  { x: 240, y: 215 },
  { x: 640, y: 215 },
  { x: 1040, y: 215 },
  { x: 1440, y: 215 },
  { x: 1840, y: 215 },
  { x: 2240, y: 215 },
  { x: 2640, y: 215 },
  { x: 3040, y: 215 },
  { x: 3440, y: 205 },
  { x: 3840, y: 205 },
  { x: 4200, y: 205 },
];

export const STAGE1_PROPS: PropPlacement[] = [
  { type: 'urn', x: 340, groundY: 350, guaranteedDrop: 'gold' },
  { type: 'chest', x: 520, groundY: 342, guaranteedDrop: 'dagger_pack' },
  { type: 'urn', x: 960, groundY: 460, guaranteedDrop: 'meat' },
  { type: 'chest', x: 1280, groundY: 348, guaranteedDrop: 'holy_water_pack' },
  { type: 'urn', x: 1620, groundY: 352, guaranteedDrop: 'gold' },
  { type: 'chest', x: 1960, groundY: 345, guaranteedDrop: 'meat', trap: 'arrow_volley' },
  { type: 'chest', x: 2150, groundY: 455, guaranteedDrop: 'scroll' },
  { type: 'urn', x: 2470, groundY: 346, guaranteedDrop: 'gold' },
  { type: 'chest', x: 2790, groundY: 456, guaranteedDrop: 'oil_pack', trap: 'poison_gas' },
  { type: 'urn', x: 3280, groundY: 350, guaranteedDrop: 'meat' },
  { type: 'urn', x: 3540, groundY: 348, guaranteedDrop: 'meat' },
  { type: 'urn', x: 4160, groundY: 348, guaranteedDrop: 'holy_water_pack' },
];

export const STAGE1_WAVES: WaveDefinition[] = [
  {
    id: 1,
    triggerX: 420,
    lockMinX: 80,
    lockMaxX: 1040,
    bannerText: 'WAVE 1 — 성당 입구의 망령들',
    spawns: [
      { type: 'skeleton', offsetX: 430, groundY: 370 },
      { type: 'skeleton', offsetX: 500, groundY: 435, delayMs: 250 },
      { type: 'cultist', offsetX: 540, groundY: 350, delayMs: 650 },
      { type: 'skeleton', offsetX: -460, groundY: 410, delayMs: 1100 },
    ],
  },
  {
    id: 2,
    triggerX: 1220,
    lockMinX: 840,
    lockMaxX: 1800,
    bannerText: 'WAVE 2 — 적월 교단의 매복',
    spawns: [
      { type: 'skeleton', offsetX: 460, groundY: 360 },
      { type: 'cultist', offsetX: 520, groundY: 445, delayMs: 250 },
      { type: 'wraith', offsetX: 490, groundY: 400, delayMs: 600 },
      { type: 'skeleton', offsetX: -470, groundY: 380, delayMs: 900 },
      { type: 'skeleton', offsetX: 505, groundY: 422, delayMs: 1150 },
      { type: 'cultist', offsetX: -490, groundY: 450, delayMs: 1450 },
    ],
  },
  {
    id: 3,
    triggerX: 2020,
    lockMinX: 1640,
    lockMaxX: 2600,
    bannerText: 'WAVE 3 — 종탑을 지키는 갑주 망령',
    spawns: [
      { type: 'wraith', offsetX: 470, groundY: 365 },
      { type: 'skeleton', offsetX: 515, groundY: 438, delayMs: 360 },
      { type: 'cultist', offsetX: 530, groundY: 345, delayMs: 750 },
      { type: 'skeleton', offsetX: -470, groundY: 415, delayMs: 1000 },
      { type: 'wraith', offsetX: 500, groundY: 445, delayMs: 1650 },
    ],
  },
  {
    id: 4,
    triggerX: 2880,
    lockMinX: 2500,
    lockMaxX: 3460,
    authoredFormation: true,
    bannerText: 'WAVE 4 — 장송 행렬 · 종을 울려 대열을 깨라!',
    spawns: [
      { type: 'skeleton', offsetX: 290, groundY: 353 },
      { type: 'skeleton', offsetX: 290, groundY: 447 },
      { type: 'cultist', offsetX: 482, groundY: 400, delayMs: 530 },
      { type: 'wraith', offsetX: -266, groundY: 400 },
      { type: 'skeleton', offsetX: 392, groundY: 354, delayMs: 560 },
    ],
  },
  {
    id: 5,
    triggerX: 3740,
    lockMinX: STAGE1_CONFIG.bossArenaMinX,
    lockMaxX: STAGE1_CONFIG.bossArenaMaxX,
    isBoss: true,
    bannerText: 'BOSS — 재의 심판관 말라코르',
    spawns: [],
  },
];
