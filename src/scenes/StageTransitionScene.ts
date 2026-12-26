import Phaser from 'phaser';
import type { CarryoverState, StageDestination, StageId } from '../types/game';
import { STAGE_DEFS } from '../data/stages';
import { MerchantStall } from '../graphics/shop/MerchantStall';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { coopManager } from '../net/CoopManager';
import {
  BranchVoteResult,
  decideBranch,
  journeyRoutes,
  StageBranchId,
  TransitionMemberStatus,
  TransitionSyncPayload,
} from '../net/CoopProtocol';

import {
  MERCHANTS,
  forgeCoreShard,
  merchantStage,
  nextStall,
  prepareShopState,
  purchaseOffer,
  quoteOffer,
  shopCatalog,
  talkToMerchant,
  type MerchantStage,
  type ShopOffer,
  type ShopTab,
} from '../data/merchant';

export class StageTransitionScene extends Phaser.Scene {
  private carryover!: CarryoverState;
  private nextDestination: StageDestination = 'stage2_branch';
  private catalog!: Record<ShopTab, ShopOffer[]>;
  private browsing = false;
  private fromStageId: MerchantStage = 'stage1';
  private inputMgr!: InputManager;
  private mode: 'shop' | 'branch' = 'shop';
  private activeTab: ShopTab = 'combat';
  private shopFocusIdx = 0; // 0..(offers.length-1) = offers, offers.length = proceed button
  private branchFocusIdx: 0 | 1 | 2 = 0; // 0–1 are routes, 2 returns to the shop
  private inputLockMs = 0;
  private navCooldownMs = 0;
  private transitioning = false;
  private keyR?: Phaser.Input.Keyboard.Key;

  // Co-op Shop / Ready / Voting state
  private myReady = false;
  private myVote: StageBranchId | undefined = undefined;
  private coopUnsubs: Array<() => void> = [];
  private hostMemberStates = new Map<number, { ready: boolean; vote?: StageBranchId; carryover: CarryoverState }>();
  private syncedMembers: TransitionMemberStatus[] = [];
  private syncedDecision?: BranchVoteResult;
  private stall!: MerchantStall;
  private toastTimerMs = 0;
  private talkTurn = 0;

  constructor() {
    super('StageTransitionScene');
  }

  public init(data?: {
    carryover?: CarryoverState;
    nextDestination?: StageDestination;
    fromStageId?: StageId;
    preview?: MerchantStage;
  }): void {
    this.browsing = !coopManager.isCoop() && !data?.fromStageId && !data?.nextDestination;
    this.fromStageId = merchantStage(this.browsing ? data?.preview : data?.fromStageId);
    this.nextDestination = data?.nextDestination ?? MERCHANTS[this.fromStageId].destination;
    const myCoopCarry = coopManager.isCoop() ? coopManager.partyCarryovers[coopManager.mySlot] : undefined;
    const incoming = myCoopCarry ?? data?.carryover;
    const fallbackClassId = coopManager.isCoop() ? (coopManager.getMyMember()?.classId ?? 'paladin') : 'paladin';
    this.carryover = prepareShopState(incoming, fallbackClassId);
  }

  private getCurrentOffers(): ShopOffer[] {
    return this.catalog[this.activeTab];
  }

  private get defaultVote() {
    const routes = journeyRoutes(this.nextDestination);
    return routes.length === 2 ? routes[0] : undefined;
  }

