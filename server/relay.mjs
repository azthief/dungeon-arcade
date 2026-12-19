#!/usr/bin/env node
/**
 * WebSocket relay and optional production game server
 * for Citadel of the Blood Eclipse (Host-Authoritative Online Co-op, up to 4 players).
 *
 * Environment variables:
 *   PORT / RELAY_PORT  (default: 8787)
 *   HOST               (default: 0.0.0.0)
 *   SERVE_GAME=1       (serve the built game from dist and accept sockets at /relay)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT || process.env.RELAY_PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_PLAYERS = 4;
const serveGame = process.env.SERVE_GAME === '1' || process.argv.includes('--serve-game');
const maxMessageBytes = 1024 * 1024;
const maxClients = 128;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let nextClientSeq = 1;
const rooms = new Map(); // code -> Room
const clients = new Set(); // WsClient

class WsClient {
  constructor(socket) {
    this.id = `c_${nextClientSeq++}`;
    this.socket = socket;
    this.roomCode = null;
    this.slot = -1;
    this.alive = true;
    this.windowStart = Date.now();
    this.messages = 0;

    socket.on('pong', () => {
      this.alive = true;
    });
    socket.on('close', () => {
      clients.delete(this);
      detachClientFromRoom(this);
    });
    socket.on('error', () => socket.terminate());
    socket.on('message', (data, binary) => {
      const now = Date.now();
      if (now - this.windowStart >= 1000) {
        this.windowStart = now;
        this.messages = 0;
      }
      if (++this.messages > 120 || binary) {
        socket.terminate();
        return;
      }
      let msg;
      try {
        msg = JSON.parse(data.toString('utf8'));
      } catch {
        return;
      }
      if (msg && typeof msg.type === 'string') handleClientMessage(this, msg);
    });
  }

  sendJson(obj) {
    if (this.socket.readyState !== WebSocket.OPEN) return;
    if (this.socket.bufferedAmount > 2 * maxMessageBytes) {
      this.socket.terminate();
      return;
    }
    this.socket.send(JSON.stringify(obj));
  }
}

function generateRoomCode() {
  for (let attempt = 0; attempt < 200; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

function serializeRoom(room) {
  const members = Array.from(room.members.values())
    .sort((a, b) => a.slot - b.slot)
    .map((m) => ({
      slot: m.slot,
      clientId: m.client.id,
      name: m.name,
      classId: m.classId,
      ready: m.ready,
      isHost: m.slot === room.hostSlot,
    }));
  return {
    code: room.code,
    hostSlot: room.hostSlot,
    inGame: room.inGame,
    startStageId: room.startStageId,
    maxPlayers: MAX_PLAYERS,
    members,
  };
}

function broadcastRoom(room, msg, excludeClientId = null) {
  for (const m of room.members.values()) {
    if (excludeClientId && m.client.id === excludeClientId) continue;
    m.client.sendJson(msg);
  }
}

function sanitizeName(name, slot) {
  const cleaned = typeof name === 'string' ? name.trim().slice(0, 14) : '';
  return cleaned || `P${slot + 1}`;
}

const VALID_CLASSES = new Set(['paladin', 'mercenary', 'witchhunter', 'cleric', 'mage']);
const VALID_STAGES = new Set(['stage1', 'stage2a', 'stage2b', 'stage3', 'stage4', 'stage4b', 'stage5']);

function sanitizeClass(classId) {
  return VALID_CLASSES.has(classId) ? classId : 'paladin';
}

function detachClientFromRoom(client) {
  if (!client.roomCode) return;
  const code = client.roomCode;
  const slot = client.slot;
  client.roomCode = null;
  client.slot = -1;

  const room = rooms.get(code);
  if (!room) return;

  const isHost = slot === room.hostSlot;
  room.members.delete(slot);

  if (isHost) {
    // Host left -> notify all guests and close room
    broadcastRoom(room, {
      type: 'host_left',
      code,
      reason: '호스트가 방을 종료하여 타이틀 화면으로 복귀합니다.',
    });
    for (const m of room.members.values()) {
      m.client.roomCode = null;
      m.client.slot = -1;
    }
    rooms.delete(code);
    return;
  }

  // Guest left -> notify host & remaining guests, keep room alive
  if (room.members.size === 0) {
    rooms.delete(code);
    return;
  }

  broadcastRoom(room, {
    type: 'member_left',
    slot,
    room: serializeRoom(room),
  });
  broadcastRoom(room, {
    type: 'room_state',
    room: serializeRoom(room),
  });
}

function handleClientMessage(client, msg) {
  switch (msg.type) {
    case 'ping': {
      client.sendJson({ type: 'pong', ts: msg.ts ?? Date.now() });
      return;
    }

    case 'create_room': {
      detachClientFromRoom(client);
      const code = generateRoomCode();
      const slot = 0;
      const room = {
        code,
        hostSlot: slot,
        inGame: false,
        startStageId: VALID_STAGES.has(msg.startStageId) ? msg.startStageId : 'stage1',
        members: new Map(),
        createdAt: Date.now(),
      };
      room.members.set(slot, {
        slot,
        client,
        name: sanitizeName(msg.name, slot),
        classId: sanitizeClass(msg.classId),
        ready: true,
      });
      rooms.set(code, room);
      client.roomCode = code;
      client.slot = slot;

      const roomState = serializeRoom(room);
      client.sendJson({
        type: 'room_created',
        code,
        slot,
        clientId: client.id,
        room: roomState,
      });
      return;
    }

    case 'join_room': {
      detachClientFromRoom(client);
      const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
      const room = rooms.get(code);
      if (!room) {
        client.sendJson({ type: 'error', code: 'ROOM_NOT_FOUND', message: `방 코드 [${code || 'EMPTY'}]를 찾을 수 없습니다.` });
        return;
      }
      if (room.inGame) {
        client.sendJson({ type: 'error', code: 'ROOM_IN_GAME', message: '이미 게임이 진행 중인 방입니다.' });
        return;
      }
      if (room.members.size >= MAX_PLAYERS) {
        client.sendJson({ type: 'error', code: 'ROOM_FULL', message: '방 인원이 가득 찼습니다 (최대 4인).' });
        return;
      }

      let freeSlot = -1;
      for (let s = 0; s < MAX_PLAYERS; s++) {
        if (!room.members.has(s)) {
          freeSlot = s;
          break;
        }
      }
      if (freeSlot < 0) {
        client.sendJson({ type: 'error', code: 'ROOM_FULL', message: '빈 슬롯이 없습니다.' });
        return;
      }

      const defaultClasses = ['paladin', 'mercenary', 'witchhunter', 'cleric'];
      room.members.set(freeSlot, {
        slot: freeSlot,
        client,
        name: sanitizeName(msg.name, freeSlot),
        classId: msg.classId ? sanitizeClass(msg.classId) : defaultClasses[freeSlot % defaultClasses.length],
        ready: false,
      });
      client.roomCode = code;
      client.slot = freeSlot;

      const roomState = serializeRoom(room);
      client.sendJson({
        type: 'room_joined',
        code,
        slot: freeSlot,
        clientId: client.id,
        room: roomState,
      });
      broadcastRoom(room, { type: 'room_state', room: roomState }, client.id);
      return;
    }

    case 'leave_room': {
      detachClientFromRoom(client);
      client.sendJson({ type: 'left_room' });
      return;
    }

    case 'update_member': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room) return;
      const member = room.members.get(client.slot);
      if (!member) return;
      if (typeof msg.classId === 'string') {
        member.classId = sanitizeClass(msg.classId);
      }
      if (typeof msg.name === 'string') {
        member.name = sanitizeName(msg.name, member.slot);
      }
      if (typeof msg.ready === 'boolean') {
        member.ready = member.slot === room.hostSlot ? true : msg.ready;
      }
      if (client.slot === room.hostSlot && typeof msg.startStageId === 'string' && VALID_STAGES.has(msg.startStageId)) {
        room.startStageId = msg.startStageId;
      }
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    case 'start_game': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room) return;
      if (client.slot !== room.hostSlot) {
        client.sendJson({ type: 'error', code: 'NOT_HOST', message: '방장만 게임을 시작할 수 있습니다.' });
        return;
      }
      if (typeof msg.startStageId === 'string' && VALID_STAGES.has(msg.startStageId)) {
        room.startStageId = msg.startStageId;
      }
      room.inGame = true;
      const roomState = serializeRoom(room);
      broadcastRoom(room, {
        type: 'game_start',
        stageId: room.startStageId,
        room: roomState,
      });
      return;
    }

    case 'return_to_lobby': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || client.slot !== room.hostSlot) return;
      room.inGame = false;
      for (const m of room.members.values()) {
        m.ready = m.slot === room.hostSlot;
      }
      broadcastRoom(room, { type: 'room_state', room: serializeRoom(room) });
      return;
    }

    case 'relay_to_host': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room) return;
      const host = room.members.get(room.hostSlot);
      if (!host) return;
      host.client.sendJson({
        type: 'from_guest',
        fromSlot: client.slot,
        fromClientId: client.id,
        payload: msg.payload,
      });
      return;
    }

    case 'relay_broadcast': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || client.slot !== room.hostSlot) return;
      broadcastRoom(
        room,
        {
          type: 'from_host',
          payload: msg.payload,
        },
        client.id
      );
      return;
    }

    case 'relay_to_slot': {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || client.slot !== room.hostSlot) return;
      const target = room.members.get(msg.targetSlot);
      if (!target) return;
      target.client.sendJson({
        type: 'from_host',
        payload: msg.payload,
      });
      return;
    }
  }
}

const app = express();
app.disable('x-powered-by');
app.get(serveGame ? '/health' : ['/health', '/'], (_req, res) => {
  res.json({
    ok: true,
    service: 'dungeon-arcade-coop-relay',
    rooms: rooms.size,
    clients: clients.size,
    port: server.address()?.port ?? PORT,
  });
});

if (serveGame) {
  const root = fileURLToPath(new URL('../dist/', import.meta.url));
  if (!existsSync(fileURLToPath(new URL('../dist/index.html', import.meta.url)))) {
    throw new Error('Build the game with npm run build before starting the production server.');
  }
  const assetVersion = process.env.RENDER_GIT_COMMIT?.slice(0, 12);
  app.use(express.static(root, { dotfiles: 'deny', setHeaders: (res, file) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Always get the current shell. Cache only URLs that change with the build.
    if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
    else if ((assetVersion && res.req.query.v === assetVersion) || /-[\w-]{8}\.(?:js|css)$/.test(file)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  } }));
}

const server = http.createServer(app);
const sockets = new WebSocketServer({ noServer: true, maxPayload: maxMessageBytes });
server.on('upgrade', (req, socket, head) => {
  const path = req.url?.split('?')[0];
  const allowed = serveGame ? path === '/relay' : path === '/' || path === '/relay';
  let sameHost = true;
  if (serveGame && req.headers.origin) {
    try {
      sameHost = new URL(req.headers.origin).host === req.headers.host;
    } catch {
      sameHost = false;
    }
  }
  if (!allowed || !sameHost || clients.size >= maxClients) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(req, socket, head, (ws) => clients.add(new WsClient(ws)));
});

const heartbeat = setInterval(() => {
  for (const client of clients) {
    if (!client.alive) client.socket.terminate();
    else if (client.socket.readyState === WebSocket.OPEN) {
      client.alive = false;
      client.socket.ping();
    }
  }
}, 30000);
heartbeat.unref();

server.listen(PORT, HOST, () => {
  const { port } = server.address();
  console.log(`[coop-relay] WebSocket relay listening on ws://${HOST}:${port}${serveGame ? '/relay' : ''} (health: http://localhost:${port}/health)`);
});
