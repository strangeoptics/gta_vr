import { createHash } from 'node:crypto';

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD_BYTES = 32 * 1024;
const MAX_PLAYERS_PER_ROOM = 8;
const MAX_SOCKET_BACKLOG_BYTES = 6 * 1024;

/**
 * Encodes a UTF-8 string into an unmasked RFC 6455 server-to-client text frame.
 */
function encodeWsFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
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
  return Buffer.concat([header, payloadBuffer]);
}

function encodeTextFrame(text) {
  return encodeWsFrame(0x1, Buffer.from(text, 'utf8'));
}

/**
 * Parses as many complete RFC 6455 frames as possible from `buf`.
 * Returns `{ frames, rest }` where `rest` holds any trailing partial frame.
 */
function parseWsFrames(buf) {
  const frames = [];
  let offset = 0;

  while (offset + 2 <= buf.length) {
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buf.length) break;
      payloadLen = buf.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buf.length) break;
      const bigLen = buf.readBigUInt64BE(cursor);
      if (bigLen > BigInt(MAX_PAYLOAD_BYTES)) {
        return { frames, rest: Buffer.alloc(0), error: 'Frame too large' };
      }
      payloadLen = Number(bigLen);
      cursor += 8;
    }

    if (payloadLen > MAX_PAYLOAD_BYTES) {
      return { frames, rest: Buffer.alloc(0), error: 'Frame too large' };
    }

    const maskLen = masked ? 4 : 0;
    if (cursor + maskLen + payloadLen > buf.length) break;

    let payload;
    if (masked) {
      const mask0 = buf[cursor];
      const mask1 = buf[cursor + 1];
      const mask2 = buf[cursor + 2];
      const mask3 = buf[cursor + 3];
      const start = cursor + 4;
      payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        const m = (i & 3) === 0 ? mask0 : (i & 3) === 1 ? mask1 : (i & 3) === 2 ? mask2 : mask3;
        payload[i] = buf[start + i] ^ m;
      }
    } else {
      payload = buf.subarray(cursor, cursor + payloadLen);
    }

    frames.push({ opcode, payload });
    offset = cursor + maskLen + payloadLen;
  }

  return { frames, rest: offset === 0 ? buf : buf.subarray(offset), error: null };
}

/**
 * Attaches a zero-dependency multiplayer WebSocket relay on `/ws-mp`
 * to an existing Node HTTP/HTTPS server (e.g. Vite dev server).
 */
