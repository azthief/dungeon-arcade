import Phaser from 'phaser';
import { ClassId, EnemyType } from '../types/game';
import { PixelCanvas } from './PixelRenderer';

interface CharacterPalette {
  outline: string;
  armorDark: string;
  armorMid: string;
  armorLight: string;
  cloakDark: string;
  cloakMid: string;
  cloakLight: string;
  skin: string;
  accent: string;
  weaponDark: string;
  weaponLight: string;
  slashInner: string;
  slashOuter: string;
  eyeColor: string;
}

const HERO_PALETTES: Record<ClassId, CharacterPalette> = {
  paladin: {
    outline: '#120a10',
    armorDark: '#4a5368',
    armorMid: '#7d8aa4',
    armorLight: '#c7d4e8',
    cloakDark: '#5b1322',
    cloakMid: '#8f1f34',
    cloakLight: '#c43b52',
    skin: '#e7be9c',
    accent: '#f4c85d',
    weaponDark: '#8c99ad',
    weaponLight: '#f5f8ff',
    slashInner: '#fff4c2',
    slashOuter: '#f4b942',
    eyeColor: '#fff2a6',
  },
  mercenary: {
    outline: '#12090c',
    armorDark: '#3c2524',
    armorMid: '#6b3e38',
    armorLight: '#a66858',
    cloakDark: '#4f0c14',
    cloakMid: '#8c1824',
    cloakLight: '#d1363c',
    skin: '#d9a482',
    accent: '#e64a3b',
    weaponDark: '#5f6773',
    weaponLight: '#e0e6f0',
    slashInner: '#ffd1a3',
    slashOuter: '#e64a3b',
    eyeColor: '#ff7755',
  },
  witchhunter: {
    outline: '#0d0914',
    armorDark: '#1e1c2b',
    armorMid: '#37344d',
    armorLight: '#656085',
    cloakDark: '#172338',
    cloakMid: '#283f61',
    cloakLight: '#496e9e',
    skin: '#f0ccb0',
    accent: '#6ecbff',
    weaponDark: '#87a8c9',
    weaponLight: '#eefaff',
    slashInner: '#e0f8ff',
    slashOuter: '#5cc8ff',
    eyeColor: '#8ae3ff',
  },
  cleric: {
    outline: '#110814',
    armorDark: '#23182e',
    armorMid: '#3f2b52',
    armorLight: '#6c4d8a',
    cloakDark: '#191021',
    cloakMid: '#2d1c3d',
    cloakLight: '#583878',
    skin: '#edd0bc',
    accent: '#d9a3ff',
    weaponDark: '#a88743',
    weaponLight: '#ffe89c',
    slashInner: '#f4e0ff',
    slashOuter: '#b86bff',
    eyeColor: '#e8c4ff',
  },
};

const ENEMY_PALETTES: Record<EnemyType, CharacterPalette> = {
  skeleton: {
    outline: '#0f0a10',
    armorDark: '#3f3d47',
    armorMid: '#6b6775',
    armorLight: '#a6a0b0',
    cloakDark: '#2f1a24',
    cloakMid: '#4f2838',
    cloakLight: '#733b50',
    skin: '#dfd9c7',
    accent: '#b83948',
    weaponDark: '#6b707a',
    weaponLight: '#cfd6e0',
    slashInner: '#f0e9d8',
    slashOuter: '#c24656',
    eyeColor: '#ff384c',
  },
  cultist: {
    outline: '#10070e',
    armorDark: '#330c1a',
    armorMid: '#5e142c',
    armorLight: '#962246',
    cloakDark: '#260812',
    cloakMid: '#4a1023',
    cloakLight: '#7d1b3b',
    skin: '#b89f94',
    accent: '#ff4268',
    weaponDark: '#593622',
    weaponLight: '#9e6844',
    slashInner: '#ff96b0',
    slashOuter: '#d92154',
    eyeColor: '#ff5278',
  },
  wraith: {
    outline: '#0a0714',
    armorDark: '#24233b',
    armorMid: '#43416b',
    armorLight: '#7a78b5',
    cloakDark: '#17122b',
    cloakMid: '#2d2452',
    cloakLight: '#554594',
    skin: '#8b99d4',
    accent: '#6cf0ff',
    weaponDark: '#4a5780',
    weaponLight: '#b3e8ff',
    slashInner: '#d4fcff',
    slashOuter: '#548cff',
    eyeColor: '#7af4ff',
  },
  malakor: {
    outline: '#0d0408',
    armorDark: '#24181e',
    armorMid: '#452c36',
    armorLight: '#785060',
    cloakDark: '#3d0710',
    cloakMid: '#730f1f',
    cloakLight: '#b81d34',
    skin: '#2e161d',
    accent: '#ff364a',
    weaponDark: '#473d42',
    weaponLight: '#ff9c6e',
    slashInner: '#ffe0a3',
    slashOuter: '#ff2b44',
    eyeColor: '#ff2b44',
  },
  ghoul: {
    outline: '#081214',
    armorDark: '#1c2e33',
    armorMid: '#314f52',
    armorLight: '#5a807d',
    cloakDark: '#182429',
    cloakMid: '#263a40',
    cloakLight: '#3c585e',
    skin: '#8fb8a8',
    accent: '#48ffd4',
    weaponDark: '#4e6363',
    weaponLight: '#d2fff4',
    slashInner: '#c4fff0',
    slashOuter: '#28d6b4',
    eyeColor: '#48ffd4',
  },
  crimson_knight: {
    outline: '#12060a',
    armorDark: '#3b0e18',
    armorMid: '#6e192a',
    armorLight: '#b52f47',
    cloakDark: '#2b060d',
    cloakMid: '#590c1b',
    cloakLight: '#9c1c34',
    skin: '#361920',
    accent: '#f5c252',
    weaponDark: '#69626e',
    weaponLight: '#f5e6cf',
    slashInner: '#ffe29c',
    slashOuter: '#e62e4d',
    eyeColor: '#ffcf56',
  },
  ossian: {
    outline: '#070a14',
    armorDark: '#192238',
    armorMid: '#2c3d61',
    armorLight: '#5a78ad',
    cloakDark: '#11162b',
    cloakMid: '#202b4f',
    cloakLight: '#3b518c',
    skin: '#e8e4d3',
    accent: '#4cf0ff',
    weaponDark: '#4e5d7a',
    weaponLight: '#b5f8ff',
    slashInner: '#d8fcff',
    slashOuter: '#35c7ff',
    eyeColor: '#4cf0ff',
  },
  carmilla: {
    outline: '#14040a',
    armorDark: '#360916',
    armorMid: '#6b1228',
    armorLight: '#b82547',
    cloakDark: '#24050e',
    cloakMid: '#520a1c',
    cloakLight: '#a61738',
    skin: '#f2d9dc',
    accent: '#ffd066',
    weaponDark: '#821c33',
    weaponLight: '#ff94aa',
    slashInner: '#ffe6ec',
    slashOuter: '#ff2454',
    eyeColor: '#ff3662',
  },
  mirror_knight: {
    outline: '#0a0f1c',
    armorDark: '#3a4a66',
    armorMid: '#8ba4c8',
    armorLight: '#e6f6ff',
    cloakDark: '#1b2847',
    cloakMid: '#4668a8',
    cloakLight: '#8ceeff',
    skin: '#222b3d',
    accent: '#9cf8ff',
    weaponDark: '#526885',
    weaponLight: '#ffffff',
    slashInner: '#ffffff',
    slashOuter: '#7ef4ff',
    eyeColor: '#7ef4ff',
  },
  shadow_thief: {
    outline: '#0c0907',
    armorDark: '#221c29',
    armorMid: '#3f344d',
    armorLight: '#6b597d',
    cloakDark: '#1f1410',
    cloakMid: '#4a2e1e',
    cloakLight: '#d9a441',
    skin: '#d9b496',
    accent: '#ffe066',
    weaponDark: '#524b5c',
    weaponLight: '#d8e4f0',
    slashInner: '#fff4c2',
    slashOuter: '#ffd066',
    eyeColor: '#ffe066',
  },
  hellhound: {
    outline: '#0d0406',
    armorDark: '#1b1117',
    armorMid: '#361922',
    armorLight: '#5c2633',
    cloakDark: '#6b1414',
    cloakMid: '#c42b1c',
    cloakLight: '#ff7a26',
    skin: '#2a161d',
    accent: '#ffaa33',
    weaponDark: '#d9d2c7',
    weaponLight: '#fff7e6',
    slashInner: '#ffe699',
    slashOuter: '#ff3c1f',
    eyeColor: '#ff2b3a',
  },
  blood_bat: {
    outline: '#0e040a',
    armorDark: '#1d0d1a',
    armorMid: '#3d162c',
    armorLight: '#6b2344',
    cloakDark: '#4a091c',
    cloakMid: '#8a1432',
    cloakLight: '#cf254f',
    skin: '#2e1624',
    accent: '#ff4275',
    weaponDark: '#c4b8c2',
    weaponLight: '#ffeef2',
    slashInner: '#ffd6e2',
    slashOuter: '#ff245b',
    eyeColor: '#ff2e55',
  },
  magma_spider: {
    outline: '#0c0708',
    armorDark: '#1c181d',
    armorMid: '#352e38',
    armorLight: '#594e5e',
    cloakDark: '#8c220a',
    cloakMid: '#e65214',
    cloakLight: '#ffb836',
    skin: '#29222b',
    accent: '#ff8c24',
    weaponDark: '#614e47',
    weaponLight: '#ffd98a',
    slashInner: '#fff0a8',
    slashOuter: '#ff661a',
    eyeColor: '#ffbf36',
  },
  ignis: {
    outline: '#0d0605',
    armorDark: '#262024',
    armorMid: '#4a3d42',
    armorLight: '#7a666c',
    cloakDark: '#7a190a',
    cloakMid: '#d94114',
    cloakLight: '#ffa226',
    skin: '#ff6b1a',
    accent: '#ffe066',
    weaponDark: '#3b3338',
    weaponLight: '#ff9a36',
    slashInner: '#fff4b8',
    slashOuter: '#ff4818',
    eyeColor: '#ffe066',
  },
  vesper: {
    outline: '#070a14',
    armorDark: '#2c3a4f',
    armorMid: '#7c8ea8',
    armorLight: '#dce8f5',
    cloakDark: '#1b264d',
    cloakMid: '#3a5eb8',
    cloakLight: '#7ef2ff',
    skin: '#d8e4f0',
    accent: '#7ef2ff',
    weaponDark: '#3658a8',
    weaponLight: '#aef8ff',
    slashInner: '#ffffff',
    slashOuter: '#4ce8ff',
    eyeColor: '#7ef4ff',
  },
  ashvael: {
    outline: '#09030d',
    armorDark: '#191026',
    armorMid: '#36214f',
    armorLight: '#6b468f',
    cloakDark: '#38061a',
    cloakMid: '#7d0d34',
    cloakLight: '#cc1c4e',
    skin: '#1c0c24',
    accent: '#ff365e',
    weaponDark: '#2a1638',
    weaponLight: '#ff7096',
    slashInner: '#ffe8f0',
    slashOuter: '#ff1f55',
    eyeColor: '#ff2b55',
  },
};

function registerCanvasSpriteSheet(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement,
  frameWidth: number,
  frameHeight: number
): void {
  if (scene.textures.exists(key)) return;
  scene.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
    frameWidth,
    frameHeight,
  });
}

function registerCanvasTexture(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, canvas);
}