  public create(): void {
    const forging = this.fromStageId === 'stage3' && this.carryover.ignisGear === 'core_shard';
    if (forging) this.carryover = forgeCoreShard(this.carryover);
    this.inputMgr = new InputManager(this);
    this.catalog = shopCatalog(this.fromStageId, this.carryover.classId);
    this.mode = 'shop';
    this.activeTab = 'combat';
    this.shopFocusIdx = 0;
    this.branchFocusIdx = 0;
    this.inputLockMs = 300;
    this.navCooldownMs = 0;
    this.transitioning = false;
    this.toastTimerMs = 0;
    this.talkTurn = 0;
    this.myReady = false;
    this.myVote = this.defaultVote;
    this.hostMemberStates.clear();
    this.syncedMembers = [];
    this.syncedDecision = undefined;

    if (this.input.keyboard) {
      this.keyR = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
      const talkKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T);
      talkKey.on('down', this.talk, this);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => talkKey.off('down', this.talk, this));
    }

    soundEngine.playBgm('shop');
    this.stall = new MerchantStall(
      this.fromStageId,
      this.nextDestination,
      this.carryover.classId,
      this.browsing,
      coopManager.isCoop(),
      {
        talk: () => this.talk(),
        endTalk: () => this.endTalk(),
        tab: (tab) => this.switchTab(tab),
        browse: (dir) => this.browseMerchant(dir),
        focus: (index) => this.focus(index),
        confirm: () => this.confirm(),
        ready: () => this.toggleCoopReady(),
        title: () => {
          if (this.browsing && !this.transitioning) {
            this.transitioning = true;
            this.scene.start('TitleScene');
          }
        },
      }
    );
    this.stall.crt(Boolean(this.registry.get('crtEnabled')));
    this.setupCoopTransitionSync();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const u of this.coopUnsubs) u();
      this.coopUnsubs = [];
      this.stall.destroy();
      this.inputMgr.destroy();
      this.game.canvas.focus({ preventScroll: true });
    });

    this.stall.hero(this.carryover);
    this.setMode('shop');
    if (forging) {
      this.stall.forgeReward(this.carryover);
      soundEngine.playTreasureFanfare();
    }
    this.refreshCoopBanner();
  }

  private talk(): void {
    if (this.transitioning || this.mode !== 'shop') return;
    this.toastTimerMs = 0;
    this.stall.notice('');
    const story = talkToMerchant(this.fromStageId, this.talkTurn, this.carryover);
    this.talkTurn = story.turn;
    this.stall.dialogue(story);
    if (story.grant) {
      this.carryover = story.state;
      this.stall.hero(this.carryover, true);
      soundEngine.playTreasureFanfare();
      this.syncMyTransitionState();
    } else if (story.turn === 1) soundEngine.playMenuOpen();
    else soundEngine.playMenuTick();
  }

  private endTalk(): void {
    if (!this.talkTurn) return;
    this.talkTurn = 0;
    this.stall.dialogue();
  }

  // Keep pointer, keyboard and gamepad on the same selection and purchase path.
  private focus(index: number): void {
    if (this.transitioning) return;
    if (this.mode === 'shop') {
      if (this.shopFocusIdx === index) return;
      this.shopFocusIdx = index;
      this.refreshShopVisuals();
    } else {
      if (this.branchFocusIdx === index || (index !== 0 && index !== 1 && index !== 2)) return;
      this.branchFocusIdx = index;
      this.stall.branchFocus(index);
    }
    soundEngine.playMenuTick();
  }

  private confirm(): void {
    if (this.transitioning) return;
    if (this.mode === 'shop') {
      if (this.shopFocusIdx === this.getCurrentOffers().length) this.setMode('branch');
      else this.buyOffer(this.shopFocusIdx);
      return;
    }
    if (this.branchFocusIdx === 2) return this.setMode('shop');
    const routes = journeyRoutes(this.nextDestination);
    if (routes.length === 1) {
      if (coopManager.isCoop()) {
        if (coopManager.isHost() && this.nextDestination === 'stage5') {
          this.stall.branchFocus(this.branchFocusIdx);
        }
        this.toggleCoopReady();
      } else if (this.nextDestination === 'stage5' && this.branchFocusIdx === 1) {
        this.launchDragonLair();
      } else {
        this.launchStage(routes[0]);
      }
      return;
    }
    const route = routes[this.branchFocusIdx];
    if (coopManager.isCoop()) this.castBranchVote(route);
    else this.launchStage(route);
  }

  private browseMerchant(direction: number): void {
    if (!this.browsing || this.transitioning || this.mode !== 'shop' || coopManager.isCoop()) return;
    this.transitioning = true;
    soundEngine.playMenuTick();
    this.scene.restart(nextStall(this.fromStageId, direction, this.carryover));
  }

  private switchTab(next: ShopTab): void {
    this.endTalk();
    if (this.activeTab === next) return;
    this.activeTab = next;
    this.shopFocusIdx = 0;
    soundEngine.playMenuTick();
    this.refreshShopVisuals();
  }

  private setMode(next: 'shop' | 'branch'): void {
    this.endTalk();
    this.mode = next;
    this.toastTimerMs = 0;
    this.stall.notice('');
    this.stall.mode(next);
    soundEngine.playMenuOpen();
    if (next === 'shop') this.refreshShopVisuals();
    else this.stall.branchFocus(this.branchFocusIdx);
  }

  private showToast(msg: string, color: string): void {
    this.stall.notice(msg, color);
    this.toastTimerMs = 1900;
  }

  private buyOffer(idx: number): void {
    const offer = this.getCurrentOffers()[idx];
    if (!offer || this.mode !== 'shop' || this.transitioning) return;
    this.endTalk();
    const result = purchaseOffer(this.carryover, offer);
    if (!result.ok) {
      soundEngine.playGuard(false);
      this.showToast(result.message, '#ffca72');
      return;
    }
    const spent = result.state.gold < this.carryover.gold;
    this.carryover = result.state;
    if (spent) soundEngine.playCoinBuy();
    if (offer.kind === 'weapon') soundEngine.playWeaponEquip();
    if (offer.kind === 'skill' || offer.kind === 'charm') soundEngine.playMagic();
    if (offer.kind === 'meal' || offer.kind === 'boost') soundEngine.playHeal();
    this.showToast(result.message, '#b6ebbf');
    this.stall.hero(this.carryover);
    this.refreshShopVisuals();
    this.syncMyTransitionState();
  }

  private refreshShopVisuals(): void {
    this.stall.stock(this.carryover, this.activeTab, this.getCurrentOffers(), this.shopFocusIdx);
  }

  private launchStage(target: StageId): void {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    this.scene.start(STAGE_DEFS[target].sceneKey, {
      stageId: target,
      classId: this.carryover.classId,
      carryover: this.carryover,
      difficulty: this.carryover.difficulty,
    });
  }

  private launchDragonLair(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    this.scene.start('DragonLairScene', {
      stageId: 'stage3',
      classId: this.carryover.classId,
      carryover: this.carryover,
      difficulty: this.carryover.difficulty,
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
          vote: this.defaultVote,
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
            this.launchStage(payload.stageId);
          } else if (payload.kind === 'launch_dragon_lair') {
            coopManager.partyCarryovers = payload.partyCarryovers;
            const myCarry = payload.partyCarryovers[coopManager.mySlot];
            if (myCarry) this.carryover = myCarry;
            this.launchDragonLair();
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

  public castBranchVote(branch: StageBranchId): void {
    const routes = journeyRoutes(this.nextDestination);
    if (!coopManager.isCoop() || !routes.some(route => route === branch)) return;
    this.myVote = branch;
    soundEngine.playMenuTick();
    this.showToast(
      STAGE_DEFS[branch].titleKo + '에 투표했습니다.',
      STAGE_DEFS[branch].bannerColor
    );
    this.syncMyTransitionState();
  }

  public toggleCoopReady(): void {
    if (!coopManager.isCoop() || this.transitioning) return;
    this.endTalk();
    this.myReady = !this.myReady;
    soundEngine.playMenuOpen();
    this.showToast(
      this.myReady ? '모두 준비하면 출발합니다.' : '준비를 취소했습니다.',
      this.myReady ? '#b6ebbf' : '#ffd066'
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

    const routes = journeyRoutes(this.nextDestination);
    const votes: Record<number, StageBranchId | undefined> = {};
    const statusList: TransitionMemberStatus[] = activeMembers.map((m) => {
      const st = this.hostMemberStates.get(m.slot);
      const carry = st?.carryover ?? coopManager.partyCarryovers[m.slot] ?? this.carryover;
      const vote = routes.length === 2 ? routes.find(route => route === st?.vote) ?? routes[0] : undefined;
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
      routes.length === 2
        ? decideBranch(votes, activeSlots, coopManager.getHostSlot(), routes)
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
      const targetStage = decision?.winner ?? routes[0];
      const partyCarryovers: Record<number, CarryoverState> = {};
      for (const m of activeMembers) {
        const st = this.hostMemberStates.get(m.slot);
        partyCarryovers[m.slot] = st?.carryover ?? coopManager.partyCarryovers[m.slot] ?? this.carryover;
      }
      coopManager.partyCarryovers = partyCarryovers;

      if (this.nextDestination === 'stage5' && this.branchFocusIdx === 1) {
        coopManager.broadcastFromHost({
          kind: 'launch_dragon_lair',
          partyCarryovers,
        });
        this.launchDragonLair();
        return;
      }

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
    this.stall.party(this.syncedMembers, this.myReady, this.myVote, this.syncedDecision);
  }

  public getTransitionDebugState(): Record<string, unknown> {
    return {
      sceneKey: this.scene.key,
      mode: this.mode,
      merchantStage: this.fromStageId,
      merchant: MERCHANTS[this.fromStageId].name,
      talkCount: this.talkTurn,
      browsing: this.browsing,
      tab: this.activeTab,
      selected: this.shopFocusIdx,
      charms: this.carryover.charms ?? [],
      offers: this.getCurrentOffers().map((o) => ({ id: o.id, price: quoteOffer(this.carryover, o).price })),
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
    this.stall.crt(next);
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
        this.stall.notice('');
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
      return;
    }

    if (this.mode === 'shop') {
      if (this.talkTurn && (snap.cancelPressed || snap.ringTogglePressed)) {
        this.endTalk();
        return;
      }
      if (this.talkTurn && snap.confirmPressed) {
        this.talk();
        return;
      }
      if (snap.quickSlotPressed === 1 || snap.ringPrevPressed) {
        this.switchTab('combat');
      } else if (snap.quickSlotPressed === 2 || snap.ringNextPressed) {
        this.switchTab('supply');
      }

      if (this.browsing && (snap.quickSlotPressed === 3 || snap.quickSlotPressed === 4)) {
        this.browseMerchant(snap.quickSlotPressed === 3 ? -1 : 1);
        return;
      }
    }

    if (this.navCooldownMs <= 0 && (snap.moveX || snap.moveY)) {
      if (this.mode === 'shop') {
        this.endTalk();
        if (snap.moveY) {
          const count = this.getCurrentOffers().length + 1;
          this.focus((this.shopFocusIdx + Math.sign(snap.moveY) + count) % count);
        } else this.switchTab(snap.moveX < 0 ? 'combat' : 'supply');
      } else if (snap.moveX && (this.defaultVote || this.nextDestination === 'stage5')) {
        this.focus(snap.moveX < 0 ? 0 : 1);
      } else if (snap.moveY > 0) this.focus(2);
      else if (snap.moveY < 0 && this.branchFocusIdx === 2) this.focus(0);
      this.navCooldownMs = 165;
    }

    if (snap.confirmPressed) this.confirm();
    else if (this.mode === 'shop' && (snap.ringTogglePressed || snap.cancelPressed)) this.setMode('branch');
    else if (this.mode === 'branch' && snap.cancelPressed) this.setMode('shop');
  }
}