export function attachMultiplayerRelay(httpServer, path = '/ws-mp') {
  /** @type {Map<string, { hostId: string | null, peers: Map<string, { id: string, socket: import('node:net').Socket, state: unknown }> }>} */
  const rooms = new Map();
  let nextClientSeq = 1;

  function sendJson(socket, obj) {
    if (socket.destroyed || !socket.writable) return;
    try {
      socket.write(encodeTextFrame(JSON.stringify(obj)));
    } catch {
      // Ignore write races on closing sockets
    }
  }

  function broadcastToRoom(roomId, excludeId, obj, droppable = false) {
    const room = rooms.get(roomId);
    if (!room) return;
    const frame = encodeTextFrame(JSON.stringify(obj));
    for (const peer of room.peers.values()) {
      if (peer.id === excludeId) continue;
      if (peer.socket.destroyed || !peer.socket.writable) continue;
      // Drop stale real-time snapshots if a peer's TCP send buffer is backed up (prevents lag buildup)
      if (droppable && peer.socket.writableLength > MAX_SOCKET_BACKLOG_BYTES) continue;
      try {
        peer.socket.write(frame);
      } catch {
        // Ignore closed peer
      }
    }
  }

  const onUpgrade = (req, socket, head) => {
    const rawUrl = req.url || '/';
    let pathname = rawUrl;
    let roomId = 'palm86';
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      pathname = parsed.pathname;
      const requestedRoom = (parsed.searchParams.get('room') || 'palm86')
        .trim()
        .slice(0, 24)
        .replace(/[^a-zA-Z0-9_-]/g, '');
      if (requestedRoom.length > 0) roomId = requestedRoom;
    } catch {
      return;
    }

    if (pathname !== path) return;

    const wsKey = req.headers['sec-websocket-key'];
    if (typeof wsKey !== 'string' || !wsKey) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    let room = rooms.get(roomId);
    if (!room) {
      room = { hostId: null, peers: new Map(), worldState: {} };
      rooms.set(roomId, room);
    }
    if (room.peers.size >= MAX_PLAYERS_PER_ROOM) {
      socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      socket.destroy();
      return;
    }

    const acceptKey = createHash('sha1').update(wsKey + WS_MAGIC_GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
    );
    socket.setNoDelay(true);

    const clientId = `p${nextClientSeq++}`;
    const client = { id: clientId, socket, state: null };
    room.peers.set(clientId, client);
    if (!room.hostId) {
      room.hostId = clientId;
    }
    const isHost = room.hostId === clientId;

    const existingPeers = [];
    for (const peer of room.peers.values()) {
      if (peer.id !== clientId && peer.state) {
        existingPeers.push(peer.state);
      }
    }
    sendJson(socket, {
      type: 'welcome',
      id: clientId,
      room: roomId,
      isHost,
      count: room.peers.size,
      peers: existingPeers,
      worldState: room.worldState,
    });
    broadcastToRoom(roomId, clientId, { type: 'room_info', count: room.peers.size });
    console.log(
      `[MP] + ${clientId} verbunden (Raum "${roomId}" · ${room.peers.size} Spieler · ${isHost ? 'HOST' : 'Gast'} · ${req.socket.remoteAddress ?? 'unbekannt'})`
    );

    let rxBuffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
    let cleanedUp = false;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      room.peers.delete(clientId);
      console.log(`[MP] - ${clientId} getrennt (Raum "${roomId}" · ${room.peers.size} Spieler)`);
      if (room.peers.size === 0) {
        rooms.delete(roomId);
      } else {
        if (room.hostId === clientId) {
          const nextHost = room.peers.values().next().value;
          room.hostId = nextHost ? nextHost.id : null;
          if (nextHost) {
            sendJson(nextHost.socket, { type: 'host', isHost: true });
            console.log(`[MP] ★ ${nextHost.id} ist neuer Host in Raum "${roomId}"`);
          }
        }
        broadcastToRoom(roomId, clientId, { type: 'leave', id: clientId, count: room.peers.size });
      }
    };

    socket.on('data', (chunk) => {
      rxBuffer = rxBuffer.length === 0 ? chunk : Buffer.concat([rxBuffer, chunk]);
      if (rxBuffer.length > MAX_PAYLOAD_BYTES * 2) {
        socket.destroy();
        cleanup();
        return;
      }

      const { frames, rest, error } = parseWsFrames(rxBuffer);
      rxBuffer = rest;
      if (error) {
        socket.destroy();
        cleanup();
        return;
      }

      for (const frame of frames) {
        if (frame.opcode === 0x8) {
          // Close frame
          try {
            socket.write(encodeWsFrame(0x8, Buffer.alloc(0)));
          } catch {
            // ignore
          }
          socket.end();
          cleanup();
          return;
        }
        if (frame.opcode === 0x9) {
          // Ping -> Pong
          try {
            socket.write(encodeWsFrame(0xa, frame.payload));
          } catch {
            // ignore
          }
          continue;
        }
        if (frame.opcode !== 0x1) continue;

        let msg;
        try {
          msg = JSON.parse(frame.payload.toString('utf8'));
        } catch {
          continue;
        }
        if (!msg || typeof msg !== 'object') continue;

        if (msg.type === 'ping' && typeof msg.t === 'number') {
          sendJson(socket, { type: 'pong', t: msg.t });
        } else if (msg.type === 'state' && msg.state && typeof msg.state === 'object') {
          const stamped = { ...msg.state, id: clientId };
          client.state = stamped;
          broadcastToRoom(roomId, clientId, { type: 'state', state: stamped }, true);
        } else if (msg.type === 'traffic' && Array.isArray(msg.cars)) {
          if (room.hostId === clientId) {
            broadcastToRoom(roomId, clientId, { type: 'traffic', cars: msg.cars }, true);
          }
        } else if (msg.type === 'atmo' && msg.atmo && typeof msg.atmo === 'object') {
          if (room.hostId === clientId) {
            broadcastToRoom(roomId, clientId, { type: 'atmo', atmo: msg.atmo }, true);
          }
        } else if (msg.type === 'chat' && typeof msg.text === 'string') {
          const cleanText = msg.text.trim().slice(0, 160);
          const cleanName =
            typeof msg.name === 'string' && msg.name.trim().length > 0
              ? msg.name.trim().slice(0, 20)
              : 'Spieler';
          if (cleanText.length > 0) {
            broadcastToRoom(roomId, clientId, {
              type: 'chat',
              id: clientId,
              name: cleanName,
              text: cleanText,
            });
          }
        } else if (msg.type === 'event' && typeof msg.kind === 'string') {
          const eventData = msg.data && typeof msg.data === 'object' ? msg.data : undefined;
          // Persist shared world toggles in room state so late-joining peers receive them in welcome
          if (eventData) {
            if (msg.kind === 'villa_firepit' && typeof eventData.enabled === 'boolean') {
              room.worldState.villaFireLit = eventData.enabled;
            } else if (msg.kind === 'villa_safe' && typeof eventData.enabled === 'boolean') {
              room.worldState.villaSafeUnlocked = eventData.enabled;
            } else if (msg.kind === 'space_airlock' && typeof eventData.airlockVacuum === 'boolean') {
              room.worldState.spaceAirlockVacuum = eventData.airlockVacuum;
            } else if (msg.kind === 'bazooka_staff_door') {
              if (typeof eventData.open === 'boolean') room.worldState.bazookaStaffDoorOpen = eventData.open;
              if (typeof eventData.broken === 'boolean') room.worldState.bazookaStaffDoorBroken = eventData.broken;
            } else if (msg.kind === 'bazooka_freezer_door' && typeof eventData.open === 'boolean') {
              room.worldState.bazookaFreezerOpen = eventData.open;
            } else if (msg.kind === 'bazooka_vent_cover' && typeof eventData.removed === 'boolean') {
              room.worldState.bazookaVentRemoved = eventData.removed;
            } else if (msg.kind === 'bazooka_cabinet' && typeof eventData.open === 'boolean') {
              if (eventData.cabinetId === 'bazooka-cab-north') {
                room.worldState.bazookaCabNorthOpen = eventData.open;
              } else if (eventData.cabinetId === 'bazooka-cab-south') {
                room.worldState.bazookaCabSouthOpen = eventData.open;
              }
            } else if (msg.kind === 'pcpd_cell_door' && typeof eventData.closed === 'boolean') {
              room.worldState.pcpdCellDoorClosed = eventData.closed;
            } else if (msg.kind === 'club_dj' && typeof eventData.djStyleIndex === 'number') {
              room.worldState.clubDjStyleIndex = eventData.djStyleIndex;
            }
          }
          broadcastToRoom(roomId, clientId, {
            type: 'event',
            id: clientId,
            kind: msg.kind,
            data: eventData,
          });
        }
      }
    });

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  };

  httpServer.on('upgrade', onUpgrade);

  return () => {
    httpServer.off('upgrade', onUpgrade);
    for (const room of rooms.values()) {
      for (const peer of room.peers.values()) {
        peer.socket.destroy();
      }
    }
    rooms.clear();
  };
}

/**
 * Vite plugin that attaches the multiplayer WebSocket relay to the dev server
 * (works seamlessly with both `npm run dev` on ws:// and `npm run dev:vr` on wss://).
 */
export function multiplayerRelayPlugin() {
  return {
    name: 'palm-city-mp-relay',
    configureServer(server) {
      if (server.httpServer) {
        attachMultiplayerRelay(server.httpServer, '/ws-mp');
      }
    },
  };
}