function drawHumanoidFrame(
  pc: PixelCanvas,
  frameIndex: number,
  frameSize: number,
  kind: ClassId | EnemyType,
  pal: CharacterPalette,
  isBoss = false
): void {
  const ox = frameIndex * frameSize;
  const cx = ox + Math.floor(frameSize * 0.44);
  const footY = frameSize - (isBoss ? 7 : 6);

  // Frame-specific offsets & poses
  let bodyBob = 0;
  let leanX = 0;
  let leftLegX = -4;
  let rightLegX = 4;
  let leftLegY = 0;
  let rightLegY = 0;
  let attackPhase = 0; // 0 none, 1..6 attack poses
  let isJump = false;
  let isGuard = false;
  let isHurt = false;
  let isMagic = false;
  let isSlide = false;
  let isBackhop = false;

  switch (frameIndex) {
    case 0: // idle 1
      bodyBob = 0;
      break;
    case 1: // idle 2
      bodyBob = 1;
      break;
    case 2: // walk 1
      bodyBob = -1;
      leftLegX = -7;
      rightLegX = 6;
      leftLegY = -2;
      break;
    case 3: // walk 2
      bodyBob = 0;
      leftLegX = -2;
      rightLegX = 2;
      break;
    case 4: // walk 3
      bodyBob = -1;
      leftLegX = 6;
      rightLegX = -7;
      rightLegY = -2;
      break;
    case 5: // walk 4
      bodyBob = 0;
      leftLegX = 2;
      rightLegX = -2;
      break;
    case 6: // attack1 windup
      leanX = -3;
      attackPhase = 1;
      break;
    case 7: // attack1 strike
      leanX = 4;
      leftLegX = -6;
      rightLegX = 7;
      attackPhase = 2;
      break;
    case 8: // attack2 windup
      leanX = -2;
      attackPhase = 3;
      break;
    case 9: // attack2 strike
      leanX = 5;
      leftLegX = -5;
      rightLegX = 8;
      attackPhase = 4;
      break;
    case 10: // attack3 heavy windup
      bodyBob = -2;
      leanX = -3;
      attackPhase = 5;
      break;
    case 11: // attack3 heavy smash
      bodyBob = 2;
      leanX = 6;
      leftLegX = -7;
      rightLegX = 9;
      attackPhase = 6;
      break;
    case 12: // jump
      isJump = true;
      bodyBob = -5;
      leftLegX = -4;
      rightLegX = 5;
      leftLegY = -4;
      rightLegY = -6;
      break;
    case 13: // guard
      isGuard = true;
      bodyBob = 1;
      leanX = -2;
      break;
    case 14: // hurt
      isHurt = true;
      leanX = -5;
      bodyBob = -1;
      break;
    case 15: // magic
      isMagic = true;
      bodyBob = -2;
      break;
    case 16: // low command slide
      isSlide = true;
      bodyBob = 8;
      leanX = -5;
      break;
    case 17: // agile backhop evade
      isBackhop = true;
      bodyBob = -4;
      leanX = -3;
      leftLegX = 2;
      rightLegX = 8;
      leftLegY = -5;
      rightLegY = -7;
      break;
  }

  const sc = isBoss ? 1.48 : 1.0;
  const S = (v: number) => Math.round(v * sc);
  const bx = cx + S(leanX);
  const by = footY + S(bodyBob);

  // Dedicated low-profile sliding pose (frame 16)
  if (isSlide && !isBoss) {
    // Ground slide speed streak behind/under boot
    pc.line(bx - S(15), footY - 1, bx + S(18), footY - 1, pal.accent + '99', 2);
    pc.line(bx + S(4), footY - 2, bx + S(21), footY - 2, pal.slashInner, 1);

    // Streaming cloak trailing low behind
    pc.outlinedRect(bx - S(16), footY - S(13), S(14), S(7), pal.cloakMid, pal.outline);
    pc.rect(bx - S(14), footY - S(11), S(8), S(3), pal.cloakLight);

    // Tucked rear leg & extended low sweeping front leg
    pc.outlinedRect(bx - S(6), footY - S(7), S(8), S(5), pal.armorDark, pal.outline);
    pc.outlinedRect(bx + S(2), footY - S(6), S(15), S(5), pal.armorMid, pal.outline);
    pc.rect(bx + S(12), footY - S(6), S(6), S(5), pal.armorLight); // gleaming sliding boot tip
    pc.rect(bx + S(16), footY - S(5), S(3), S(3), pal.accent);

    // Reclined low torso
    pc.outlinedRect(bx - S(9), footY - S(16), S(13), S(10), pal.armorMid, pal.outline);
    pc.rect(bx - S(8), footY - S(15), S(6), S(4), pal.armorLight);
    pc.rect(bx - S(4), footY - S(9), S(4), S(2), pal.accent);

    // Low head/helmet leaned back
    const sHeadX = bx - S(4);
    const sHeadY = footY - S(24);
    if (kind === 'paladin') {
      pc.outlinedRect(sHeadX - 5, sHeadY, 10, 9, pal.armorMid, pal.outline);
      pc.rect(sHeadX - 3, sHeadY + 4, 7, 2, '#140b12');
      pc.px(sHeadX + 1, sHeadY + 4, pal.eyeColor);
      pc.rect(sHeadX - 4, sHeadY - 2, 5, 2, pal.cloakLight);
    } else if (kind === 'mercenary') {
      pc.outlinedRect(sHeadX - 5, sHeadY, 10, 9, pal.skin, pal.outline);
      pc.rect(sHeadX - 5, sHeadY + 2, 10, 2, pal.accent);
      pc.px(sHeadX + 2, sHeadY + 5, pal.eyeColor);
    } else if (kind === 'witchhunter') {
      pc.outlinedRect(sHeadX - 4, sHeadY + 1, 9, 8, pal.skin, pal.outline);
      pc.outlinedRect(sHeadX - 9, sHeadY, 18, 2, pal.armorMid, pal.outline);
      pc.outlinedRect(sHeadX - 5, sHeadY - 4, 10, 4, pal.armorDark, pal.outline);
      pc.px(sHeadX + 2, sHeadY + 5, pal.eyeColor);
    } else if (kind === 'cleric') {
      pc.outlinedRect(sHeadX - 6, sHeadY - 1, 12, 10, pal.cloakMid, pal.outline);
      pc.rect(sHeadX - 3, sHeadY + 2, 7, 6, pal.skin);
      pc.px(sHeadX + 1, sHeadY + 4, pal.eyeColor);
      pc.rect(sHeadX - 5, sHeadY - 2, 10, 2, pal.accent);
    } else {
      pc.outlinedRect(sHeadX - 5, sHeadY, 10, 9, pal.skin, pal.outline);
    }

    // Weapon held low/trailing behind while sliding
    pc.line(bx - S(4), footY - S(11), bx - S(16), footY - S(17), pal.outline, 4);
    pc.line(bx - S(4), footY - S(11), bx - S(16), footY - S(17), pal.weaponLight, 2);
    return;
  }

  // Magic aura ring behind body
  if (isMagic) {
    pc.circle(bx, by - S(19), S(16), pal.accent + '44');
    pc.circle(bx, by - S(19), S(11), pal.slashInner + '55');
  }

  // Flowing cloak behind body (flares forward slightly on backhop!)
  const cloakWave = isBackhop ? 6 : frameIndex % 2 === 0 ? -1 : 1;
  pc.outlinedRect(
    bx - S(10) + cloakWave,
    by - S(27),
    S(9),
    S(21),
    pal.cloakMid,
    pal.outline
  );
  pc.rect(bx - S(9) + cloakWave, by - S(25), S(3), S(17), pal.cloakDark);
  pc.rect(bx - S(5) + cloakWave, by - S(25), S(2), S(15), pal.cloakLight);

  // Legs / boots (wraith & ossian float with tattered robes)
  if (kind === 'wraith' || kind === 'ossian') {
    for (let i = -5; i <= 5; i += 3) {
      const h = S(8) + ((i + frameIndex) % 2) * 2;
      pc.rect(bx + S(i) - 1, by - S(9), S(3), h, pal.cloakMid);
      pc.rect(bx + S(i), by - S(4), S(2), Math.max(2, h - 4), pal.accent);
    }
  } else {
    // Back leg
    pc.outlinedRect(bx + S(leftLegX) - S(2), by - S(12) + S(leftLegY), S(5), S(12), pal.armorDark, pal.outline);
    pc.rect(bx + S(leftLegX) - S(2), by - S(4) + S(leftLegY), S(6), S(4), pal.armorMid);
    // Front leg
    pc.outlinedRect(bx + S(rightLegX) - S(2), by - S(12) + S(rightLegY), S(5), S(12), pal.armorMid, pal.outline);
    pc.rect(bx + S(rightLegX) - S(1), by - S(4) + S(rightLegY), S(6), S(4), pal.armorLight);
  }

  // Torso / cuirass / robe
  const torsoW = isBoss ? S(16) : S(12);
  const torsoH = S(15);
  pc.outlinedRect(bx - Math.floor(torsoW / 2), by - S(26), torsoW, torsoH, pal.armorMid, pal.outline);
  pc.rect(bx - Math.floor(torsoW / 2) + 1, by - S(25), Math.floor(torsoW / 2), S(5), pal.armorLight);
  // Belt / trim
  pc.rect(bx - Math.floor(torsoW / 2), by - S(14), torsoW, S(3), pal.outline);
  pc.rect(bx - S(2), by - S(14), S(4), S(3), pal.accent);

  // Pauldrons (shoulders)
  pc.outlinedRect(bx - Math.floor(torsoW / 2) - S(3), by - S(27), S(6), S(6), pal.armorLight, pal.outline);
  pc.outlinedRect(bx + Math.floor(torsoW / 2) - S(3), by - S(27), S(6), S(6), pal.armorLight, pal.outline);

  if (kind === 'malakor') {
    // Spiked shoulder horns for Malakor
    pc.line(bx - S(10), by - S(27), bx - S(14), by - S(33), pal.armorLight, 2);
    pc.line(bx + S(10), by - S(27), bx + S(14), by - S(33), pal.armorLight, 2);
    // Glowing chest crack (Blood Eclipse sigil)
    pc.rect(bx - 1, by - S(23), 3, S(7), pal.accent);
  } else if (kind === 'ossian') {
    // Bone shoulder spikes & glowing spectral ribcage
    pc.line(bx - S(10), by - S(27), bx - S(14), by - S(35), pal.skin, 2);
    pc.line(bx + S(10), by - S(27), bx + S(14), by - S(35), pal.skin, 2);
    pc.rect(bx - S(4), by - S(23), S(8), S(2), pal.skin);
    pc.rect(bx - S(3), by - S(19), S(6), S(2), pal.skin);
    pc.rect(bx - 1, by - S(22), 3, S(6), pal.accent);
  } else if (kind === 'carmilla') {
    // Gold-trimmed crimson archbishop mantle & blood moon brooch
    pc.line(bx - S(11), by - S(27), bx - S(15), by - S(34), pal.accent, 2);
    pc.line(bx + S(11), by - S(27), bx + S(15), by - S(34), pal.accent, 2);
    pc.circle(bx, by - S(21), S(3), pal.accent);
    pc.circle(bx, by - S(21), S(2), '#ff2454');
  }

  // Head / Helmet / Hat / Hood
  const headY = by - S(36);
  if (kind === 'paladin') {
    pc.outlinedRect(bx - 5, headY, 10, 10, pal.armorMid, pal.outline);
    pc.rect(bx - 4, headY + 1, 8, 3, pal.armorLight);
    pc.rect(bx - 3, headY + 4, 7, 2, '#140b12'); // visor slit
    pc.px(bx + 1, headY + 4, pal.eyeColor);
    pc.rect(bx - 1, headY - 3, 4, 3, pal.cloakLight); // crest plume
  } else if (kind === 'mercenary') {
    pc.outlinedRect(bx - 5, headY, 10, 10, pal.skin, pal.outline);
    // Fierce dark hair + crimson headband
    pc.rect(bx - 6, headY - 1, 11, 4, '#241418');
    pc.rect(bx - 5, headY + 2, 10, 2, pal.accent);
    pc.px(bx + 2, headY + 5, pal.eyeColor);
    pc.rect(bx - 2, headY + 7, 6, 3, '#331c1a'); // beard
  } else if (kind === 'witchhunter') {
    pc.outlinedRect(bx - 4, headY + 1, 9, 9, pal.skin, pal.outline);
    // Iconic gothic wide-brim Witch Hunter hat
    pc.outlinedRect(bx - 9, headY, 18, 2, pal.armorMid, pal.outline);
    pc.outlinedRect(bx - 5, headY - 5, 10, 5, pal.armorDark, pal.outline);
    pc.rect(bx - 5, headY - 1, 10, 1, pal.accent);
    pc.px(bx + 2, headY + 5, pal.eyeColor);
    // High collar scarf
    pc.rect(bx - 5, headY + 8, 10, 3, pal.cloakLight);
  } else if (kind === 'cleric') {
    // Hooded dark habit with golden halo/crest
    pc.outlinedRect(bx - 6, headY - 1, 12, 11, pal.cloakMid, pal.outline);
    pc.rect(bx - 3, headY + 2, 7, 7, pal.skin);
    pc.px(bx + 1, headY + 5, pal.eyeColor);
    pc.rect(bx - 5, headY - 2, 10, 2, pal.accent);
  } else if (kind === 'skeleton') {
    // Skull
    pc.outlinedRect(bx - 5, headY, 9, 9, pal.skin, pal.outline);
    pc.rect(bx - 3, headY + 3, 2, 2, '#14080e');
    pc.rect(bx + 1, headY + 3, 2, 2, '#14080e');
    pc.px(bx - 2, headY + 3, pal.eyeColor);
    pc.px(bx + 2, headY + 3, pal.eyeColor);
    pc.rect(bx - 2, headY + 7, 5, 2, '#9a9280'); // jaw teeth
  } else if (kind === 'ghoul') {
    // Hunched feral crypt ghoul head
    pc.outlinedRect(bx - 4, headY + 2, 9, 8, pal.skin, pal.outline);
    pc.rect(bx - 2, headY + 4, 2, 2, '#0a1414');
    pc.rect(bx + 2, headY + 4, 2, 2, '#0a1414');
    pc.px(bx - 1, headY + 4, pal.eyeColor);
    pc.px(bx + 3, headY + 4, pal.eyeColor);
    pc.rect(bx, headY + 8, 5, 2, '#e6fff7'); // jagged fangs
  } else if (kind === 'crimson_knight') {
    // Heavy crimson horned greathelm with gold crest
    pc.outlinedRect(bx - 6, headY - 1, 12, 11, pal.armorMid, pal.outline);
    pc.rect(bx - 5, headY, 10, 3, pal.armorLight);
    pc.rect(bx - 3, headY + 4, 8, 2, '#14050a');
    pc.px(bx + 1, headY + 4, pal.eyeColor);
    pc.px(bx + 3, headY + 4, pal.eyeColor);
    pc.rect(bx - 1, headY - 5, 3, 5, pal.accent);
    pc.line(bx - 6, headY, bx - 9, headY - 4, pal.accent, 1);
    pc.line(bx + 6, headY, bx + 9, headY - 4, pal.accent, 1);
  } else if (kind === 'cultist') {
    // Pointed crimson cultist hood
    pc.outlinedRect(bx - 5, headY + 1, 10, 9, pal.cloakMid, pal.outline);
    pc.outlinedRect(bx - 3, headY - 4, 6, 5, pal.cloakLight, pal.outline);
    pc.rect(bx - 3, headY + 3, 7, 5, '#12060c');
    pc.px(bx, headY + 5, pal.eyeColor);
    pc.px(bx + 3, headY + 5, pal.eyeColor);
  } else if (kind === 'wraith') {
    // Spectral horned helm
    pc.outlinedRect(bx - 5, headY, 10, 10, pal.armorDark, pal.outline);
    pc.rect(bx - 3, headY + 3, 7, 4, '#0c0818');
    pc.rect(bx - 1, headY + 4, 2, 2, pal.eyeColor);
    pc.rect(bx + 2, headY + 4, 2, 2, pal.eyeColor);
    pc.line(bx - 5, headY + 1, bx - 8, headY - 5, pal.accent, 1);
    pc.line(bx + 5, headY + 1, bx + 8, headY - 5, pal.accent, 1);
  } else if (kind === 'ossian') {
    // Arch-Lich Ossian: Crowned pale skull + ghostly cyan halo & horns
    pc.outlinedRect(bx - S(6), headY - S(2), S(12), S(12), pal.skin, pal.outline);
    pc.rect(bx - S(4), headY + S(2), S(3), S(3), '#0a0f1c');
    pc.rect(bx + S(1), headY + S(2), S(3), S(3), '#0a0f1c');
    pc.rect(bx - S(3), headY + S(3), S(2), S(2), pal.eyeColor);
    pc.rect(bx + S(2), headY + S(3), S(2), S(2), pal.eyeColor);
    pc.rect(bx - S(3), headY + S(7), S(6), S(2), '#9ca6b8');
    // Jagged Bone-Cyan Arch-Lich Crown
    pc.rect(bx - S(7), headY - S(6), S(2), S(5), pal.accent);
    pc.rect(bx - S(2), headY - S(9), S(4), S(8), pal.skin);
    pc.rect(bx - S(1), headY - S(7), S(2), S(4), pal.accent);
    pc.rect(bx + S(5), headY - S(6), S(2), S(5), pal.accent);
  } else if (kind === 'carmilla') {
    // Archbishop Carmilla: Ornate crimson-gold miter crown + blood-moon halo + pale face
    pc.circle(bx, headY + S(1), S(9), '#9e103055');
    pc.outlinedRect(bx - S(5), headY, S(10), S(10), pal.skin, pal.outline);
    // Tall gothic crimson miter with gold trim
    pc.outlinedRect(bx - S(6), headY - S(7), S(12), S(7), pal.cloakLight, pal.outline);
    pc.outlinedRect(bx - S(3), headY - S(11), S(6), S(5), pal.accent, pal.outline);
    pc.rect(bx - S(1), headY - S(9), S(2), S(6), '#ff2454');
    pc.rect(bx - S(3), headY + S(3), S(2), S(2), pal.eyeColor);
    pc.rect(bx + S(2), headY + S(3), S(2), S(2), pal.eyeColor);
  } else {
    // Boss Malakor: Crowned Iron Greathelm with glowing crimson eyes
    pc.outlinedRect(bx - S(6), headY - S(2), S(12), S(12), pal.armorMid, pal.outline);
    pc.rect(bx - S(4), headY + S(2), S(9), S(3), '#120308');
    pc.rect(bx - S(2), headY + S(3), S(2), S(2), pal.eyeColor);
    pc.rect(bx + S(2), headY + S(3), S(2), S(2), pal.eyeColor);
    // Jagged Iron Crown
    pc.rect(bx - S(6), headY - S(6), S(2), S(5), pal.accent);
    pc.rect(bx - S(1), headY - S(8), S(3), S(7), pal.accent);
    pc.rect(bx + S(4), headY - S(6), S(2), S(5), pal.accent);
  }

  // Weapon & Shield / Slash Arcs
  const handX = bx + S(6);
  const handY = by - S(18);

  if (isGuard) {
    // Raised shield or crossed weapon
    if (kind === 'paladin' || kind === 'skeleton' || kind === 'crimson_knight') {
      pc.outlinedRect(bx + S(6), by - S(27), S(8), S(16), pal.armorLight, pal.outline);
      pc.rect(bx + S(8), by - S(24), S(4), S(10), pal.accent);
    } else {
      pc.line(bx + S(8), by - S(30), bx + S(8), by - S(10), pal.weaponLight, S(3));
      pc.rect(bx + S(6), by - S(24), S(5), S(10), pal.accent + '88');
    }
    return;
  }

  if (isHurt) {
    // Flinch spark
    pc.px(bx + S(6), by - S(22), '#ffffff');
    return;
  }

  if (isMagic) {
    // Raised weapon + glowing orb
    pc.line(bx + S(5), by - S(22), bx + S(9), by - S(38), pal.weaponLight, S(2));
    pc.circle(bx + S(9), by - S(39), S(4), pal.slashInner);
    pc.circle(bx + S(9), by - S(39), S(2), '#ffffff');
    return;
  }

  // Off-hand shield for Paladin/Skeleton/Crimson Knight during normal frames
  if ((kind === 'paladin' || kind === 'skeleton' || kind === 'crimson_knight') && attackPhase === 0) {
    pc.outlinedRect(bx - S(9), by - S(22), S(6), S(11), pal.armorMid, pal.outline);
    pc.rect(bx - S(7), by - S(20), S(2), S(7), pal.accent);
  }

  // Main weapon drawing per pose
  const drawBlade = (x0: number, y0: number, x1: number, y1: number, thick: number) => {
    pc.line(x0, y0, x1, y1, pal.outline, thick + 2);
    pc.line(x0, y0, x1, y1, pal.weaponDark, thick);
    pc.line(x0, y0 - 1, x1, y1 - 1, pal.weaponLight, Math.max(1, thick - 1));
  };

  if (attackPhase === 0) {
    // Idle / Walk / Jump weapon posture
    const tilt = isJump ? -6 : (frameIndex % 2 === 0 ? 0 : 2);
    if (kind === 'mercenary') {
      // Greataxe resting high
      pc.line(handX, handY + 4, handX + 8, handY - 14 + tilt, '#613c24', 2);
      pc.outlinedRect(handX + 4, handY - 18 + tilt, 9, 8, pal.weaponLight, pal.outline);
      pc.rect(handX + 9, handY - 17 + tilt, 3, 6, pal.accent);
    } else if (kind === 'witchhunter') {
      // Rapier forward + wrist crossbow
      drawBlade(handX, handY, handX + 16, handY - 3 + tilt, 1);
      pc.rect(handX - 1, handY - 2, 3, 5, pal.accent);
    } else if (kind === 'cleric') {
      // Morning star mace
      pc.line(handX, handY + 2, handX + 9, handY - 10 + tilt, '#5c3c24', 2);
      pc.circle(handX + 10, handY - 11 + tilt, 4, pal.weaponLight);
      pc.px(handX + 10, handY - 11 + tilt, pal.accent);
    } else if (kind === 'cultist') {
      // Cursed staff/bow
      pc.line(handX, handY + 6, handX + 5, handY - 14 + tilt, pal.weaponLight, 2);
      pc.circle(handX + 5, handY - 15 + tilt, 3, pal.accent);
    } else if (kind === 'ghoul') {
      // Long feral claws
      pc.line(handX, handY, handX + 10, handY + 2 + tilt, pal.weaponLight, 2);
      pc.line(handX + 2, handY - 3, handX + 11, handY - 2 + tilt, pal.accent, 1);
    } else if (kind === 'ossian') {
      // Arch-Lich tall skull necromancy staff
      pc.line(handX + S(2), handY + S(12), handX + S(6), handY - S(22) + tilt, pal.skin, S(2));
      pc.circle(handX + S(6), handY - S(24) + tilt, S(5), pal.accent);
      pc.circle(handX + S(6), handY - S(24) + tilt, S(3), '#ffffff');
    } else if (kind === 'carmilla') {
      // Archbishop crimson blood-blade saber
      drawBlade(handX, handY, handX + S(20), handY - S(12) + tilt, S(3));
      pc.circle(handX + S(1), handY - S(1), S(3), pal.accent);
    } else if (isBoss) {
      // Malakor massive Ash Greatsword
      drawBlade(handX, handY, handX + S(20), handY - S(14) + tilt, S(4));
      pc.rect(handX - 2, handY - 3, S(6), S(6), pal.accent);
    } else {
      // Paladin / Skeleton / Wraith / Crimson Knight greatsword
      drawBlade(handX, handY, handX + 14, handY - 11 + tilt, 2);
      pc.rect(handX - 1, handY - 2, 4, 4, pal.accent);
    }
  } else if (attackPhase === 1) {
    // Attack1 windup (pulled back)
    drawBlade(bx - S(4), handY - S(6), bx - S(16), handY - S(14), isBoss ? S(4) : 2);
  } else if (attackPhase === 2) {
    // Attack1 forward horizontal sweep + slash arc!
    drawBlade(handX, handY, handX + S(20), handY + S(2), isBoss ? S(4) : 2);
    pc.slashArc(bx + S(6), handY, S(20), -65, 55, pal.slashInner, pal.slashOuter, isBoss ? 5 : 4);
  } else if (attackPhase === 3) {
    // Attack2 low windup
    drawBlade(handX - S(4), handY + S(5), bx - S(10), handY + S(12), isBoss ? S(4) : 2);
  } else if (attackPhase === 4) {
    // Attack2 upward diagonal sweep
    drawBlade(handX, handY - S(2), handX + S(19), handY - S(16), isBoss ? S(4) : 2);
    pc.slashArc(bx + S(8), handY - S(4), S(21), -110, 25, pal.slashInner, pal.slashOuter, isBoss ? 6 : 4);
  } else if (attackPhase === 5) {
    // Attack3 high overhead raise
    drawBlade(bx + S(2), by - S(28), bx - S(4), by - S(46), isBoss ? S(5) : 3);
    pc.circle(bx - S(4), by - S(46), S(4), pal.slashOuter);
  } else if (attackPhase === 6) {
    // Attack3 heavy overhead cleave + giant glowing arc
    drawBlade(handX, handY + S(2), handX + S(23), handY + S(10), isBoss ? S(5) : 3);
    pc.slashArc(bx + S(8), handY - S(2), S(24), -120, 75, '#ffffff', pal.slashOuter, isBoss ? 7 : 5);
    pc.slashArc(bx + S(10), handY, S(18), -95, 65, pal.slashInner, pal.accent, 3);
  }
}

/**
 * Dedicated pixel-art renderer for the 3 non-humanoid Beast Enemies:
 * - hellhound: low, elongated quadruped obsidian-flame hound
 * - blood_bat: wide-winged aerial vampire bat
 * - magma_spider: multi-legged obsidian arachnid with glowing molten abdomen
 */
function drawBeastFrame(
  pc: PixelCanvas,
  frameIndex: number,
  frameSize: number,
  kind: 'hellhound' | 'blood_bat' | 'magma_spider',
  pal: CharacterPalette
): void {
  const ox = frameIndex * frameSize;
  const cx = ox + Math.floor(frameSize * 0.48);
  const footY = frameSize - 6;

  const isAttackWindup = frameIndex === 6 || frameIndex === 8 || frameIndex === 10;
  const isAttackStrike = frameIndex === 7 || frameIndex === 9 || frameIndex === 11;
  const isGuard = frameIndex === 13;
  const isHurt = frameIndex === 14;
  const isMagic = frameIndex === 15;
  const walkStep = frameIndex >= 2 && frameIndex <= 5 ? frameIndex - 2 : frameIndex % 2;

  if (kind === 'hellhound') {
    const crouchY = isGuard || isAttackWindup ? 4 : isAttackStrike ? -5 : walkStep % 2 === 1 ? -2 : 0;
    const lungeX = isAttackStrike ? 6 : isGuard || isAttackWindup ? -4 : isHurt ? -5 : 0;
    const bx = cx + lungeX;
    const by = footY + crouchY;

    // Blazing flaming tail behind
    const tailWag = walkStep % 2 === 0 ? -2 : 2;
    pc.line(bx - 13, by - 14, bx - 22, by - 19 + tailWag, pal.outline, 4);
    pc.line(bx - 13, by - 14, bx - 21, by - 19 + tailWag, pal.cloakMid, 2);
    pc.circle(bx - 22, by - 20 + tailWag, 3, pal.cloakLight);
    pc.px(bx - 22, by - 20 + tailWag, pal.accent);

    // Quadruped legs (rear & front animated stride)
    const strideA = isAttackStrike ? 6 : walkStep === 0 ? -5 : walkStep === 2 ? 5 : 0;
    const strideB = -strideA;
    // Far legs
    pc.outlinedRect(bx - 12 + strideB, by - 9, 4, 9, pal.armorDark, pal.outline);
    pc.outlinedRect(bx + 5 + strideA, by - 9, 4, 9, pal.armorDark, pal.outline);

    // Elongated muscular quadruped torso
    pc.outlinedRect(bx - 14, by - 18, 25, 11, pal.armorMid, pal.outline);
    pc.rect(bx - 12, by - 17, 19, 4, pal.armorLight);
    pc.rect(bx - 10, by - 10, 14, 2, pal.cloakDark);

    // Near legs
    pc.outlinedRect(bx - 10 + strideA, by - 9, 4, 9, pal.armorMid, pal.outline);
    pc.outlinedRect(bx + 7 + strideB, by - 9, 4, 9, pal.armorMid, pal.outline);
    pc.rect(bx + 8 + strideB, by - 2, 3, 2, pal.weaponLight); // claws

    // Blazing fiery mane along neck & shoulders
    pc.circle(bx + 4, by - 20, 5, pal.cloakMid);
    pc.circle(bx + 1, by - 21, 4, pal.cloakLight);
    pc.circle(bx - 4, by - 19, 3, pal.cloakMid);
    pc.rect(bx + 2, by - 23, 3, 2, pal.accent);

    // Snarling horned hound head & glowing crimson eyes
    const hx = bx + 11;
    const hy = by - 21 + (isAttackStrike ? -1 : isGuard ? 2 : 0);
    pc.outlinedRect(hx - 4, hy, 12, 9, pal.armorMid, pal.outline);
    pc.outlinedRect(hx + 4, hy + 2, 7, 6, pal.armorLight, pal.outline); // snout
    // Pointed ears / horns
    pc.outlinedRect(hx - 3, hy - 4, 3, 5, pal.armorDark, pal.outline);
    pc.outlinedRect(hx + 1, hy - 5, 3, 6, pal.cloakMid, pal.outline);
    // Glowing red eye
    pc.rect(hx + 2, hy + 2, 3, 2, pal.eyeColor);
    pc.px(hx + 3, hy + 2, '#ffffff');
    // Snarling fangs
    pc.px(hx + 6, hy + 7, pal.weaponLight);
    pc.px(hx + 9, hy + 7, pal.weaponLight);

    if (isAttackStrike) {
      // Blazing fiery pounce fang slash!
      pc.slashArc(hx + 6, hy + 4, 15, -75, 70, pal.slashInner, pal.slashOuter, 4);
      pc.line(bx - 18, by - 12, bx - 6, by - 12, pal.cloakLight, 2);
    } else if (isHurt) {
      pc.rect(hx + 2, hy + 2, 3, 2, '#ffffff');
    }
    return;
  }

  if (kind === 'blood_bat') {
    const hoverBob = walkStep === 0 ? -3 : walkStep === 2 ? 2 : 0;
    const bx = cx + (isAttackStrike ? 5 : isHurt ? -5 : 0);
    const by = footY - 18 + hoverBob;

    // Wing flap state: 0=up, 1=mid, 2=down, 3=mid; folded during guard/windup!
    const folded = isGuard || isAttackWindup;
    const flapAngle = folded ? 2 : walkStep;

    if (folded) {
      // Folded wings cocoon telegraph before dive swoop
      pc.outlinedRect(bx - 9, by - 12, 18, 19, pal.cloakMid, pal.outline);
      pc.rect(bx - 7, by - 10, 14, 14, pal.cloakDark);
      pc.line(bx - 8, by - 11, bx + 8, by + 5, pal.accent, 1);
    } else {
      // Wide jagged leathery vampire wings!
      const wingLift = flapAngle === 0 ? -12 : flapAngle === 2 ? 9 : -2;
      // Left (back) wing
      pc.line(bx - 4, by - 4, bx - 22, by - 6 + wingLift, pal.outline, 6);
      pc.line(bx - 4, by - 4, bx - 21, by - 6 + wingLift, pal.cloakMid, 4);
      pc.line(bx - 5, by - 2, bx - 17, by + 3 + Math.round(wingLift * 0.5), pal.cloakLight, 3);
      pc.line(bx - 4, by - 5, bx - 22, by - 7 + wingLift, pal.armorMid, 2);
      // Right (front) wing
      pc.line(bx + 4, by - 4, bx + 22, by - 6 + wingLift, pal.outline, 6);
      pc.line(bx + 4, by - 4, bx + 21, by - 6 + wingLift, pal.cloakMid, 4);
      pc.line(bx + 5, by - 2, bx + 17, by + 3 + Math.round(wingLift * 0.5), pal.cloakLight, 3);
      pc.line(bx + 4, by - 5, bx + 22, by - 7 + wingLift, pal.armorMid, 2);
    }

    // Furry bat torso & clawed talons
    pc.outlinedRect(bx - 6, by - 9, 12, 14, pal.armorMid, pal.outline);
    pc.rect(bx - 4, by - 7, 8, 8, pal.armorLight);
    // Talons
    pc.line(bx - 3, by + 5, bx - 4, by + 10, pal.weaponLight, 2);
    pc.line(bx + 3, by + 5, bx + 5, by + 10, pal.weaponLight, 2);

    // Pointed bat ears, crimson eyes, fanged mouth
    pc.outlinedRect(bx - 5, by - 16, 10, 8, pal.armorMid, pal.outline);
    pc.outlinedRect(bx - 5, by - 21, 3, 6, pal.armorDark, pal.outline);
    pc.outlinedRect(bx + 2, by - 21, 3, 6, pal.armorDark, pal.outline);
    pc.rect(bx - 2, by - 13, 2, 2, pal.eyeColor);
    pc.rect(bx + 2, by - 13, 2, 2, pal.eyeColor);
    pc.px(bx, by - 10, pal.weaponLight);
    pc.px(bx + 3, by - 10, pal.weaponLight);

    if (isAttackStrike) {
      // Dive swoop crimson claw slash!
      pc.slashArc(bx + 8, by + 2, 16, -65, 85, pal.slashInner, pal.slashOuter, 4);
    }
    return;
  }

  // magma_spider: multi-legged obsidian arachnid with glowing molten abdomen
  const bobY = walkStep % 2 === 1 ? -1 : 0;
  const bx = cx + (isAttackStrike ? 4 : isHurt ? -4 : 0);
  const by = footY + bobY;

  // 4 pairs of articulated obsidian legs (animated alternating gait)
  const legAlt = walkStep % 2 === 0 ? 2 : -2;
  const rearRaise = isAttackWindup || isAttackStrike ? -7 : 0;
  const legPairs = [
    { rx: -11, lx: -21, off: legAlt },
    { rx: -5, lx: -16, off: -legAlt },
    { rx: 3, lx: 15, off: legAlt },
    { rx: 9, lx: 21, off: -legAlt + rearRaise },
  ];
  legPairs.forEach((lg, idx) => {
    const kneeX = bx + Math.round((lg.rx + lg.lx) / 2);
    const kneeY = by - 14 + (idx === 3 ? rearRaise : 0);
    const tipY = idx === 3 && (isAttackWindup || isAttackStrike) ? by - 8 : by;
    pc.line(bx + lg.rx, by - 9, kneeX, kneeY, pal.outline, 4);
    pc.line(kneeX, kneeY, bx + lg.lx, tipY + Math.min(0, lg.off), pal.outline, 4);
    pc.line(bx + lg.rx, by - 9, kneeX, kneeY, pal.armorMid, 2);
    pc.line(kneeX, kneeY, bx + lg.lx, tipY + Math.min(0, lg.off), pal.armorLight, 2);
  });

  // Glowing molten magma abdomen (rear bulbous sac with glowing lava cracks)
  pc.circle(bx - 9, by - 13, 9, pal.outline);
  pc.circle(bx - 9, by - 13, 8, pal.armorDark);
  pc.circle(bx - 10, by - 13, 6, pal.cloakMid);
  pc.circle(bx - 10, by - 14, 4, pal.cloakLight);
  pc.rect(bx - 13, by - 15, 4, 2, '#fff0a0');
  pc.line(bx - 15, by - 11, bx - 6, by - 16, pal.armorDark, 1);

  // Armored cephalothorax (front carapace)
  pc.outlinedRect(bx - 1, by - 15, 13, 9, pal.armorMid, pal.outline);
  pc.rect(bx + 1, by - 14, 8, 3, pal.armorLight);

  // Cluster of glowing amber spider eyes + snapping mandibles
  pc.px(bx + 8, by - 12, pal.eyeColor);
  pc.px(bx + 10, by - 13, pal.eyeColor);
  pc.px(bx + 10, by - 10, pal.eyeColor);
  pc.px(bx + 7, by - 10, '#ffffff');
  pc.line(bx + 11, by - 8, bx + 15, by - 5, pal.weaponLight, 2);
  pc.line(bx + 10, by - 10, bx + 15, by - 11, pal.cloakLight, 2);

  if (isAttackStrike) {
    pc.slashArc(bx + 12, by - 8, 13, -70, 65, pal.slashInner, pal.slashOuter, 4);
  } else if (isMagic) {
    // Glowing magma web charge at mandibles
    pc.circle(bx + 16, by - 9, 5, pal.cloakMid);
    pc.circle(bx + 16, by - 9, 3, '#fff0a0');
  }
}

