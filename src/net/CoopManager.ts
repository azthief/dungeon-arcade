import { CarryoverState, ClassId, StageId } from '../types/game';
import {
  CoopMode,
  GuestToHostPayload,
  HostToGuestPayload,
  LobbyMember,
  resolveDefaultRelayUrl,
  RoomState,
} from './CoopProtocol';

export type CoopEventMap = {
  connected: { url: string };
  disconnected: { reason: string };
  error: { code?: string; message: string };
  room_state: { room: RoomState };
  game_start: { stageId: StageId; room: RoomState };
  member_left: { slot: number; room: RoomState };
  host_left: { reason: string };
  from_guest: { fromSlot: number; payload: GuestToHostPayload };
  from_host: { payload: HostToGuestPayload };
};

type Listener<K extends keyof CoopEventMap> = (data: CoopEventMap[K]) => void;

export class CoopManager {
  private ws: WebSocket | null = null;
  private listeners = new Map<keyof CoopEventMap, Set<(data: unknown) => void>>();
  private manualClosing = false;

  public mode: CoopMode = 'solo';
  public relayUrl: string = resolveDefaultRelayUrl();
  public room: RoomState | null = null;
  public mySlot = 0;
  public clientId = '';
  public myName = '';
  public partyCarryovers: Record<number, CarryoverState> = {};
  public disconnectNotice: string | null = null;

  public isCoop(): boolean {
    return this.mode !== 'solo' && this.room !== null;
  }

  public isHost(): boolean {
    return this.mode === 'host' && this.room !== null;
  }

  public isGuest(): boolean {
    return this.mode === 'guest' && this.room !== null;
  }

  public isSolo(): boolean {
    return !this.isCoop();
  }

  public getMembers(): LobbyMember[] {
    return this.room?.members ?? [];
  }

  public getMyMember(): LobbyMember | undefined {
    return this.room?.members.find((m) => m.slot === this.mySlot);
  }

  public getHostSlot(): number {
    return this.room?.hostSlot ?? 0;
  }

  public getRoomCode(): string {
    return this.room?.code ?? '';
  }

  public on<K extends keyof CoopEventMap>(event: K, fn: Listener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = fn as (data: unknown) => void;
    set.add(wrapped);
    return () => {
      set?.delete(wrapped);
    };
  }

