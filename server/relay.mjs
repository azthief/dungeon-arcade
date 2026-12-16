#!/usr/bin/env node
/**
 * Lightweight zero-dependency RFC 6455 WebSocket Relay Server
 * for Citadel of the Blood Eclipse (Host-Authoritative Online Co-op, up to 4 players).
 *
 * Environment variables:
 *   PORT / RELAY_PORT  (default: 8787)
 *   HOST               (default: 0.0.0.0)
 */
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || process.env.RELAY_PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_PLAYERS = 4;
const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let nextClientSeq = 1;
const rooms = new Map(); // code -> Room
const clients = new Set(); // WsClient

/**
 * Minimal RFC 6455 WebSocket wrapper over raw TCP socket.
 */
class WsClient {
  constructor(socket) {
    this.id = `c_${nextClientSeq++}`;
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.closed = false;
    this.roomCode = null;
    this.slot = -1;
    this.fragmentChunks = [];
    this.fragmentOpcode = 0;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this.onData(chunk));
    socket.on('close', () => this.handleClose());
    socket.on('error', () => this.handleClose());
  }

  onData(chunk) {
    if (this.closed) return;
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        const bigLen = this.buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(4 * 1024 * 1024)) {
          this.close(1009, 'Message too large');
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      const frameTotal = offset + maskLen + payloadLen;
      if (this.buffer.length < frameTotal) return;

      let payload = this.buffer.subarray(offset + maskLen, frameTotal);
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i++) {
          unmasked[i] = payload[i] ^ mask[i & 3];
        }
        payload = unmasked;
      } else {
        payload = Buffer.from(payload);
      }

      this.buffer = this.buffer.subarray(frameTotal);

      if (opcode === 0x08) {
        // Close
        this.sendFrame(0x08, Buffer.alloc(0));
        this.socket.end();
        this.handleClose();
        return;
      }
      if (opcode === 0x09) {
        // Ping -> Pong
        this.sendFrame(0x0a, payload);
        continue;
      }
      if (opcode === 0x0a) {
        // Pong
        continue;
      }

      if (opcode === 0x01 || opcode === 0x02) {
        if (fin) {
          this.onMessage(payload.toString('utf8'));
        } else {
          this.fragmentOpcode = opcode;
          this.fragmentChunks = [payload];
        }
      } else if (opcode === 0x00 && this.fragmentOpcode !== 0) {
        this.fragmentChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragmentChunks);
          this.fragmentChunks = [];
          this.fragmentOpcode = 0;
          this.onMessage(full.toString('utf8'));
        }
      }
    }
  }

  sendFrame(opcode, payloadBuf) {
    if (this.closed || this.socket.destroyed || !this.socket.writable) return;
    const len = payloadBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.allocUnsafe(2);
      header[0] = 0x80 | opcode;
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.allocUnsafe(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.allocUnsafe(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    try {
      this.socket.write(Buffer.concat([header, payloadBuf]));
    } catch {
      this.handleClose();
    }
  }

  sendJson(obj) {
    const data = Buffer.from(JSON.stringify(obj), 'utf8');
    this.sendFrame(0x01, data);
  }

  close(code = 1000, reason = '') {
    if (this.closed) return;
    const reasonBuf = Buffer.from(reason, 'utf8');
    const buf = Buffer.allocUnsafe(2 + reasonBuf.length);
    buf.writeUInt16BE(code, 0);
    reasonBuf.copy(buf, 2);
    this.sendFrame(0x08, buf);
    this.socket.end();
    this.handleClose();
  }

  handleClose() {
    if (this.closed) return;
    this.closed = true;
    clients.delete(this);
    handleClientDisconnect(this);
  }

  onMessage(rawText) {
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;
    handleClientMessage(this, msg);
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

const VALID_CLASSES = new Set(['paladin', 'mercenary', 'witchhunter', 'cleric']);
const VALID_STAGES = new Set(['stage1', 'stage2a', 'stage2b', 'stage3', 'stage4', 'stage5']);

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

function handleClientDisconnect(client) {
  detachClientFromRoom(client);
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

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: true,
        service: 'dungeon-arcade-coop-relay',
        rooms: rooms.size,
        clients: clients.size,
        port: server.address()?.port ?? PORT,
      })
    );
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key || typeof key !== 'string') {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_MAGIC).digest('base64');
  const headers = [
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '\r\n',
  ].join('\r\n');
  socket.write(headers);
  const client = new WsClient(socket);
  clients.add(client);
});

server.listen(PORT, HOST, () => {
  const { port } = server.address();
  console.log(`[coop-relay] WebSocket relay listening on ws://${HOST}:${port} (health: http://localhost:${port}/health)`);
});

function shutdown() {
  for (const c of Array.from(clients)) {
    c.close(1001, 'Server shutting down');
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