/**
 * Dedicated massive pixel-art renderer for Stage 3 Boss:
 * 철혈의 골렘 이그니스 (Ignis, The Ironblood Colossus) — 84x84 virtual @ 2x = 168x168
 */
function drawIgnisBossFrame(
  pc: PixelCanvas,
  frameIndex: number,
  frameSize: number,
  pal: CharacterPalette
): void {
  const ox = frameIndex * frameSize;
  const cx = ox + Math.floor(frameSize * 0.46);
  const footY = frameSize - 6;

  let bodyBob = 0;
  let leanX = 0;
  let legL = -9;
  let legR = 9;
  let hammerMode: 'idle' | 'windup' | 'swing' | 'overhead' | 'slam' | 'charge' | 'magic' = 'idle';

  switch (frameIndex) {
    case 1:
      bodyBob = 1;
      break;
    case 2:
      bodyBob = -1;
      legL = -13;
      legR = 12;
      break;
    case 4:
      bodyBob = -1;
      legL = 11;
      legR = -12;
      break;
    case 6:
      leanX = -4;
      hammerMode = 'windup';
      break;
    case 7:
      leanX = 6;
      hammerMode = 'swing';
      break;
    case 8:
      leanX = -3;
      hammerMode = 'charge';
      break;
    case 9:
      leanX = 8;
      hammerMode = 'charge';
      break;
    case 10:
      bodyBob = -3;
      leanX = -4;
      hammerMode = 'overhead';
      break;
    case 11:
      bodyBob = 4;
      leanX = 7;
      hammerMode = 'slam';
      break;
    case 13:
      bodyBob = 2;
      leanX = -4;
      hammerMode = 'charge';
      break;
    case 14:
      leanX = -7;
      break;
    case 15:
      bodyBob = -2;
      hammerMode = 'magic';
      break;
  }

  const bx = cx + leanX;
  const by = footY + bodyBob;

  // Massive iron-pillar legs with glowing molten knee joints
  pc.outlinedRect(bx + legL - 6, by - 22, 12, 22, pal.armorDark, pal.outline);
  pc.rect(bx + legL - 4, by - 14, 8, 3, pal.cloakMid);
  pc.outlinedRect(bx + legR - 6, by - 22, 12, 22, pal.armorMid, pal.outline);
  pc.rect(bx + legR - 4, by - 14, 8, 3, pal.cloakLight);

  // Colossal riveted iron furnace torso
  pc.outlinedRect(bx - 19, by - 52, 38, 32, pal.armorMid, pal.outline);
  pc.rect(bx - 17, by - 50, 14, 28, pal.armorLight);
  pc.rect(bx + 10, by - 50, 7, 28, pal.armorDark);
  // Riveted furnace grate chest core glowing white-hot magma!
  pc.outlinedRect(bx - 10, by - 46, 20, 18, pal.cloakDark, pal.outline);
  pc.rect(bx - 8, by - 44, 16, 14, pal.cloakMid);
  pc.rect(bx - 6, by - 42, 12, 10, pal.cloakLight);
  pc.rect(bx - 4, by - 40, 8, 6, pal.accent);
  // Iron furnace grate bars over core
  pc.rect(bx - 5, by - 46, 2, 18, pal.armorDark);
  pc.rect(bx + 3, by - 46, 2, 18, pal.armorDark);
  pc.rect(bx - 10, by - 38, 20, 2, pal.armorDark);

  // Massive spiked forge pauldrons + smoke chimneys on shoulders
  pc.outlinedRect(bx - 26, by - 57, 15, 16, pal.armorLight, pal.outline);
  pc.outlinedRect(bx + 11, by - 57, 15, 16, pal.armorMid, pal.outline);
  pc.rect(bx - 24, by - 62, 6, 6, pal.armorDark); // left exhaust vent
  pc.circle(bx - 21, by - 64, 3, pal.cloakLight);
  pc.rect(bx + 18, by - 62, 6, 6, pal.armorDark); // right exhaust vent
  pc.circle(bx + 21, by - 64, 3, pal.cloakLight);

  // Horned iron anvil-helmet with glowing furnace visor slit
  pc.outlinedRect(bx - 10, by - 68, 20, 16, pal.armorMid, pal.outline);
  pc.rect(bx - 8, by - 66, 7, 12, pal.armorLight);
  // Curved bull/anvil horns
  pc.outlinedRect(bx - 15, by - 71, 6, 5, pal.armorDark, pal.outline);
  pc.outlinedRect(bx + 9, by - 71, 6, 5, pal.armorDark, pal.outline);
  // Glowing visor slit
  pc.rect(bx - 5, by - 61, 13, 4, '#140605');
  pc.rect(bx - 3, by - 60, 4, 2, pal.eyeColor);
  pc.rect(bx + 3, by - 60, 4, 2, pal.eyeColor);

  // Helper to draw Ignis's gigantic flaming Forge Warhammer
  const drawWarhammer = (hx0: number, hy0: number, hx1: number, hy1: number) => {
    pc.line(hx0, hy0, hx1, hy1, pal.outline, 6);
    pc.line(hx0, hy0, hx1, hy1, pal.weaponDark, 4);
    // Massive heated hammerhead block at tip
    pc.outlinedRect(hx1 - 10, hy1 - 8, 20, 16, pal.armorMid, pal.outline);
    pc.rect(hx1 - 8, hy1 - 6, 16, 5, pal.armorLight);
    pc.rect(hx1 - 7, hy1 + 1, 14, 5, pal.cloakMid);
    pc.rect(hx1 - 5, hy1 + 2, 10, 3, pal.accent);
  };

  if (hammerMode === 'idle') {
    drawWarhammer(bx + 12, by - 32, bx + 26, by - 14);
  } else if (hammerMode === 'windup') {
    drawWarhammer(bx - 4, by - 38, bx - 22, by - 50);
  } else if (hammerMode === 'swing') {
    drawWarhammer(bx + 12, by - 32, bx + 32, by - 26);
    pc.slashArc(bx + 14, by - 30, 26, -75, 65, pal.slashInner, pal.slashOuter, 6);
  } else if (hammerMode === 'overhead') {
    drawWarhammer(bx + 4, by - 52, bx - 2, by - 74);
    pc.circle(bx - 2, by - 74, 6, pal.cloakLight);
  } else if (hammerMode === 'slam') {
    drawWarhammer(bx + 14, by - 24, bx + 30, by - 8);
    pc.slashArc(bx + 16, by - 22, 30, -125, 70, '#ffffff', pal.slashOuter, 8);
    pc.circle(bx + 30, by - 4, 7, pal.accent);
  } else if (hammerMode === 'charge') {
    // Low bull-rush ramming stance with blazing furnace trail
    drawWarhammer(bx - 8, by - 30, bx - 24, by - 24);
    pc.line(bx - 28, by - 42, bx - 12, by - 42, pal.cloakLight, 3);
    pc.line(bx - 30, by - 28, bx - 14, by - 28, pal.accent, 2);
  } else if (hammerMode === 'magic') {
    // Furnace core overload blast!
    drawWarhammer(bx + 12, by - 44, bx + 24, by - 64);
    pc.circle(bx, by - 37, 13, 'rgba(255, 140, 36, 0.55)');
    pc.circle(bx, by - 37, 7, '#fff4b8');
  }
}

/**
 * Dedicated colossal pixel-art renderer for Final Stage 4 Boss:
 * 일식의 군주 아슈바엘 (Ashvael, Sovereign of the Blood Eclipse) — 84x84 virtual @ 2x = 168x168
 */
function drawAshvaelBossFrame(
  pc: PixelCanvas,
  frameIndex: number,
  frameSize: number,
  pal: CharacterPalette
): void {
  const ox = frameIndex * frameSize;
  const cx = ox + Math.floor(frameSize * 0.46);
  const footY = frameSize - 6;

  let bodyBob = 0;
  let leanX = 0;
  let legL = -7;
  let legR = 7;
  let swordMode: 'idle' | 'windup' | 'swing' | 'up_slash' | 'overhead' | 'slam' | 'dash' | 'magic' = 'idle';

  switch (frameIndex) {
    case 1:
      bodyBob = -2;
      break;
    case 2:
      bodyBob = -1;
      legL = -11;
      legR = 10;
      break;
    case 4:
      bodyBob = -1;
      legL = 10;
      legR = -11;
      break;
    case 6:
      leanX = -5;
      swordMode = 'windup';
      break;
    case 7:
      leanX = 7;
      swordMode = 'swing';
      break;
    case 8:
      leanX = -4;
      swordMode = 'windup';
      break;
    case 9:
      leanX = 8;
      swordMode = 'up_slash';
      break;
    case 10:
      bodyBob = -4;
      leanX = -4;
      swordMode = 'overhead';
      break;
    case 11:
      bodyBob = 3;
      leanX = 9;
      swordMode = 'slam';
      break;
    case 13:
      leanX = -5;
      swordMode = 'dash';
      break;
    case 14:
      leanX = -7;
      break;
    case 15:
      bodyBob = -4;
      swordMode = 'magic';
      break;
  }

  const bx = cx + leanX;
  const by = footY + bodyBob;

  // Blazing Blood Eclipse Crown Halo floating behind Ashvael's head!
  const haloY = by - 64;
  pc.circle(bx, haloY, 15, 'rgba(255, 36, 86, 0.35)');
  pc.circle(bx, haloY, 12, '#ff365e');
  pc.circle(bx, haloY, 10, '#ffd466');
  pc.circle(bx, haloY, 9, '#0a0310');

  // Billowing sovereign abyssal cloak with crimson-gold tattered hem
  const capeShift = frameIndex % 2 === 0 ? -2 : 2;
  pc.outlinedRect(bx - 21 + capeShift, by - 52, 24, 44, pal.cloakMid, pal.outline);
  pc.rect(bx - 19 + capeShift, by - 48, 8, 36, pal.cloakDark);
  pc.rect(bx - 11 + capeShift, by - 48, 6, 32, pal.cloakLight);
  // Floating abyssal shards beside cape
  pc.rect(bx - 25, by - 36 + capeShift, 4, 7, '#a84dff');
  pc.rect(bx + 21, by - 44 - capeShift, 4, 7, '#ff365e');

  // Sovereign obsidian-gold armored greaves
  pc.outlinedRect(bx + legL - 5, by - 22, 10, 22, pal.armorDark, pal.outline);
  pc.rect(bx + legL - 3, by - 13, 6, 3, '#ffd466');
  pc.outlinedRect(bx + legR - 5, by - 22, 10, 22, pal.armorMid, pal.outline);
  pc.rect(bx + legR - 3, by - 13, 6, 3, '#ffd466');

  // Towering obsidian-violet cuirass with glowing Blood Eclipse chest core
  pc.outlinedRect(bx - 14, by - 50, 28, 30, pal.armorMid, pal.outline);
  pc.rect(bx - 12, by - 48, 10, 26, pal.armorLight);
  pc.rect(bx - 14, by - 25, 28, 4, '#ffd466'); // royal gold waist belt
  // Eclipse Core Sigil on chest
  pc.circle(bx, by - 37, 6, '#ff2454');
  pc.circle(bx, by - 37, 4, '#0c0414');
  pc.px(bx, by - 37, '#ffe082');

  // Winged spiked royal pauldrons
  pc.outlinedRect(bx - 22, by - 54, 13, 12, pal.armorLight, pal.outline);
  pc.outlinedRect(bx + 9, by - 54, 13, 12, pal.armorLight, pal.outline);
  pc.line(bx - 21, by - 54, bx - 29, by - 64, '#ffd466', 2);
  pc.line(bx + 21, by - 54, bx + 29, by - 64, '#ffd466', 2);

  // Sovereign Crowned Greathelm with twin crimson eyes & jagged eclipse horns
  pc.outlinedRect(bx - 8, by - 66, 16, 16, pal.armorMid, pal.outline);
  pc.rect(bx - 6, by - 64, 6, 10, pal.armorLight);
  pc.rect(bx - 5, by - 58, 11, 4, '#09020e'); // dark visor slit
  pc.rect(bx - 3, by - 57, 3, 2, pal.eyeColor);
  pc.rect(bx + 2, by - 57, 3, 2, pal.eyeColor);
  // 3-spired Obsidian-Gold Sovereign Crown
  pc.rect(bx - 8, by - 73, 3, 8, '#ffd466');
  pc.rect(bx - 2, by - 77, 4, 12, '#ff365e');
  pc.rect(bx - 1, by - 75, 2, 8, '#ffd466');
  pc.rect(bx + 5, by - 73, 3, 8, '#ffd466');

  // Helper to draw Ashvael's Colossal Eclipse Greatsword
  const drawEclipseBlade = (x0: number, y0: number, x1: number, y1: number, thick = 5) => {
    pc.line(x0, y0, x1, y1, pal.outline, thick + 3);
    pc.line(x0, y0, x1, y1, pal.weaponDark, thick + 1);
    pc.line(x0, y0 - 1, x1, y1 - 1, pal.accent, Math.max(2, thick - 1));
    pc.line(x0, y0 - 1, x1, y1 - 1, '#ffe6f0', 1);
    // Gold crossguard with eclipse gem
    pc.circle(x0, y0, 4, '#ffd466');
    pc.circle(x0, y0, 2, '#ff2454');
  };

  if (swordMode === 'idle') {
    drawEclipseBlade(bx + 10, by - 30, bx + 29, by - 56, 5);
  } else if (swordMode === 'windup') {
    drawEclipseBlade(bx - 6, by - 36, bx - 28, by - 56, 5);
  } else if (swordMode === 'swing') {
    drawEclipseBlade(bx + 12, by - 32, bx + 36, by - 26, 5);
    pc.slashArc(bx + 14, by - 32, 30, -80, 75, pal.slashInner, pal.slashOuter, 7);
  } else if (swordMode === 'up_slash') {
    drawEclipseBlade(bx + 12, by - 34, bx + 34, by - 60, 5);
    pc.slashArc(bx + 14, by - 36, 31, -120, 40, '#ffffff', '#b84dff', 7);
  } else if (swordMode === 'overhead') {
    drawEclipseBlade(bx + 4, by - 52, bx - 4, by - 80, 6);
    pc.circle(bx - 4, by - 78, 6, '#ff2b55');
  } else if (swordMode === 'slam') {
    drawEclipseBlade(bx + 14, by - 24, bx + 36, by - 6, 6);
    pc.slashArc(bx + 16, by - 24, 34, -125, 75, '#ffffff', '#ff1f55', 8);
    pc.slashArc(bx + 18, by - 24, 24, -100, 60, '#ffd466', '#b84dff', 4);
  } else if (swordMode === 'dash') {
    drawEclipseBlade(bx + 14, by - 32, bx + 38, by - 32, 6);
    pc.line(bx - 30, by - 40, bx - 10, by - 40, '#ff365e', 3);
    pc.line(bx - 28, by - 26, bx - 8, by - 26, '#c77dff', 2);
  } else if (swordMode === 'magic') {
    drawEclipseBlade(bx + 12, by - 42, bx + 22, by - 74, 5);
    pc.circle(bx, by - 42, 16, 'rgba(184, 77, 255, 0.45)');
    pc.circle(bx, by - 42, 9, 'rgba(255, 42, 95, 0.7)');
    pc.circle(bx, by - 42, 4, '#fff2c2');
  }
}

export function generateAllSprites(scene: Phaser.Scene): void {
  const scale = 2;
  const unitFramePx = 56;
  const totalFrames = 18;

  // 1. Generate 4 playable hero spritesheets
  (['paladin', 'mercenary', 'witchhunter', 'cleric'] as ClassId[]).forEach((classId) => {
    const pc = new PixelCanvas(unitFramePx * totalFrames, unitFramePx, scale);
    const pal = HERO_PALETTES[classId];
    for (let f = 0; f < totalFrames; f++) {
      drawHumanoidFrame(pc, f, unitFramePx, classId, pal, false);
    }
    registerCanvasSpriteSheet(scene, `hero_${classId}`, pc.canvas, unitFramePx * scale, unitFramePx * scale);
    createFighterAnims(scene, `hero_${classId}`);
  });

  // 2. Generate 5 standard humanoid enemy spritesheets
  (['skeleton', 'cultist', 'wraith', 'ghoul', 'crimson_knight', 'mirror_knight', 'shadow_thief'] as EnemyType[]).forEach((enemyType) => {
    const pc = new PixelCanvas(unitFramePx * totalFrames, unitFramePx, scale);
    const pal = ENEMY_PALETTES[enemyType];
    for (let f = 0; f < totalFrames; f++) {
      drawHumanoidFrame(pc, f, unitFramePx, enemyType, pal, false);
    }
    registerCanvasSpriteSheet(scene, `enemy_${enemyType}`, pc.canvas, unitFramePx * scale, unitFramePx * scale);
    createFighterAnims(scene, `enemy_${enemyType}`);
  });

  // 2B. Generate 3 distinct Beast Enemy spritesheets (quadruped, flying bat, multi-legged arachnid)
  (['hellhound', 'blood_bat', 'magma_spider'] as const).forEach((beastType) => {
    const pc = new PixelCanvas(unitFramePx * totalFrames, unitFramePx, scale);
    const pal = ENEMY_PALETTES[beastType];
    for (let f = 0; f < totalFrames; f++) {
      drawBeastFrame(pc, f, unitFramePx, beastType, pal);
    }
    registerCanvasSpriteSheet(scene, `enemy_${beastType}`, pc.canvas, unitFramePx * scale, unitFramePx * scale);
    createFighterAnims(scene, `enemy_${beastType}`);
  });

  // 3. Generate Boss spritesheets (larger 84x84 virtual pixels -> 168x168)
  const bossFramePx = 84;
  (['malakor', 'ossian', 'carmilla', 'ignis', 'vesper', 'ashvael'] as EnemyType[]).forEach((bossType) => {
    const bossPc = new PixelCanvas(bossFramePx * totalFrames, bossFramePx, scale);
    for (let f = 0; f < totalFrames; f++) {
      if (bossType === 'ossian') {
        drawOssianBeholderFrame(bossPc, f, bossFramePx, ENEMY_PALETTES.ossian);
      } else if (bossType === 'ignis') {
        drawIgnisBehemothFrame(bossPc, f, bossFramePx, ENEMY_PALETTES.ignis);
      } else if (bossType === 'vesper') {
        drawVesperDragonFrame(bossPc, f, bossFramePx, ENEMY_PALETTES.vesper);
      } else if (bossType === 'ashvael') {
        drawAshvaelBossFrame(bossPc, f, bossFramePx, ENEMY_PALETTES.ashvael);
      } else {
        drawHumanoidFrame(bossPc, f, bossFramePx, bossType, ENEMY_PALETTES[bossType], true);
      }
    }
    registerCanvasSpriteSheet(scene, `enemy_${bossType}`, bossPc.canvas, bossFramePx * scale, bossFramePx * scale);
    createFighterAnims(scene, `enemy_${bossType}`);
  });

  // 3B. Dedicated non-humanoid Stage Select preview sprites for Phase-2 Monster Bosses (Carmilla Spider Queen & Ashvael Dragon)
  const arachnePc = new PixelCanvas(bossFramePx, bossFramePx, scale);
  drawCarmillaArachnePreview(arachnePc, bossFramePx);
  registerCanvasTexture(scene, 'boss_preview_carmilla_arachne', arachnePc.canvas);

  const ashDragonPc = new PixelCanvas(bossFramePx, bossFramePx, scale);
  drawAshvaelDragonPreview(ashDragonPc, bossFramePx);
  registerCanvasTexture(scene, 'boss_preview_ashvael_dragon', ashDragonPc.canvas);

  // 4. Props, Pickups, Projectiles, Ring Icons, Merchant NPC & Backgrounds
  generatePropsAndPickups(scene);
  generateProjectilesAndFX(scene);
  generateMerchantSprite(scene);
  generateCathedralBackgrounds(scene);
  generateCatacombsBackgrounds(scene);
  generateCloisterBackgrounds(scene);
  generateFoundryBackgrounds(scene);
  generateTempestSpireBackgrounds(scene);
  generateEclipseThroneBackgrounds(scene);
}

function drawOssianBeholderFrame(pc: PixelCanvas, frame: number, framePx: number, _pal: CharacterPalette): void {
  const ox = frame * framePx;
  const cx = ox + 42;
  const bob = Math.round(Math.sin(frame * 1.5) * 3);
  const cy = 44 + bob;
  // 6 writhing bone eye stalks
  const stalks = [
    [-22, -24],
    [-12, -30],
    [-2, -32],
    [10, -30],
    [20, -24],
    [26, -12],
  ];
  for (let i = 0; i < stalks.length; i++) {
    const [sx, sy] = stalks[i];
    const sway = Math.round(Math.sin(frame * 1.4 + i) * 3);
    pc.line(cx + Math.round(sx * 0.4), cy + Math.round(sy * 0.4), cx + sx + sway, cy + sy, '#9fb8cc', 2);
    pc.circle(cx + sx + sway, cy + sy, 4, '#141829');
    pc.circle(cx + sx + sway, cy + sy, 2, '#4cf0ff');
    pc.px(cx + sx + sway, cy + sy, '#ffffff');
  }
  // Giant floating bone-chitin sphere
  pc.circle(cx, cy, 20, '#0d111f');
  pc.circle(cx, cy, 18, '#3b445e');
  pc.circle(cx - 2, cy - 2, 14, '#566485');
  // Fang jaw
  pc.rect(cx - 10, cy + 9, 20, 6, '#0c0e18');
  for (let t = -8; t <= 8; t += 4) {
    pc.rect(cx + t, cy + 9, 2, 4, '#e6edf5');
  }
  // Giant central Abyssal Eye
  pc.circle(cx + 3, cy - 2, 10, '#0c0818');
  pc.circle(cx + 3, cy - 2, 8, '#d8f8ff');
  pc.circle(cx + 5, cy - 2, 5, '#4cf0ff');
  pc.rect(cx + 4, cy - 6, 2, 8, '#090412');
  pc.px(cx + 3, cy - 4, '#ffffff');
}

function drawIgnisBehemothFrame(pc: PixelCanvas, frame: number, framePx: number, _pal: CharacterPalette): void {
  const ox = frame * framePx;
  const cx = ox + 46;
  const bob = Math.round(Math.sin(frame * 1.3) * 2);
  // Massive furnace citadel torso on right
  pc.outlinedRect(cx - 14, 18, 38, 56, '#362a30', '#12090c');
  // Horned furnace helm at top
  pc.outlinedRect(cx - 12, 8, 30, 16, '#2b2228', '#12090c');
  pc.line(cx - 10, 12, cx - 22, 4, '#7a666c', 3);
  pc.line(cx + 16, 12, cx + 26, 4, '#7a666c', 3);
  // Glowing visor eyes
  pc.rect(cx - 7, 14, 7, 3, '#ffcc42');
  pc.rect(cx + 4, 14, 7, 3, '#ffcc42');
  // Central Blazing Molten Furnace Core
  pc.circle(cx + 4, 46, 14, '#140908');
  pc.circle(cx + 4, 46, 11, '#ff5218');
  pc.circle(cx + 4, 46, 7, '#ffe066');
  pc.circle(cx + 4, 46, 3, '#ffffff');
  // Two articulated chained Iron Fists floating forward!
  const fist1Y = 34 + bob;
  const fist2Y = 58 - bob;
  pc.line(cx - 12, 34, cx - 28, fist1Y, '#6b5860', 2);
  pc.line(cx - 12, 54, cx - 32, fist2Y, '#6b5860', 2);
  pc.outlinedRect(cx - 40, fist1Y - 8, 18, 15, '#4a3d42', '#12090c');
  pc.rect(cx - 37, fist1Y + 1, 12, 4, '#ffae36');
  pc.outlinedRect(cx - 42, fist2Y - 8, 18, 15, '#4a3d42', '#12090c');
  pc.rect(cx - 39, fist2Y + 1, 12, 4, '#ff5e24');
}