  private emit<K extends keyof CoopEventMap>(event: K, data: CoopEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of Array.from(set)) {
      try {
        fn(data);
      } catch (err) {
        console.error(`[CoopManager] listener error on ${event}:`, err);
      }
    }
  }

  public async connect(url?: string): Promise<void> {
    const targetUrl = (url && url.trim()) || this.relayUrl || resolveDefaultRelayUrl();
    this.relayUrl = targetUrl;

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.ws.url === targetUrl) {
      return;
    }

    this.closeSocketSilent();

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(targetUrl);
      this.ws = ws;
      this.manualClosing = false;

      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error(`릴레이 서버(${targetUrl}) 연결 시간 초과`));
        }
      }, 6000);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.emit('connected', { url: targetUrl });
        resolve();
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error(`릴레이 서버(${targetUrl})에 연결할 수 없습니다. (npm run relay 실행 확인)`));
        }
      };

      ws.onclose = () => {
        const wasManual = this.manualClosing;
        const wasGuestInRoom = this.mode === 'guest' && this.room !== null;
        if (this.ws === ws) {
          this.ws = null;
        }
        if (!wasManual) {
          const reason = wasGuestInRoom
            ? '호스트 또는 릴레이 서버와의 연결이 끊어져 타이틀 화면으로 복귀합니다.'
            : '릴레이 서버와의 연결이 종료되었습니다.';
          if (wasGuestInRoom) {
            this.disconnectNotice = reason;
            this.mode = 'solo';
            this.room = null;
            this.partyCarryovers = {};
            this.emit('host_left', { reason });
          } else {
            this.emit('disconnected', { reason });
          }
        }
      };

      ws.onmessage = (ev) => {
        this.handleRawMessage(String(ev.data));
      };
    });
  }

  private closeSocketSilent(): void {
    if (this.ws) {
      this.manualClosing = true;
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
      this.manualClosing = false;
    }
  }

  public disconnectToSolo(notice?: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw({ type: 'leave_room' });
    }
    this.closeSocketSilent();
    this.mode = 'solo';
    this.room = null;
    this.mySlot = 0;
    this.partyCarryovers = {};
    if (notice) {
      this.disconnectNotice = notice;
    }
  }

  public consumeDisconnectNotice(): string | null {
    const msg = this.disconnectNotice;
    this.disconnectNotice = null;
    return msg;
  }

  private sendRaw(obj: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(obj));
    } catch {
      // ignore transient socket error
    }
  }

  public async createRoom(url: string, name: string, classId: ClassId, startStageId: StageId = 'stage1'): Promise<RoomState> {
    await this.connect(url);
    this.myName = name.trim() || 'P1';
    this.partyCarryovers = {};

    return await new Promise<RoomState>((resolve, reject) => {
      const cleanup = () => {
        unsubState();
        unsubErr();
        window.clearTimeout(timer);
      };
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('방 생성 응답 시간 초과'));
      }, 5000);
      const unsubState = this.on('room_state', ({ room }) => {
        if (this.mode === 'host') {
          cleanup();
          resolve(room);
        }
      });
      const unsubErr = this.on('error', ({ message }) => {
        cleanup();
        reject(new Error(message));
      });
      this.sendRaw({
        type: 'create_room',
        name: this.myName,
        classId,
        startStageId,
      });
    });
  }

  public async joinRoom(url: string, code: string, name: string, classId: ClassId): Promise<RoomState> {
    await this.connect(url);
    this.myName = name.trim() || 'GUEST';
    this.partyCarryovers = {};

    return await new Promise<RoomState>((resolve, reject) => {
      const cleanup = () => {
        unsubState();
        unsubErr();
        window.clearTimeout(timer);
      };
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('방 참가 응답 시간 초과'));
      }, 5000);
      const unsubState = this.on('room_state', ({ room }) => {
        if (this.mode === 'guest') {
          cleanup();
          resolve(room);
        }
      });
      const unsubErr = this.on('error', ({ message }) => {
        cleanup();
        reject(new Error(message));
      });
      this.sendRaw({
        type: 'join_room',
        code: code.trim().toUpperCase(),
        name: this.myName,
        classId,
      });
    });
  }

  public updateMember(patch: { classId?: ClassId; name?: string; ready?: boolean; startStageId?: StageId }): void {
    if (!this.isCoop()) return;
    if (patch.name) this.myName = patch.name;
    this.sendRaw({
      type: 'update_member',
      ...patch,
    });
  }

  public startGame(startStageId?: StageId): void {
    if (!this.isHost()) return;
    this.partyCarryovers = {};
    this.sendRaw({
      type: 'start_game',
      startStageId: startStageId ?? this.room?.startStageId ?? 'stage1',
    });
  }

  public sendToHost(payload: GuestToHostPayload): void {
    if (!this.isGuest()) return;
    this.sendRaw({
      type: 'relay_to_host',
      payload,
    });
  }

  public broadcastFromHost(payload: HostToGuestPayload): void {
    if (!this.isHost()) return;
    this.sendRaw({
      type: 'relay_broadcast',
      payload,
    });
  }

  private handleRawMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = msg.type;
    if (typeof type !== 'string') return;

    switch (type) {
      case 'room_created': {
        this.mode = 'host';
        this.mySlot = Number(msg.slot ?? 0);
        this.clientId = String(msg.clientId ?? '');
        this.room = msg.room as RoomState;
        this.emit('room_state', { room: this.room });
        break;
      }
      case 'room_joined': {
        this.mode = 'guest';
        this.mySlot = Number(msg.slot ?? 1);
        this.clientId = String(msg.clientId ?? '');
        this.room = msg.room as RoomState;
        this.emit('room_state', { room: this.room });
        break;
      }
      case 'room_state': {
        this.room = msg.room as RoomState;
        this.emit('room_state', { room: this.room });
        break;
      }
      case 'game_start': {
        this.room = msg.room as RoomState;
        this.emit('game_start', {
          stageId: msg.stageId as StageId,
          room: this.room,
        });
        break;
      }
      case 'member_left': {
        this.room = msg.room as RoomState;
        const leftSlot = Number(msg.slot ?? -1);
        delete this.partyCarryovers[leftSlot];
        this.emit('member_left', { slot: leftSlot, room: this.room });
        break;
      }
      case 'host_left': {
        const reason = String(msg.reason ?? '호스트가 방을 나갔습니다.');
        this.disconnectNotice = reason;
        this.mode = 'solo';
        this.room = null;
        this.partyCarryovers = {};
        this.closeSocketSilent();
        this.emit('host_left', { reason });
        break;
      }
      case 'from_guest': {
        this.emit('from_guest', {
          fromSlot: Number(msg.fromSlot ?? -1),
          payload: msg.payload as GuestToHostPayload,
        });
        break;
      }
      case 'from_host': {
        this.emit('from_host', {
          payload: msg.payload as HostToGuestPayload,
        });
        break;
      }
      case 'error': {
        this.emit('error', {
          code: typeof msg.code === 'string' ? msg.code : undefined,
          message: String(msg.message ?? '알 수 없는 네트워크 오류'),
        });
        break;
      }
    }
  }
}

export const coopManager = new CoopManager();
