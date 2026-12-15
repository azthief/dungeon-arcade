import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { createInitialRingSlots } from '../data/items';
import { getWeaponDisplayName, WEAPON_MAP } from '../data/weapons';
import { getClassSkill } from '../data/skills';
import { CarryoverState, ClassId, RingItemId, SkillId, StageId, WeaponId } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame } from '../graphics/PortraitUI';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { coopManager } from '../net/CoopManager';
import {
  applyIconToImage,
  getExternalBackgroundKey,
  hasExternalBackground,
  resolveFighterSprite,
} from '../assets/AssetManifest';
import {
  BranchVoteResult,
  decideStage2Branch,
  Stage2BranchId,
  TransitionMemberStatus,
  TransitionSyncPayload,
} from '../net/CoopProtocol';

type ShopOfferId =
  | 'skill_stun_strike'
  | 'skill_rising_launcher'
  | 'weapon_crimson_flame'
  | 'weapon_silver_storm'
  | 'weapon_eclipse_relic'
  | 'potion'
  | 'holy_water'
  | 'dagger'
  | 'magic_scroll'
  | 'heal_50'
  | 'max_hp_boost';

type ShopTab = 'combat' | 'supply';

interface ShopOffer {
  id: ShopOfferId;
  tab: ShopTab;
  titleKo: string;
  descKo: string;
  price: number;
  iconKey: string;
  tint: number;
  skillId?: SkillId;
  weaponId?: WeaponId;
}

function buildCombatOffersForClass(classId: ClassId): ShopOffer[] {
  const stunSk = getClassSkill(classId, 'stun_strike');
  const launchSk = getClassSkill(classId, 'rising_launcher');
  return [
    {
      id: 'skill_stun_strike',
      tab: 'combat',
      titleKo: `비급: ${stunSk.nameKo}`,
      descKo: stunSk.shopDescKo,
      price: stunSk.price,
      iconKey: stunSk.iconKey,
      tint: stunSk.primaryColor,
      skillId: 'stun_strike',
    },
    {
      id: 'skill_rising_launcher',
      tab: 'combat',
      titleKo: `비급: ${launchSk.nameKo}`,
      descKo: launchSk.shopDescKo,
      price: launchSk.price,
      iconKey: launchSk.iconKey,
      tint: launchSk.primaryColor,
      skillId: 'rising_launcher',
    },
    {
      id: 'weapon_crimson_flame',
      tab: 'combat',
      titleKo: '주무기: 성화의 불꽃 무기',
      descKo: WEAPON_MAP.crimson_flame.shopDescKo,
      price: WEAPON_MAP.crimson_flame.price,
      iconKey: WEAPON_MAP.crimson_flame.iconKey,
      tint: WEAPON_MAP.crimson_flame.rarityColor,
      weaponId: 'crimson_flame',
    },
    {
      id: 'weapon_silver_storm',
      tab: 'combat',
      titleKo: '주무기: 은빛 뇌전 룬 무기',
      descKo: WEAPON_MAP.silver_storm.shopDescKo,
      price: WEAPON_MAP.silver_storm.price,
      iconKey: WEAPON_MAP.silver_storm.iconKey,
      tint: WEAPON_MAP.silver_storm.rarityColor,
      weaponId: 'silver_storm',
    },
    {
      id: 'weapon_eclipse_relic',
      tab: 'combat',
      titleKo: '주무기: 붉은 일식의 성유물',
      descKo: WEAPON_MAP.eclipse_relic.shopDescKo,
      price: WEAPON_MAP.eclipse_relic.price,
      iconKey: WEAPON_MAP.eclipse_relic.iconKey,
      tint: WEAPON_MAP.eclipse_relic.rarityColor,
      weaponId: 'eclipse_relic',
    },
  ];
}

const SUPPLY_OFFERS: ShopOffer[] = [
  {
    id: 'potion',
    tab: 'supply',
    titleKo: '치유 물약 +1',
    descKo: '즉시 HP 45% 회복 (링 메뉴)',
    price: 150,
    iconKey: 'icon_potion',
    tint: 0xff5a6e,
  },
  {
    id: 'holy_water',
    tab: 'supply',
    titleKo: '성수병 +2',
    descKo: '푸른 성화 장판 투척 (언데드 특효)',
    price: 160,
    iconKey: 'icon_holy_water',
    tint: 0x5cc8ff,
  },
  {
    id: 'dagger',
    tab: 'supply',
    titleKo: '투척 단검 +4',
    descKo: '고속 직선 투척 (원거리 견제)',
    price: 120,
    iconKey: 'icon_dagger',
    tint: 0xd9e6f2,
  },
  {
    id: 'magic_scroll',
    tab: 'supply',
    titleKo: '마법 스크롤 +1',
    descKo: '직업 고유 대마법 충전 (링 메뉴)',
    price: 300,
    iconKey: 'icon_scroll',
    tint: 0xd9a3ff,
  },
  {
    id: 'heal_50',
    tab: 'supply',
    titleKo: '구운 고기 (+50 HP)',
    descKo: '즉시 체력 50 회복 (출정 준비)',
    price: 100,
    iconKey: 'pickup_meat',
    tint: 0x78ffaa,
  },
  {
    id: 'max_hp_boost',
    tab: 'supply',
    titleKo: '성유 체력 보강 (+15 MAX HP)',
    descKo: '최대 HP +15 영구 증가 & HP 완전회복 (최대 2회)',
    price: 250,
    iconKey: 'pickup_gold',
    tint: 0xffe066,
  },
];

export class StageTransitionScene extends Phaser.Scene {
  private carryover!: CarryoverState;
  private nextDestination: 'stage2_branch' | 'stage3' | 'stage4' | 'stage5' = 'stage2_branch';
  private fromStageId: StageId = 'stage1';
  private inputMgr!: InputManager;
  private mode: 'shop' | 'branch' = 'shop';
  private activeTab: ShopTab = 'combat';
  private shopFocusIdx = 0; // 0..(offers.length-1) = offers, offers.length = proceed button
  private branchFocusIdx: 0 | 1 | 2 = 0; // stage2_branch: 0=2A, 1=2B, 2=back; stage3: 0=launch Stage3, 2=back
  private inputLockMs = 0;
  private navCooldownMs = 0;
  private transitioning = false;
  private keyR?: Phaser.Input.Keyboard.Key;

  // Co-op Shop / Ready / Voting state
  private myReady = false;
  private myVote: Stage2BranchId | undefined = undefined;
  private coopUnsubs: Array<() => void> = [];
  private hostMemberStates = new Map<
    number,
    { ready: boolean; vote?: Stage2BranchId; carryover: CarryoverState }
  >();
  private syncedMembers: TransitionMemberStatus[] = [];
  private syncedDecision?: BranchVoteResult;
  private coopReadyBannerText?: Phaser.GameObjects.Text;
  private shopReadyBtn?: Phaser.GameObjects.Rectangle;
  private shopReadyLabel?: Phaser.GameObjects.Text;
  private branchReadyBtn?: Phaser.GameObjects.Rectangle;
  private branchReadyLabel?: Phaser.GameObjects.Text;
  private routeAVoteBadge?: Phaser.GameObjects.Text;
  private routeBVoteBadge?: Phaser.GameObjects.Text;
  private voteDecisionBanner?: Phaser.GameObjects.Text;

  // Shared top status HUD
  private goldStatusText!: Phaser.GameObjects.Text;
  private hpStatusText!: Phaser.GameObjects.Text;
  private invStatusText!: Phaser.GameObjects.Text;
  private gearStatusText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimerMs = 0;

  // Shop view containers/elements
  private shopContainer!: Phaser.GameObjects.Container;
  private combatTabBtn!: Phaser.GameObjects.Rectangle;
  private combatTabLabel!: Phaser.GameObjects.Text;
  private supplyTabBtn!: Phaser.GameObjects.Rectangle;
  private supplyTabLabel!: Phaser.GameObjects.Text;
  private cardNodes: Array<{
    container: Phaser.GameObjects.Container;
    card: Phaser.GameObjects.Rectangle;
    iconBg: Phaser.GameObjects.Arc;
    icon: Phaser.GameObjects.Image;
    titleTxt: Phaser.GameObjects.Text;
    descTxt: Phaser.GameObjects.Text;
    countTxt: Phaser.GameObjects.Text;
    priceTxt: Phaser.GameObjects.Text;
  }> = [];
  private proceedBtn!: Phaser.GameObjects.Rectangle;
  private proceedLabel!: Phaser.GameObjects.Text;