function drawCarmillaArachnePreview(pc: PixelCanvas, framePx: number): void {
  const cx = Math.floor(framePx / 2);
  const cy = 46;
  // 8 articulated crimson spider legs
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const kx = cx + side * (16 + i * 5);
      const ky = cy - 12 - (i % 2) * 6;
      const fx = cx + side * (26 + i * 4);
      const fy = cy + 16 + (i - 1) * 3;
      pc.line(cx + side * 6, cy, kx, ky, '#b81a44', 3);
      pc.line(kx, ky, fx, fy, '#ff2e63', 2);
    }
  }
  // Bulbous Blood-Moon Spider Abdomen
  pc.circle(cx - 12, cy - 6, 16, '#260814');
  pc.circle(cx - 12, cy - 6, 13, '#3b0c20');
  pc.circle(cx - 12, cy - 6, 6, '#ff2b5c');
  pc.circle(cx - 13, cy - 7, 3, '#ffd066');
  // Cephalothorax + 6 glowing crimson eyes + fangs
  pc.circle(cx + 8, cy + 2, 12, '#3b0c20');
  pc.circle(cx + 12, cy - 2, 2, '#ff3864');
  pc.circle(cx + 15, cy, 2, '#ff3864');
  pc.circle(cx + 10, cy + 2, 2, '#ff3864');
  pc.line(cx + 12, cy + 9, cx + 15, cy + 16, '#ffe6f0', 2);
  pc.line(cx + 16, cy + 8, cx + 19, cy + 15, '#ffe6f0', 2);
}

function drawAshvaelDragonPreview(pc: PixelCanvas, framePx: number): void {
  const cx = Math.floor(framePx / 2);
  const cy = 46;
  // Blazing Blood Eclipse Solar Corona
  pc.circle(cx, cy - 14, 18, '#ff2b55');
  pc.circle(cx, cy - 14, 15, '#0c0412');
  // Massive Crimson-Violet Abyssal Dragon Wings
  for (const side of [-1, 1]) {
    pc.line(cx, cy - 4, cx + side * 36, cy - 28, '#ff3662', 3);
    pc.line(cx + side * 36, cy - 28, cx + side * 28, cy + 10, '#7d0d34', 4);
    pc.line(cx, cy, cx + side * 26, cy - 12, '#b84dff', 3);
    pc.line(cx, cy + 4, cx + side * 28, cy + 10, '#6a092c', 4);
  }
  // Armored Dragon-Sovereign Torso & Horned Crown
  pc.outlinedRect(cx - 10, cy - 12, 20, 32, '#2a1638', '#09030d');
  pc.outlinedRect(cx - 7, cy - 24, 14, 12, '#36214f', '#09030d');
  pc.line(cx - 6, cy - 24, cx - 14, cy - 34, '#ff7096', 2);
  pc.line(cx + 6, cy - 24, cx + 14, cy - 34, '#ff7096', 2);
  pc.rect(cx - 4, cy - 19, 3, 2, '#ff2b55');
  pc.rect(cx + 2, cy - 19, 3, 2, '#ff2b55');
  // Eclipse Greatsword
  pc.line(cx + 12, cy + 18, cx + 26, cy - 22, '#ff3662', 3);
  pc.line(cx + 13, cy + 16, cx + 25, cy - 20, '#ffe8f0', 1);
}

function drawVesperDragonFrame(pc: PixelCanvas, frame: number, framePx: number, pal: CharacterPalette): void {
  const ox = frame * framePx;
  const cx = ox + 42;
  const flap = Math.sin(frame * 1.4) * 7;
  // Wide tattered storm dragon wings
  pc.outlinedRect(cx - 34, 16 - Math.round(flap), 24, 18, pal.cloakMid, pal.outline);
  pc.outlinedRect(cx + 10, 14 - Math.round(flap), 24, 18, pal.cloakMid, pal.outline);
  pc.rect(cx - 30, 20 - Math.round(flap), 16, 4, pal.cloakLight);
  pc.rect(cx + 14, 18 - Math.round(flap), 16, 4, pal.cloakLight);
  // Skeletal dragon ribcage & spine
  pc.outlinedRect(cx - 14, 32, 28, 24, pal.armorMid, pal.outline);
  for (let r = 0; r < 4; r++) {
    pc.rect(cx - 10, 35 + r * 5, 20, 2, pal.armorLight);
  }
  // Glowing cyan storm heart core
  pc.circle(cx, 44, 5, pal.accent);
  pc.circle(cx, 44, 2, '#ffffff');
  // Dragon skull head & horns
  pc.outlinedRect(cx - 10, 16, 22, 16, pal.armorLight, pal.outline);
  pc.rect(cx + 6, 22, 12, 8, pal.armorLight);
  pc.rect(cx - 12, 10, 4, 8, pal.armorMid);
  pc.rect(cx + 6, 10, 4, 8, pal.armorMid);
  pc.rect(cx + 2, 21, 5, 3, pal.eyeColor);
  // Whipping bone tail
  pc.outlinedRect(cx - 26, 54, 18, 6, pal.armorMid, pal.outline);
  pc.outlinedRect(cx - 34, 58, 12, 5, pal.armorLight, pal.outline);
}