  // Branch / Next-stage view containers/elements
  private branchContainer!: Phaser.GameObjects.Container;
  private routeACard?: Phaser.GameObjects.Rectangle;
  private routeBCard?: Phaser.GameObjects.Rectangle;
  private stage3Card?: Phaser.GameObjects.Rectangle;
  private backShopBtn!: Phaser.GameObjects.Rectangle;
  private backShopLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('StageTransitionScene');
  }

  public init(data?: {
    carryover?: CarryoverState;
    nextDestination?: 'stage2_branch' | 'stage3' | 'stage4' | 'stage5';
    fromStageId?: StageId;
  }): void {
    this.nextDestination = data?.nextDestination ?? 'stage2_branch';
    this.fromStageId = data?.fromStageId ?? 'stage1';
    const myCoopCarry = coopManager.isCoop() ? coopManager.partyCarryovers[coopManager.mySlot] : undefined;
    const incoming = myCoopCarry ?? data?.carryover;
    const fallbackClassId = coopManager.isCoop()
      ? coopManager.getMyMember()?.classId ?? 'paladin'
      : 'paladin';
    const fallbackClass = CLASS_MAP[fallbackClassId] ?? CLASS_MAP.paladin;
    if (incoming) {
      const owned: WeaponId[] = incoming.ownedWeapons?.length
        ? Array.from(new Set<WeaponId>(['iron_default', ...incoming.ownedWeapons]))
        : ['iron_default'];
      const equipped: WeaponId =
        incoming.equippedWeaponId && owned.includes(incoming.equippedWeaponId)
          ? incoming.equippedWeaponId
          : 'iron_default';
      this.carryover = {
        ...incoming,
        ringSlots: incoming.ringSlots.map((s) => ({ ...s })),
        hpUpgradesPurchased: incoming.hpUpgradesPurchased ?? 0,
        unlockedSkills: [...new Set(incoming.unlockedSkills ?? [])],
        ownedWeapons: owned,
        equippedWeaponId: equipped,
      };
    } else {
      this.carryover = {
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

  private getCurrentOffers(): ShopOffer[] {
    return this.activeTab === 'combat' ? buildCombatOffersForClass(this.carryover.classId) : SUPPLY_OFFERS;
  }

  public create(): void {
    const { width, height } = this.scale;
    this.inputMgr = new InputManager(this);
    this.mode = 'shop';
    this.activeTab = 'combat';
    this.shopFocusIdx = 0;
    this.branchFocusIdx = 0;
    this.inputLockMs = 300;
    this.navCooldownMs = 0;
    this.transitioning = false;
    this.toastTimerMs = 0;
    this.myReady = false;
    this.myVote = this.nextDestination === 'stage2_branch' ? 'stage2a' : undefined;
    this.hostMemberStates.clear();
    this.syncedMembers = [];
    this.syncedDecision = undefined;

    if (this.input.keyboard) {
      this.keyR = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    }

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = 0.14;
        fx.setThemeColors([1.0, 0.62, 0.26], [0.32, 0.08, 0.14]);
        fx.setTorches([
          { nx: 0.12, ny: 0.68, intensity: 1.0 },
          { nx: 0.88, ny: 0.68, intensity: 1.0 },
        ]);
      }
    }

    soundEngine.playBgm('shop');

    // Warm dark cathedral-waystation backdrop (external painting if loaded, else procedural)
    const backdropSlot = hasExternalBackground(this, this.fromStageId)
      ? this.fromStageId
      : hasExternalBackground(this, 'stage1')
        ? 'stage1'
        : null;
    if (backdropSlot) {
      this.add.image(width / 2, height / 2, getExternalBackgroundKey(backdropSlot)).setDisplaySize(width, height);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0b0510, 0.72);
    } else {
      this.add.image(width / 2, 170, 'bg_sky').setDisplaySize(width, 340);
      this.add.tileSprite(width / 2, 170, width, 340, 'bg_far_arches').setAlpha(0.55);
      this.add.tileSprite(width / 2, 430, width, 220, 'bg_floor').setAlpha(0.65);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0b0510, 0.72);
    }
    this.add.sprite(108, 175, 'fx_torch').play('torch_burn').setScale(1.0);
    this.add.sprite(width - 108, 175, 'fx_torch').play('torch_burn').setScale(1.0);

    // Top persistent Hero Status Bar
    const cls = CLASS_MAP[this.carryover.classId];
    this.add.rectangle(width / 2, 42, 868, 60, 0x150a1a, 0.94).setStrokeStyle(1.5, 0xc9933b);

    createGothicPortraitFrame(this, {
      x: 76,
      y: 42,
      size: 46,
      classId: cls.id,
      accentColor: cls.accentColor,
      outerColor: 0xdcb358,
      innerColor: cls.accentColor,
      glowAlpha: 0.24,
      cornerSize: 4,
    });

    this.add.text(114, 18, `${cls.nameKo} · ${cls.heroNameKo}`, {
      fontSize: '13.5px',
      fontStyle: 'bold',
      color: cls.accentHex,
    });
    this.hpStatusText = this.add.text(114, 38, '', {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#ff9ca8',
    });

    this.invStatusText = this.add
      .text(width / 2 + 12, 27, '', {
        fontSize: '11px',
        color: '#d9e6f5',
      })
      .setOrigin(0.5);

    this.gearStatusText = this.add
      .text(width / 2 + 12, 48, '', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffe082',
      })
      .setOrigin(0.5);

    this.goldStatusText = this.add
      .text(width - 62, 42, '', {
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: '#ffe066',
      })
      .setOrigin(1, 0.5);

    // Floating feedback toast
    this.toastText = this.add
      .text(width / 2, coopManager.isCoop() ? 98 : 84, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#8affb0',
        stroke: '#12060c',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(50)
      .setVisible(false);

    if (coopManager.isCoop()) {
      this.coopReadyBannerText = this.add
        .text(width / 2, 81, 'CO-OP PARTY READY 0/2', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#8cf2ff',
          backgroundColor: 'rgba(15, 24, 38, 0.92)',
          padding: { x: 10, y: 3 },
        })
        .setOrigin(0.5)
        .setDepth(45);
    }

    this.buildShopView(width, height);
    this.buildBranchView(width, height);

    this.setupCoopTransitionSync();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const u of this.coopUnsubs) u();
      this.coopUnsubs = [];
    });

    this.setMode('shop');
    this.refreshStatusTexts();
    this.refreshShopVisuals();
    this.refreshBranchVisuals();
    this.refreshCoopBanner();
  }

  private buildShopView(width: number, height: number): void {
    this.shopContainer = this.add.container(0, 0);

    const title = this.add
      .text(width / 2, 102, '행상인의 야영지 — MERCHANT & ARMORY', {
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ffe49e',
        stroke: '#290912',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    // Category Tabs above the 2x3 offer grid
    this.combatTabBtn = this.add
      .rectangle(410, 134, 326, 28, 0x35142b, 0.96)
      .setStrokeStyle(2, 0xffd559)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.switchTab('combat'));
    this.combatTabLabel = this.add
      .text(410, 134, '[1/Q] ⚔️ 필살기 비급 & 주무기 (5)', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe699',
      })
      .setOrigin(0.5);

    this.supplyTabBtn = this.add
      .rectangle(750, 134, 326, 28, 0x1a0e22, 0.94)
      .setStrokeStyle(1.5, 0x5c3c54)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.switchTab('supply'));
    this.supplyTabLabel = this.add
      .text(750, 134, '[2/E] 🧪 보급품 & 체력 강화 (6)', {
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#cbb8c8',
      })
      .setOrigin(0.5);

    // Left Merchant NPC Panel
    const npcPanel = this.add.rectangle(134, 294, 178, 258, 0x170c1e, 0.92).setStrokeStyle(1.5, 0x8a5b3b);
    const merchant = this.add.image(134, 256, 'npc_merchant').setScale(1.36);
    const npcName = this.add
      .text(134, 336, '방랑 행상인 로렌', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd98a',
      })
      .setOrigin(0.5);
    const npcQuote = this.add
      .text(134, 376, '고대의 비급과 성유물 무기,\n그리고 보급품까지 모두\n준비해 두었네!', {
        fontSize: '10.5px',
        color: '#c7b2c0',
        align: 'center',
      })
      .setOrigin(0.5);

    this.shopContainer.add([
      title,
      this.combatTabBtn,
      this.combatTabLabel,
      this.supplyTabBtn,
      this.supplyTabLabel,
      npcPanel,
      merchant,
      npcName,
      npcQuote,
    ]);

    // 6 reusable Offer Cards in 2x3 Grid
    this.cardNodes = [];
    const cardW = 326;
    const cardH = 74;
    const gapX = 14;
    const gapY = 11;
    const gridLeftX = 240 + cardW / 2;
    const gridTopY = 198;

    for (let idx = 0; idx < 6; idx++) {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = gridLeftX + col * (cardW + gapX);
      const cy = gridTopY + row * (cardH + gapY);

      const container = this.add.container(0, 0);
      const card = this.add
        .rectangle(cx, cy, cardW, cardH, 0x180d21, 0.94)
        .setStrokeStyle(2, 0x5c3c54)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          if (idx < this.getCurrentOffers().length && this.shopFocusIdx !== idx) {
            this.shopFocusIdx = idx;
            soundEngine.playMenuTick();
            this.refreshShopVisuals();
          }
        })
        .on('pointerdown', () => {
          if (idx < this.getCurrentOffers().length) {
            this.shopFocusIdx = idx;
            this.refreshShopVisuals();
            this.buyOffer(idx);
          }
        });

      const iconBg = this.add.circle(cx - cardW / 2 + 32, cy, 20, 0x261430, 0.95).setStrokeStyle(1.5, 0xffe066);
      const icon = this.add.image(cx - cardW / 2 + 32, cy, 'icon_potion').setScale(0.95);

      const titleTxt = this.add.text(cx - cardW / 2 + 60, cy - 26, '', {
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#fff1d6',
      });
      const descTxt = this.add.text(cx - cardW / 2 + 60, cy - 7, '', {
        fontSize: '9.8px',
        color: '#c7b5c4',
        wordWrap: { width: 196 },
      });
      const countTxt = this.add.text(cx - cardW / 2 + 60, cy + 17, '', {
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#9ce6ff',
      });
      const priceTxt = this.add
        .text(cx + cardW / 2 - 12, cy, '', {
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: '#ffe066',
        })
        .setOrigin(1, 0.5);

      container.add([card, iconBg, icon, titleTxt, descTxt, countTxt, priceTxt]);
      this.shopContainer.add(container);
      this.cardNodes.push({ container, card, iconBg, icon, titleTxt, descTxt, countTxt, priceTxt });
    }

    // Proceed to Branch Selection Button (+ Co-op READY toggle side-by-side when in Co-op!)
    const isCoop = coopManager.isCoop();
    const proceedX = isCoop ? width / 2 - 140 : width / 2;
    const proceedW = isCoop ? 340 : 410;
    this.proceedBtn = this.add
      .rectangle(proceedX, height - 62, proceedW, 44, 0x3b1526, 0.96)
      .setStrokeStyle(2.5, 0xf2c14e)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        const proceedIdx = this.getCurrentOffers().length;
        if (this.shopFocusIdx !== proceedIdx) {
          this.shopFocusIdx = proceedIdx;
          soundEngine.playMenuTick();
          this.refreshShopVisuals();
        }
      })
      .on('pointerdown', () => this.setMode('branch'));

    this.proceedLabel = this.add
      .text(
        proceedX,
        height - 62,
        isCoop
          ? this.nextDestination === 'stage2_branch'
            ? '▶  STAGE 2 분기 투표 & 준비  ➔'
            : '▶  다음 스테이지 출정 준비  ➔'
          : this.nextDestination === 'stage5'
            ? '▶  FINAL STAGE 5 「심연의 알현실」 최종 결전 출정  ➔'
            : this.nextDestination === 'stage4'
              ? '▶  STAGE 4 「폭풍의 첨탑 다리」 출정으로 진행  ➔'
              : this.nextDestination === 'stage3'
                ? '▶  STAGE 3 「피의 용광로」 출정으로 진행  ➔'
                : '▶  STAGE 2 분기 루트 선택으로 진행  ➔',
        {
          fontSize: isCoop ? '13.5px' : '15px',
          fontStyle: 'bold',
          color: '#ffe699',
        }
      )
      .setOrigin(0.5);

    if (isCoop) {
      this.shopReadyBtn = this.add
        .rectangle(width / 2 + 195, height - 62, 260, 44, 0x163226, 0.96)
        .setStrokeStyle(2.5, 0x6effa8)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.toggleCoopReady());
      this.shopReadyLabel = this.add
        .text(width / 2 + 195, height - 62, '[R] READY 토글 (0/2)', {
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: '#9cffbe',
        })
        .setOrigin(0.5);
      this.shopContainer.add([this.shopReadyBtn, this.shopReadyLabel]);
    }

    const hint = this.add
      .text(
        width / 2,
        height - 22,
        this.nextDestination === 'stage5'
          ? '방향키: 선택  |  1/2 또는 Q/E: 탭 전환 (무기·비급 / 보급품)  |  Enter/J/클릭: 구매·장착  |  Tab/Esc: 최종 결전 출정'
          : this.nextDestination === 'stage4'
            ? '방향키: 선택  |  1/2 또는 Q/E: 탭 전환 (무기·비급 / 보급품)  |  Enter/J/클릭: 구매·장착  |  Tab/Esc: Stage 4 출정'
            : this.nextDestination === 'stage3'
              ? '방향키: 선택  |  1/2 또는 Q/E: 탭 전환 (무기·비급 / 보급품)  |  Enter/J/클릭: 구매·장착  |  Tab/Esc: Stage 3 출정'
              : '방향키: 선택  |  1/2 또는 Q/E: 탭 전환 (무기·비급 / 보급품)  |  Enter/J/클릭: 구매·장착  |  Tab/Esc: 분기 선택',
        {
          fontSize: '10px',
          color: '#cbb8c4',
        }
      )
      .setOrigin(0.5);

    this.shopContainer.add([this.proceedBtn, this.proceedLabel, hint]);
  }

  private switchTab(next: ShopTab): void {
    if (this.activeTab === next) return;
    this.activeTab = next;
    this.shopFocusIdx = 0;
    soundEngine.playMenuTick();
    this.refreshShopVisuals();
  }

  private buildBranchView(width: number, height: number): void {
    this.branchContainer = this.add.container(0, 0);
    this.routeACard = undefined;
    this.routeBCard = undefined;
    this.stage3Card = undefined;

    if (this.nextDestination === 'stage3' || this.nextDestination === 'stage4' || this.nextDestination === 'stage5') {
      const targetStage = this.nextDestination;
      const isStage5 = targetStage === 'stage5';
      const isStage4 = targetStage === 'stage4';
      const fromLabel = isStage5
        ? 'STAGE 4 폭풍의 첨탑 다리 (CLEAR)'
        : isStage4
          ? 'STAGE 3 피의 용광로 (CLEAR)'
          : this.fromStageId === 'stage2b'
            ? 'STAGE 2B 핏빛 수도원 (CLEAR)'
            : 'STAGE 2A 지하 납골당 (CLEAR)';
      const title = this.add
        .text(
          width / 2,
          106,
          isStage5
            ? 'FINAL STAGE — STAGE 5 「심연의 알현실」 최종 결전'
            : isStage4
              ? 'NEXT STAGE — STAGE 4 「폭풍의 첨탑 다리」 출정'
              : 'NEXT STAGE — STAGE 3 「피의 용광로」 출정',
          {
            fontSize: '21px',
            fontStyle: 'bold',
            color: isStage5 ? '#ff8fb0' : isStage4 ? '#9cf4ff' : '#ffba75',
            stroke: '#290908',
            strokeThickness: 5,
          }
        )
        .setOrigin(0.5);

      const mapGfx = this.add.graphics();
      mapGfx.lineStyle(2, isStage5 ? 0xff4275 : isStage4 ? 0x62d8ff : 0xff8c2e, 0.85);
      mapGfx.lineBetween(width / 2, 134, width / 2, 162);

      const mapTag = this.add
        .text(width / 2, 133, fromLabel, {
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: '#ffd98a',
          backgroundColor: '#1f0d14',
          padding: { x: 10, y: 2 },
        })
        .setOrigin(0.5);

      const cardW = 680;
      const cardH = 266;
      const cardY = 298;

      this.stage3Card = this.add
        .rectangle(width / 2, cardY, cardW, cardH, isStage5 ? 0x1e091f : isStage4 ? 0x0d1b2e : 0x240d0c, 0.96)
        .setStrokeStyle(3.5, isStage5 ? 0xff4275 : isStage4 ? 0x62d8ff : 0xff8c2e)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          if (this.branchFocusIdx !== 0) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
          }
        })
        .on('pointerdown', () => {
          if (coopManager.isCoop()) {
            this.toggleCoopReady();
          } else {
            this.launchStage(targetStage);
          }
        });

      const previewKey = hasExternalBackground(this, targetStage)
        ? getExternalBackgroundKey(targetStage)
        : isStage5
          ? 'bg_4_mid'
          : isStage4
            ? 'bg_spire_mid'
            : 'bg_3_mid';
      const preview = this.add
        .image(width / 2, cardY - 62, previewKey)
        .setDisplaySize(640, 102)
        .setAlpha(0.84);
      const bossBaseKey = isStage5 ? 'boss_preview_ashvael_dragon' : isStage4 ? 'enemy_vesper' : 'enemy_ignis';
      const isCustomPreview = isStage5 && this.textures.exists('boss_preview_ashvael_dragon');
      const resolvedBoss = isCustomPreview ? null : resolveFighterSprite(this, bossBaseKey);
      const bossSp = isCustomPreview
        ? this.add
            .image(width / 2 + 218, cardY - 60, 'boss_preview_ashvael_dragon')
            .setOrigin(0.5, 0.5)
            .setScale(0.74)
        : this.add
            .sprite(width / 2 + 218, cardY - 12, resolvedBoss!.textureKey, 0)
            .setOrigin(resolvedBoss!.originX, resolvedBoss!.originY)
            .setScale(
              resolvedBoss!.isExternal
                ? (116 / Math.max(1, resolvedBoss!.displayHeight)) * resolvedBoss!.scale
                : 0.76 * resolvedBoss!.scale
            )
            .setFlipX(resolvedBoss!.defaultFacing === 1);
      if (!isCustomPreview && resolvedBoss && !resolvedBoss.isSingleFrame && this.anims.exists(`${resolvedBoss.textureKey}_idle`)) {
        (bossSp as Phaser.GameObjects.Sprite).play(`${resolvedBoss.textureKey}_idle`);
      }
      const badge = this.add.text(
        width / 2 - 318,
        cardY - 118,
        isStage5
          ? '🌑 FINAL CLIMAX  ·  난이도 ★★★★★'
          : isStage4
            ? '⚡ NEW SKY BRIDGE  ·  난이도 ★★★★☆'
            : '🔥 CONVERGING PATH  ·  난이도 ★★★★',
        {
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: isStage5 ? '#ff8fb0' : isStage4 ? '#9cf4ff' : '#ffbe66',
        }
      );
      const sTitle = this.add.text(
        width / 2 - 318,
        cardY - 8,
        isStage5
          ? 'STAGE 5 · 심연의 알현실 (THRONE OF THE ECLIPSE)'
          : isStage4
            ? 'STAGE 4 · 폭풍의 첨탑 다리 (TEMPEST SPIRE BRIDGE)'
            : 'STAGE 3 · 피의 용광로 (BLOOD FOUNDRY)',
        {
          fontSize: '20px',
          fontStyle: 'bold',
          color: isStage5 ? '#ffe0ec' : isStage4 ? '#e0f7ff' : '#ffe5c4',
        }
      );
      const sBoss = this.add.text(
        width / 2 - 318,
        cardY + 18,
        isStage5
          ? 'FINAL BOSS: 일식의 군주 아슈바엘 — 2~3P 심연 마룡 각성!'
          : isStage4
            ? 'BOSS: 폭풍의 해골룡 베스페르 (VESPER, THE STORM WYRM)'
            : 'BOSS: 철혈의 용광로 거수 이그니스 (양손 & 노심 다중부위 보스!)',
        {
          fontSize: '11px',
          fontStyle: 'bold',
          color: isStage5 ? '#ff5e8a' : isStage4 ? '#7ef2ff' : '#ff9642',
        }
      );
      const sDesc = this.add.text(
        width / 2 - 318,
        cardY + 38,
        (isStage5
          ? [
              '• 기믹: 주기적 붉은 일식 심판 파동 → 빛나는 태양 문양 안전지대 대피 & 태양의 종 정화!',
              '• 구성: 압축된 최정예 2웨이브 돌파 후 바로 최종 보스전 돌입 + 왕좌 비밀 보물고',
              '• 3페이즈 최종 보스: 1P 대검 군주 → 2~3P 초대형 일식 마룡 각성 · 심연 브레스 · 연쇄 돌진',
              '• 장비 계승: 현재 HP · 골드 · 보유 무기 · 필살기 비급 · 링 메뉴 아이템 전부 계승!',
            ]
          : isStage4
            ? [
                '• 기믹: 다리를 강타하는 폭풍 강풍(가드 저항) · 하늘 낙뢰 · 타격 방전 피뢰침!',
                '• 구성: 공중 매복대 & 강풍 낙뢰 돌파전 + 폭풍 첨탑의 비밀 병기고 (은빛 뇌전 무기)',
                '• 비인간형 보스: 거대 해골 폭풍룡 베스페르 — 공중 활공 급강하 · 연쇄 번개 브레스 · 꼬리 강타',
                '• 장비 계승: 현재 HP · 골드 · 보유 무기 · 필살기 비급 · 링 메뉴 아이템 전부 계승!',
              ]
            : [
                '• 기믹: 이동하는 용암 컨베이어 벨트 돌파전 + 냉각 증기 밸브(용암 억제 & 적 경직)!',
                '• 함정 연동: 용암 간헐천 & 낙하 슬래그는 적을 밀어 넣어 대미지 가능!',
                '• 비인간형 거대 보스: 마법 면역 & 폐쇄 노심 피해 0! 양손을 부숴 노심을 열어야 물리 극딜!',
                '• 장비 계승: 현재 HP · 골드 · 보유 무기 · 필살기 비급 · 링 메뉴 아이템 전부 계승!',
              ]
        ).join('\n'),
        {
          fontSize: '10.8px',
          color: '#f2dfd4',
          lineSpacing: 5,
        }
      );

      const backX = coopManager.isCoop() ? width / 2 - 160 : width / 2;
      this.backShopBtn = this.add
        .rectangle(backX, height - 64, 260, 40, 0x1b1124, 0.95)
        .setStrokeStyle(2, 0x7c5b75)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          if (this.branchFocusIdx !== 2) {
            this.branchFocusIdx = 2;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
          }
        })
        .on('pointerdown', () => this.setMode('shop'));

      this.backShopLabel = this.add
        .text(backX, height - 64, '← 행상인 상점으로 돌아가기 [Esc]', {
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: '#dfd0e6',
        })
        .setOrigin(0.5);

      if (coopManager.isCoop()) {
        this.branchReadyBtn = this.add
          .rectangle(width / 2 + 160, height - 64, 280, 40, 0x163226, 0.96)
          .setStrokeStyle(2.5, 0x6effa8)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.toggleCoopReady());
        this.branchReadyLabel = this.add
          .text(width / 2 + 160, height - 64, '[R] READY 토글 (0/2)', {
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#9cffbe',
          })
          .setOrigin(0.5);
        this.branchContainer.add([this.branchReadyBtn, this.branchReadyLabel]);
      }

      const hint = this.add
        .text(
          width / 2,
          height - 22,
          isStage5
            ? 'Enter / J / Z / Space / 클릭: STAGE 5 최종 결전 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기'
            : isStage4
              ? 'Enter / J / Z / Space / 클릭: STAGE 4 첨탑 다리 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기'
              : 'Enter / J / Z / Space / 클릭: STAGE 3 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기',
          {
            fontSize: '10.5px',
            color: '#cbb8c4',
          }
        )
        .setOrigin(0.5);

      this.branchContainer.add([
        title,
        mapGfx,
        mapTag,
        this.stage3Card,
        preview,
        bossSp,
        badge,
        sTitle,
        sBoss,
        sDesc,
        this.backShopBtn,
        this.backShopLabel,
        hint,
      ]);
      return;
    }

    const title = this.add
      .text(width / 2, 108, 'STAGE 2 분기 선택 — CHOOSE YOUR PATH', {
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffe49e',
        stroke: '#290912',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    const mapGfx = this.add.graphics();
    mapGfx.lineStyle(2, 0xd4a454, 0.85);
    mapGfx.lineBetween(width / 2, 134, width / 2, 148);
    mapGfx.lineBetween(width / 2 - 200, 148, width / 2 + 200, 148);
    mapGfx.lineBetween(width / 2 - 200, 148, width / 2 - 200, 162);
    mapGfx.lineBetween(width / 2 + 200, 148, width / 2 + 200, 162);

    const mapTag = this.add
      .text(width / 2, 133, 'STAGE 1 대성당 (CLEAR)', {
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: '#ffd98a',
        backgroundColor: '#1b0d1f',
        padding: { x: 8, y: 2 },
      })
      .setOrigin(0.5);

    this.branchContainer.add([title, mapGfx, mapTag]);

    const cardW = 396;
    const cardH = 266;
    const leftX = width / 2 - 210;
    const rightX = width / 2 + 210;
    const cardY = 298;

    this.routeACard = this.add
      .rectangle(leftX, cardY, cardW, cardH, 0x0f1a29, 0.95)
      .setStrokeStyle(3, 0x4cf0ff)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        if (this.branchFocusIdx !== 0) {
          this.branchFocusIdx = 0;
          soundEngine.playMenuTick();
          this.refreshBranchVisuals();
        }
      })
      .on('pointerdown', () => {
        if (coopManager.isCoop()) {
          this.castBranchVote('stage2a');
        } else {
          this.launchStage('stage2a');
        }
      });

    const aPreviewKey = hasExternalBackground(this, 'stage2a')
      ? getExternalBackgroundKey('stage2a')
      : 'bg_2a_mid';
    const aPreview = this.add.image(leftX, cardY - 62, aPreviewKey).setDisplaySize(366, 98).setAlpha(0.82);
    const resolvedOssian = resolveFighterSprite(this, 'enemy_ossian');
    const aBossScale = resolvedOssian.isExternal
      ? (108 / Math.max(1, resolvedOssian.displayHeight)) * resolvedOssian.scale
      : 0.68 * resolvedOssian.scale;
    const aBoss = this.add
      .sprite(leftX + 106, cardY - 14, resolvedOssian.textureKey, 0)
      .setOrigin(resolvedOssian.originX, resolvedOssian.originY)
      .setScale(aBossScale)
      .setFlipX(resolvedOssian.defaultFacing === 1);
    if (!resolvedOssian.isSingleFrame && this.anims.exists(`${resolvedOssian.textureKey}_idle`)) {
      aBoss.play(`${resolvedOssian.textureKey}_idle`);
    }
    const aBadge = this.add.text(leftX - 178, cardY - 118, '◀ LEFT ROUTE  ·  난이도 ★★☆', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#7ef2ff',
    });
    const aTitle = this.add.text(leftX - 178, cardY - 10, 'STAGE 2A · 지하 납골당', {
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#d4fcff',
    });
    const aEn = this.add.text(leftX - 178, cardY + 14, 'THE CATACOMBS  |  BOSS: 심연의 백골 비홀더 오시안', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#72d4e8',
    });
    const aDesc = this.add.text(
      leftX - 178,
      cardY + 34,
      [
        '• 기믹: 납골당 암흑 시야(성화 화로 3개 점화로 해제!) + 해골 낙석 돌파전',
        '• 함정 연동: 바닥 가시 & 저주진에 적을 밀어 넣어 함정 대미지 가능!',
        '• 비인간형 보스: 부유 비홀더 — 마법 면역(반마법) · 석화 시선!',
        '• 특징: 비홀더는 마법·성수·스크롤 면역 — 물리 콤보 & 투척 단검으로 공략!',
      ].join('\n'),
      {
        fontSize: '10.5px',
        color: '#cde3ed',
        lineSpacing: 5,
      }
    );

    this.routeBCard = this.add
      .rectangle(rightX, cardY, cardW, cardH, 0x240b16, 0.95)
      .setStrokeStyle(3, 0xff4d6d)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        if (this.branchFocusIdx !== 1) {
          this.branchFocusIdx = 1;
          soundEngine.playMenuTick();
          this.refreshBranchVisuals();
        }
      })
      .on('pointerdown', () => {
        if (coopManager.isCoop()) {
          this.castBranchVote('stage2b');
        } else {
          this.launchStage('stage2b');
        }
      });

    const bPreviewKey = hasExternalBackground(this, 'stage2b')
      ? getExternalBackgroundKey('stage2b')
      : 'bg_2b_mid';
    const bPreview = this.add.image(rightX, cardY - 62, bPreviewKey).setDisplaySize(366, 98).setAlpha(0.84);
    const useArachnePreview = this.textures.exists('boss_preview_carmilla_arachne');
    const resolvedCarmilla = useArachnePreview ? null : resolveFighterSprite(this, 'enemy_carmilla');
    const bBoss = useArachnePreview
      ? this.add
          .image(rightX + 106, cardY - 62, 'boss_preview_carmilla_arachne')
          .setOrigin(0.5, 0.5)
          .setScale(0.68)
      : this.add
          .sprite(rightX + 106, cardY - 14, resolvedCarmilla!.textureKey, 0)
          .setOrigin(resolvedCarmilla!.originX, resolvedCarmilla!.originY)
          .setScale(
            resolvedCarmilla!.isExternal
              ? (108 / Math.max(1, resolvedCarmilla!.displayHeight)) * resolvedCarmilla!.scale
              : 0.68 * resolvedCarmilla!.scale
          )
          .setFlipX(resolvedCarmilla!.defaultFacing === 1);
    if (!useArachnePreview && resolvedCarmilla && !resolvedCarmilla.isSingleFrame && this.anims.exists(`${resolvedCarmilla.textureKey}_idle`)) {
      (bBoss as Phaser.GameObjects.Sprite).play(`${resolvedCarmilla.textureKey}_idle`);
    }
    const bBadge = this.add.text(rightX - 178, cardY - 118, 'RIGHT ROUTE ▶  ·  난이도 ★★★', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ff96aa',
    });
    const bTitle = this.add.text(rightX - 178, cardY - 10, 'STAGE 2B · 핏빛 수도원', {
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#ffe0e6',
    });
    const bEn = this.add.text(rightX - 178, cardY + 14, 'CRIMSON CLOISTER  |  BOSS: 혈거미 여왕 카밀라', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#ffd066',
    });
    const bDesc = this.add.text(
      rightX - 178,
      cardY + 34,
      [
        '• 기믹: 적월의 피 제단 파괴전 + 사슬 절단 샹들리에 낙하 강타!',
        '• 적군: 핏빛 기사(방패 가드), 지옥 사냥개, 흡혈박쥐, 광신도',
        '• 보스 변신: 1P 적월 대주교 → 2P 거대 혈거미 여왕 「블러드 아라크네」!',
        '• 특징: 고난이도 돌파 보상 — 풍성한 마법 스크롤 & 고득점!',
      ].join('\n'),
      {
        fontSize: '10.5px',
        color: '#edd4dc',
        lineSpacing: 5,
      }
    );

    const isCoop = coopManager.isCoop();
    const backX = isCoop ? width / 2 - 165 : width / 2;
    this.backShopBtn = this.add
      .rectangle(backX, height - 64, 265, 40, 0x1b1124, 0.95)
      .setStrokeStyle(2, 0x7c5b75)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        if (this.branchFocusIdx !== 2) {
          this.branchFocusIdx = 2;
          soundEngine.playMenuTick();
          this.refreshBranchVisuals();
        }
      })
      .on('pointerdown', () => this.setMode('shop'));

    this.backShopLabel = this.add
      .text(backX, height - 64, '← 행상인 상점으로 돌아가기 [Esc]', {
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#dfd0e6',
      })
      .setOrigin(0.5);

    if (isCoop) {
      this.routeAVoteBadge = this.add
        .text(leftX + 178, cardY - 118, '투표: 0표', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#8cf2ff',
          backgroundColor: 'rgba(10, 24, 38, 0.9)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(1, 0);

      this.routeBVoteBadge = this.add
        .text(rightX + 178, cardY - 118, '투표: 0표', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ff96aa',
          backgroundColor: 'rgba(38, 10, 22, 0.9)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(1, 0);

      this.voteDecisionBanner = this.add
        .text(width / 2, 154, '다수결 투표 (동률 시 호스트 선택 우선) · 전원 READY 시 출정!', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe680',
          backgroundColor: 'rgba(28, 12, 34, 0.92)',
          padding: { x: 10, y: 2 },
        })
        .setOrigin(0.5);

      this.branchReadyBtn = this.add
        .rectangle(width / 2 + 165, height - 64, 280, 40, 0x163226, 0.96)
        .setStrokeStyle(2.5, 0x6effa8)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.toggleCoopReady());
      this.branchReadyLabel = this.add
        .text(width / 2 + 165, height - 64, '[R] READY 토글 (0/2)', {
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#9cffbe',
        })
        .setOrigin(0.5);

      this.branchContainer.add([
        this.routeAVoteBadge,
        this.routeBVoteBadge,
        this.voteDecisionBanner,
        this.branchReadyBtn,
        this.branchReadyLabel,
      ]);
    }

    const hint = this.add
      .text(width / 2, height - 22, '←/→ 루트 선택  |  Enter / J / Z / Space / 클릭: 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기', {
        fontSize: '10.5px',
        color: '#cbb8c4',
      })
      .setOrigin(0.5);

    this.branchContainer.add([
      this.routeACard,
      aPreview,
      aBoss,
      aBadge,
      aTitle,
      aEn,
      aDesc,
      this.routeBCard,
      bPreview,
      bBoss,
      bBadge,
      bTitle,
      bEn,
      bDesc,
      this.backShopBtn,
      this.backShopLabel,
      hint,
    ]);
  }

  private setMode(next: 'shop' | 'branch'): void {
    this.mode = next;
    this.shopContainer.setVisible(next === 'shop');
    this.branchContainer.setVisible(next === 'branch');
    soundEngine.playMenuOpen();
    this.refreshShopVisuals();
    this.refreshBranchVisuals();
  }

  private getSlotCount(id: RingItemId): number {
    return this.carryover.ringSlots.find((s) => s.id === id)?.count ?? 0;
  }

  private getSlotMax(id: RingItemId): number {
    const cls = CLASS_MAP[this.carryover.classId];
    return createInitialRingSlots(cls).find((s) => s.id === id)?.maxCount ?? 5;
  }

  private addRingSlotCount(id: RingItemId, delta: number): boolean {
    const max = this.getSlotMax(id);
    let slot = this.carryover.ringSlots.find((s) => s.id === id);
    if (!slot) {
      slot = { id, count: 0 };
      this.carryover.ringSlots.push(slot);
    }
    if (slot.count >= max) return false;
    slot.count = Math.min(max, slot.count + delta);
    return true;
  }

  private showToast(msg: string, color: string): void {
    this.toastText.setText(msg).setColor(color).setVisible(true).setAlpha(1);
    this.toastTimerMs = 1700;
  }

  private buyOffer(idx: number): void {
    const offer = this.getCurrentOffers()[idx];
    if (!offer) return;

    const skills = this.carryover.unlockedSkills ?? [];
    const weapons = this.carryover.ownedWeapons ?? ['iron_default'];

    // Handle Skill Tomes
    if (offer.skillId) {
      if (skills.includes(offer.skillId)) {
        soundEngine.playGuard(false);
        this.showToast('이미 습득한 필살기 비급입니다! (OWNED)', '#ffd066');
        return;
      }
      if (this.carryover.gold < offer.price) {
        soundEngine.playGuard(false);
        this.showToast(`골드가 부족합니다! (필요: ${offer.price} G)`, '#ff6b7a');
        return;
      }
      this.carryover.gold -= offer.price;
      this.carryover.unlockedSkills = [...skills, offer.skillId];
      soundEngine.playCoinBuy();
      soundEngine.playMagic();
      this.showToast(`${offer.titleKo} 습득 완료! (-${offer.price} G)`, '#7effa8');
      this.refreshStatusTexts();
      this.refreshShopVisuals();
      this.syncMyTransitionState();
      return;
    }

    // Handle Primary Weapons
    if (offer.weaponId) {
      const wId = offer.weaponId;
      const wName = getWeaponDisplayName(wId, this.carryover.classId);
      if (weapons.includes(wId)) {
        if (this.carryover.equippedWeaponId !== wId) {
          this.carryover.equippedWeaponId = wId;
          soundEngine.playWeaponEquip();
          this.showToast(`주무기 장착 변경: ${wName}`, WEAPON_MAP[wId].rarityHex);
          this.refreshStatusTexts();
          this.refreshShopVisuals();
          this.syncMyTransitionState();
        } else {
          this.showToast(`이미 장착 중인 무기입니다 (${wName})`, '#ffd066');
        }
        return;
      }
      if (this.carryover.gold < offer.price) {
        soundEngine.playGuard(false);
        this.showToast(`골드가 부족합니다! (필요: ${offer.price} G)`, '#ff6b7a');
        return;
      }
      this.carryover.gold -= offer.price;
      this.carryover.ownedWeapons = [...weapons, wId];
      this.carryover.equippedWeaponId = wId;
      soundEngine.playCoinBuy();
      soundEngine.playWeaponEquip();
      this.showToast(`${wName} 구매 & 장착 완료! (-${offer.price} G)`, WEAPON_MAP[wId].rarityHex);
      this.refreshStatusTexts();
      this.refreshShopVisuals();
      this.syncMyTransitionState();
      return;
    }

    if (this.carryover.gold < offer.price) {
      soundEngine.playGuard(false);
      this.showToast(`골드가 부족합니다! (필요: ${offer.price} G)`, '#ff6b7a');
      return;
    }

    if (offer.id === 'potion') {
      if (!this.addRingSlotCount('potion', 1)) {
        soundEngine.playGuard(false);
        this.showToast('치유 물약이 이미 최대 소지 수량입니다!', '#ffd066');
        return;
      }
    } else if (offer.id === 'holy_water') {
      if (!this.addRingSlotCount('holy_water', 2)) {
        soundEngine.playGuard(false);
        this.showToast('성수병이 이미 최대 소지 수량입니다!', '#ffd066');
        return;
      }
    } else if (offer.id === 'dagger') {
      if (!this.addRingSlotCount('dagger', 4)) {
        soundEngine.playGuard(false);
        this.showToast('투척 단검이 이미 최대 소지 수량입니다!', '#ffd066');
        return;
      }
    } else if (offer.id === 'magic_scroll') {
      if (!this.addRingSlotCount('magic_scroll', 1)) {
        soundEngine.playGuard(false);
        this.showToast('마법 스크롤이 이미 최대 소지 수량입니다!', '#ffd066');
        return;
      }
    } else if (offer.id === 'heal_50') {
      if (this.carryover.hp >= this.carryover.maxHp) {
        soundEngine.playGuard(false);
        this.showToast('이미 체력이 가득 차 있습니다!', '#ffd066');
        return;
      }
      this.carryover.hp = Math.min(this.carryover.maxHp, this.carryover.hp + 50);
      soundEngine.playHeal();
    } else if (offer.id === 'max_hp_boost') {
      const bought = this.carryover.hpUpgradesPurchased ?? 0;
      if (bought >= 2) {
        soundEngine.playGuard(false);
        this.showToast('체력 보강은 최대 2회까지만 구매할 수 있습니다!', '#ffd066');
        return;
      }
      this.carryover.hpUpgradesPurchased = bought + 1;
      this.carryover.maxHp += 15;
      this.carryover.hp = this.carryover.maxHp;
      soundEngine.playHeal();
    }

    this.carryover.gold -= offer.price;
    soundEngine.playCoinBuy();
    this.showToast(`${offer.titleKo} 구매 완료! (-${offer.price} G)`, '#7effa8');
    this.refreshStatusTexts();
    this.refreshShopVisuals();
    this.syncMyTransitionState();
  }

  private refreshStatusTexts(): void {
    const eqId = this.carryover.equippedWeaponId ?? 'iron_default';
    const wDef = WEAPON_MAP[eqId] ?? WEAPON_MAP.iron_default;
    const wName = getWeaponDisplayName(eqId, this.carryover.classId);
    const stunSk = getClassSkill(this.carryover.classId, 'stun_strike');
    const launchSk = getClassSkill(this.carryover.classId, 'rising_launcher');
    const skills = this.carryover.unlockedSkills ?? [];
    const skillTags = [
      skills.includes('stun_strike') ? stunSk.nameKo : null,
      skills.includes('rising_launcher') ? launchSk.nameKo : null,
    ].filter(Boolean);

    this.hpStatusText.setText(`HP ${this.carryover.hp} / ${this.carryover.maxHp}`);
    this.goldStatusText.setText(`GOLD ${this.carryover.gold.toLocaleString()} G`);
    this.invStatusText.setText(
      `단검 ×${this.getSlotCount('dagger')}  |  성수 ×${this.getSlotCount('holy_water')}  |  물약 ×${this.getSlotCount('potion')}  |  스크롤 ×${this.getSlotCount('magic_scroll')}`
    );
    this.gearStatusText
      .setText(
        `무기: ${wName} (+${wDef.atkBonus})   |   비급: ${skillTags.length > 0 ? skillTags.join(' · ') : '미습득'}`
      )
      .setColor(wDef.rarityHex);
  }

  private refreshShopVisuals(): void {
    const offers = this.getCurrentOffers();
    const boughtBoost = this.carryover.hpUpgradesPurchased ?? 0;
    const skills = this.carryover.unlockedSkills ?? [];
    const weapons = this.carryover.ownedWeapons ?? ['iron_default'];
    const eqWeapon = this.carryover.equippedWeaponId ?? 'iron_default';

    // Tab highlights
    const combatActive = this.activeTab === 'combat';
    this.combatTabBtn
      .setFillStyle(combatActive ? 0x3b152c : 0x180c20, 0.96)
      .setStrokeStyle(combatActive ? 2.5 : 1.5, combatActive ? 0xffd559 : 0x5c3c54);
    this.combatTabLabel.setColor(combatActive ? '#ffe699' : '#9e8b9c');

    this.supplyTabBtn
      .setFillStyle(!combatActive ? 0x3b152c : 0x180c20, 0.96)
      .setStrokeStyle(!combatActive ? 2.5 : 1.5, !combatActive ? 0xffd559 : 0x5c3c54);
    this.supplyTabLabel.setColor(!combatActive ? '#ffe699' : '#9e8b9c');

    this.cardNodes.forEach((node, i) => {
      const offer = offers[i];
      if (!offer) {
        node.container.setVisible(false);
        return;
      }
      node.container.setVisible(true);

      const focused = this.shopFocusIdx === i;
      const canAfford = this.carryover.gold >= offer.price;
      let ownedOrMax = false;
      let statusLabel = '';
      let priceLabel = `${offer.price} G`;
      let priceColor = canAfford ? '#ffe066' : '#ff6b7a';
      let statusColor = '#9ce6ff';

      const displayTitle = offer.weaponId
        ? `무기: ${getWeaponDisplayName(offer.weaponId, this.carryover.classId)}`
        : offer.titleKo;

      applyIconToImage(this, node.icon, offer.iconKey, 31, 0.95);
      node.iconBg.setStrokeStyle(1.5, offer.tint);
      const skillColorHex = offer.skillId
        ? getClassSkill(this.carryover.classId, offer.skillId).primaryHex
        : undefined;
      node.titleTxt
        .setText(displayTitle)
        .setColor(offer.weaponId ? WEAPON_MAP[offer.weaponId].rarityHex : skillColorHex ?? '#fff1d6');
      node.descTxt.setText(offer.descKo);

      if (offer.skillId) {
        ownedOrMax = skills.includes(offer.skillId);
        const clsName = CLASS_MAP[this.carryover.classId].nameKo;
        statusLabel = ownedOrMax ? '습득 완료 · 영구 언락' : `${clsName} 전용 비급 (구매 시 영구 해금)`;
        statusColor = ownedOrMax ? '#7effa8' : skillColorHex ?? '#ffe082';
        if (ownedOrMax) {
          priceLabel = 'OWNED';
          priceColor = '#7effa8';
        }
      } else if (offer.weaponId) {
        const isOwned = weapons.includes(offer.weaponId);
        const isEquipped = eqWeapon === offer.weaponId;
        ownedOrMax = isOwned;
        statusLabel = isEquipped
          ? '★ 현재 장착 중 (링 메뉴 교체 가능)'
          : isOwned
            ? '보유 중 (클릭/Enter로 즉시 장착)'
            : `등급: ${WEAPON_MAP[offer.weaponId].rarityLabel}`;
        statusColor = isEquipped ? '#7effa8' : isOwned ? '#9ce6ff' : WEAPON_MAP[offer.weaponId].rarityHex;
        if (isOwned) {
          priceLabel = isEquipped ? 'EQUIP' : 'OWNED';
          priceColor = '#7effa8';
        }
      } else if (
        offer.id === 'potion' ||
        offer.id === 'holy_water' ||
        offer.id === 'dagger' ||
        offer.id === 'magic_scroll'
      ) {
        const cur = this.getSlotCount(offer.id);
        const max = this.getSlotMax(offer.id);
        ownedOrMax = cur >= max;
        statusLabel = `보유: ${cur}/${max}${ownedOrMax ? ' (MAX)' : ''}`;
        statusColor = ownedOrMax ? '#8e7c8c' : '#9ce6ff';
        if (ownedOrMax) {
          priceLabel = 'MAX';
          priceColor = '#7d6c7a';
        }
      } else if (offer.id === 'heal_50') {
        ownedOrMax = this.carryover.hp >= this.carryover.maxHp;
        statusLabel = ownedOrMax ? 'HP 가득 참' : `현재 HP: ${this.carryover.hp}/${this.carryover.maxHp}`;
        statusColor = ownedOrMax ? '#8e7c8c' : '#9ce6ff';
        if (ownedOrMax) {
          priceLabel = 'MAX';
          priceColor = '#7d6c7a';
        }
      } else {
        ownedOrMax = boughtBoost >= 2;
        statusLabel = `강화 횟수: ${boughtBoost}/2${ownedOrMax ? ' (MAX)' : ''}`;
        statusColor = ownedOrMax ? '#8e7c8c' : '#9ce6ff';
        if (ownedOrMax) {
          priceLabel = 'MAX';
          priceColor = '#7d6c7a';
        }
      }

      node.countTxt.setText(statusLabel).setColor(statusColor);
      node.priceTxt.setText(priceLabel).setColor(priceColor);
      node.card
        .setFillStyle(focused ? 0x31152f : 0x180d21, 0.95)
        .setStrokeStyle(focused ? 3 : 1.5, focused ? 0xffd559 : 0x5c3c54);
    });

    const proceedIdx = offers.length;
    const proceedFocused = this.shopFocusIdx === proceedIdx;
    this.proceedBtn
      .setFillStyle(proceedFocused ? 0x541b32 : 0x301020, 0.96)
      .setStrokeStyle(proceedFocused ? 3.5 : 2, proceedFocused ? 0xffe066 : 0xa66e46);
    this.proceedLabel.setColor(proceedFocused ? '#fff2a8' : '#e6c8a8');
  }

  private refreshBranchVisuals(): void {
    const aSel = this.branchFocusIdx === 0;
    const bSel = this.branchFocusIdx === 1;
    const backSel = this.branchFocusIdx === 2;

    if (this.stage3Card) {
      const isStage5 = this.nextDestination === 'stage5';
      const isStage4 = this.nextDestination === 'stage4';
      this.stage3Card
        .setFillStyle(
          aSel
            ? isStage5
              ? 0x351038
              : isStage4
                ? 0x16304f
                : 0x3b1410
            : isStage5
              ? 0x1e091f
              : isStage4
                ? 0x0d1b2e
                : 0x240d0c,
          0.96
        )
        .setStrokeStyle(
          aSel ? 4 : 2,
          aSel
            ? isStage5
              ? 0xff5e8a
              : isStage4
                ? 0x7ef2ff
                : 0xffc852
            : isStage5
              ? 0x8c244f
              : isStage4
                ? 0x386680
                : 0x8c3b20
        );
    }

    if (this.routeACard) {
      this.routeACard
        .setFillStyle(aSel ? 0x142b42 : 0x0f1a29, 0.96)
        .setStrokeStyle(aSel ? 4 : 2, aSel ? 0x6ef2ff : 0x386680);
    }

    if (this.routeBCard) {
      this.routeBCard
        .setFillStyle(bSel ? 0x3b1022 : 0x240b16, 0.96)
        .setStrokeStyle(bSel ? 4 : 2, bSel ? 0xffd066 : 0x8a2c44);
    }

    this.backShopBtn
      .setFillStyle(backSel ? 0x321d42 : 0x1b1124, 0.96)
      .setStrokeStyle(backSel ? 3 : 1.5, backSel ? 0xd4a8ff : 0x6e5078);
    this.backShopLabel.setColor(backSel ? '#ffffff' : '#d6c4dc');
  }

  private launchStage(target: Extract<StageId, 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage5'>): void {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    const sceneKey =
      target === 'stage2a'
        ? 'Stage2AScene'
        : target === 'stage2b'
          ? 'Stage2BScene'
          : target === 'stage5'
            ? 'Stage5Scene'
            : target === 'stage4'
              ? 'Stage4Scene'
              : 'Stage3Scene';
    this.scene.start(sceneKey, {
      stageId: target,
      classId: this.carryover.classId,
      carryover: this.carryover,
    });
  }

  // ==================== CO-OP SHOP READY & BRANCH VOTING ====================

  private setupCoopTransitionSync(): void {
    this.coopUnsubs = [];
    if (!coopManager.isCoop()) return;

    if (coopManager.isHost()) {
      for (const m of coopManager.getMembers()) {
        const c = coopManager.partyCarryovers[m.slot] ?? this.carryover;
        this.hostMemberStates.set(m.slot, {
          ready: false,
          vote: this.nextDestination === 'stage2_branch' ? 'stage2a' : undefined,
          carryover: { ...c, ringSlots: c.ringSlots.map((s) => ({ ...s })) },
        });
      }
      this.hostMemberStates.set(coopManager.mySlot, {
        ready: this.myReady,
        vote: this.myVote,
        carryover: this.carryover,
      });

      this.coopUnsubs.push(
        coopManager.on('from_guest', ({ fromSlot, payload }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          if (payload.kind !== 'transition_state') return;
          this.hostMemberStates.set(fromSlot, {
            ready: payload.ready,
            vote: payload.vote,
            carryover: payload.carryover,
          });
          coopManager.partyCarryovers[fromSlot] = payload.carryover;
          this.hostBroadcastAndCheckLaunch();
        }),
        coopManager.on('member_left', ({ slot }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          this.hostMemberStates.delete(slot);
          this.showToast(`P${slot + 1} 님이 퇴장했습니다. 남은 인원으로 진행합니다.`, '#ffb870');
          this.hostBroadcastAndCheckLaunch();
        })
      );

      this.hostBroadcastAndCheckLaunch();
    } else if (coopManager.isGuest()) {
      this.coopUnsubs.push(
        coopManager.on('from_host', ({ payload }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          if (payload.kind === 'transition_sync') {
            this.syncedMembers = payload.members;
            this.syncedDecision = payload.decision;
            this.refreshCoopBanner();
          } else if (payload.kind === 'transition_launch') {
            coopManager.partyCarryovers = payload.partyCarryovers;
            const myCarry = payload.partyCarryovers[coopManager.mySlot];
            if (myCarry) this.carryover = myCarry;
            const target = payload.stageId as Extract<StageId, 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage5'>;
            this.launchStage(target);
          } else if (payload.kind === 'return_title') {
            this.transitioning = true;
            coopManager.disconnectToSolo(payload.reason);
            this.scene.start('TitleScene');
          }
        }),
        coopManager.on('host_left', ({ reason }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          this.transitioning = true;
          coopManager.disconnectNotice = reason;
          this.scene.start('TitleScene');
        })
      );
      this.syncMyTransitionState();
    }
  }

  public castBranchVote(branch: Stage2BranchId): void {
    if (!coopManager.isCoop() || this.nextDestination !== 'stage2_branch') return;
    this.myVote = branch;
    soundEngine.playMenuTick();
    this.showToast(
      branch === 'stage2a' ? '투표 완료: STAGE 2A (지하 납골당)' : '투표 완료: STAGE 2B (핏빛 수도원)',
      branch === 'stage2a' ? '#8cf2ff' : '#ff96aa'
    );
    this.syncMyTransitionState();
  }

  public toggleCoopReady(): void {
    if (!coopManager.isCoop() || this.transitioning) return;
    this.myReady = !this.myReady;
    soundEngine.playMenuOpen();
    this.showToast(
      this.myReady ? '✓ READY 완료! 전원 준비 시 출정합니다.' : 'READY 해제 (장비 정비 중)',
      this.myReady ? '#7effa8' : '#ffd066'
    );
    this.syncMyTransitionState();
  }

  private syncMyTransitionState(): void {
    if (!coopManager.isCoop() || this.transitioning) return;
    coopManager.partyCarryovers[coopManager.mySlot] = this.carryover;
    if (coopManager.isHost()) {
      this.hostMemberStates.set(coopManager.mySlot, {
        ready: this.myReady,
        vote: this.myVote,
        carryover: this.carryover,
      });
      this.hostBroadcastAndCheckLaunch();
    } else if (coopManager.isGuest()) {
      coopManager.sendToHost({
        kind: 'transition_state',
        ready: this.myReady,
        vote: this.myVote,
        carryover: this.carryover,
      });
      this.refreshCoopBanner();
    }
  }

  private hostBroadcastAndCheckLaunch(): void {
    if (!coopManager.isHost() || this.transitioning) return;
    const activeMembers = coopManager.getMembers();
    const activeSlots = activeMembers.map((m) => m.slot);

    const votes: Record<number, Stage2BranchId | undefined> = {};
    const statusList: TransitionMemberStatus[] = activeMembers.map((m) => {
      const st = this.hostMemberStates.get(m.slot);
      const carry = st?.carryover ?? coopManager.partyCarryovers[m.slot] ?? this.carryover;
      const vote = this.nextDestination === 'stage2_branch' ? st?.vote ?? 'stage2a' : undefined;
      votes[m.slot] = vote;
      return {
        slot: m.slot,
        name: m.name,
        classId: m.classId,
        ready: st?.ready ?? false,
        vote,
        gold: carry.gold,
        hp: carry.hp,
        maxHp: carry.maxHp,
      };
    });

    const decision =
      this.nextDestination === 'stage2_branch'
        ? decideStage2Branch(votes, activeSlots, coopManager.getHostSlot())
        : undefined;

    this.syncedMembers = statusList;
    this.syncedDecision = decision;

    const syncMsg: TransitionSyncPayload = {
      kind: 'transition_sync',
      nextDestination: this.nextDestination,
      fromStageId: this.fromStageId,
      members: statusList,
      decision,
    };
    coopManager.broadcastFromHost(syncMsg);
    this.refreshCoopBanner();

    const allReady = activeSlots.length > 0 && statusList.every((m) => m.ready);
    if (allReady) {
      const targetStage: Extract<StageId, 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage5'> =
        this.nextDestination === 'stage2_branch'
          ? decision?.winner ?? 'stage2a'
          : this.nextDestination === 'stage5'
            ? 'stage5'
            : this.nextDestination === 'stage4'
              ? 'stage4'
              : 'stage3';

      const partyCarryovers: Record<number, CarryoverState> = {};
      for (const m of activeMembers) {
        const st = this.hostMemberStates.get(m.slot);
        partyCarryovers[m.slot] = st?.carryover ?? coopManager.partyCarryovers[m.slot] ?? this.carryover;
      }
      coopManager.partyCarryovers = partyCarryovers;

      coopManager.broadcastFromHost({
        kind: 'transition_launch',
        stageId: targetStage,
        partyCarryovers,
      });
      this.launchStage(targetStage);
    }
  }

  private refreshCoopBanner(): void {
    if (!coopManager.isCoop()) return;
    const total = Math.max(1, this.syncedMembers.length || coopManager.getMembers().length);
    const readyCount = this.syncedMembers.filter((m) => m.ready).length;

    if (this.coopReadyBannerText) {
      const pills = this.syncedMembers
        .map((m) => {
          const pTag = m.slot === 0 ? 'P1★' : `P${m.slot + 1}`;
          const voteTag = m.vote ? (m.vote === 'stage2a' ? '·2A' : '·2B') : '';
          return `${pTag}[${m.ready ? 'READY' : '대기'}${voteTag}]`;
        })
        .join('  ');
      this.coopReadyBannerText.setText(`READY ${readyCount}/${total}   |   ${pills || '동기화 중...'}`);
    }

    const btnText = this.myReady
      ? `✓ READY 완료 (${readyCount}/${total}) [R 취소]`
      : `[R] READY (${readyCount}/${total})`;

    if (this.shopReadyBtn && this.shopReadyLabel) {
      this.shopReadyBtn
        .setFillStyle(this.myReady ? 0x1d5235 : 0x162b22, 0.96)
        .setStrokeStyle(this.myReady ? 3 : 2, this.myReady ? 0x7effa8 : 0x52a878);
      this.shopReadyLabel.setText(btnText).setColor(this.myReady ? '#d8ffe6' : '#9cffbe');
    }
    if (this.branchReadyBtn && this.branchReadyLabel) {
      this.branchReadyBtn
        .setFillStyle(this.myReady ? 0x1d5235 : 0x162b22, 0.96)
        .setStrokeStyle(this.myReady ? 3 : 2, this.myReady ? 0x7effa8 : 0x52a878);
      this.branchReadyLabel.setText(btnText).setColor(this.myReady ? '#d8ffe6' : '#9cffbe');
    }

    if (this.nextDestination === 'stage2_branch') {
      const votersA = this.syncedMembers.filter((m) => m.vote === 'stage2a').map((m) => (m.slot === 0 ? 'P1★' : `P${m.slot + 1}`));
      const votersB = this.syncedMembers.filter((m) => m.vote === 'stage2b').map((m) => (m.slot === 0 ? 'P1★' : `P${m.slot + 1}`));
      this.routeAVoteBadge?.setText(`투표: ${votersA.length}표${votersA.length ? ` (${votersA.join(',')})` : ''}`);
      this.routeBVoteBadge?.setText(`투표: ${votersB.length}표${votersB.length ? ` (${votersB.join(',')})` : ''}`);
      if (this.voteDecisionBanner && this.syncedDecision) {
        const d = this.syncedDecision;
        const winLabel = d.winner === 'stage2a' ? 'STAGE 2A · 지하 납골당' : 'STAGE 2B · 핏빛 수도원';
        const reason = d.isTie ? '동률 → 호스트 선택 우선!' : `다수결 (${d.votesA}:${d.votesB})`;
        this.voteDecisionBanner.setText(`현재 결정 예정: ${winLabel}  [${reason}]  ·  READY ${readyCount}/${total}`);
      }
    }
  }

  public getTransitionDebugState(): Record<string, unknown> {
    return {
      sceneKey: this.scene.key,
      mode: this.mode,
      coopMode: coopManager.mode,
      mySlot: coopManager.mySlot,
      nextDestination: this.nextDestination,
      myReady: this.myReady,
      myVote: this.myVote,
      gold: this.carryover.gold,
      readyCount: this.syncedMembers.filter((m) => m.ready).length,
      totalCount: this.syncedMembers.length,
      members: this.syncedMembers,
      decision: this.syncedDecision,
    };
  }

  private toggleCrt(): void {
    const next = !Boolean(this.registry.get('crtEnabled'));
    this.registry.set('crtEnabled', next);
    const fx = getArcadePostFX(this.cameras.main);
    if (fx) fx.crtEnabled = next;
    soundEngine.playMenuTick();
  }

  public override update(time: number, rawDelta: number): void {
    if (this.transitioning) return;
    const dtMs = Math.min(rawDelta, 50);
    const snap = this.inputMgr.sample(time);

    if (snap.crtTogglePressed) this.toggleCrt();
    if (snap.muteTogglePressed) soundEngine.toggleMute();

    if (this.toastTimerMs > 0) {
      this.toastTimerMs -= dtMs;
      if (this.toastTimerMs <= 0) {
        this.toastText.setVisible(false);
      }
    }

    if (this.inputLockMs > 0) {
      this.inputLockMs = Math.max(0, this.inputLockMs - dtMs);
      return;
    }

    if (this.navCooldownMs > 0) {
      this.navCooldownMs = Math.max(0, this.navCooldownMs - dtMs);
    }

    if (coopManager.isCoop() && this.keyR && Phaser.Input.Keyboard.JustDown(this.keyR)) {
      this.toggleCoopReady();
    }

    if (this.mode === 'shop') {
      if (snap.quickSlotPressed === 1 || snap.ringPrevPressed) {
        this.switchTab('combat');
      } else if (snap.quickSlotPressed === 2 || snap.ringNextPressed) {
        this.switchTab('supply');
      }

      const offers = this.getCurrentOffers();
      const proceedIdx = offers.length;

      if (this.navCooldownMs <= 0) {
        if (snap.moveX !== 0 && this.shopFocusIdx < proceedIdx) {
          const sibling = this.shopFocusIdx % 2 === 0 ? this.shopFocusIdx + 1 : this.shopFocusIdx - 1;
          if (sibling < proceedIdx) {
            this.shopFocusIdx = sibling;
            soundEngine.playMenuTick();
            this.refreshShopVisuals();
            this.navCooldownMs = 165;
          }
        } else if (snap.moveY > 0) {
          if (this.shopFocusIdx === proceedIdx) {
            this.shopFocusIdx = 0;
          } else if (this.shopFocusIdx + 2 < proceedIdx) {
            this.shopFocusIdx += 2;
          } else {
            this.shopFocusIdx = proceedIdx;
          }
          soundEngine.playMenuTick();
          this.refreshShopVisuals();
          this.navCooldownMs = 165;
        } else if (snap.moveY < 0) {
          if (this.shopFocusIdx === proceedIdx) {
            this.shopFocusIdx = Math.max(0, proceedIdx - 1);
          } else if (this.shopFocusIdx >= 2) {
            this.shopFocusIdx -= 2;
          } else {
            this.shopFocusIdx = proceedIdx;
          }
          soundEngine.playMenuTick();
          this.refreshShopVisuals();
          this.navCooldownMs = 165;
        }
      }

      if (snap.confirmPressed) {
        if (this.shopFocusIdx === proceedIdx) {
          this.setMode('branch');
        } else {
          this.buyOffer(this.shopFocusIdx);
        }
      } else if (snap.ringTogglePressed || snap.cancelPressed) {
        this.setMode('branch');
      }
    } else {
      if (this.navCooldownMs <= 0) {
        if (this.nextDestination === 'stage3' || this.nextDestination === 'stage4' || this.nextDestination === 'stage5') {
          if (snap.moveY > 0 && this.branchFocusIdx !== 2) {
            this.branchFocusIdx = 2;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveY < 0 && this.branchFocusIdx === 2) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          }
        } else {
          if (snap.moveX < 0) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveX > 0) {
            this.branchFocusIdx = 1;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveY > 0) {
            this.branchFocusIdx = 2;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveY < 0 && this.branchFocusIdx === 2) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          }
        }
      }

      if (snap.confirmPressed) {
        if (this.branchFocusIdx === 2) {
          this.setMode('shop');
        } else if (coopManager.isCoop()) {
          if (this.nextDestination === 'stage2_branch') {
            this.castBranchVote(this.branchFocusIdx === 0 ? 'stage2a' : 'stage2b');
          } else {
            this.toggleCoopReady();
          }
        } else if (this.nextDestination === 'stage5') {
          this.launchStage('stage5');
        } else if (this.nextDestination === 'stage4') {
          this.launchStage('stage4');
        } else if (this.nextDestination === 'stage3') {
          this.launchStage('stage3');
        } else if (this.branchFocusIdx === 0) {
          this.launchStage('stage2a');
        } else {
          this.launchStage('stage2b');
        }
      } else if (snap.cancelPressed) {
        this.setMode('shop');
      }
    }
  }
}