function createFighterAnims(scene: Phaser.Scene, key: string): void {
  if (scene.anims.exists(`${key}_idle`)) return;
  scene.anims.create({
    key: `${key}_idle`,
    frames: scene.anims.generateFrameNumbers(key, { frames: [0, 1] }),
    frameRate: 4,
    repeat: -1,
  });
  scene.anims.create({
    key: `${key}_walk`,
    frames: scene.anims.generateFrameNumbers(key, { frames: [2, 3, 4, 5] }),
    frameRate: 9,
    repeat: -1,
  });
  scene.anims.create({
    key: `${key}_attack1`,
    frames: scene.anims.generateFrameNumbers(key, { frames: [6, 7] }),
    frameRate: 14,
    repeat: 0,
  });
  scene.anims.create({
    key: `${key}_attack2`,
    frames: scene.anims.generateFrameNumbers(key, { frames: [8, 9] }),
    frameRate: 14,
    repeat: 0,
  });
  scene.anims.create({
    key: `${key}_attack3`,
    frames: scene.anims.generateFrameNumbers(key, { frames: [10, 11] }),
    frameRate: 12,
    repeat: 0,
  });
  scene.anims.create({
    key: `${key}_jump`,
    frames: [{ key, frame: 12 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: `${key}_guard`,
    frames: [{ key, frame: 13 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: `${key}_hurt`,
    frames: [{ key, frame: 14 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: `${key}_magic`,
    frames: [{ key, frame: 15 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: `${key}_slide`,
    frames: [{ key, frame: 16 }],
    frameRate: 1,
  });
  scene.anims.create({
    key: `${key}_backhop`,
    frames: [{ key, frame: 17 }],
    frameRate: 1,
  });
}

/**
 * Renders a high-detail 3-frame dark-fantasy gothic stone arch secret door spritesheet (140x146 per frame):
 *  - Frame 0 (active):  Closed enterable iron-bound gothic oak doors, glowing golden/crimson runes,
 *                       forged iron door-ring knockers, twin flanking candle sconces, subtle seam portal glow.
 *  - Frame 1 (sealed):  Extinguished / cleared heavy gothic stone door with cross-iron seal bar.
 *  - Frame 2 (open):    Doors cracked/parted open with radiant golden-crimson portal light spilling out.
 * The bottom stone threshold sits flush at y = FH (146) so origin(0.5, 1.0) locks cleanly onto walkMinY (318).
 */
function createGothicSecretDoorSheet(): HTMLCanvasElement {
  const FW = 140;
  const FH = 146;
  const canvas = document.createElement('canvas');
  canvas.width = FW * 3;
  canvas.height = FH;
  const ctx = canvas.getContext('2d')!;

  const tracePointedArch = (
    cx: number,
    baseY: number,
    halfW: number,
    springY: number,
    apexY: number
  ): void => {
    ctx.beginPath();
    ctx.moveTo(cx - halfW, baseY);
    ctx.lineTo(cx - halfW, springY);
    ctx.quadraticCurveTo(cx - halfW, apexY + (springY - apexY) * 0.28, cx, apexY);
    ctx.quadraticCurveTo(cx + halfW, apexY + (springY - apexY) * 0.28, cx + halfW, springY);
    ctx.lineTo(cx + halfW, baseY);
    ctx.closePath();
  };

  for (let frame = 0; frame < 3; frame++) {
    const isSealed = frame === 1;
    const isOpen = frame === 2;
    const ox = frame * FW;
    const cx = ox + FW / 2;
    const baseY = FH;

    ctx.save();

    // 1. Subtle wall ambient-occlusion drop shadow behind the gothic stone arch
    ctx.save();
    tracePointedArch(cx, baseY, 52, 62, 6);
    ctx.fillStyle = 'rgba(6, 3, 10, 0.56)';
    ctx.fill();
    ctx.restore();

    // 2. Outer carved stone arch surround (beveled gothic masonry)
    ctx.save();
    tracePointedArch(cx, baseY - 2, 48, 62, 10);
    const stoneGrad = ctx.createLinearGradient(cx - 48, 10, cx + 48, baseY);
    stoneGrad.addColorStop(0, isSealed ? '#2c2833' : '#3a3442');
    stoneGrad.addColorStop(0.45, isSealed ? '#3c3645' : '#504759');
    stoneGrad.addColorStop(0.75, isSealed ? '#2b2633' : '#393242');
    stoneGrad.addColorStop(1, '#1d1824');
    ctx.fillStyle = stoneGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#110c17';
    ctx.stroke();

    // Clip to outer stone arch to draw sculpted voussoir stone joints & weathered texture
    ctx.clip();

    // Horizontal pillar courses
    for (let sy = 64; sy < baseY - 6; sy += 13) {
      ctx.fillStyle = 'rgba(10, 7, 15, 0.55)';
      ctx.fillRect(cx - 50, sy, 100, 1.5);
      ctx.fillStyle = 'rgba(182, 168, 194, 0.14)';
      ctx.fillRect(cx - 50, sy + 1.5, 100, 1);
    }

    // Radial voussoir arch block joints around the pointed top
    ctx.strokeStyle = 'rgba(10, 7, 15, 0.58)';
    ctx.lineWidth = 1.6;
    for (let i = -4; i <= 4; i++) {
      if (i === 0) continue;
      const a = -Math.PI / 2 + i * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 28, 60 + Math.sin(a) * 44);
      ctx.lineTo(cx + Math.cos(a) * 54, 60 + Math.sin(a) * 58);
      ctx.stroke();
    }

    // Inner stone bevel rim & warm bounce light when active/open
    tracePointedArch(cx, baseY - 3, 41, 63, 18);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isSealed ? 'rgba(130, 122, 140, 0.22)' : 'rgba(218, 188, 146, 0.34)';
    ctx.stroke();

    // Decorative gothic stone cracks & age speckles
    ctx.strokeStyle = 'rgba(12, 8, 16, 0.48)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 43, 86);
    ctx.lineTo(cx - 38, 92);
    ctx.lineTo(cx - 40, 98);
    ctx.moveTo(cx + 42, 74);
    ctx.lineTo(cx + 37, 81);
    ctx.stroke();
    ctx.restore();

    // 3. Recessed inner doorway aperture (dark interior or glowing portal chamber!)
    ctx.save();
    tracePointedArch(cx, baseY - 5, 34, 65, 24);
    ctx.fillStyle = '#09040d';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#08040b';
    ctx.stroke();
    ctx.clip();

    // Portal background glow inside doorway
    if (!isSealed) {
      const portalGrad = ctx.createRadialGradient(cx, 88, 4, cx, 88, 56);
      if (isOpen) {
        portalGrad.addColorStop(0, '#fff7cc');
        portalGrad.addColorStop(0.28, '#ff9f43');
        portalGrad.addColorStop(0.62, '#c81d4e');
        portalGrad.addColorStop(1, '#1a071c');
      } else {
        portalGrad.addColorStop(0, 'rgba(255, 224, 130, 0.72)');
        portalGrad.addColorStop(0.45, 'rgba(210, 42, 78, 0.45)');
        portalGrad.addColorStop(1, '#120714');
      }
      ctx.fillStyle = portalGrad;
      ctx.fillRect(cx - 38, 22, 76, 124);
    }

    // 4. Heavy Dark-Oak & Wrought-Iron Double Doors (slightly parted on frame 2!)
    const gapHalf = isOpen ? 9 : isSealed ? 0.5 : 1.5;
    const leafW = 35;

    const drawDoorLeaf = (side: -1 | 1): void => {
      const innerEdgeX = cx + side * gapHalf;
      const leafX = side === -1 ? innerEdgeX - leafW : innerEdgeX;

      // Aged dark cathedral oak gradient
      const woodGrad = ctx.createLinearGradient(leafX, 24, leafX + leafW, baseY - 5);
      if (isSealed) {
        woodGrad.addColorStop(0, '#221c28');
        woodGrad.addColorStop(0.5, '#1b1622');
        woodGrad.addColorStop(1, '#130f18');
      } else {
        woodGrad.addColorStop(0, side === -1 ? '#2c1b24' : '#3a222b');
        woodGrad.addColorStop(0.5, '#2b1822');
        woodGrad.addColorStop(1, '#180d16');
      }
      ctx.fillStyle = woodGrad;
      ctx.fillRect(leafX, 24, leafW, baseY - 29);

      // Vertical timber plank grooves
      ctx.fillStyle = 'rgba(8, 4, 10, 0.58)';
      for (let px = 7; px < leafW; px += 8) {
        ctx.fillRect(leafX + px, 24, 1.2, baseY - 29);
      }
      ctx.fillStyle = 'rgba(175, 138, 120, 0.08)';
      for (let px = 8.5; px < leafW; px += 8) {
        ctx.fillRect(leafX + px, 24, 1, baseY - 29);
      }

      // Recessed inner gothic lancet panel trim
      const panelX = side === -1 ? innerEdgeX - 24 : innerEdgeX + 6;
      ctx.strokeStyle = 'rgba(10, 5, 12, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(panelX, 54, 18, 72);
      ctx.strokeStyle = isSealed ? 'rgba(130, 124, 145, 0.14)' : 'rgba(210, 162, 118, 0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(panelX + 1.5, 55.5, 15, 69);

      // Forged wrought-iron strap hinges & horizontal reinforcing bands
      const bandYs = [52, 86, 122];
      for (const by of bandYs) {
        const ironGrad = ctx.createLinearGradient(0, by, 0, by + 6);
        ironGrad.addColorStop(0, '#5a5368');
        ironGrad.addColorStop(0.45, '#2d2838');
        ironGrad.addColorStop(1, '#15111c');
        ctx.fillStyle = ironGrad;
        ctx.fillRect(leafX, by, leafW, 5.5);
        ctx.fillStyle = 'rgba(220, 210, 232, 0.2)';
        ctx.fillRect(leafX, by, leafW, 1);

        // Forged iron rivets along the strap
        for (let rx = 5; rx < leafW - 3; rx += 8) {
          ctx.fillStyle = '#120d17';
          ctx.beginPath();
          ctx.arc(leafX + rx, by + 2.8, 1.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#8b839c';
          ctx.beginPath();
          ctx.arc(leafX + rx - 0.4, by + 2.3, 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Glowing etched Golden & Crimson Runes inlaid on each door leaf
      const runeX = side === -1 ? innerEdgeX - 15 : innerEdgeX + 15;
      if (!isSealed) {
        const glowAlpha = isOpen ? 0.96 : 0.78;
        // Soft crimson rune aura halo
        const rg = ctx.createRadialGradient(runeX, 72, 1, runeX, 72, 16);
        rg.addColorStop(0, `rgba(255, 206, 92, ${0.42 * glowAlpha})`);
        rg.addColorStop(0.55, `rgba(220, 32, 72, ${0.28 * glowAlpha})`);
        rg.addColorStop(1, 'rgba(220, 32, 72, 0)');
        ctx.fillStyle = rg;
        ctx.fillRect(runeX - 16, 56, 32, 32);

        const rg2 = ctx.createRadialGradient(runeX, 108, 1, runeX, 108, 15);
        rg2.addColorStop(0, `rgba(255, 190, 82, ${0.38 * glowAlpha})`);
        rg2.addColorStop(0.55, `rgba(216, 28, 72, ${0.24 * glowAlpha})`);
        rg2.addColorStop(1, 'rgba(216, 28, 72, 0)');
        ctx.fillStyle = rg2;
        ctx.fillRect(runeX - 15, 93, 30, 30);

        // Upper gothic diamond + vertical rune sigil (gold + crimson core)
        ctx.strokeStyle = isOpen ? '#fff2a8' : '#f7ca59';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(runeX, 62);
        ctx.lineTo(runeX + 5, 69);
        ctx.lineTo(runeX, 77);
        ctx.lineTo(runeX - 5, 69);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = '#ff3864';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(runeX, 60);
        ctx.lineTo(runeX, 79);
        ctx.moveTo(runeX - 4, 69);
        ctx.lineTo(runeX + 4, 69);
        ctx.stroke();

        // Lower ancient rune glyph
        ctx.strokeStyle = isOpen ? '#ffe885' : '#e8b343';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(runeX, 99);
        ctx.lineTo(runeX, 115);
        ctx.moveTo(runeX - 4.5, 103);
        ctx.lineTo(runeX + 4.5, 108);
        ctx.moveTo(runeX + 4.5, 103);
        ctx.lineTo(runeX - 4.5, 112);
        ctx.stroke();
      } else {
        // Dim carved runes when sealed/cleared
        ctx.strokeStyle = 'rgba(118, 110, 134, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(runeX, 63);
        ctx.lineTo(runeX + 4, 69);
        ctx.lineTo(runeX, 76);
        ctx.lineTo(runeX - 4, 69);
        ctx.closePath();
        ctx.moveTo(runeX, 100);
        ctx.lineTo(runeX, 114);
        ctx.stroke();
      }

      // Forged Iron Door-Ring Knocker (철제 문고리) on each leaf!
      const ringX = side === -1 ? innerEdgeX - 8.5 : innerEdgeX + 8.5;
      const ringY = 95;
      // Escutcheon mounting plate
      ctx.fillStyle = '#140f1a';
      ctx.beginPath();
      ctx.arc(ringX, ringY - 3, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isSealed ? '#4a4557' : '#7b7188';
      ctx.beginPath();
      ctx.arc(ringX, ringY - 3, 3.0, 0, Math.PI * 2);
      ctx.fill();
      // Hanging forged iron pull ring
      ctx.strokeStyle = '#120d17';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(ringX, ringY + 2.2, 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = isSealed ? '#5e586b' : '#b2a6c0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ringX, ringY + 2.2, 4.8, 0, Math.PI * 2);
      ctx.stroke();
      // Metallic highlight glint on ring
      ctx.strokeStyle = isSealed ? 'rgba(180,175,195,0.22)' : 'rgba(255, 232, 185, 0.62)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ringX, ringY + 2.2, 4.6, -Math.PI * 0.85, -Math.PI * 0.25);
      ctx.stroke();

      // Inner edge warm rim highlight from portal light
      if (!isSealed) {
        ctx.fillStyle = isOpen ? 'rgba(255, 224, 130, 0.88)' : 'rgba(255, 184, 88, 0.52)';
        ctx.fillRect(side === -1 ? innerEdgeX - 1.8 : innerEdgeX, 26, 1.8, baseY - 31);
      }
    };

    drawDoorLeaf(-1);
    drawDoorLeaf(1);

    // 5. Central seam portal glow or sealed iron lockbar
    if (isSealed) {
      // Heavy iron seal cross-bar & dark central seam
      ctx.fillStyle = '#09060c';
      ctx.fillRect(cx - 1, 24, 2, baseY - 29);
      ctx.fillStyle = '#26212f';
      ctx.fillRect(cx - 26, 84, 52, 8);
      ctx.strokeStyle = '#0e0a14';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - 26, 84, 52, 8);
      ctx.fillStyle = '#5d566b';
      ctx.fillRect(cx - 5, 81, 10, 14);
    } else if (isOpen) {
      // Radiant golden-crimson portal shaft pouring through parted doors!
      const beamGrad = ctx.createLinearGradient(cx - 12, 26, cx + 12, baseY - 4);
      beamGrad.addColorStop(0, 'rgba(255, 210, 110, 0.55)');
      beamGrad.addColorStop(0.45, 'rgba(255, 246, 198, 0.96)');
      beamGrad.addColorStop(0.8, 'rgba(255, 110, 74, 0.85)');
      beamGrad.addColorStop(1, 'rgba(255, 228, 142, 0.92)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(cx - 9, 26, 18, baseY - 31);

      // Luminous center core line
      ctx.fillStyle = 'rgba(255, 255, 240, 0.95)';
      ctx.fillRect(cx - 3, 34, 6, baseY - 39);
    } else {
      // Subtle mystical golden-crimson seam light leak (active enterable state)
      const seamGlow = ctx.createLinearGradient(cx - 7, 0, cx + 7, 0);
      seamGlow.addColorStop(0, 'rgba(255, 92, 64, 0)');
      seamGlow.addColorStop(0.35, 'rgba(255, 166, 68, 0.45)');
      seamGlow.addColorStop(0.5, 'rgba(255, 244, 185, 0.92)');
      seamGlow.addColorStop(0.65, 'rgba(255, 166, 68, 0.45)');
      seamGlow.addColorStop(1, 'rgba(255, 92, 64, 0)');
      ctx.fillStyle = seamGlow;
      ctx.fillRect(cx - 7, 30, 14, baseY - 36);

      // Central mystical blood-eclipse medallion bridging the closed leaves
      const medG = ctx.createRadialGradient(cx, 88, 1, cx, 88, 12);
      medG.addColorStop(0, 'rgba(255, 242, 175, 0.95)');
      medG.addColorStop(0.45, 'rgba(240, 48, 86, 0.85)');
      medG.addColorStop(1, 'rgba(180, 20, 62, 0)');
      ctx.fillStyle = medG;
      ctx.beginPath();
      ctx.arc(cx, 88, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffd978';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, 88, 6.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ff2e5c';
      ctx.beginPath();
      ctx.arc(cx, 88, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff4c8';
      ctx.beginPath();
      ctx.arc(cx - 0.8, 87.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Sculpted Gothic Arch Keystone Crest at the Apex
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 9, 12);
    ctx.lineTo(cx + 9, 12);
    ctx.lineTo(cx + 6, 28);
    ctx.lineTo(cx, 31);
    ctx.lineTo(cx - 6, 28);
    ctx.closePath();
    ctx.fillStyle = isSealed ? '#3b3545' : '#584d64';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#120b18';
    ctx.stroke();

    // Crimson-gold eclipse gem inlaid in keystone
    if (!isSealed) {
      const kg = ctx.createRadialGradient(cx, 20, 1, cx, 20, 11);
      kg.addColorStop(0, '#fff5bd');
      kg.addColorStop(0.45, '#ff365e');
      kg.addColorStop(1, 'rgba(255, 42, 82, 0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(cx, 20, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = isSealed ? '#5a5266' : '#ff2e58';
    ctx.beginPath();
    ctx.moveTo(cx, 15.5);
    ctx.lineTo(cx + 4, 20);
    ctx.lineTo(cx, 24.5);
    ctx.lineTo(cx - 4, 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isSealed ? '#282330' : '#ffe078';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    // 7. Twin Flanking Wrought-Iron Wall Sconces / Candelabra (left & right pillars)
    for (const side of [-1, 1] as const) {
      const sx = cx + side * 52;
      const sy = 76;

      // Iron wall bracket
      ctx.fillStyle = '#17121e';
      ctx.fillRect(sx - 3, sy + 2, 6, 16);
      ctx.fillStyle = '#4c4559';
      ctx.fillRect(sx - 2, sy + 3, 2, 13);
      // Cupped sconce dish
      ctx.fillStyle = '#2c2638';
      ctx.beginPath();
      ctx.moveTo(sx - 7, sy + 1);
      ctx.lineTo(sx + 7, sy + 1);
      ctx.lineTo(sx + 4, sy + 6);
      ctx.lineTo(sx - 4, sy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0e0a14';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Pillar wax candle stub
      ctx.fillStyle = isSealed ? '#5a535e' : '#e6d5b8';
      ctx.fillRect(sx - 2.5, sy - 7, 5, 8);
      ctx.fillStyle = isSealed ? '#3c3640' : '#b89f7c';
      ctx.fillRect(sx + 0.5, sy - 7, 2, 8);

      if (!isSealed) {
        // Warm candle/torch glow halo
        const flameR = isOpen ? 20 : 16;
        const fg = ctx.createRadialGradient(sx, sy - 11, 1, sx, sy - 11, flameR);
        fg.addColorStop(0, 'rgba(255, 248, 196, 0.92)');
        fg.addColorStop(0.35, 'rgba(255, 146, 48, 0.55)');
        fg.addColorStop(0.7, 'rgba(220, 46, 38, 0.18)');
        fg.addColorStop(1, 'rgba(220, 46, 38, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(sx, sy - 11, flameR, 0, Math.PI * 2);
        ctx.fill();

        // Teardrop flame core
        ctx.fillStyle = '#ff7b24';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 18);
        ctx.quadraticCurveTo(sx + 4.2, sy - 11, sx, sy - 7);
        ctx.quadraticCurveTo(sx - 4.2, sy - 11, sx, sy - 18);
        ctx.fill();

        ctx.fillStyle = '#fff5bd';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 15);
        ctx.quadraticCurveTo(sx + 2.2, sy - 10.5, sx, sy - 8);
        ctx.quadraticCurveTo(sx - 2.2, sy - 10.5, sx, sy - 15);
        ctx.fill();
      }
    }

    // 8. Heavy Stone Plinth Base & Threshold Step (flush with bottom edge y = FH so it seats cleanly on walkMinY=318!)
    const stepGrad = ctx.createLinearGradient(0, baseY - 8, 0, baseY);
    stepGrad.addColorStop(0, isSealed ? '#484154' : '#5e536b');
    stepGrad.addColorStop(0.4, isSealed ? '#312c3b' : '#40384a');
    stepGrad.addColorStop(1, '#1b1624');
    ctx.fillStyle = stepGrad;
    ctx.fillRect(cx - 52, baseY - 8, 104, 8);
    ctx.fillStyle = isSealed ? 'rgba(170, 162, 184, 0.2)' : 'rgba(235, 206, 168, 0.34)';
    ctx.fillRect(cx - 51, baseY - 8, 102, 1.5);
    ctx.strokeStyle = '#0e0a14';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 52, baseY - 8, 104, 8);

    // Subtle light leaking along the bottom threshold crack when enterable/open
    if (!isSealed) {
      const threshG = ctx.createRadialGradient(cx, baseY - 6, 2, cx, baseY - 6, isOpen ? 38 : 26);
      threshG.addColorStop(0, isOpen ? 'rgba(255, 240, 165, 0.85)' : 'rgba(255, 198, 96, 0.55)');
      threshG.addColorStop(0.55, isOpen ? 'rgba(255, 92, 68, 0.42)' : 'rgba(220, 48, 86, 0.24)');
      threshG.addColorStop(1, 'rgba(220, 48, 86, 0)');
      ctx.fillStyle = threshG;
      ctx.fillRect(cx - 40, baseY - 11, 80, 11);
    }

    ctx.restore();
  }

  return canvas;
}

function generatePropsAndPickups(scene: Phaser.Scene): void {
  // Chest (2 frames: 32x32 virtual @ 2x)
  const chest = new PixelCanvas(64, 32, 2);
  // Frame 0: closed gothic ironbound chest
  chest.outlinedRect(5, 11, 22, 16, '#5c341d', '#140a08');
  chest.rect(5, 11, 22, 5, '#7a4728');
  chest.rect(5, 15, 22, 2, '#2a222b');
  chest.rect(8, 11, 3, 16, '#878b99');
  chest.rect(21, 11, 3, 16, '#878b99');
  chest.outlinedRect(14, 15, 4, 5, '#f2c14e', '#1a0e08');
  // Frame 1: smashed planks
  chest.rect(36, 22, 10, 4, '#5c341d');
  chest.rect(47, 20, 11, 4, '#7a4728');
  chest.rect(40, 24, 14, 3, '#3b2012');
  chest.rect(43, 21, 3, 3, '#f2c14e');
  registerCanvasSpriteSheet(scene, 'prop_chest', chest.canvas, 64, 64);

  // Urn (2 frames: 28x32 virtual @ 2x)
  const urn = new PixelCanvas(56, 32, 2);
  // Frame 0: gothic cathedral urn
  const pot = urn.ctx;
  const jade = pot.createLinearGradient(10, 0, 46, 0);
  jade.addColorStop(0, '#23202e');
  jade.addColorStop(0.28, '#9bb6c7');
  jade.addColorStop(0.56, '#4a586f');
  jade.addColorStop(0.85, '#222639');
  jade.addColorStop(1, '#646373');
  pot.strokeStyle = '#100b16';
  pot.lineWidth = 2;
  pot.fillStyle = jade;
  const profile = new Path2D('M18 13H38L35 23C55 35 39 49 37 54H19C17 49 1 35 21 23Z');
  pot.fill(profile);
  pot.stroke(profile);
  for (const [y, w] of [[13,23],[21,17],[33,33],[39,31],[53,22]]) {
    pot.fillStyle = '#80512e';
    pot.fillRect(28-w/2,y,w,3);
    pot.fillStyle = '#e1b673';
    pot.fillRect(28-w/2,y,w,1);
  }
  pot.fillStyle = '#ad213d';
  pot.fill(new Path2D('M28 29L34 36L28 44L22 36Z'));
  pot.fillStyle = '#ffd487';
  pot.fill(new Path2D('M28 32L31 36L28 40L25 36Z'));
  // Frame 1: broken pottery shards
  urn.rect(34, 23, 6, 3, '#6e6575');
  urn.rect(42, 24, 7, 3, '#857b8f');
  urn.rect(38, 21, 5, 3, '#b3344b');
  registerCanvasSpriteSheet(scene, 'prop_urn', urn.canvas, 56, 64);

  // Pickups (20x20 virtual @ 2x = 40x40)
  // Gold
  const gold = new PixelCanvas(20, 20, 2);
  gold.circle(10, 11, 6, '#1c0f08');
  gold.circle(10, 11, 5, '#d49a2a');
  gold.circle(9, 10, 4, '#ffe169');
  gold.rect(9, 8, 2, 5, '#b87616');
  registerCanvasTexture(scene, 'pickup_gold', gold.canvas);

  // Roast Meat (classic arcade heal!)
  const meat = new PixelCanvas(22, 20, 2);
  meat.outlinedRect(3, 9, 5, 3, '#f5ecd8', '#1a0c0a');
  meat.circle(12, 10, 6, '#1a0c0a');
  meat.circle(12, 10, 5, '#a83c28');
  meat.circle(13, 9, 3, '#db6a3b');
  meat.rect(11, 8, 4, 2, '#f5b076');
  registerCanvasTexture(scene, 'pickup_meat', meat.canvas);

  // Magic Scroll
  const scroll = new PixelCanvas(20, 20, 2);
  scroll.outlinedRect(5, 4, 10, 12, '#edd9ad', '#180c14');
  scroll.outlinedRect(4, 3, 12, 2, '#c4903d', '#180c14');
  scroll.outlinedRect(4, 15, 12, 2, '#c4903d', '#180c14');
  scroll.rect(7, 8, 6, 4, '#a64dff');
  scroll.rect(9, 7, 2, 6, '#f2d9ff');
  registerCanvasTexture(scene, 'pickup_scroll', scroll.canvas);
  registerCanvasTexture(scene, 'icon_scroll', scroll.canvas);

  // Throwing Dagger icon & pack
  const dagger = new PixelCanvas(20, 20, 2);
  dagger.line(4, 15, 15, 4, '#140b10', 4);
  dagger.line(5, 14, 15, 4, '#dce6f2', 2);
  dagger.line(6, 11, 10, 15, '#c9933b', 2);
  registerCanvasTexture(scene, 'icon_dagger', dagger.canvas);
  registerCanvasTexture(scene, 'pickup_dagger_pack', dagger.canvas);

  // Holy Water Flask icon & pack
  const holy = new PixelCanvas(20, 20, 2);
  holy.outlinedRect(8, 3, 4, 4, '#b8d7f5', '#101420');
  holy.circle(10, 12, 6, '#101420');
  holy.circle(10, 12, 5, '#2b82d9');
  holy.circle(10, 13, 3, '#7ae7ff');
  holy.px(8, 10, '#ffffff');
  registerCanvasTexture(scene, 'icon_holy_water', holy.canvas);
  registerCanvasTexture(scene, 'pickup_holy_water_pack', holy.canvas);

  // Healing Potion icon
  const potion = new PixelCanvas(20, 20, 2);
  potion.outlinedRect(8, 3, 4, 4, '#d9b589', '#1c090e');
  potion.circle(10, 12, 6, '#1c090e');
  potion.circle(10, 12, 5, '#c41f3b');
  potion.circle(10, 13, 3, '#ff6b81');
  potion.px(8, 10, '#ffffff');
  registerCanvasTexture(scene, 'icon_potion', potion.canvas);

  // Weapon Icons (20x20 virtual @ 2x = 40x40)
  const makeWeaponIcon = (
    key: string,
    bladeOuter: string,
    bladeInner: string,
    guardColor: string,
    auraColor?: string
  ) => {
    const wc = new PixelCanvas(20, 20, 2);
    if (auraColor) {
      wc.circle(11, 9, 7, auraColor);
    }
    wc.line(4, 16, 16, 4, '#120810', 4);
    wc.line(5, 15, 16, 4, bladeOuter, 2);
    wc.line(7, 13, 15, 5, bladeInner, 1);
    wc.line(5, 10, 10, 15, '#120810', 3);
    wc.line(5, 10, 10, 15, guardColor, 2);
    wc.rect(3, 15, 3, 3, '#6e4526');
    registerCanvasTexture(scene, key, wc.canvas);
  };

  makeWeaponIcon('icon_weapon_iron', '#c8d4e3', '#ffffff', '#d4a44c');
  makeWeaponIcon('icon_weapon_flame', '#ff6e26', '#fff299', '#e6b03c', 'rgba(255, 96, 32, 0.35)');
  makeWeaponIcon('icon_weapon_storm', '#52e0ff', '#ffffff', '#8fa8ff', 'rgba(72, 224, 255, 0.35)');
  makeWeaponIcon('icon_weapon_eclipse', '#ff295e', '#f2b8ff', '#ffd066', 'rgba(196, 36, 104, 0.4)');

  // Skill Tome Icons (20x20 virtual @ 2x)
  const stunTome = new PixelCanvas(20, 20, 2);
  stunTome.outlinedRect(3, 3, 14, 14, '#5e2c18', '#140808');
  stunTome.rect(5, 5, 10, 10, '#8f461d');
  stunTome.rect(9, 5, 2, 10, '#ffe266');
  stunTome.rect(5, 9, 10, 2, '#ffe266');
  stunTome.circle(10, 10, 3, '#fff7b8');
  registerCanvasTexture(scene, 'icon_skill_stun', stunTome.canvas);

  const launchTome = new PixelCanvas(20, 20, 2);
  launchTome.outlinedRect(3, 3, 14, 14, '#1b3554', '#0b101c');
  launchTome.rect(5, 5, 10, 10, '#2a5682');
  launchTome.line(10, 14, 10, 5, '#8cf2ff', 2);
  launchTome.line(6, 9, 10, 5, '#ffffff', 2);
  launchTome.line(14, 9, 10, 5, '#ffffff', 2);
  registerCanvasTexture(scene, 'icon_skill_launcher', launchTome.canvas);

  // High-detail Dark-Fantasy Gothic Stone Arch Secret Door (3 frames: 140x146 each)
  // Frame 0: Active/Enterable (glowing gold/crimson runes + twin sconce glow + subtle seam portal light)
  // Frame 1: Sealed/Cleared (dim weathered stone + iron lockbar + extinguished sconces)
  // Frame 2: Open/Approached (parted doors + radiant golden-crimson portal light spill)
  const doorCanvas = createGothicSecretDoorSheet();
  registerCanvasSpriteSheet(scene, 'prop_secret_door', doorCanvas, 140, 146);
  if (scene.textures.exists('prop_secret_door')) {
    scene.textures.get('prop_secret_door').setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  // Smooth radial volumetric glow sprite for soft candle halos & portal floor light spill
  const glowC = document.createElement('canvas');
  glowC.width = 96;
  glowC.height = 96;
  const gctx = glowC.getContext('2d')!;
  const rg = gctx.createRadialGradient(48, 48, 2, 48, 48, 48);
  rg.addColorStop(0, 'rgba(255, 255, 255, 1)');
  rg.addColorStop(0.32, 'rgba(255, 255, 255, 0.55)');
  rg.addColorStop(0.68, 'rgba(255, 255, 255, 0.16)');
  rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
  gctx.fillStyle = rg;
  gctx.fillRect(0, 0, 96, 96);
  registerCanvasTexture(scene, 'fx_soft_glow', glowC);
  if (scene.textures.exists('fx_soft_glow')) {
    scene.textures.get('fx_soft_glow').setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  // Grand Treasure Chest for Secret Rooms (2 frames: 38x32 virtual @ 2x = 76x64)
  const gChest = new PixelCanvas(76, 32, 2);
  // Frame 0: closed gilded crimson-gem chest
  gChest.outlinedRect(4, 9, 30, 19, '#7a3c1c', '#180a08');
  gChest.rect(4, 9, 30, 6, '#a35224');
  gChest.rect(4, 14, 30, 2, '#f2c14e');
  gChest.rect(7, 9, 4, 19, '#f2c14e');
  gChest.rect(27, 9, 4, 19, '#f2c14e');
  gChest.outlinedRect(16, 13, 6, 7, '#ffe47a', '#241008');
  gChest.rect(18, 15, 2, 3, '#ff2e63');
  // Frame 1: opened chest overflowing with gold & light
  gChest.outlinedRect(42, 15, 30, 13, '#7a3c1c', '#180a08');
  gChest.outlinedRect(43, 5, 28, 8, '#a35224', '#180a08');
  gChest.rect(44, 12, 26, 5, '#ffe46b');
  gChest.rect(48, 10, 18, 4, '#fff8c4');
  gChest.rect(45, 15, 4, 13, '#f2c14e');
  gChest.rect(65, 15, 4, 13, '#f2c14e');
  gChest.rect(55, 17, 4, 4, '#ff2e63');
  registerCanvasSpriteSheet(scene, 'prop_grand_chest', gChest.canvas, 76, 64);

  // Secret Sanctuary Background (480x270 virtual @ 2x = 960x540)
  const sr = new PixelCanvas(480, 270, 2);
  // Vaulted stone chamber backdrop
  sr.rect(0, 0, 480, 165, '#12091c');
  sr.rect(0, 148, 480, 18, '#231630');
  // Gothic stone arches & recessed treasure alcoves
  for (let i = 0; i < 6; i++) {
    const ax = 12 + i * 78;
    sr.outlinedRect(ax, 26, 66, 126, '#1f132b', '#0c0612');
    sr.outlinedRect(ax + 8, 36, 50, 114, '#150c20', '#0a0410');
    // Stained crimson-gold lancet window slit
    sr.rect(ax + 29, 46, 8, 42, i % 2 === 0 ? '#5c1430' : '#20365c');
    sr.rect(ax + 31, 50, 4, 34, i % 2 === 0 ? '#a8264c' : '#3a6ea8');
    // Column
    sr.outlinedRect(ax - 6, 18, 10, 138, '#362945', '#100918');
    sr.rect(ax - 4, 20, 3, 134, '#4e3d61');
  }
  // Central ornate rune altar backdrop
  sr.outlinedRect(184, 30, 112, 124, '#291938', '#0e0716');
  sr.outlinedRect(198, 44, 84, 108, '#1a0e29', '#0b0512');
  sr.circle(240, 88, 26, '#381540');
  sr.circle(240, 88, 22, '#1d0d2c');
  sr.circle(240, 88, 12, '#7c2454');
  sr.circle(240, 88, 5, '#ffd466');
  // Checkered marble & obsidian sanctum floor (y=164..270 -> world y=328..540)
  sr.rect(0, 164, 480, 106, '#1b1326');
  for (let row = 0; row < 7; row++) {
    const y = 164 + row * 16;
    for (let col = 0; col < 16; col++) {
      const x = col * 32 - (row % 2) * 16;
      const tone = (row + col) % 2 === 0 ? '#261b33' : '#1b1326';
      sr.rect(x, y, 32, 16, tone);
      sr.rect(x, y, 32, 1, '#362747');
    }
  }
  // Golden inlaid rune border on floor
  sr.rect(24, 174, 432, 2, '#9c6e32');
  sr.rect(24, 246, 432, 2, '#9c6e32');
  sr.circle(240, 210, 34, 'rgba(212, 164, 84, 0.14)');
  sr.circle(240, 210, 24, 'rgba(130, 84, 220, 0.16)');
  registerCanvasTexture(scene, 'bg_secret_room', sr.canvas);
}

function generateProjectilesAndFX(scene: Phaser.Scene): void {
  // Throwing Dagger projectile (18x8 @ 2x)
  const pd = new PixelCanvas(18, 8, 2);
  pd.outlinedRect(1, 3, 4, 2, '#8c582b', '#120a0c');
  pd.rect(5, 1, 2, 6, '#d9a441');
  pd.outlinedRect(7, 2, 9, 4, '#dfe8f5', '#120a0c');
  pd.rect(8, 3, 7, 1, '#ffffff');
  registerCanvasTexture(scene, 'proj_dagger', pd.canvas);

  // Silver Bolt projectile (20x8 @ 2x)
  const sb = new PixelCanvas(20, 8, 2);
  sb.outlinedRect(2, 3, 15, 2, '#9ce8ff', '#0b1829');
  sb.rect(14, 2, 4, 4, '#ffffff');
  sb.rect(1, 2, 3, 4, '#549eff');
  registerCanvasTexture(scene, 'proj_silver_bolt', sb.canvas);

  // Cultist Crimson Orb (16x16 @ 2x)
  const co = new PixelCanvas(16, 16, 2);
  co.circle(8, 8, 6, '#700d29');
  co.circle(8, 8, 4, '#ff2e5e');
  co.circle(7, 7, 2, '#ffd6e2');
  registerCanvasTexture(scene, 'proj_cultist_orb', co.canvas);

  // Holy Water Flask projectile (12x12 @ 2x)
  const hf = new PixelCanvas(12, 12, 2);
  hf.circle(6, 7, 4, '#183866');
  hf.circle(6, 7, 3, '#52ccff');
  hf.rect(5, 1, 2, 3, '#dceeff');
  registerCanvasTexture(scene, 'proj_holy_flask', hf.canvas);

  // Shockwave projectile (28x18 @ 2x)
  const sw = new PixelCanvas(28, 18, 2);
  sw.slashArc(12, 15, 13, -155, -15, '#ffda7a', '#ff364a', 5);
  sw.rect(4, 14, 20, 3, '#ff6242');
  registerCanvasTexture(scene, 'proj_shockwave', sw.canvas);

  // Spectral Soul Orb projectile (18x18 @ 2x — Boss Ossian)
  const so = new PixelCanvas(18, 18, 2);
  so.circle(9, 9, 7, '#143b5c');
  so.circle(9, 9, 5, '#3be8ff');
  so.circle(8, 8, 3, '#e0ffff');
  so.px(7, 8, '#0b1824');
  so.px(10, 8, '#0b1824');
  registerCanvasTexture(scene, 'proj_soul_orb', so.canvas);

  // Crimson Blood Sword Wave projectile (28x20 @ 2x — Boss Carmilla)
  const bw = new PixelCanvas(28, 20, 2);
  bw.slashArc(10, 10, 14, -75, 75, '#ffe0eb', '#ff1f4f', 6);
  bw.slashArc(13, 10, 10, -60, 60, '#ffffff', '#ffd066', 2);
  registerCanvasTexture(scene, 'proj_blood_wave', bw.canvas);

  // Magma Web Glob projectile (18x18 @ 2x — Magma Spider)
  const mw = new PixelCanvas(18, 18, 2);
  mw.line(2, 9, 16, 9, '#ff8c24', 1);
  mw.line(9, 2, 9, 16, '#ff8c24', 1);
  mw.line(4, 4, 14, 14, '#ffb836', 1);
  mw.line(14, 4, 4, 14, '#ffb836', 1);
  mw.circle(9, 9, 5, '#8c1d0a');
  mw.circle(9, 9, 3, '#ff6a1a');
  mw.circle(8, 8, 2, '#fff0a0');
  registerCanvasTexture(scene, 'proj_magma_web', mw.canvas);

  // Rolling Molten Lava Wave projectile (30x20 @ 2x — Boss Ignis)
  const lw = new PixelCanvas(30, 20, 2);
  lw.slashArc(14, 17, 14, -160, -10, '#fff2a8', '#ff4814', 6);
  lw.rect(3, 15, 24, 4, '#ff741a');
  lw.rect(7, 14, 14, 2, '#ffe875');
  registerCanvasTexture(scene, 'proj_lava_wave', lw.canvas);

  // Furnace Magma Orb projectile (18x18 @ 2x — Boss Ignis)
  const mo = new PixelCanvas(18, 18, 2);
  mo.circle(9, 9, 7, '#7a1608');
  mo.circle(9, 9, 5, '#ff4d14');
  mo.circle(8, 8, 3, '#ffcf4d');
  mo.px(7, 7, '#ffffff');
  registerCanvasTexture(scene, 'proj_magma_orb', mo.canvas);

  // Cleric Reliquary Piercing Holy Orb projectile (20x20 @ 2x)
  const ho = new PixelCanvas(20, 20, 2);
  ho.circle(10, 10, 8, 'rgba(182, 108, 255, 0.5)');
  ho.circle(10, 10, 6, '#b86bff');
  ho.circle(10, 10, 4, '#ffe47a');
  ho.circle(10, 10, 2, '#ffffff');
  ho.rect(9, 2, 2, 16, 'rgba(255, 240, 170, 0.85)');
  ho.rect(2, 9, 16, 2, 'rgba(255, 240, 170, 0.85)');
  registerCanvasTexture(scene, 'proj_holy_orb', ho.canvas);

  // Ashvael Eclipse Crimson-Violet Sword Wave projectile (30x22 @ 2x)
  const es = new PixelCanvas(30, 22, 2);
  es.slashArc(11, 11, 15, -80, 80, '#ffd4e6', '#ff1f55', 7);
  es.slashArc(14, 11, 11, -65, 65, '#ffffff', '#b84dff', 3);
  registerCanvasTexture(scene, 'proj_eclipse_slash', es.canvas);

  // Stage 4 Boss Vesper Storm Lightning Orb/Bolt (24x18 @ 2x)
  const stormBolt = new PixelCanvas(24, 18, 2);
  stormBolt.circle(12, 9, 7, '#38b6ff');
  stormBolt.circle(13, 9, 5, '#9cf4ff');
  stormBolt.circle(14, 9, 3, '#ffffff');
  stormBolt.rect(2, 8, 9, 2, '#9cf4ff');
  registerCanvasTexture(scene, 'proj_storm_bolt', stormBolt.canvas);

  // Stage 4 Tempest Spire Lightning Brazier (4 frames, 24x38 @ 2x)
  const stb = new PixelCanvas(96, 38, 2);
  for (let f = 0; f < 4; f++) {
    const ox = f * 24;
    stb.outlinedRect(ox + 9, 22, 6, 13, '#2c3a4f', '#070a14');
    stb.outlinedRect(ox + 4, 15, 16, 8, '#4a6080', '#070a14');
    stb.rect(ox + 5, 16, 14, 2, '#9cf4ff');
    const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
    stb.circle(ox + 12 + sway, 12, 6, '#3898ff');
    stb.circle(ox + 12 + sway, 11, 4, '#7ef4ff');
    stb.circle(ox + 12, 12, 2, '#ffffff');
  }
  registerCanvasSpriteSheet(scene, 'fx_storm_brazier', stb.canvas, 48, 76);
  if (!scene.anims.exists('storm_brazier_burn')) {
    scene.anims.create({
      key: 'storm_brazier_burn',
      frames: scene.anims.generateFrameNumbers('fx_storm_brazier', { start: 0, end: 3 }),
      frameRate: 12,
      repeat: -1,
    });
  }

  // Stage 4 Obsidian-Gold Abyssal Eclipse Brazier (4 frames, 24x38 @ 2x)
  const eb = new PixelCanvas(96, 38, 2);
  for (let f = 0; f < 4; f++) {
    const ox = f * 24;
    eb.outlinedRect(ox + 9, 22, 6, 13, '#261836', '#0c0512');
    eb.outlinedRect(ox + 4, 15, 16, 8, '#3d2554', '#0c0512');
    eb.rect(ox + 5, 16, 14, 2, '#ffd466');
    const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
    const h = f % 2 === 0 ? 12 : 14;
    eb.circle(ox + 12 + sway, 12, 6, '#9e1948');
    eb.circle(ox + 12 + sway, 12 - Math.floor(h / 5), 4, '#ff2b68');
    eb.circle(ox + 12, 13, 2, '#e6b8ff');
  }
  registerCanvasSpriteSheet(scene, 'fx_eclipse_brazier', eb.canvas, 48, 76);
  if (!scene.anims.exists('eclipse_brazier_burn')) {
    scene.anims.create({
      key: 'eclipse_brazier_burn',
      frames: scene.anims.generateFrameNumbers('fx_eclipse_brazier', { start: 0, end: 3 }),
      frameRate: 11,
      repeat: -1,
    });
  }

  // Stage 3 Iron Forge Brazier (4 frames, 24x38 @ 2x)
  const brazier = new PixelCanvas(96, 38, 2);
  for (let f = 0; f < 4; f++) {
    const ox = f * 24;
    brazier.outlinedRect(ox + 9, 22, 6, 13, '#383036', '#10090c');
    brazier.outlinedRect(ox + 4, 15, 16, 8, '#4f434a', '#10090c');
    brazier.rect(ox + 6, 17, 12, 3, '#d94514');
    const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
    const h = f % 2 === 0 ? 12 : 14;
    brazier.circle(ox + 12 + sway, 12, 6, '#e63a14');
    brazier.circle(ox + 12 + sway, 12 - Math.floor(h / 5), 4, '#ff9a24');
    brazier.circle(ox + 12, 13, 2, '#fff4ad');
  }
  registerCanvasSpriteSheet(scene, 'fx_forge_brazier', brazier.canvas, 48, 76);
  if (!scene.anims.exists('forge_brazier_burn')) {
    scene.anims.create({
      key: 'forge_brazier_burn',
      frames: scene.anims.generateFrameNumbers('fx_forge_brazier', { start: 0, end: 3 }),
      frameRate: 11,
      repeat: -1,
    });
  }

  // Flickering Wall Torch (4 frames, 20x36 @ 2x)
  const torch = new PixelCanvas(80, 36, 2);
  for (let f = 0; f < 4; f++) {
    const ox = f * 20;
    // Iron bracket + torch handle
    torch.outlinedRect(ox + 8, 18, 4, 15, '#423d4a', '#120b12');
    torch.outlinedRect(ox + 6, 15, 8, 4, '#6b6575', '#120b12');
    // Flame
    const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
    const h = f % 2 === 0 ? 11 : 13;
    torch.circle(ox + 10 + sway, 12, 5, '#d94518');
    torch.circle(ox + 10 + sway, 13 - Math.floor(h / 4), 4, '#ff8c24');
    torch.circle(ox + 10, 13, 2, '#fff199');
  }
  registerCanvasSpriteSheet(scene, 'fx_torch', torch.canvas, 40, 72);
  if (!scene.anims.exists('torch_burn')) {
    scene.anims.create({
      key: 'torch_burn',
      frames: scene.anims.generateFrameNumbers('fx_torch', { start: 0, end: 3 }),
      frameRate: 10,
      repeat: -1,
    });
  }

  // Stage 2A Spectral Blue Will-o'-Wisp Brazier (4 frames, 20x36 @ 2x)
  const wisp = new PixelCanvas(80, 36, 2);
  for (let f = 0; f < 4; f++) {
    const ox = f * 20;
    wisp.outlinedRect(ox + 8, 20, 4, 13, '#2d3b4d', '#09101a');
    wisp.outlinedRect(ox + 5, 16, 10, 4, '#4c6882', '#09101a');
    const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
    const bob = f % 2 === 0 ? 0 : -2;
    wisp.circle(ox + 10 + sway, 12 + bob, 5, '#1978b5');
    wisp.circle(ox + 10 + sway, 11 + bob, 4, '#3be8ff');
    wisp.circle(ox + 10, 11 + bob, 2, '#e8ffff');
  }
  registerCanvasSpriteSheet(scene, 'fx_wisp_torch', wisp.canvas, 40, 72);
  if (!scene.anims.exists('wisp_burn')) {
    scene.anims.create({
      key: 'wisp_burn',
      frames: scene.anims.generateFrameNumbers('fx_wisp_torch', { start: 0, end: 3 }),
      frameRate: 9,
      repeat: -1,
    });
  }

  // Stage 2B Ornate Crimson-Gold Candelabra (4 frames, 26x38 @ 2x)
  const cand = new PixelCanvas(104, 38, 2);
  for (let f = 0; f < 4; f++) {
    const ox = f * 26;
    // Gilded stem & twin arms
    cand.outlinedRect(ox + 12, 16, 2, 18, '#c9933b', '#1a0b0e');
    cand.outlinedRect(ox + 8, 33, 10, 3, '#e6b85c', '#1a0b0e');
    cand.rect(ox + 5, 18, 16, 2, '#c9933b');
    // 3 wax candles
    cand.rect(ox + 5, 12, 3, 7, '#f2e0d4');
    cand.rect(ox + 11, 9, 4, 9, '#f2e0d4');
    cand.rect(ox + 18, 12, 3, 7, '#f2e0d4');
    const sway = f === 1 ? -1 : f === 3 ? 1 : 0;
    // Crimson-gold flames
    cand.circle(ox + 6 + sway, 10, 2, '#ff3652');
    cand.px(ox + 6, 10, '#ffe899');
    cand.circle(ox + 13 + sway, 6, 3, '#ff3652');
    cand.circle(ox + 13, 6, 1, '#fff2b3');
    cand.circle(ox + 19 - sway, 10, 2, '#ff3652');
    cand.px(ox + 19, 10, '#ffe899');
  }
  registerCanvasSpriteSheet(scene, 'fx_candelabra', cand.canvas, 52, 76);
  if (!scene.anims.exists('candelabra_burn')) {
    scene.anims.create({
      key: 'candelabra_burn',
      frames: scene.anims.generateFrameNumbers('fx_candelabra', { start: 0, end: 3 }),
      frameRate: 9,
      repeat: -1,
    });
  }

  // Grounded elliptical contact shadow (crisp dark core fading smoothly to edges)
  const shadow = document.createElement('canvas');
  shadow.width = 72;
  shadow.height = 24;
  const sctx = shadow.getContext('2d')!;
  sctx.save();
  sctx.translate(36, 12);
  sctx.scale(1, 0.34);
  const sgrad = sctx.createRadialGradient(0, 0, 3, 0, 0, 34);
  sgrad.addColorStop(0, 'rgba(4, 2, 8, 0.84)');
  sgrad.addColorStop(0.55, 'rgba(4, 2, 8, 0.56)');
  sgrad.addColorStop(0.85, 'rgba(4, 2, 8, 0.22)');
  sgrad.addColorStop(1, 'rgba(4, 2, 8, 0)');
  sctx.fillStyle = sgrad;
  sctx.beginPath();
  sctx.arc(0, 0, 34, 0, Math.PI * 2);
  sctx.fill();
  sctx.restore();
  registerCanvasTexture(scene, 'fx_shadow', shadow);

  // Ash / Rain / Spark / Soul Mote / Crimson Petal particle textures
  const ash = new PixelCanvas(4, 4, 1);
  ash.rect(1, 1, 2, 2, '#f2c7b8');
  registerCanvasTexture(scene, 'fx_ash', ash.canvas);

  const soulMote = new PixelCanvas(6, 6, 1);
  soulMote.circle(3, 3, 2, '#5ceeff');
  soulMote.px(3, 3, '#ffffff');
  registerCanvasTexture(scene, 'fx_soul_mote', soulMote.canvas);

  const petal = new PixelCanvas(6, 4, 1);
  petal.rect(1, 1, 4, 2, '#e82e54');
  petal.px(2, 1, '#ff94aa');
  registerCanvasTexture(scene, 'fx_petal', petal.canvas);

  const rain = new PixelCanvas(2, 14, 1);
  rain.rect(0, 0, 1, 14, 'rgba(210,130,150,0.45)');
  registerCanvasTexture(scene, 'fx_rain', rain.canvas);

  const spark = new PixelCanvas(6, 6, 1);
  spark.rect(2, 0, 2, 6, '#fff5cc');
  spark.rect(0, 2, 6, 2, '#ffae42');
  registerCanvasTexture(scene, 'fx_spark', spark.canvas);

  const ember = new PixelCanvas(5, 5, 1);
  ember.rect(1, 1, 3, 3, '#ff6e1a');
  ember.px(2, 2, '#fff4b0');
  registerCanvasTexture(scene, 'fx_ember', ember.canvas);
}

function generateMerchantSprite(scene: Phaser.Scene): void {
  // Wandering Hooded Merchant NPC (48x52 @ 2x)
  const pc = new PixelCanvas(48, 52, 2);
  // Heavy backpack with rolled scroll & potions
  pc.outlinedRect(8, 16, 12, 20, '#5c3820', '#140a08');
  pc.rect(10, 14, 8, 4, '#d9a441');
  pc.circle(10, 22, 2, '#4cc4ff');
  pc.circle(10, 27, 2, '#ff4d6d');
  // Cloak body
  pc.outlinedRect(16, 18, 16, 26, '#2d2336', '#100814');
  pc.rect(18, 20, 6, 22, '#433452');
  pc.rect(17, 30, 14, 3, '#c9933b');
  // Hood & glowing merchant eyes
  pc.outlinedRect(17, 7, 14, 12, '#3a2c47', '#100814');
  pc.rect(19, 10, 10, 7, '#120814');
  pc.px(22, 13, '#ffe066');
  pc.px(26, 13, '#ffe066');
  // Warm lantern held in outstretched hand
  pc.line(31, 24, 37, 22, '#7a5230', 2);
  pc.outlinedRect(35, 23, 6, 8, '#ffbf47', '#1a0e08');
  pc.rect(37, 25, 2, 4, '#fff7cc');
  registerCanvasTexture(scene, 'npc_merchant', pc.canvas);
}

function generateCathedralBackgrounds(scene: Phaser.Scene): void {
  // 1. Blood Eclipse Night Sky (960 x 340)
  const sky = document.createElement('canvas');
  sky.width = 960;
  sky.height = 340;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 340);
  grad.addColorStop(0, '#09040d');
  grad.addColorStop(0.45, '#240919');
  grad.addColorStop(0.82, '#4a1122');
  grad.addColorStop(1, '#1d0914');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 960, 340);

  // Stars
  for (let i = 0; i < 95; i++) {
    const sx = (i * 197 + 43) % 960;
    const sy = (i * 89 + 17) % 190;
    sctx.fillStyle = i % 5 === 0 ? 'rgba(255,190,200,0.8)' : 'rgba(240,220,245,0.45)';
    sctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
  }

  // Giant Blood Eclipse (center-right)
  const ex = 640;
  const ey = 112;
  const corona = sctx.createRadialGradient(ex, ey, 34, ex, ey, 165);
  corona.addColorStop(0, 'rgba(255, 64, 80, 0.95)');
  corona.addColorStop(0.24, 'rgba(210, 28, 52, 0.65)');
  corona.addColorStop(0.55, 'rgba(120, 12, 34, 0.25)');
  corona.addColorStop(1, 'rgba(40, 4, 16, 0)');
  sctx.fillStyle = corona;
  sctx.beginPath();
  sctx.arc(ex, ey, 165, 0, Math.PI * 2);
  sctx.fill();

  // Bright crimson-gold corona rim
  sctx.strokeStyle = '#ff6b52';
  sctx.lineWidth = 4;
  sctx.beginPath();
  sctx.arc(ex, ey, 46, 0, Math.PI * 2);
  sctx.stroke();

  // Pitch-black eclipsed moon core
  sctx.fillStyle = '#070308';
  sctx.beginPath();
  sctx.arc(ex, ey, 44, 0, Math.PI * 2);
  sctx.fill();

  // Drifting blood clouds
  sctx.fillStyle = 'rgba(42, 10, 24, 0.55)';
  for (let i = 0; i < 10; i++) {
    const cx = (i * 130 + 30) % 960;
    const cy = 150 + (i % 3) * 35;
    sctx.fillRect(cx, cy, 180, 14);
    sctx.fillRect(cx + 25, cy - 8, 120, 10);
  }
  registerCanvasTexture(scene, 'bg_sky', sky);

  // 2. Far Gothic Spires & Broken Roof Silhouette (960 x 340, tileable)
  const far = document.createElement('canvas');
  far.width = 960;
  far.height = 340;
  const fctx = far.getContext('2d')!;
  fctx.fillStyle = '#150a16';
  for (let x = 0; x < 960; x += 160) {
    // Broken spire tower
    fctx.fillRect(x + 20, 120, 44, 220);
    fctx.beginPath();
    fctx.moveTo(x + 16, 120);
    fctx.lineTo(x + 42, 48 + ((x / 160) % 2) * 28);
    fctx.lineTo(x + 68, 120);
    fctx.fill();
    // Ruined flying buttress arch
    fctx.fillRect(x + 64, 175, 96, 165);
    fctx.clearRect(x + 82, 200, 60, 140);
    fctx.beginPath();
    fctx.arc(x + 112, 200, 30, Math.PI, 0);
    fctx.globalCompositeOperation = 'destination-out';
    fctx.fill();
    fctx.globalCompositeOperation = 'source-over';
  }
  registerCanvasTexture(scene, 'bg_far_arches', far);

  // 3. Midground Ruined Cathedral Wall with Stained Glass (800 x 340, tileable)
  const mid = document.createElement('canvas');
  mid.width = 800;
  mid.height = 340;
  const mctx = mid.getContext('2d')!;

  // Back cathedral wall base
  mctx.fillStyle = '#1d1421';
  mctx.fillRect(0, 72, 800, 268);

  // Stone brick masonry lines
  mctx.fillStyle = '#130c17';
  for (let y = 80; y < 340; y += 22) {
    mctx.fillRect(0, y, 800, 2);
    const offset = (y / 22) % 2 === 0 ? 0 : 28;
    for (let x = offset; x < 800; x += 56) {
      mctx.fillRect(x, y, 2, 22);
    }
  }

  // Ruined jagged upper roofline
  mctx.fillStyle = '#291d2e';
  for (let x = 0; x < 800; x += 40) {
    const h = 16 + ((x * 7) % 36);
    mctx.fillRect(x, 72 - h, 34, h + 6);
  }

  // Two large gothic stained glass windows per 800px tile
  [180, 580].forEach((wx) => {
    // Window alcove shadow
    mctx.fillStyle = '#0d0710';
    mctx.fillRect(wx - 58, 128, 116, 174);
    mctx.beginPath();
    mctx.arc(wx, 128, 58, Math.PI, 0);
    mctx.fill();

    // Glowing shattered crimson/amber/violet stained glass
    const wg = mctx.createLinearGradient(wx, 75, wx, 295);
    wg.addColorStop(0, '#9e1938');
    wg.addColorStop(0.45, '#591a4a');
    wg.addColorStop(0.8, '#2b143b');
    wg.addColorStop(1, '#180c24');
    mctx.fillStyle = wg;
    mctx.fillRect(wx - 48, 132, 96, 162);
    mctx.beginPath();
    mctx.arc(wx, 132, 48, Math.PI, 0);
    mctx.fill();

    // Rose medallion glow
    mctx.fillStyle = 'rgba(240, 120, 90, 0.45)';
    mctx.beginPath();
    mctx.arc(wx, 138, 22, 0, Math.PI * 2);
    mctx.fill();
    mctx.fillStyle = 'rgba(255, 200, 120, 0.5)';
    mctx.beginPath();
    mctx.arc(wx, 138, 9, 0, Math.PI * 2);
    mctx.fill();

    // Stone tracery bars
    mctx.fillStyle = '#18101c';
    mctx.fillRect(wx - 3, 84, 6, 212);
    mctx.fillRect(wx - 24, 132, 4, 164);
    mctx.fillRect(wx + 20, 132, 4, 164);
    mctx.fillRect(wx - 48, 180, 96, 5);
    mctx.fillRect(wx - 48, 234, 96, 5);

    // Cracked/broken glass hole revealing red eclipse sky
    mctx.fillStyle = '#330d1d';
    mctx.beginPath();
    mctx.moveTo(wx + 4, 190);
    mctx.lineTo(wx + 32, 186);
    mctx.lineTo(wx + 24, 226);
    mctx.lineTo(wx + 8, 218);
    mctx.closePath();
    mctx.fill();
  });

  // Heavy gothic stone pillars separating arches (every 400px)
  [0, 368, 768].forEach((px) => {
    mctx.fillStyle = '#2d2233';
    mctx.fillRect(px, 50, 64, 290);
    mctx.fillStyle = '#40324a';
    mctx.fillRect(px + 6, 50, 12, 290);
    mctx.fillStyle = '#140e19';
    mctx.fillRect(px + 52, 50, 12, 290);
    // Pillar base plinth
    mctx.fillStyle = '#3b2d42';
    mctx.fillRect(px - 6, 304, 76, 36);
  });

  registerCanvasTexture(scene, 'bg_mid_cathedral', mid);

  // 4. Playable 2.5D Ruined Cathedral Flagstone Floor (640 x 224, seamlessly tileable)
  const floor = createPerspectiveStageFloor({
    topColor: '#3b3430',
    midColor: '#2d2724',
    botColor: '#1b1615',
    tileTones: ['#3f3834', '#36302d', '#2e2826', '#463e38', '#2a2422'],
    mortarColor: '#120e0e',
    bevelLight: 'rgba(220, 200, 178, 0.14)',
    bevelDark: 'rgba(6, 4, 6, 0.45)',
    curbTop: '#5b524b',
    curbMid: '#3a332f',
    curbTrim: '#141010',
    ledgeTop: '#4c433d',
    ledgeBody: '#1e1817',
    mossColor: 'rgba(72, 92, 54, 0.34)',
    seed: 101,
    decorate: (fl) => {
      // Weathered royal crimson cathedral runner with worn golden trim
      const velvet = fl.createLinearGradient(0, 65, 0, 126);
      velvet.addColorStop(0, '#290d19');
      velvet.addColorStop(0.14, '#521126');
      velvet.addColorStop(0.5, '#771b30');
      velvet.addColorStop(0.88, '#4e0f21');
      velvet.addColorStop(1, '#260812');
      fl.fillStyle = velvet;
      fl.fillRect(0, 65, 640, 61);
      fl.strokeStyle = '#b17a46';
      fl.lineWidth = 1;
      for (const edge of [69, 116]) {
        fl.fillStyle = '#b78952';
        fl.fillRect(0, edge, 640, 1);
        fl.fillRect(0, edge+6, 640, 1);
        fl.beginPath();
        for (let x=0; x<640; x+=10) {
          fl.moveTo(x,edge+3);
          fl.lineTo(x+5,edge+1);
          fl.lineTo(x+10,edge+3);
          fl.lineTo(x+5,edge+6);
          fl.closePath();
        }
        fl.stroke();
      }
      // Woven solar rosettes and linked lozenges.
      for (let x=40; x<640; x+=80) {
        fl.save();
        fl.translate(x,96);
        fl.scale(1,0.69);
        fl.strokeStyle = '#a95039';
        fl.beginPath();
        fl.moveTo(-40,0);
        fl.lineTo(0,-25);
        fl.lineTo(40,0);
        fl.lineTo(0,25);
        fl.closePath();
        fl.stroke();
        fl.strokeStyle = '#c2864d';
        for (let i=0; i<8; i++) {
          fl.rotate(Math.PI/4);
          fl.beginPath();
          fl.moveTo(0,4);
          fl.lineTo(-4,10);
          fl.lineTo(0,17);
          fl.lineTo(4,10);
          fl.closePath();
          fl.stroke();
        }
        fl.restore();
      }
      // Subtle torch-warmth sheen pools along upper flagstones
      for (let x = 80; x < 640; x += 160) {
        const tg = fl.createRadialGradient(x, 38, 4, x, 38, 68);
        tg.addColorStop(0, 'rgba(255, 168, 86, 0.11)');
        tg.addColorStop(1, 'rgba(255, 168, 86, 0)');
        fl.fillStyle = tg;
        fl.fillRect(x - 70, 12, 140, 68);
      }
    },
  });

  registerCanvasTexture(scene, 'bg_floor', floor);
}

interface PerspectiveFloorSpec {
  topColor: string;
  midColor: string;
  botColor: string;
  tileTones: string[];
  mortarColor: string;
  bevelLight: string;
  bevelDark: string;
  curbTop: string;
  curbMid: string;
  curbTrim: string;
  ledgeTop: string;
  ledgeBody: string;
  mossColor?: string;
  rivets?: boolean;
  seed: number;
  decorate?: (fl: CanvasRenderingContext2D) => void;
}

/**
 * Generates a high-detail, seamlessly tileable (640x224) 2.5D perspective stone/iron floor
 * designed to lock cleanly onto walkMinY (y=318) through screen bottom (y=540) with a
 * sculpted wall baseboard curb at top and a foreground border ledge below walkMaxY (y=488).
 */
function createPerspectiveStageFloor(spec: PerspectiveFloorSpec): HTMLCanvasElement {
  const W = 640;
  const H = 224;
  const floor = document.createElement('canvas');
  floor.width = W;
  floor.height = H;
  const fl = floor.getContext('2d')!;

  const hash = (n: number): number => {
    const x = Math.sin(n * 127.1 + spec.seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // Base vertical depth gradient
  const fg = fl.createLinearGradient(0, 0, 0, H);
  fg.addColorStop(0, spec.topColor);
  fg.addColorStop(0.55, spec.midColor);
  fg.addColorStop(1, spec.botColor);
  fl.fillStyle = fg;
  fl.fillRect(0, 0, W, H);

  // Perspective rows: steps all divide 640 cleanly so TileSprite wraps seamlessly!
  const rows = [14, 34, 58, 88, 124, 168, 184];
  const steps = [40, 64, 80, 80, 128, 160];

  for (let r = 0; r < rows.length - 1; r++) {
    const y0 = rows[r];
    const y1 = rows[r + 1];
    const rowH = y1 - y0;
    const step = steps[r];
    const cols = W / step;
    const shift = (r % 2) * (step / 2);

    for (let c = -1; c <= cols; c++) {
      const tx = c * step + shift;
      const wrapCol = ((c % cols) + cols) % cols;
      const toneIdx = Math.floor(hash(r * 97 + wrapCol * 31) * spec.tileTones.length);
      const tone = spec.tileTones[toneIdx];

      // Individual slab fill
      fl.fillStyle = tone;
      fl.fillRect(tx + 1, y0 + 1, step - 2, rowH - 2);

      // Subtle beveled top & left highlight
      fl.fillStyle = spec.bevelLight;
      fl.fillRect(tx + 2, y0 + 2, step - 4, 2);
      fl.fillRect(tx + 2, y0 + 2, 2, rowH - 4);

      // Recessed bottom & right shadow bevel
      fl.fillStyle = spec.bevelDark;
      fl.fillRect(tx + 2, y1 - 3, step - 4, 2);
      fl.fillRect(tx + step - 3, y0 + 2, 2, rowH - 4);

      // Subtle weathered cracks & stone grit speckles (deterministic per tile)
      const hVal = hash(r * 193 + wrapCol * 53);
      if (hVal > 0.56) {
        fl.strokeStyle = 'rgba(8, 5, 10, 0.42)';
        fl.lineWidth = 1;
        const cx = tx + 10 + Math.floor(hVal * (step - 22));
        const cy = y0 + 4 + Math.floor(hash(r * 41 + wrapCol * 79) * Math.max(4, rowH - 10));
        fl.beginPath();
        fl.moveTo(cx, cy);
        fl.lineTo(cx + 8, cy + 4);
        fl.lineTo(cx + 13, cy + 2);
        fl.stroke();
      }
      if (spec.mossColor && r <= 2 && hash(r * 67 + wrapCol * 19) > 0.58) {
        fl.fillStyle = spec.mossColor;
        fl.fillRect(tx + 3, y0 + 1, Math.min(18, step * 0.35), 3);
      }
      if (spec.rivets) {
        fl.fillStyle = 'rgba(210, 190, 180, 0.28)';
        fl.fillRect(tx + 5, y0 + 5, 3, 3);
        fl.fillRect(tx + step - 8, y0 + 5, 3, 3);
        fl.fillRect(tx + 5, y1 - 7, 3, 3);
        fl.fillRect(tx + step - 8, y1 - 7, 3, 3);
      }

      // Deep vertical mortar seam
      fl.fillStyle = spec.mortarColor;
      fl.fillRect(tx, y0, 2, rowH);
    }

    // Horizontal mortar seam
    fl.fillStyle = spec.mortarColor;
    fl.fillRect(0, y0, W, 2);
  }

  // Stage-specific central walkway detail (carpet, runes, lava grates, wet cobble sheen)
  spec.decorate?.(fl);

  // Bake streaks and pits into the scrolling tile once. Wrapped coordinates
  // keep the mineral grain continuous on both sides of the repeat.
  for (let i = 0; i < 7000; i++) {
    const x = Math.floor(hash(i * 3) * W);
    const y = 15 + Math.floor(hash(i * 3 + 1) * 163);
    const k = hash(i * 3 + 2);
    const w = 1 + Math.floor(k ** 6 * 12);
    fl.fillStyle = i % 3 === 0 ? 'rgba(232,201,170,0.06)' : 'rgba(7,5,14,0.13)';
    fl.fillRect(x, y, w, 1);
    if (x + w > W) fl.fillRect(x-W, y, w, 1);
  }
  const sheen = fl.createLinearGradient(0, 0, W, 0);
  for (let n = 0; n <= 16; n++) {
    sheen.addColorStop(n / 16, n%4 === 1 ? 'rgba(160,193,241,0.12)' : 'rgba(14,10,24,0.24)');
  }
  fl.fillStyle = sheen;
  fl.fillRect(0, 14, W, 164);

  // Upper wall-floor baseboard molding (y = 0..15)
  fl.fillStyle = spec.curbTop;
  fl.fillRect(0, 0, W, 5);
  fl.fillStyle = spec.curbMid;
  fl.fillRect(0, 5, W, 7);
  // Baseboard stone block joints (every 64px, seamless)
  fl.fillStyle = spec.curbTrim;
  for (let x = 0; x < W; x += 64) {
    fl.fillRect(x, 0, 2, 12);
  }
  fl.fillStyle = spec.curbTrim;
  fl.fillRect(0, 12, W, 3);
  // Wall cast ambient occlusion shadow over the top 22px of the floor
  const wallAo = fl.createLinearGradient(0, 14, 0, 38);
  wallAo.addColorStop(0, 'rgba(6, 3, 10, 0.58)');
  wallAo.addColorStop(1, 'rgba(6, 3, 10, 0)');
  fl.fillStyle = wallAo;
  fl.fillRect(0, 14, W, 24);

  // Foreground border stone/iron coping ledge below walkMaxY (y = 180..224 -> screen y = 498..542)
  fl.fillStyle = spec.mortarColor;
  fl.fillRect(0, 178, W, 3);
  fl.fillStyle = spec.ledgeTop;
  fl.fillRect(0, 181, W, 6);
  fl.fillStyle = spec.bevelLight;
  fl.fillRect(0, 181, W, 2);
  fl.fillStyle = spec.ledgeBody;
  fl.fillRect(0, 187, W, H - 187);
  // Foreground masonry coping seams (every 80px, divides 640 cleanly)
  for (let x = 0; x < W; x += 80) {
    fl.fillStyle = spec.mortarColor;
    fl.fillRect(x, 181, 3, H - 181);
    fl.fillStyle = spec.bevelLight;
    fl.fillRect(x + 3, 182, 2, 10);
  }
  const botGrad = fl.createLinearGradient(0, 187, 0, H);
  botGrad.addColorStop(0, 'rgba(0, 0, 0, 0.15)');
  botGrad.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  fl.fillStyle = botGrad;
  fl.fillRect(0, 187, W, H - 187);

  return floor;
}

// ==================== STAGE 2A: 지하 납골당 (CATACOMBS) ====================
function generateCatacombsBackgrounds(scene: Phaser.Scene): void {
  // 1. Subterranean Cavern Backdrop (960 x 340)
  const sky = document.createElement('canvas');
  sky.width = 960;
  sky.height = 340;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 340);
  grad.addColorStop(0, '#040812');
  grad.addColorStop(0.45, '#0b1829');
  grad.addColorStop(0.85, '#13283d');
  grad.addColorStop(1, '#0a1220');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 960, 340);

  // Eerie subterranean mist bands & distant cyan bioluminescent glow
  const glow = sctx.createRadialGradient(480, 160, 20, 480, 160, 320);
  glow.addColorStop(0, 'rgba(60, 210, 240, 0.22)');
  glow.addColorStop(0.5, 'rgba(55, 70, 150, 0.14)');
  glow.addColorStop(1, 'rgba(6, 12, 24, 0)');
  sctx.fillStyle = glow;
  sctx.fillRect(0, 0, 960, 340);

  // Hanging cavern stalactites & chains
  sctx.fillStyle = '#070f1c';
  for (let x = 0; x < 960; x += 48) {
    const h = 24 + ((x * 13) % 52);
    sctx.beginPath();
    sctx.moveTo(x, 0);
    sctx.lineTo(x + 24, h);
    sctx.lineTo(x + 48, 0);
    sctx.fill();
  }
  registerCanvasTexture(scene, 'bg_2a_sky', sky);

  // 2. Far Crypt Vaults & Hanging Chains (960 x 340, tileable)
  const far = document.createElement('canvas');
  far.width = 960;
  far.height = 340;
  const fctx = far.getContext('2d')!;
  fctx.fillStyle = '#0c1626';
  for (let x = 0; x < 960; x += 192) {
    fctx.fillRect(x, 45, 36, 295);
    fctx.fillRect(x + 36, 45, 156, 45);
    // Arch cutout
    fctx.beginPath();
    fctx.arc(x + 114, 155, 62, Math.PI, 0);
    fctx.fillStyle = '#112238';
    fctx.fill();
    fctx.fillStyle = '#0c1626';
    // Hanging iron chains
    fctx.fillStyle = '#1e324a';
    for (let cy = 88; cy < 240; cy += 12) {
      fctx.fillRect(x + 86, cy, 4, 8);
      fctx.fillRect(x + 142, cy + 6, 4, 8);
    }
    fctx.fillStyle = '#0c1626';
  }
  registerCanvasTexture(scene, 'bg_2a_far', far);

  // 3. Midground Stone Ossuary Wall with Skull Niches (800 x 340, tileable)
  const mid = document.createElement('canvas');
  mid.width = 800;
  mid.height = 340;
  const mctx = mid.getContext('2d')!;

  mctx.fillStyle = '#152030';
  mctx.fillRect(0, 44, 800, 296);

  // Cold damp crypt masonry blocks
  mctx.fillStyle = '#0c1421';
  for (let y = 50; y < 340; y += 24) {
    mctx.fillRect(0, y, 800, 2);
    const off = (y / 24) % 2 === 0 ? 0 : 32;
    for (let x = off; x < 800; x += 64) {
      mctx.fillRect(x, y, 2, 24);
    }
  }

  // Vaulted stone cornice at top
  mctx.fillStyle = '#1f3045';
  mctx.fillRect(0, 38, 800, 14);
  mctx.fillStyle = '#0a111c';
  mctx.fillRect(0, 52, 800, 4);

  // Skull Niches (해골 벽감) & Iron Ossuary Grates
  [185, 585].forEach((nx) => {
    // Deep recessed crypt arch
    mctx.fillStyle = '#080e17';
    mctx.fillRect(nx - 72, 118, 144, 178);
    mctx.beginPath();
    mctx.arc(nx, 118, 72, Math.PI, 0);
    mctx.fill();

    // Spectral blue fog inside niche
    const ng = mctx.createLinearGradient(nx, 70, nx, 296);
    ng.addColorStop(0, 'rgba(35, 165, 200, 0.28)');
    ng.addColorStop(0.6, 'rgba(42, 34, 96, 0.25)');
    ng.addColorStop(1, 'rgba(8, 14, 23, 0.9)');
    mctx.fillStyle = ng;
    mctx.fillRect(nx - 62, 122, 124, 170);
    mctx.beginPath();
    mctx.arc(nx, 122, 62, Math.PI, 0);
    mctx.fill();

    // Shelves of stacked pale skulls inside the ossuary niche!
    for (let row = 0; row < 3; row++) {
      const sy = 152 + row * 48;
      mctx.fillStyle = '#24354a';
      mctx.fillRect(nx - 62, sy + 20, 124, 5);
      for (let col = -2; col <= 2; col++) {
        const sx = nx + col * 24;
        // Skull cranium
        mctx.fillStyle = '#c8cbbd';
        mctx.fillRect(sx - 7, sy + 4, 14, 12);
        mctx.fillStyle = '#9aa198';
        mctx.fillRect(sx - 5, sy + 15, 10, 5);
        // Eye sockets (some glow faint cyan!)
        mctx.fillStyle = '#080e17';
        mctx.fillRect(sx - 4, sy + 9, 3, 3);
        mctx.fillRect(sx + 1, sy + 9, 3, 3);
        if ((row + col + 4) % 4 === 0) {
          mctx.fillStyle = '#48f0ff';
          mctx.fillRect(sx - 3, sy + 10, 2, 2);
          mctx.fillRect(sx + 2, sy + 10, 2, 2);
        }
      }
    }

    // Rust iron vertical crypt bars
    mctx.fillStyle = 'rgba(20, 30, 44, 0.85)';
    for (let bx = nx - 50; bx <= nx + 50; bx += 25) {
      mctx.fillRect(bx, 74, 4, 222);
    }
  });

  // Crypt columns
  [0, 368, 768].forEach((px) => {
    mctx.fillStyle = '#1f2e42';
    mctx.fillRect(px, 38, 64, 302);
    mctx.fillStyle = '#2f4561';
    mctx.fillRect(px + 6, 38, 12, 302);
    mctx.fillStyle = '#0c1522';
    mctx.fillRect(px + 52, 38, 12, 302);
    mctx.fillStyle = '#293c54';
    mctx.fillRect(px - 6, 304, 76, 36);
  });

  registerCanvasTexture(scene, 'bg_2a_mid', mid);

  // 4. Catacombs Damp Blue-Slate Ossuary Floor (640 x 224, seamlessly tileable)
  const floor = createPerspectiveStageFloor({
    topColor: '#293842',
    midColor: '#1e2b34',
    botColor: '#10181f',
    tileTones: ['#2c3c47', '#23313b', '#1b2730', '#31434f', '#19232c'],
    mortarColor: '#091016',
    bevelLight: 'rgba(154, 212, 232, 0.15)',
    bevelDark: 'rgba(4, 9, 14, 0.5)',
    curbTop: '#415a69',
    curbMid: '#263642',
    curbTrim: '#091016',
    ledgeTop: '#354b59',
    ledgeBody: '#121b23',
    mossColor: 'rgba(54, 108, 118, 0.28)',
    seed: 202,
    decorate: (fl) => {
      // Recessed eerie necromantic rune drainage channel + damp cyan spirit reflections
      fl.fillStyle = 'rgba(18, 52, 70, 0.42)';
      fl.fillRect(0, 74, 640, 48);
      fl.fillStyle = 'rgba(84, 224, 255, 0.24)';
      fl.fillRect(0, 76, 640, 2);
      fl.fillRect(0, 119, 640, 2);
      for (let x = 32; x < 640; x += 80) {
        fl.strokeStyle = 'rgba(92, 228, 255, 0.26)';
        fl.lineWidth = 1.5;
        fl.strokeRect(x, 90, 18, 14);
        const pg = fl.createRadialGradient(x + 9, 97, 2, x + 9, 97, 46);
        pg.addColorStop(0, 'rgba(68, 216, 255, 0.12)');
        pg.addColorStop(1, 'rgba(68, 216, 255, 0)');
        fl.fillStyle = pg;
        fl.fillRect(x - 38, 56, 94, 80);
      }
    },
  });

  registerCanvasTexture(scene, 'bg_2a_floor', floor);
}

// ==================== STAGE 2B: 핏빛 수도원 (CRIMSON CLOISTER) ====================
function generateCloisterBackgrounds(scene: Phaser.Scene): void {
  // 1. Deep Blood-Moon Vault Sky (960 x 340)
  const sky = document.createElement('canvas');
  sky.width = 960;
  sky.height = 340;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 340);
  grad.addColorStop(0, '#120309');
  grad.addColorStop(0.5, '#330816');
  grad.addColorStop(0.85, '#590f24');
  grad.addColorStop(1, '#240710');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 960, 340);

  // Warm crimson-gold vault glow
  const glow = sctx.createRadialGradient(480, 140, 30, 480, 140, 360);
  glow.addColorStop(0, 'rgba(255, 86, 92, 0.32)');
  glow.addColorStop(0.55, 'rgba(180, 24, 58, 0.18)');
  glow.addColorStop(1, 'rgba(20, 4, 10, 0)');
  sctx.fillStyle = glow;
  sctx.fillRect(0, 0, 960, 340);
  registerCanvasTexture(scene, 'bg_2b_sky', sky);

  // 2. Far Gilded Gothic Cloister Arches & Hanging Banners (960 x 340, tileable)
  const far = document.createElement('canvas');
  far.width = 960;
  far.height = 340;
  const fctx = far.getContext('2d')!;
  fctx.fillStyle = '#210710';
  for (let x = 0; x < 960; x += 160) {
    fctx.fillRect(x, 30, 32, 310);
    fctx.fillRect(x + 32, 30, 128, 36);
    // Hanging Red Moon tapestries
    fctx.fillStyle = '#630c22';
    fctx.fillRect(x + 68, 66, 44, 130);
    fctx.fillStyle = '#d9a441';
    fctx.fillRect(x + 68, 66, 44, 4);
    fctx.beginPath();
    fctx.arc(x + 90, 118, 12, 0, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#630c22';
    fctx.beginPath();
    fctx.arc(x + 95, 115, 10, 0, Math.PI * 2);
    fctx.fill();
    fctx.fillStyle = '#210710';
  }
  registerCanvasTexture(scene, 'bg_2b_far', far);

  // 3. Midground Crimson Cloister Colonnade with Tall Scarlet Stained Glass (800 x 340, tileable)
  const mid = document.createElement('canvas');
  mid.width = 800;
  mid.height = 340;
  const mctx = mid.getContext('2d')!;

  mctx.fillStyle = '#26101a';
  mctx.fillRect(0, 46, 800, 294);

  // Polished gothic stone masonry with gold trim band
  mctx.fillStyle = '#180910';
  for (let y = 56; y < 340; y += 22) {
    mctx.fillRect(0, y, 800, 2);
    const off = (y / 22) % 2 === 0 ? 0 : 28;
    for (let x = off; x < 800; x += 56) {
      mctx.fillRect(x, y, 2, 22);
    }
  }
  mctx.fillStyle = '#b88635';
  mctx.fillRect(0, 44, 800, 6);
  mctx.fillRect(0, 298, 800, 4);

  // Tall glowing Crimson Stained Glass Rose Windows
  [185, 585].forEach((wx) => {
    mctx.fillStyle = '#14050b';
    mctx.fillRect(wx - 64, 112, 128, 186);
    mctx.beginPath();
    mctx.arc(wx, 112, 64, Math.PI, 0);
    mctx.fill();

    const wg = mctx.createLinearGradient(wx, 56, wx, 294);
    wg.addColorStop(0, '#ff4769');
    wg.addColorStop(0.35, '#c41236');
    wg.addColorStop(0.75, '#6e0a24');
    wg.addColorStop(1, '#2b0612');
    mctx.fillStyle = wg;
    mctx.fillRect(wx - 54, 116, 108, 178);
    mctx.beginPath();
    mctx.arc(wx, 116, 54, Math.PI, 0);
    mctx.fill();

    // Golden solar-eclipse rose medallion
    mctx.fillStyle = 'rgba(255, 208, 102, 0.72)';
    mctx.beginPath();
    mctx.arc(wx, 124, 24, 0, Math.PI * 2);
    mctx.fill();
    mctx.fillStyle = '#4a0717';
    mctx.beginPath();
    mctx.arc(wx, 124, 14, 0, Math.PI * 2);
    mctx.fill();

    // Ornate gold & obsidian tracery bars
    mctx.fillStyle = '#1e0810';
    mctx.fillRect(wx - 3, 62, 6, 234);
    mctx.fillRect(wx - 28, 116, 4, 178);
    mctx.fillRect(wx + 24, 116, 4, 178);
    mctx.fillRect(wx - 54, 174, 108, 5);
    mctx.fillRect(wx - 54, 232, 108, 5);
    mctx.fillStyle = 'rgba(240, 190, 88, 0.55)';
    mctx.fillRect(wx - 1, 62, 2, 234);
  });

  // Gilded gothic columns
  [0, 368, 768].forEach((px) => {
    mctx.fillStyle = '#3b1524';
    mctx.fillRect(px, 38, 64, 302);
    mctx.fillStyle = '#5c2138';
    mctx.fillRect(px + 6, 38, 12, 302);
    mctx.fillStyle = '#d49d42';
    mctx.fillRect(px + 18, 38, 4, 302);
    mctx.fillStyle = '#1a0810';
    mctx.fillRect(px + 52, 38, 12, 302);
    mctx.fillStyle = '#4f1b2e';
    mctx.fillRect(px - 6, 304, 76, 36);
    mctx.fillStyle = '#d49d42';
    mctx.fillRect(px - 6, 304, 76, 4);
  });

  registerCanvasTexture(scene, 'bg_2b_mid', mid);

  // 4. Fortress Battlement & Crimson Cloister Stone Walkway (640 x 224, seamlessly tileable)
  const floor = createPerspectiveStageFloor({
    topColor: '#3d3334',
    midColor: '#2e2528',
    botColor: '#1a1316',
    tileTones: ['#403537', '#352b2d', '#2b2225', '#473a3b', '#261e21'],
    mortarColor: '#110a0d',
    bevelLight: 'rgba(240, 196, 152, 0.15)',
    bevelDark: 'rgba(8, 3, 6, 0.5)',
    curbTop: '#635352',
    curbMid: '#3d3133',
    curbTrim: '#120a0d',
    ledgeTop: '#564748',
    ledgeBody: '#1e1518',
    seed: 212,
    decorate: (fl) => {
      // Torch-lit warm amber & crimson rain-slicked reflections across fortress cobblestones
      for (let x = 64; x < 640; x += 160) {
        const rg = fl.createRadialGradient(x, 78, 8, x, 78, 92);
        rg.addColorStop(0, 'rgba(255, 142, 62, 0.15)');
        rg.addColorStop(0.55, 'rgba(186, 36, 64, 0.08)');
        rg.addColorStop(1, 'rgba(186, 36, 64, 0)');
        fl.fillStyle = rg;
        fl.fillRect(x - 94, 14, 188, 140);
      }
      // Subtle crimson-gold fortress banner runner inlay
      fl.fillStyle = 'rgba(132, 20, 44, 0.36)';
      fl.fillRect(0, 74, 640, 52);
      fl.fillStyle = 'rgba(226, 168, 74, 0.42)';
      fl.fillRect(0, 76, 640, 2);
      fl.fillRect(0, 123, 640, 2);
    },
  });

  registerCanvasTexture(scene, 'bg_2b_floor', floor);
}

// ==================== STAGE 3: 피의 용광로 (BLOOD FOUNDRY) ====================
function generateFoundryBackgrounds(scene: Phaser.Scene): void {
  // 1. Subterranean Volcanic Forge Sky / Cavern Ceiling (960 x 340)
  const sky = document.createElement('canvas');
  sky.width = 960;
  sky.height = 340;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 340);
  grad.addColorStop(0, '#0f0405');
  grad.addColorStop(0.4, '#290908');
  grad.addColorStop(0.78, '#661a0c');
  grad.addColorStop(1, '#a83610');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 960, 340);

  // Blazing furnace updraft radial glows
  [220, 520, 810].forEach((gx) => {
    const glow = sctx.createRadialGradient(gx, 290, 20, gx, 260, 210);
    glow.addColorStop(0, 'rgba(255, 168, 56, 0.55)');
    glow.addColorStop(0.45, 'rgba(230, 62, 18, 0.28)');
    glow.addColorStop(1, 'rgba(30, 6, 4, 0)');
    sctx.fillStyle = glow;
    sctx.fillRect(0, 0, 960, 340);
  });

  // Distant foundry rafters & glowing smoke haze
  sctx.fillStyle = '#140808';
  for (let x = 0; x < 960; x += 120) {
    sctx.fillRect(x, 0, 16, 110);
    sctx.fillRect(x, 38, 120, 10);
  }
  registerCanvasTexture(scene, 'bg_3_sky', sky);

  // 2. Far Colossal Furnaces, Molten Metal Waterfalls & Giant Hanging Chains (960 x 340, tileable)
  const far = document.createElement('canvas');
  far.width = 960;
  far.height = 340;
  const fctx = far.getContext('2d')!;
  for (let x = 0; x < 960; x += 240) {
    // Huge dark-iron smelter chimney tower
    fctx.fillStyle = '#1c0e10';
    fctx.fillRect(x + 16, 20, 74, 320);
    fctx.fillStyle = '#2b1517';
    fctx.fillRect(x + 24, 20, 14, 320);

    // Molten steel waterfall pouring from overhead crucible spout!
    fctx.fillStyle = '#361b18';
    fctx.fillRect(x + 126, 46, 56, 28);
    const fallGrad = fctx.createLinearGradient(x + 154, 72, x + 154, 340);
    fallGrad.addColorStop(0, '#fff299');
    fallGrad.addColorStop(0.25, '#ff8c24');
    fallGrad.addColorStop(0.7, '#e63a14');
    fallGrad.addColorStop(1, '#ff621c');
    fctx.fillStyle = fallGrad;
    fctx.fillRect(x + 144, 72, 20, 268);
    fctx.fillStyle = 'rgba(255, 245, 180, 0.72)';
    fctx.fillRect(x + 151, 72, 6, 268);

    // Giant linked iron chains suspended from ceiling
    fctx.fillStyle = '#2a1e24';
    for (let cy = 0; cy < 260; cy += 16) {
      fctx.fillRect(x + 102, cy, 8, 11);
      fctx.fillRect(x + 104, cy + 3, 4, 5);
      fctx.fillRect(x + 206, cy + 8, 8, 11);
    }
  }
  registerCanvasTexture(scene, 'bg_3_far', far);

  // 3. Midground Heavy Iron Foundry Walls, Roaring Furnaces & Steel Pillars (800 x 340, tileable)
  const mid = document.createElement('canvas');
  mid.width = 800;
  mid.height = 340;
  const mctx = mid.getContext('2d')!;

  // Dark forged-iron wall panels
  mctx.fillStyle = '#22171b';
  mctx.fillRect(0, 44, 800, 296);

  // Riveted iron plate grid
  mctx.fillStyle = '#120b0e';
  for (let y = 48; y < 340; y += 36) {
    mctx.fillRect(0, y, 800, 3);
    for (let x = 0; x < 800; x += 64) {
      mctx.fillRect(x, y, 3, 36);
      // Rivets
      mctx.fillStyle = '#47363b';
      mctx.fillRect(x + 6, y + 6, 3, 3);
      mctx.fillRect(x + 54, y + 6, 3, 3);
      mctx.fillStyle = '#120b0e';
    }
  }

  // Heavy upper steel girder beam
  mctx.fillStyle = '#38292e';
  mctx.fillRect(0, 36, 800, 16);
  mctx.fillStyle = '#543e45';
  mctx.fillRect(0, 38, 800, 4);
  mctx.fillStyle = '#0d0709';
  mctx.fillRect(0, 52, 800, 4);

  // Two Roaring Archway Smelter Furnaces with molten metal cascades per 800px tile
  [190, 590].forEach((fx) => {
    // Furnace surround arch
    mctx.fillStyle = '#12090a';
    mctx.fillRect(fx - 76, 114, 152, 184);
    mctx.beginPath();
    mctx.arc(fx, 114, 76, Math.PI, 0);
    mctx.fill();

    // Roaring incandescent magma interior
    const fg = mctx.createLinearGradient(fx, 62, fx, 296);
    fg.addColorStop(0, '#5c1208');
    fg.addColorStop(0.35, '#d9380e');
    fg.addColorStop(0.75, '#ff8c24');
    fg.addColorStop(1, '#fff099');
    mctx.fillStyle = fg;
    mctx.fillRect(fx - 64, 120, 128, 174);
    mctx.beginPath();
    mctx.arc(fx, 120, 64, Math.PI, 0);
    mctx.fill();

    // Bright molten stream pouring into hearth
    mctx.fillStyle = '#fff4b8';
    mctx.fillRect(fx - 10, 108, 20, 184);
    mctx.fillStyle = '#ffaa33';
    mctx.fillRect(fx - 20, 126, 40, 166);

    // Heavy iron furnace grate bars
    mctx.fillStyle = '#1b1114';
    for (let bx = fx - 54; bx <= fx + 54; bx += 22) {
      mctx.fillRect(bx, 68, 6, 228);
    }
    mctx.fillRect(fx - 66, 176, 132, 6);
    mctx.fillRect(fx - 66, 238, 132, 6);
  });

  // Heavy riveted steel columns & hanging forge chains
  [0, 368, 768].forEach((px) => {
    mctx.fillStyle = '#33262b';
    mctx.fillRect(px, 34, 64, 306);
    mctx.fillStyle = '#523e46';
    mctx.fillRect(px + 6, 34, 12, 306);
    mctx.fillStyle = '#160e12';
    mctx.fillRect(px + 50, 34, 14, 306);
    // Orange molten rim reflection on pillar edges
    mctx.fillStyle = 'rgba(255, 112, 36, 0.45)';
    mctx.fillRect(px + 2, 90, 4, 210);
    mctx.fillRect(px + 60, 90, 4, 210);
    // Steel base plinth
    mctx.fillStyle = '#47363c';
    mctx.fillRect(px - 6, 304, 76, 36);
  });

  registerCanvasTexture(scene, 'bg_3_mid', mid);

  // 4. Riveted Dark-Steel Foundry Bridge with Glowing Iron Lava Grates (640 x 224, seamlessly tileable)
  const floor = createPerspectiveStageFloor({
    topColor: '#362c2b',
    midColor: '#292021',
    botColor: '#161113',
    tileTones: ['#3b302f', '#312727', '#292122', '#423532', '#261e1f'],
    mortarColor: '#110b0c',
    bevelLight: 'rgba(255, 186, 120, 0.16)',
    bevelDark: 'rgba(6, 3, 4, 0.56)',
    curbTop: '#665048',
    curbMid: '#3a2d2b',
    curbTrim: '#140b0b',
    ledgeTop: '#594642',
    ledgeBody: '#1c1517',
    rivets: true,
    seed: 303,
    decorate: (fl) => {
      // Warm orange lava-glow lip right along the back edge of the catwalk
      const topGlow = fl.createLinearGradient(0, 14, 0, 34);
      topGlow.addColorStop(0, 'rgba(255, 112, 24, 0.42)');
      topGlow.addColorStop(1, 'rgba(255, 112, 24, 0)');
      fl.fillStyle = topGlow;
      fl.fillRect(0, 14, 640, 20);

      // Recessed iron foundry grate bays revealing glowing molten lava beneath (every 160px, seamless!)
      for (let gx = 20; gx < 640; gx += 160) {
        const gw = 104;
        const gy = 78;
        const gh = 48;
        // Glowing molten pool under grate
        const lg = fl.createLinearGradient(gx, gy, gx, gy + gh);
        lg.addColorStop(0, '#9e2208');
        lg.addColorStop(0.5, '#ff6e1a');
        lg.addColorStop(1, '#c92e0a');
        fl.fillStyle = lg;
        fl.fillRect(gx, gy, gw, gh);
        // Bright molten veins
        fl.fillStyle = 'rgba(255, 232, 118, 0.72)';
        fl.fillRect(gx + 14, gy + 18, 34, 8);
        fl.fillRect(gx + 58, gy + 24, 28, 7);
        // Heavy dark-iron grate frame & vertical bars
        fl.strokeStyle = '#181214';
        fl.lineWidth = 4;
        fl.strokeRect(gx - 2, gy - 2, gw + 4, gh + 4);
        for (let sx = gx + 6; sx < gx + gw; sx += 14) {
          fl.fillStyle = '#241c1e';
          fl.fillRect(sx, gy, 7, gh);
          fl.fillStyle = '#47393b';
          fl.fillRect(sx + 1, gy, 2, gh);
        }
        // Horizontal cross-bar across grate
        fl.fillStyle = '#241c1e';
        fl.fillRect(gx, gy + gh / 2 - 2, gw, 5);
        // Subtle warm glow halo on adjacent iron plates
        const halo = fl.createRadialGradient(gx + gw / 2, gy + gh / 2, 18, gx + gw / 2, gy + gh / 2, 74);
        halo.addColorStop(0, 'rgba(255, 110, 28, 0.14)');
        halo.addColorStop(1, 'rgba(255, 110, 28, 0)');
        fl.fillStyle = halo;
        fl.fillRect(gx - 24, gy - 24, gw + 48, gh + 48);
      }
    },
  });

  registerCanvasTexture(scene, 'bg_3_floor', floor);
}

// ==================== STAGE 4: 심연의 알현실 (THRONE OF THE ECLIPSE) ====================
function generateEclipseThroneBackgrounds(scene: Phaser.Scene): void {
  // 1. Giant Blood Eclipse directly overhead in collapsed Throne sky (960 x 340)
  const sky = document.createElement('canvas');
  sky.width = 960;
  sky.height = 340;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 340);
  grad.addColorStop(0, '#07020c');
  grad.addColorStop(0.35, '#1d0622');
  grad.addColorStop(0.72, '#4a0b28');
  grad.addColorStop(1, '#220616');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 960, 340);

  // Violet-crimson abyssal stars & cosmic dust
  for (let i = 0; i < 120; i++) {
    const sx = (i * 173 + 29) % 960;
    const sy = (i * 97 + 13) % 210;
    sctx.fillStyle =
      i % 4 === 0 ? 'rgba(255, 110, 145, 0.85)' : i % 3 === 0 ? 'rgba(190, 120, 255, 0.7)' : 'rgba(255, 225, 235, 0.45)';
    sctx.fillRect(sx, sy, i % 6 === 0 ? 2 : 1, i % 6 === 0 ? 2 : 1);
  }

  // Colossal Red Blood Eclipse suspended directly at center-top!
  const ex = 480;
  const ey = 104;
  const outerGlow = sctx.createRadialGradient(ex, ey, 58, ex, ey, 255);
  outerGlow.addColorStop(0, 'rgba(255, 48, 86, 0.96)');
  outerGlow.addColorStop(0.26, 'rgba(210, 20, 74, 0.62)');
  outerGlow.addColorStop(0.58, 'rgba(116, 18, 96, 0.28)');
  outerGlow.addColorStop(1, 'rgba(20, 4, 24, 0)');
  sctx.fillStyle = outerGlow;
  sctx.beginPath();
  sctx.arc(ex, ey, 255, 0, Math.PI * 2);
  sctx.fill();

  // Tilted crimson-violet celestial eclipse ring
  sctx.save();
  sctx.translate(ex, ey);
  sctx.rotate(-0.18);
  sctx.strokeStyle = 'rgba(255, 120, 160, 0.42)';
  sctx.lineWidth = 3;
  sctx.beginPath();
  sctx.ellipse(0, 0, 150, 34, 0, 0, Math.PI * 2);
  sctx.stroke();
  sctx.restore();

  // Blazing crimson-gold corona edge
  sctx.strokeStyle = '#ff4f6e';
  sctx.lineWidth = 6;
  sctx.beginPath();
  sctx.arc(ex, ey, 72, 0, Math.PI * 2);
  sctx.stroke();
  sctx.strokeStyle = '#ffd98a';
  sctx.lineWidth = 2;
  sctx.beginPath();
  sctx.arc(ex, ey, 70, 0, Math.PI * 2);
  sctx.stroke();

  // Pitch-black eclipsed sun core
  sctx.fillStyle = '#06020a';
  sctx.beginPath();
  sctx.arc(ex, ey, 68, 0, Math.PI * 2);
  sctx.fill();

  // Swirling abyssal crimson-purple clouds
  sctx.fillStyle = 'rgba(54, 10, 40, 0.55)';
  for (let i = 0; i < 12; i++) {
    const cx = (i * 112 + 15) % 960;
    const cy = 172 + (i % 3) * 30;
    sctx.fillRect(cx, cy, 175, 14);
    sctx.fillRect(cx + 28, cy - 8, 118, 10);
  }
  registerCanvasTexture(scene, 'bg_4_sky', sky);

  // 2. Far Shattered Obsidian Spires & Floating Ruined Monoliths (960 x 340, tileable)
  const far = document.createElement('canvas');
  far.width = 960;
  far.height = 340;
  const fctx = far.getContext('2d')!;
  for (let x = 0; x < 960; x += 192) {
    // Collapsed gothic obsidian spire
    fctx.fillStyle = '#12081c';
    fctx.fillRect(x + 18, 118, 42, 222);
    fctx.beginPath();
    fctx.moveTo(x + 14, 118);
    fctx.lineTo(x + 39, 52 + ((x / 192) % 2) * 32);
    fctx.lineTo(x + 64, 118);
    fctx.fill();
    // Floating shattered obsidian shards pulled upward by the Eclipse!
    fctx.fillStyle = '#241033';
    fctx.fillRect(x + 94, 56 + ((x / 192) % 2) * 26, 22, 34);
    fctx.fillStyle = '#ff3662';
    fctx.fillRect(x + 102, 64 + ((x / 192) % 2) * 26, 5, 18);
    // Ruined flying arch
    fctx.fillStyle = '#160a22';
    fctx.fillRect(x + 132, 162, 60, 178);
    fctx.fillStyle = '#381540';
    fctx.fillRect(x + 138, 168, 6, 172);
  }
  registerCanvasTexture(scene, 'bg_4_far', far);

  // 3. Midground Collapsed Obsidian-Marble Throne Hall, Broken Pillars & Shattered Throne (800 x 340, tileable)
  const mid = document.createElement('canvas');
  mid.width = 800;
  mid.height = 340;
  const mctx = mid.getContext('2d')!;

  // Shattered upper wall — open center gap so the Blood Eclipse shines right into the Throne Hall!
  mctx.fillStyle = '#170d24';
  mctx.fillRect(0, 168, 800, 172);
  // Jagged broken marble battlements along upper ruined wall
  for (let x = 0; x < 800; x += 40) {
    const h = 18 + ((x * 11) % 44);
    mctx.fillStyle = '#241638';
    mctx.fillRect(x, 168 - h, 30, h + 10);
  }

  // Polished obsidian-marble brickwork lower wall
  mctx.fillStyle = '#0d0716';
  for (let y = 178; y < 340; y += 22) {
    mctx.fillRect(0, y, 800, 2);
    const off = (y / 22) % 2 === 0 ? 0 : 30;
    for (let x = off; x < 800; x += 60) {
      mctx.fillRect(x, y, 2, 22);
    }
  }
  // Crimson-gold imperial dado rail
  mctx.fillStyle = '#b88635';
  mctx.fillRect(0, 174, 800, 3);
  mctx.fillRect(0, 298, 800, 4);

  // Grand Broken Obsidian Throne Alcove centerpiece (at x=400 in tile)
  const tx = 400;
  mctx.fillStyle = '#12071c';
  mctx.fillRect(tx - 88, 118, 176, 194);
  // Crimson-violet eclipse portal light behind the shattered throne
  const tg = mctx.createRadialGradient(tx, 198, 16, tx, 206, 98);
  tg.addColorStop(0, 'rgba(255, 52, 98, 0.72)');
  tg.addColorStop(0.5, 'rgba(130, 32, 168, 0.36)');
  tg.addColorStop(1, 'rgba(16, 6, 28, 0)');
  mctx.fillStyle = tg;
  mctx.fillRect(tx - 88, 118, 176, 194);

  // Broken Throne Dais & Jagged Obsidian Crown-Back Chair
  mctx.fillStyle = '#2d1c42';
  mctx.fillRect(tx - 64, 288, 128, 22);
  mctx.fillStyle = '#3f285c';
  mctx.fillRect(tx - 44, 272, 88, 18);
  // Shattered jagged throne backrest
  mctx.fillStyle = '#1f122e';
  mctx.fillRect(tx - 32, 178, 64, 96);
  mctx.fillStyle = '#36214f';
  mctx.fillRect(tx - 28, 184, 56, 86);
  // Cracked golden eclipse crest on throne back
  mctx.strokeStyle = '#ffd466';
  mctx.lineWidth = 3;
  mctx.beginPath();
  mctx.arc(tx, 218, 16, 0, Math.PI * 2);
  mctx.stroke();
  mctx.fillStyle = '#ff2454';
  mctx.beginPath();
  mctx.arc(tx, 218, 8, 0, Math.PI * 2);
  mctx.fill();
  // Cracked diagonal fissure across throne
  mctx.strokeStyle = '#09030f';
  mctx.lineWidth = 3;
  mctx.beginPath();
  mctx.moveTo(tx - 24, 182);
  mctx.lineTo(tx + 4, 224);
  mctx.lineTo(tx + 22, 260);
  mctx.stroke();

  // Giant Cracked Obsidian-Marble Columns (some snapped halfway showing sky!)
  [0, 170, 566, 736].forEach((px, idx) => {
    const colTop = idx % 2 === 0 ? 22 : 84;
    mctx.fillStyle = '#261938';
    mctx.fillRect(px, colTop, 64, 340 - colTop);
    mctx.fillStyle = '#3e2959';
    mctx.fillRect(px + 6, colTop, 14, 340 - colTop);
    mctx.fillStyle = '#ffd466';
    mctx.fillRect(px + 20, colTop, 3, 340 - colTop);
    mctx.fillStyle = '#11091c';
    mctx.fillRect(px + 50, colTop, 14, 340 - colTop);
    // Glowing crimson-violet rim reflection
    mctx.fillStyle = 'rgba(255, 58, 108, 0.38)';
    mctx.fillRect(px + 2, colTop + 20, 4, 240);
    // Base plinth
    mctx.fillStyle = '#382552';
    mctx.fillRect(px - 6, 304, 76, 36);
    mctx.fillStyle = '#c9933b';
    mctx.fillRect(px - 6, 304, 76, 4);
  });

  registerCanvasTexture(scene, 'bg_4_mid', mid);

  // 4. Abyssal Obsidian Marble Floor with Blood-Eclipse Reflections & Runes (640 x 224, seamlessly tileable)
  const floor = createPerspectiveStageFloor({
    topColor: '#30222d',
    midColor: '#221723',
    botColor: '#110a14',
    tileTones: ['#332431', '#291c29', '#201522', '#3a2835', '#1b111e'],
    mortarColor: '#0b050f',
    bevelLight: 'rgba(232, 152, 178, 0.16)',
    bevelDark: 'rgba(5, 2, 8, 0.56)',
    curbTop: '#593b52',
    curbMid: '#332030',
    curbTrim: '#0b050f',
    ledgeTop: '#4c3248',
    ledgeBody: '#160d19',
    seed: 404,
    decorate: (fl) => {
      // Glowing crimson-gold eclipse sheen & inlaid obsidian sigil runner
      fl.fillStyle = 'rgba(112, 16, 44, 0.44)';
      fl.fillRect(0, 72, 640, 54);
      fl.fillStyle = 'rgba(226, 168, 86, 0.48)';
      fl.fillRect(0, 75, 640, 2);
      fl.fillRect(0, 122, 640, 2);
      for (let x = 40; x < 640; x += 80) {
        fl.strokeStyle = 'rgba(255, 86, 128, 0.48)';
        fl.lineWidth = 1.6;
        fl.beginPath();
        fl.arc(x, 99, 12, 0, Math.PI * 2);
        fl.stroke();
        fl.fillStyle = 'rgba(18, 6, 22, 0.65)';
        fl.beginPath();
        fl.arc(x, 99, 7, 0, Math.PI * 2);
        fl.fill();
        const eg = fl.createRadialGradient(x, 99, 4, x, 99, 48);
        eg.addColorStop(0, 'rgba(255, 58, 96, 0.14)');
        eg.addColorStop(1, 'rgba(255, 58, 96, 0)');
        fl.fillStyle = eg;
        fl.fillRect(x - 48, 52, 96, 94);
      }
      // Faint crimson crack vein along upper dais curb
      fl.fillStyle = 'rgba(255, 62, 102, 0.32)';
      fl.fillRect(0, 13, 640, 2);
    },
  });
  registerCanvasTexture(scene, 'bg_4_floor', floor);

  // 5. True Ending Dawn Sky Backdrop (960 x 540) — Golden sunrise breaking after the Blood Eclipse fades
  const dawn = document.createElement('canvas');
  dawn.width = 960;
  dawn.height = 540;
  const dctx = dawn.getContext('2d')!;
  const dgrad = dctx.createLinearGradient(0, 0, 0, 540);
  dgrad.addColorStop(0, '#161b3a');
  dgrad.addColorStop(0.28, '#462c5e');
  dgrad.addColorStop(0.55, '#b8545c');
  dgrad.addColorStop(0.76, '#f2a65a');
  dgrad.addColorStop(1, '#261420');
  dctx.fillStyle = dgrad;
  dctx.fillRect(0, 0, 960, 540);

  // Radiant rising dawn sun
  const sunGlow = dctx.createRadialGradient(480, 355, 18, 480, 355, 290);
  sunGlow.addColorStop(0, 'rgba(255, 248, 200, 0.95)');
  sunGlow.addColorStop(0.22, 'rgba(255, 205, 110, 0.65)');
  sunGlow.addColorStop(0.55, 'rgba(240, 120, 90, 0.25)');
  sunGlow.addColorStop(1, 'rgba(40, 20, 48, 0)');
  dctx.fillStyle = sunGlow;
  dctx.fillRect(0, 0, 960, 540);

  // Ruined Citadel silhouette against the golden dawn horizon
  dctx.fillStyle = '#180d1d';
  dctx.fillRect(0, 385, 960, 155);
  for (let x = 20; x < 940; x += 95) {
    const h = 42 + ((x * 7) % 66);
    dctx.fillRect(x, 385 - h, 36, h + 10);
    dctx.beginPath();
    dctx.moveTo(x - 4, 385 - h);
    dctx.lineTo(x + 18, 385 - h - 28);
    dctx.lineTo(x + 40, 385 - h);
    dctx.fill();
  }
  registerCanvasTexture(scene, 'bg_dawn_sky', dawn);
}

function generateTempestSpireBackgrounds(scene: Phaser.Scene): void {
  // 1. Stormy Violet-Cyan Sky (960 x 340)
  const sky = document.createElement('canvas');
  sky.width = 960;
  sky.height = 340;
  const sctx = sky.getContext('2d')!;
  const grad = sctx.createLinearGradient(0, 0, 0, 340);
  grad.addColorStop(0, '#070c1c');
  grad.addColorStop(0.5, '#182447');
  grad.addColorStop(1, '#263a5c');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 960, 340);
  // Distant storm glow & forked sky lightning
  const glow = sctx.createRadialGradient(480, 90, 20, 480, 120, 340);
  glow.addColorStop(0, 'rgba(120, 220, 255, 0.35)');
  glow.addColorStop(1, 'rgba(18, 24, 56, 0)');
  sctx.fillStyle = glow;
  sctx.fillRect(0, 0, 960, 340);
  sctx.strokeStyle = 'rgba(165, 244, 255, 0.72)';
  sctx.lineWidth = 2.5;
  [210, 720].forEach((bx) => {
    sctx.beginPath();
    sctx.moveTo(bx, 0);
    sctx.lineTo(bx - 16, 75);
    sctx.lineTo(bx + 12, 130);
    sctx.lineTo(bx - 22, 220);
    sctx.stroke();
  });
  registerCanvasTexture(scene, 'bg_spire_sky', sky);

  // 2. Far Distant Castle Spires (640 x 340)
  const far = document.createElement('canvas');
  far.width = 640;
  far.height = 340;
  const fctx = far.getContext('2d')!;
  fctx.fillStyle = '#10182e';
  for (let x = 0; x < 640; x += 128) {
    const h = 150 + ((x * 3) % 70);
    fctx.fillRect(x + 20, 340 - h, 56, h);
    fctx.beginPath();
    fctx.moveTo(x + 12, 340 - h);
    fctx.lineTo(x + 48, 340 - h - 75);
    fctx.lineTo(x + 84, 340 - h);
    fctx.fill();
  }
  registerCanvasTexture(scene, 'bg_spire_far', far);

  // 3. Mid Bridge Battlements & Gargoyle Pillars (640 x 340)
  const mid = document.createElement('canvas');
  mid.width = 640;
  mid.height = 340;
  const mctx = mid.getContext('2d')!;
  mctx.fillStyle = '#1b263d';
  mctx.fillRect(0, 260, 640, 80);
  for (let x = 0; x < 640; x += 160) {
    mctx.fillStyle = '#25334f';
    mctx.fillRect(x + 16, 150, 38, 190);
    mctx.fillStyle = '#364a6e';
    mctx.fillRect(x + 12, 144, 46, 12);
    // Hanging bridge chains
    mctx.strokeStyle = '#3d5073';
    mctx.lineWidth = 3;
    mctx.beginPath();
    mctx.moveTo(x + 54, 175);
    mctx.quadraticCurveTo(x + 115, 225, x + 176, 175);
    mctx.stroke();
  }
  registerCanvasTexture(scene, 'bg_spire_mid', mid);

  // 4. Rain-Slicked Gothic Stone Bridge Floor (640 x 224)
  const floor = createPerspectiveStageFloor({
    topColor: '#2a374f',
    midColor: '#1f2b40',
    botColor: '#111826',
    tileTones: ['#2d3b54', '#243147', '#1c2638', '#33425e', '#192233'],
    mortarColor: '#0c111c',
    bevelLight: 'rgba(156, 232, 255, 0.2)',
    bevelDark: 'rgba(5, 8, 16, 0.55)',
    curbTop: '#4c6285',
    curbMid: '#2d3b54',
    curbTrim: '#0b101a',
    ledgeTop: '#425678',
    ledgeBody: '#151e30',
    seed: 444,
    decorate: (fl) => {
      fl.fillStyle = 'rgba(110, 220, 255, 0.12)';
      fl.fillRect(0, 74, 640, 48);
      fl.fillStyle = 'rgba(156, 240, 255, 0.32)';
      fl.fillRect(0, 76, 640, 2);
      fl.fillRect(0, 120, 640, 2);
    },
  });
  registerCanvasTexture(scene, 'bg_spire_floor', floor);
}
