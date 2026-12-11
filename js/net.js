import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { StylizedCharacter } from './characters.js';

function makeNameTagTexture(name, emote = '') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  if (emote) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.95)';
    ctx.fillRect(28, 4, 200, 38);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(emote, 128, 30);
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(16, 48, 224, 38);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name.slice(0, 14), 128, 74);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * MultiplayerManager — Host-Authoritative 1–6 Player WebRTC (PeerJS) Co-op
 * - Only the Host (or offline) mutates shared state.
 * - Guests send requests (SET_BET, SET_CHOICE, PRESS_BET, ROUND_ACTION, ITEM_USE, LOBBY_REQ, READY_TOGGLE)
 *   and render host commands (PHASE, STATE_SNAPSHOT, BANK, MACHINE_STATE, ROUND_START/STEP/END).
 * - Includes 2s heartbeat, 5s resync, 2s checksum desync detector, 5s PING/PONG clock offset,
 *   15 Hz POSE with 100ms interpolation buffer, cross-phase avatar hiding, 2-min name rejoin,
 *   20s host-reconnect + solo resume fallback, and optional HRTF proximity voice chat.
 */
export class MultiplayerManager {
  constructor({ scene, state, sound, player, ui, getCasino }) {
    this.scene = scene;
    this.state = state;
    this.sound = sound;
    this.player = player;
    this.ui = ui;
    this.getCasino = getCasino;

    this.maxPlayers = CONFIG.NET.MAX_PLAYERS;
    this.peer = null;
    this.hostConn = null;
    this.role = 'offline'; // 'offline' | 'host' | 'client'
    this.roomCode = '';
    this.localId = 'local';
    this.localName = 'Player_' + Math.floor(100 + Math.random() * 899);

    this.connections = new Map(); // peerId -> { conn, name, lastSeen, phase, pingMs }
    this.recentlyLeft = new Map(); // name -> { leftAt, peerId }
    this.voiceCalls = new Map(); // peerId -> { call, panner }
    this.remoteAvatars = new Map(); // peerId -> avatar object with poseBuffer

    this.localStream = null;
    this.voiceEnabled = false;
    this.listeners = new Set();

    // Connection & sync telemetry
    this.connStatus = 'offline';
    this.connMessage = '';
    this.pingMs = 0;
    this.clockOffsetMs = 0;
    this.lastSnapshotAt = Date.now();
    this.lastChecksum = '';
    this.desyncCount = 0;
    this._joinTimeout = null;
    this._reconnectTimer = null;
    this._reconnectDeadline = 0;
    this._hostRetryCount = 0;
    this._dialInFlight = false;
    this._cachedIceServers = null;
    this._iceCacheExpiresAt = 0;
    this._iceFetchPromise = null;
    this._peerOpSeq = 0;

    // Periodic timers
    this._poseAccum = 0;
    this._hbAccum = 0;
    this._resyncAccum = 0;
    this._checksumAccum = 0;
    this._pingAccum = 0;

    // Group travel ready state
    this.readyZone = null; // 'lobby_limo' | 'elevator_exit' | null
    this.readyPlayers = new Set(); // peerIds ('host' for host)
    this.readyCountdown = 0;
    this.readyTimerActive = false;
    this.remoteReadyState = { zone: null, readyCount: 0, totalPlayers: 1, countdown: 0, readyIds: [] };

    // Registered game-layer authority handlers
    this.handlers = {
      onHostSetBet: null,
      onHostSetChoice: null,
      onHostPressBet: null,
      onHostRoundAction: null,
      onHostItemUse: null,
      onHostLobbyAction: null,
      onGroupTransition: null,
      onClientRoundStart: null,
      onClientRoundStep: null,
      onClientRoundEnd: null,
      onClientBetRejected: null,
      onClientMachineState: null,
      onClientItemEffect: null,
      onClientBankEvent: null,
      onHostLeftModal: null,
      onPeerLeft: null,
      onClientLobbyRes: null,
      onClientSketchyGrant: null,
    };

    this.state.on('bodyPartsChanged', () => this.syncMicMuteFromBodyParts());
    this.state.on('phaseChanged', () => {
      this.readyZone = null;
      this.readyPlayers.clear();
      this.readyTimerActive = false;
      this.readyCountdown = 0;
      this.remoteReadyState = { zone: null, readyCount: 0, totalPlayers: this.getPlayerCount(), countdown: 0, readyIds: [] };
      this.notifyUI();
    });
    window.addEventListener('beforeunload', () => {
      if (this.role === 'host') this.broadcast({ type: 'HOST_CLOSING' });
    });
  }

  registerHandlers(map) {
    Object.assign(this.handlers, map);
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  notifyUI() {
    const st = this.getStatus();
    for (const fn of this.listeners) fn(st);
  }

  setConnStatus(status, message = '') {
    this.connStatus = status;
    this.connMessage = message;
    this.notifyUI();
  }

  getPlayerCount() {
    if (this.role === 'offline') return 1;
    if (this.role === 'host') return 1 + this.connections.size;
    return Math.max(1, 1 + this.remoteAvatars.size);
  }

  getSignalQuality() {
    if (this.role === 'offline') return 'green';
    if (this.connStatus === 'reconnecting' || this.connStatus === 'error') return 'red';
    if (this.pingMs <= 0 || this.pingMs < 95) return 'green';
    if (this.pingMs < 220) return 'yellow';
    return 'red';
  }

  getRemainingSeconds() {
    if (this.role !== 'client') return this.state.data.timerRemaining;
    if (!this.state.data.timerRunning || !this.state.data.rules.timerEnabled) {
      return this.state.data.timerRemaining;
    }
    const endsAt = this.state.data.timerEndsAt || 0;
    if (!endsAt) return this.state.data.timerRemaining;
    const serverNow = Date.now() + this.clockOffsetMs;
    return Math.max(0, (endsAt - serverNow) / 1000);
  }

  getSnapshotAgeSeconds() {
    return Math.max(0, (Date.now() - this.lastSnapshotAt) / 1000);
  }

  getStatus() {
    const players = [{
      id: this.localId,
      name: this.localName,
      isHost: this.role !== 'client',
      isLocal: true,
    }];
    for (const [id, av] of this.remoteAvatars) {
      players.push({ id, name: av.name, isHost: av.isHost, isLocal: false, isBot: !!av.isBot });
    }
    return {
      role: this.role,
      roomCode: this.roomCode,
      localName: this.localName,
      voiceEnabled: this.voiceEnabled,
      playerCount: players.length,
      maxPlayers: this.maxPlayers,
      players,
      connStatus: this.connStatus,
      connMessage: this.connMessage,
      pingMs: this.pingMs,
      signal: this.getSignalQuality(),
      readyState: this.getReadySummary(),
    };
  }

  getReadySummary() {
    if (this.role === 'client') return this.remoteReadyState;
    const total = this.getPlayerCount();
    return {
      zone: this.readyZone,
      readyCount: this.readyPlayers.size,
      totalPlayers: total,
      countdown: this.readyTimerActive ? Math.ceil(this.readyCountdown) : 0,
      readyIds: Array.from(this.readyPlayers),
    };
  }

  setPlayerName(name) {
    const clean = (name || '').trim().slice(0, 14);
    if (clean) {
      this.localName = clean;
      if (this.state.isAuthority()) {
        this.state.ensurePlayerStats?.('host', clean);
        if (this.role === 'host') this.broadcastStateSnapshot();
      } else if (this.role === 'client' && this.hostConn?.open) {
        this.hostConn.send({ type: 'RENAME', name: clean });
      }
    }
    this.notifyUI();
  }

  generateRoomCode() {
    const chars = CONFIG.NET.ROOM_ALPHABET;
    let out = '';
    for (let i = 0; i < CONFIG.NET.ROOM_CODE_LEN; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  ensurePeerLib() {
    if (typeof window.Peer === 'undefined') {
      this.ui.toast(i18n.pick(
        'PeerJS library is still loading or blocked — check network connection.',
        '联机组件加载中或被拦截，请检查网络。'
      ));
      return false;
    }
    return true;
  }

  async resolveIceServers() {
    const fallback = Array.isArray(CONFIG.NET.ICE_SERVERS) ? CONFIG.NET.ICE_SERVERS : [];
    const endpoint = typeof CONFIG.NET.TURN_ENDPOINT === 'string' ? CONFIG.NET.TURN_ENDPOINT.trim() : '';

    if (
      !endpoint ||
      typeof window === 'undefined' ||
      window.location?.protocol === 'file:' ||
      typeof fetch !== 'function'
    ) {
      return fallback.slice();
    }

    const now = Date.now();
    if (this._cachedIceServers && now < this._iceCacheExpiresAt) {
      return this._cachedIceServers.slice();
    }

    if (this._iceFetchPromise) {
      return this._iceFetchPromise;
    }

    const timeoutMs = CONFIG.NET.TURN_FETCH_TIMEOUT_MS || 3000;
    const req = (async () => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(endpoint, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller?.signal,
        });
        if (!res.ok) {
          if (res.status === 404) {
            this._cachedIceServers = fallback.slice();
            this._iceCacheExpiresAt = Date.now() + 300000;
          }
          return fallback.slice();
        }

        const data = await res.json();
        const rawList = Array.isArray(data?.iceServers)
          ? data.iceServers
          : (data?.iceServers ? [data.iceServers] : []);
        const dynamicServers = rawList.filter((entry) => entry && entry.urls);

        if (dynamicServers.length === 0) {
          this._cachedIceServers = fallback.slice();
          this._iceCacheExpiresAt = Date.now() + 60000;
          return fallback.slice();
        }

        const seen = new Set();
        const merged = [];
        for (const entry of [...dynamicServers, ...fallback]) {
          const key = JSON.stringify([entry.urls, entry.username || '']);
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(entry);
        }

        const ttlSec = Number(data?.ttl) > 0 ? Number(data.ttl) : 3600;
        this._cachedIceServers = merged;
        this._iceCacheExpiresAt = Date.now() + Math.floor(ttlSec * 0.8 * 1000);
        return merged.slice();
      } catch (_) {
        return fallback.slice();
      } finally {
        if (timer) clearTimeout(timer);
        if (this._iceFetchPromise === req) this._iceFetchPromise = null;
      }
    })();

    this._iceFetchPromise = req;
    return req;
  }

  createPeerInstance(peerId = undefined, iceServers = CONFIG.NET.ICE_SERVERS) {
    const servers = Array.isArray(iceServers) && iceServers.length > 0
      ? iceServers
      : CONFIG.NET.ICE_SERVERS;
    const opts = {
      config: { iceServers: servers },
    };
    return peerId ? new window.Peer(peerId, opts) : new window.Peer(opts);
  }

  async hostRoom() {
    if (!this.ensurePeerLib()) return;
    this.disconnect({ silent: true });
    this._hostRetryCount = 0;
    await this._startHostWithNewCode();
  }

  async _startHostWithNewCode() {
    const code = this.generateRoomCode();
    const peerId = `sp-room-${code}`;
    const opSeq = ++this._peerOpSeq;
    this.roomCode = code;
    this.role = 'host';
    this.localId = 'host';
    this.state.setAuthorityRole('host');
    this.state.ensurePlayerStats?.('host', this.localName);
    this.setConnStatus('connecting', i18n.pick('Connecting to server…', '正在连接服务器…'));

    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }

    const iceServers = await this.resolveIceServers();
    if (opSeq !== this._peerOpSeq || this.role !== 'host') return;

    const peer = this.createPeerInstance(peerId, iceServers);
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      this.lastSnapshotAt = Date.now();
      this.sound.playCashRegister();
      this.setConnStatus('joined', i18n.pick(`Hosting ${code}`, `房间 ${code} 已创建`));
      this.ui.toast(i18n.pick(
        `Hosting Room ${code}! Share this code with up to 5 friends.`,
        `已创建房间 ${code}！最多可邀请 5 位好友加入。`
      ));
      this.notifyUI();
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer) return;
      if (this.connections.size >= this.maxPlayers - 1) {
        conn.on('open', () => {
          conn.send({ type: 'REJECT', code: 'room_full', reason: i18n.pick('Room is full (6/6 players).', '房间已满 (6/6 人)。') });
          setTimeout(() => conn.close(), 200);
        });
        return;
      }
      this.wireHostConnection(conn);
    });

    peer.on('call', (call) => {
      if (this.peer !== peer) return;
      this.handleIncomingVoiceCall(call);
    });
    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (err?.type === 'unavailable-id' && this._hostRetryCount < 5) {
        this._hostRetryCount++;
        this._startHostWithNewCode();
        return;
      }
      this.sound.playError();
      this.setConnStatus('error', err?.type || err?.message || 'Error');
      this.ui.toast(i18n.pick(`Co-op error: ${err.type || err.message}`, `联机错误：${err.type || err.message}`));
    });
    this.notifyUI();
  }

  async joinRoom(rawCode, isReconnect = false) {
    if (!this.ensurePeerLib()) return;
    const code = (rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code.length < 4) {
      this.sound.playError();
      this.ui.toast(i18n.pick('Enter a valid 6-character room code!', '请输入有效的 6 位房间码！'));
      return;
    }

    if (!isReconnect) {
      this.disconnect({ silent: true });
      this.setConnStatus('connecting', i18n.pick('Connecting to server…', '正在连接服务器…'));
    } else {
      this.setConnStatus('reconnecting', i18n.pick('Reconnecting to host…', '正在重连房主…'));
    }

    const opSeq = ++this._peerOpSeq;
    this.roomCode = code;
    this.role = 'client';
    this._dialInFlight = true;
    this.state.setAuthorityRole('client');
    const hostPeerId = `sp-room-${code}`;

    clearTimeout(this._joinTimeout);
    this._joinTimeout = setTimeout(() => {
      this._dialInFlight = false;
      if (this.connStatus !== 'joined') {
        this.sound.playError();
        const msg = i18n.pick(
          'Timed out after 15 seconds — host unreachable (configure Cloudflare TURN secrets or TURN in config.js for different networks).',
          '15 秒连接超时 — 无法连接到房主（跨网络请配置 Cloudflare TURN 凭证或在 config.js 配置 TURN 中继）。'
        );
        this.setConnStatus('error', msg);
        this.ui.toast(msg);
        if (!isReconnect) this.disconnect({ silent: true, keepStatus: true });
      }
    }, CONFIG.NET.JOIN_TIMEOUT_MS);

    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }

    const iceServers = await this.resolveIceServers();
    if (opSeq !== this._peerOpSeq || this.role !== 'client') return;

    const peer = this.createPeerInstance(undefined, iceServers);
    this.peer = peer;

    peer.on('open', (myId) => {
      if (this.peer !== peer) return;
      this.localId = myId;
      this.setConnStatus('looking', i18n.pick(`Looking for room ${code}…`, `正在查找房间 ${code}…`));
      const conn = peer.connect(hostPeerId, { reliable: true });
      this.setConnStatus('dialing', i18n.pick('Connecting to host…', '正在连接房主…'));
      this.wireClientConnection(conn);
    });

    peer.on('call', (call) => {
      if (this.peer !== peer) return;
      this.handleIncomingVoiceCall(call);
    });
    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      clearTimeout(this._joinTimeout);
      this._dialInFlight = false;
      this.sound.playError();
      let errMsg;
      if (err?.type === 'peer-unavailable') {
        errMsg = i18n.pick(`Room ${code} not found.`, `未找到房间 ${code}。`);
      } else if (err?.type === 'network' || err?.type === 'webrtc' || err?.type === 'ice-failed') {
        errMsg = i18n.pick(
          'Host unreachable — different networks may require Cloudflare TURN secrets or TURN in config.js.',
          '无法连接房主 — 不同网络可能需要配置 Cloudflare TURN 凭证或在 config.js 中配置 TURN 服务器。'
        );
      } else {
        errMsg = i18n.pick(`Could not join ${code}: ${err.type || err.message}`, `无法加入 ${code}：${err.type || err.message}`);
      }
      this.setConnStatus('error', errMsg);
      this.ui.toast(errMsg);
      if (!isReconnect) this.disconnect({ silent: true, keepStatus: true });
    });
    this.notifyUI();
  }

  wireHostConnection(conn) {
    conn.on('open', () => {
      this.connections.set(conn.peer, {
        conn,
        name: 'Guest',
        lastSeen: Date.now(),
        phase: this.state.data.phase,
        pingMs: 0,
      });
      this.notifyUI();
    });

    conn.on('data', (msg) => {
      const meta = this.connections.get(conn.peer);
      if (meta) meta.lastSeen = Date.now();
      this.handleHostMessage(conn, msg);
    });

    conn.on('close', () => this.dropGuest(conn.peer, 'disconnected'));
  }

  dropGuest(peerId, reason = 'left') {
    const meta = this.connections.get(peerId);
    if (!meta) return;
    this.connections.delete(peerId);
    this.readyPlayers.delete(peerId);
    if (meta.name) {
      this.recentlyLeft.set(meta.name, { leftAt: Date.now(), peerId });
    }
    this.removeRemoteAvatar(peerId);
    this.handlers.onPeerLeft?.(peerId);
    this.broadcast({ type: 'PEER_LEFT', id: peerId, name: meta.name, reason });
    this.broadcastReadyState();
    this.notifyUI();
  }

  wireClientConnection(conn) {
    this.hostConn = conn;
    conn.on('open', () => {
      this.setConnStatus('syncing', i18n.pick('Syncing…', '正在同步房间状态…'));
      conn.send({
        type: 'HELLO',
        name: this.localName,
        cosmetics: this.state.data.cosmetics,
        bodyParts: this.state.data.bodyParts,
      });
      if (this.voiceEnabled && this.localStream) {
        const call = this.peer.call(conn.peer, this.localStream);
        this.attachVoiceStream(conn.peer, call);
      }
      this.notifyUI();
    });

    conn.on('data', (msg) => this.handleClientMessage(msg));
    conn.on('close', () => {
      this._dialInFlight = false;
      if (this.role !== 'client') return;
      this.startClientReconnectLoop();
    });
  }

  startClientReconnectLoop() {
    if (this._reconnectTimer || this.role !== 'client') return;
    const savedCode = this.roomCode;
    this._reconnectDeadline = Date.now() + CONFIG.NET.HOST_RECONNECT_MS;
    this.setConnStatus('reconnecting', i18n.pick('Connection lost — reconnecting…', '连接中断 — 正在尝试重连…'));
    this.ui.toast(i18n.pick('Lost connection to host, reconnecting (20s)…', '与房主断开连接，正在重连 (20秒)…'));

    this._reconnectTimer = setInterval(() => {
      if (this.connStatus === 'joined') {
        clearInterval(this._reconnectTimer);
        this._reconnectTimer = null;
        return;
      }
      if (Date.now() >= this._reconnectDeadline) {
        clearInterval(this._reconnectTimer);
        this._reconnectTimer = null;
        this.handleHostLostForever();
        return;
      }
      if (!this._dialInFlight) {
        this.joinRoom(savedCode, true);
      }
    }, 3000);
  }

  handleHostLostForever() {
    clearTimeout(this._joinTimeout);
    if (this._reconnectTimer) {
      clearInterval(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    const lastSnapshot = this.state.getSharedSnapshot();
    this.disconnect({ silent: true });
    this.handlers.onHostLeftModal?.(lastSnapshot);
  }

  broadcast(payload, exceptPeerId = null) {
    for (const [pid, meta] of this.connections) {
      if (pid !== exceptPeerId && meta.conn.open) {
        try { meta.conn.send(payload); } catch (_) {}
      }
    }
  }

  broadcastStateSnapshot() {
    if (this.role !== 'host' || this.connections.size === 0) return;
    this.lastSnapshotAt = Date.now();
    this.broadcast({
      type: 'STATE_SNAPSHOT',
      data: this.state.getSharedSnapshot(),
      hostName: this.localName,
    });
  }

  broadcastPhase(phase) {
    if (this.role !== 'host' || this.connections.size === 0) return;
    this.lastSnapshotAt = Date.now();
    const d = this.state.data;
    this.broadcast({
      type: 'PHASE',
      phase,
      day: d.day,
      floor: d.floor,
      daySeed: d.daySeed,
      floorLayout: d.floorLayout,
      quota: d.quota,
      bank: d.balance,
      tickets: d.tickets,
      timerEndsAt: d.timerEndsAt,
      data: this.state.getSharedSnapshot(),
      serverTime: Date.now(),
    });
  }

  broadcastBankEvent(delta, reason, byPlayer = null, ticketDelta = 0) {
    if (this.role !== 'host' || this.connections.size === 0) return;
    this.broadcast({
      type: 'BANK',
      bank: this.state.data.balance,
      tickets: this.state.data.tickets,
      delta,
      ticketDelta,
      reason,
      byPlayer: byPlayer || this.localName,
    });
  }

  broadcastReadyState() {
    if (this.role !== 'host') return;
    const summary = this.getReadySummary();
    this.broadcast({ type: 'READY_STATE', ...summary });
    this.notifyUI();
  }

  // ---- Group Travel Ready System ----
  setReady(zone, isReady) {
    if (this.role === 'offline') {
      if (isReady) this.handlers.onGroupTransition?.(zone);
      return;
    }
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'READY_TOGGLE', zone, ready: isReady });
        if (isReady) {
          this.ui.toast(i18n.pick(
            'Ready! Waiting for teammates to board…',
            '已就绪！正在等待队友集合…'
          ));
        }
      }
      return;
    }
    // Host authority
    this._applyHostReadyToggle('host', zone, isReady);
    if (isReady && this.readyZone === zone && this.readyPlayers.size < this.getPlayerCount()) {
      const s = this.getReadySummary();
      this.ui.toast(i18n.pick(
        `Ready! Waiting for players (${s.readyCount}/${s.totalPlayers})…`,
        `已就绪！等待其他玩家 (${s.readyCount}/${s.totalPlayers})…`
      ));
    }
  }

  _applyHostReadyToggle(peerId, zone, isReady) {
    if (isReady) {
      if (this.readyZone && this.readyZone !== zone) {
        this.readyPlayers.clear();
      }
      this.readyZone = zone;
      this.readyPlayers.add(peerId);
    } else if (this.readyZone === zone) {
      this.readyPlayers.delete(peerId);
      if (this.readyPlayers.size === 0) this.readyZone = null;
    }
    this._evaluateReadyTransition();
  }

  _evaluateReadyTransition() {
    const total = this.getPlayerCount();
    const readyCount = this.readyPlayers.size;
    if (!this.readyZone || readyCount === 0) {
      this.readyTimerActive = false;
      this.readyCountdown = 0;
      this.broadcastReadyState();
      return;
    }
    if (readyCount >= total) {
      const targetZone = this.readyZone;
      this.readyPlayers.clear();
      this.readyZone = null;
      this.readyTimerActive = false;
      this.readyCountdown = 0;
      this.broadcastReadyState();
      this.handlers.onGroupTransition?.(targetZone);
      return;
    }
    if (readyCount > total / 2) {
      if (!this.readyTimerActive) {
        this.readyTimerActive = true;
        this.readyCountdown = CONFIG.NET.READY_COUNTDOWN_S;
      }
    } else {
      this.readyTimerActive = false;
      this.readyCountdown = 0;
    }
    this.broadcastReadyState();
  }

  // ---- Request Senders (used by both Host and Guest transparently) ----
  sendSetBet({ machineId, amount = 0, mode = 'typing', preset = null }) {
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'SET_BET', machineId, amount, mode, preset, playerName: this.localName });
      }
      return;
    }
    this.handlers.onHostSetBet?.({
      machineId,
      amount,
      mode,
      preset,
      playerId: this.localId,
      playerName: this.localName,
      isLocal: true,
    });
  }

  sendSetChoice({ machineId, choice }) {
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'SET_CHOICE', machineId, choice, playerName: this.localName });
      }
      return;
    }
    this.handlers.onHostSetChoice?.({
      machineId,
      choice,
      playerId: this.localId,
      playerName: this.localName,
      isLocal: true,
    });
  }

  sendPressBet({ machineId }) {
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'PRESS_BET', machineId, playerId: this.localId, playerName: this.localName });
      }
      return;
    }
    this.handlers.onHostPressBet?.({
      machineId,
      playerId: this.localId,
      playerName: this.localName,
      isLocal: true,
    });
  }

  sendRoundAction(req) {
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'ROUND_ACTION', ...req, playerName: this.localName });
      }
      return;
    }
    this.handlers.onHostRoundAction?.({
      ...req,
      playerId: this.localId,
      playerName: this.localName,
      isLocal: true,
    });
  }

  sendItemUse(req) {
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'ITEM_USE', ...req, playerName: this.localName });
      }
      return;
    }
    this.handlers.onHostItemUse?.({
      ...req,
      playerId: this.localId,
      playerName: this.localName,
      isLocal: true,
    });
  }

  sendLobbyRequest(action, payload = {}) {
    if (this.role === 'client') {
      if (this.hostConn?.open) {
        this.hostConn.send({ type: 'LOBBY_REQ', action, payload, playerName: this.localName });
      }
      return;
    }
    this.handlers.onHostLobbyAction?.({
      action,
      payload,
      playerId: this.localId,
      playerName: this.localName,
      isLocal: true,
    });
  }

  // ---- Host Message Handler ----
  handleHostMessage(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    const meta = this.connections.get(conn.peer);

    if (msg.type === 'HELLO') {
      const cleanName = (msg.name || 'Friend').trim().slice(0, 14) || 'Friend';
      if (meta) meta.name = cleanName;
      const rejoined = this.recentlyLeft.get(cleanName);
      const isRejoin = rejoined && (Date.now() - rejoined.leftAt <= CONFIG.NET.REJOIN_GRACE_MS);
      if (isRejoin) this.recentlyLeft.delete(cleanName);

      this.state.ensurePlayerStats?.('host', this.localName);
      this.state.ensurePlayerStats?.(conn.peer, cleanName, true);

      this.upsertRemoteAvatar(conn.peer, {
        name: cleanName,
        isHost: false,
        phase: this.state.data.phase,
        cosmetics: msg.cosmetics,
        bodyParts: msg.bodyParts,
      });

      // Build full player roster for the joining player
      const players = [{
        id: 'host',
        name: this.localName,
        isHost: true,
        phase: this.state.data.phase,
        x: this.player.body.position.x,
        y: this.player.body.position.y,
        z: this.player.body.position.z,
        yaw: this.player.yaw,
        cosmetics: this.state.data.cosmetics,
        bodyParts: this.state.data.bodyParts,
      }];
      for (const [pid, av] of this.remoteAvatars) {
        if (pid === conn.peer) continue;
        players.push({
          id: pid,
          name: av.name,
          isHost: false,
          phase: av.phase,
          x: av.group.position.x,
          y: av.group.position.y,
          z: av.group.position.z,
          yaw: av.targetYaw,
          cosmetics: av.cosmetics,
          bodyParts: av.bodyParts,
        });
      }

      conn.send({
        type: 'WELCOME',
        yourId: conn.peer,
        players,
        snapshot: this.state.getSharedSnapshot(),
        readyState: this.getReadySummary(),
        serverTime: Date.now(),
      });

      this.broadcast({
        type: 'PEER_JOINED',
        id: conn.peer,
        name: cleanName,
        isHost: false,
        phase: this.state.data.phase,
        cosmetics: msg.cosmetics,
        bodyParts: msg.bodyParts,
      }, conn.peer);

      this.ui.toast(i18n.pick(
        isRejoin ? `${cleanName} rejoined the room!` : `${cleanName} joined the room!`,
        isRejoin ? `${cleanName} 已重新加入房间！` : `${cleanName} 加入了房间！`
      ));
      this.notifyUI();
    } else if (msg.type === 'HB') {
      conn.send({ type: 'HB_ACK', serverTime: Date.now() });
    } else if (msg.type === 'PING') {
      conn.send({ type: 'PONG', t0: msg.t0, serverTime: Date.now() });
    } else if (msg.type === 'RESYNC_REQ') {
      conn.send({ type: 'STATE_SNAPSHOT', data: this.state.getSharedSnapshot(), hostName: this.localName });
    } else if (msg.type === 'POSE') {
      if (meta) meta.phase = msg.phase || this.state.data.phase;
      this.upsertRemoteAvatar(conn.peer, msg);
      this.broadcast({ type: 'PEER_POSE', id: conn.peer, ...msg }, conn.peer);
    } else if (msg.type === 'EMOTE') {
      this.showAvatarEmote(conn.peer, msg.label);
      this.broadcast({ type: 'PEER_EMOTE', id: conn.peer, label: msg.label }, conn.peer);
    } else if (msg.type === 'WHACK') {
      if (msg.targetId === 'host' || msg.targetId === 'local') {
        this.sound.playBatWhack();
        this.player.body.velocity.y = 9.5;
        this.ui.toast(i18n.pick('💥 A teammate whacked you with the Baseball Bat!', '💥 队友用棒球棍把你打飞了！'));
      } else {
        this.triggerAvatarRagdoll(msg.targetId);
        this.broadcast({ type: 'PEER_WHACK', targetId: msg.targetId }, conn.peer);
      }
    } else if (msg.type === 'READY_TOGGLE') {
      this._applyHostReadyToggle(conn.peer, msg.zone, !!msg.ready);
      if (msg.ready && this.readyZone === msg.zone && this.readyPlayers.size < this.getPlayerCount()) {
        const s = this.getReadySummary();
        this.ui.toast(i18n.pick(
          `${meta?.name || 'Teammate'} is ready (${s.readyCount}/${s.totalPlayers})!`,
          `${meta?.name || '队友'} 已就绪 (${s.readyCount}/${s.totalPlayers})！`
        ));
      }
    } else if (msg.type === 'RENAME') {
      const cleanName = (msg.name || 'Friend').trim().slice(0, 14) || 'Friend';
      if (meta) meta.name = cleanName;
      const av = this.remoteAvatars.get(conn.peer);
      if (av) {
        av.name = cleanName;
        av.tag.material.map = makeNameTagTexture(cleanName, av.emote);
        av.tag.material.needsUpdate = true;
      }
      this.state.ensurePlayerStats?.(conn.peer, cleanName);
      this.broadcastStateSnapshot();
      this.notifyUI();
    } else if (msg.type === 'SET_BET') {
      this.handlers.onHostSetBet?.({
        machineId: msg.machineId,
        amount: msg.amount,
        mode: msg.mode || 'typing',
        preset: msg.preset || null,
        playerId: conn.peer,
        playerName: meta?.name || msg.playerName || 'Guest',
        replyConn: conn,
        isLocal: false,
      });
    } else if (msg.type === 'SET_CHOICE') {
      this.handlers.onHostSetChoice?.({
        machineId: msg.machineId,
        choice: msg.choice,
        playerId: conn.peer,
        playerName: meta?.name || msg.playerName || 'Guest',
        replyConn: conn,
        isLocal: false,
      });
    } else if (msg.type === 'PRESS_BET') {
      this.handlers.onHostPressBet?.({
        machineId: msg.machineId,
        playerId: conn.peer,
        playerName: meta?.name || msg.playerName || 'Guest',
        replyConn: conn,
        isLocal: false,
      });
    } else if (msg.type === 'ROUND_ACTION') {
      this.handlers.onHostRoundAction?.({
        ...msg,
        playerId: conn.peer,
        playerName: meta?.name || msg.playerName || 'Guest',
        replyConn: conn,
        isLocal: false,
      });
    } else if (msg.type === 'ITEM_USE') {
      this.handlers.onHostItemUse?.({
        ...msg,
        playerId: conn.peer,
        playerName: meta?.name || msg.playerName || 'Guest',
        replyConn: conn,
        isLocal: false,
      });
    } else if (msg.type === 'LOBBY_REQ') {
      this.handlers.onHostLobbyAction?.({
        action: msg.action,
        payload: msg.payload || {},
        playerId: conn.peer,
        playerName: meta?.name || msg.playerName || 'Guest',
        replyConn: conn,
        isLocal: false,
      });
    }
  }

  // ---- Client Message Handler ----
  handleClientMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'REJECT') {
      clearTimeout(this._joinTimeout);
      this._dialInFlight = false;
      this.sound.playError();
      this.setConnStatus('error', msg.reason);
      this.ui.toast(msg.reason);
      this.disconnect({ silent: true, keepStatus: true });
    } else if (msg.type === 'WELCOME') {
      clearTimeout(this._joinTimeout);
      this._dialInFlight = false;
      if (this._reconnectTimer) {
        clearInterval(this._reconnectTimer);
        this._reconnectTimer = null;
      }
      this.localId = msg.yourId || this.localId;
      this.clockOffsetMs = (msg.serverTime || Date.now()) - Date.now();
      this.lastSnapshotAt = Date.now();
      for (const p of msg.players || []) {
        this.upsertRemoteAvatar(p.id, p);
      }
      if (msg.readyState) this.remoteReadyState = msg.readyState;
      this.state.applySharedSnapshot(msg.snapshot, { forceRewind: true });
      this.sound.playCashRegister();
      this.setConnStatus('joined', i18n.pick(`Joined ${this.roomCode}`, `已加入房间 ${this.roomCode}`));
      this.ui.toast(i18n.pick(`Joined Room ${this.roomCode}! Synced with host.`, `已加入房间 ${this.roomCode}！与房主同步完成。`));
      this.notifyUI();
    } else if (msg.type === 'HOST_CLOSING') {
      this.handleHostLostForever();
    } else if (msg.type === 'STATE_SNAPSHOT') {
      this.lastSnapshotAt = Date.now();
      this.state.applySharedSnapshot(msg.data, { forceRewind: !!msg.forceRewind, timeRewind: !!msg.timeRewind });
    } else if (msg.type === 'PHASE') {
      this.lastSnapshotAt = Date.now();
      if (msg.serverTime) this.clockOffsetMs = msg.serverTime - Date.now();
      this.state.applySharedSnapshot(msg.data, { forceRewind: true });
    } else if (msg.type === 'BANK') {
      this.state.applyAuthoritativeBank(msg);
      this.handlers.onClientBankEvent?.(msg);
    } else if (msg.type === 'CHECKSUM') {
      const local = this.state.computeChecksum();
      this.lastChecksum = msg.hash;
      if (local.hash !== msg.hash) {
        this.desyncCount++;
        const diffs = [];
        for (const k of Object.keys(msg.fields || {})) {
          if (local.fields[k] !== msg.fields[k]) {
            diffs.push(`${k}(local=${local.fields[k]}, host=${msg.fields[k]})`);
          }
        }
        console.warn('[DesyncDetector] Checksum mismatch:', diffs.join(', ') || `${local.hash} !== ${msg.hash}`);
        if (this.hostConn?.open) {
          this.hostConn.send({ type: 'RESYNC_REQ', diffs });
        }
      }
    } else if (msg.type === 'PONG') {
      const rtt = Math.max(1, Date.now() - (msg.t0 || Date.now()));
      this.pingMs = Math.round(rtt);
      if (msg.serverTime) {
        const sampleOffset = (msg.serverTime + rtt * 0.5) - Date.now();
        this.clockOffsetMs = this.clockOffsetMs * 0.6 + sampleOffset * 0.4;
      }
      this.notifyUI();
    } else if (msg.type === 'READY_STATE') {
      this.remoteReadyState = {
        zone: msg.zone,
        readyCount: msg.readyCount,
        totalPlayers: msg.totalPlayers,
        countdown: msg.countdown,
        readyIds: msg.readyIds || [],
      };
      this.notifyUI();
    } else if (msg.type === 'PEER_JOINED') {
      this.upsertRemoteAvatar(msg.id, msg);
      this.ui.toast(i18n.pick(`${msg.name} joined the room!`, `${msg.name} 加入了房间！`));
      this.notifyUI();
    } else if (msg.type === 'PEER_POSE') {
      this.upsertRemoteAvatar(msg.id, msg);
    } else if (msg.type === 'PEER_LEFT') {
      this.removeRemoteAvatar(msg.id);
      this.notifyUI();
    } else if (msg.type === 'PEER_EMOTE') {
      this.showAvatarEmote(msg.id, msg.label);
    } else if (msg.type === 'PEER_WHACK') {
      if (msg.targetId === this.localId) {
        this.sound.playBatWhack();
        this.player.body.velocity.y = 9.5;
        this.ui.toast(i18n.pick('💥 A teammate whacked you with the Baseball Bat!', '💥 队友用棒球棍把你打飞了！'));
      } else {
        this.triggerAvatarRagdoll(msg.targetId);
      }
    } else if (msg.type === 'MACHINE_STATE') {
      this.handlers.onClientMachineState?.(msg);
    } else if (msg.type === 'BET_REJECTED') {
      this.handlers.onClientBetRejected?.(msg);
    } else if (msg.type === 'ROUND_START') {
      this.handlers.onClientRoundStart?.(msg);
    } else if (msg.type === 'ROUND_STEP') {
      this.handlers.onClientRoundStep?.(msg);
    } else if (msg.type === 'ROUND_END') {
      this.handlers.onClientRoundEnd?.(msg);
    } else if (msg.type === 'ITEM_EFFECT') {
      this.handlers.onClientItemEffect?.(msg);
    } else if (msg.type === 'LOBBY_RES') {
      this.handlers.onClientLobbyRes?.(msg);
      if (msg.toast) this.ui.toast(msg.toast);
      if (msg.error) this.sound.playError();
    } else if (msg.type === 'SKETCHY_GRANT') {
      this.handlers.onClientSketchyGrant?.(msg);
    }
  }

  // ---- Proximity Voice Chat (Optional, WebRTC + HRTF PannerNode) ----
  async toggleVoiceChat() {
    if (!this.state.data.bodyParts.mouth) {
      this.sound.playError();
      this.ui.toast(i18n.pick(
        '🤐 Cannot use voice chat while your Mouth is sold! Buy it back at the Body Shredder.',
        '🤐 嘴巴已被卖掉，无法使用语音！请在人体粉碎机买回。'
      ));
      return;
    }
    if (this.voiceEnabled) {
      this.voiceEnabled = false;
      this.localStream?.getTracks().forEach((t) => t.stop());
      this.localStream = null;
      this.ui.toast(i18n.pick('Proximity Voice Chat muted.', '近距离语音已静音。'));
      this.notifyUI();
      return;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.voiceEnabled = true;
      this.syncMicMuteFromBodyParts();
      if (this.role === 'host') {
        for (const pid of this.connections.keys()) {
          const call = this.peer.call(pid, this.localStream);
          this.attachVoiceStream(pid, call);
        }
      } else if (this.role === 'client' && this.hostConn) {
        const call = this.peer.call(this.hostConn.peer, this.localStream);
        this.attachVoiceStream(this.hostConn.peer, call);
      }
      this.ui.toast(i18n.pick('🎙️ Proximity Voice Chat ON! Louder when near teammates.', '🎙️ 近距离语音已开启！'));
      this.notifyUI();
    } catch (_) {
      this.sound.playError();
      this.ui.toast(i18n.pick('Microphone unavailable — game continues normally.', '麦克风不可用，游戏将继续正常运行。'));
    }
  }

  syncMicMuteFromBodyParts() {
    if (!this.localStream) return;
    const hasMouth = !!this.state.data.bodyParts.mouth;
    this.localStream.getAudioTracks().forEach((t) => { t.enabled = hasMouth && this.voiceEnabled; });
  }

  handleIncomingVoiceCall(call) {
    try {
      call.answer(this.localStream || undefined);
      this.attachVoiceStream(call.peer, call);
    } catch (_) {}
  }

  attachVoiceStream(peerId, call) {
    call.on('stream', (remoteStream) => {
      try {
        const ctx = this.sound.ensure();
        if (!ctx) return;
        const src = ctx.createMediaStreamSource(remoteStream);
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 2.0;
        panner.maxDistance = 24.0;
        panner.rolloffFactor = 1.8;
        src.connect(panner);
        panner.connect(ctx.destination);
        this.voiceCalls.set(peerId, { call, panner });
      } catch (_) {}
    });
  }

  // ---- Remote Avatars with 100 ms Interpolation Buffer & Cross-Phase Hiding ----
  upsertRemoteAvatar(id, info) {
    let av = this.remoteAvatars.get(id);
    const now = performance.now();
    if (!av) {
      const group = new THREE.Group();
      const character = new StylizedCharacter({
        outfitColor: 0x14b8a6,
        hatId: info.cosmetics?.equippedHat || 'none',
        accessoryId: info.cosmetics?.equippedAccessory || 'none',
        bodyParts: info.bodyParts || { eye: true, mouth: true, body: true },
      });
      group.add(character.root);

      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeNameTagTexture(info.name || 'Friend'), transparent: true }));
      tag.position.y = 2.45;
      tag.scale.set(1.8, 0.68, 1);
      group.add(tag);

      const ix = typeof info.x === 'number' ? info.x : 2;
      const iy = typeof info.y === 'number' ? info.y : 0;
      const iz = typeof info.z === 'number' ? info.z : 6;
      group.position.set(ix, iy, iz);
      this.scene.add(group);
      av = {
        id,
        group,
        character,
        tag,
        name: info.name || 'Friend',
        isHost: !!info.isHost,
        isBot: !!info.isBot,
        phase: info.phase || this.state.data.phase,
        cosmetics: info.cosmetics || null,
        bodyParts: info.bodyParts || null,
        poseBuffer: [{ t: now, x: ix, y: iy, z: iz, yaw: info.yaw || 0 }],
        targetPos: new THREE.Vector3(ix, iy, iz),
        prevPos: new THREE.Vector3(ix, iy, iz),
        targetYaw: info.yaw || 0,
        ragdollT: 0,
        emote: '',
        emoteT: 0,
        botPhase: Math.random() * Math.PI * 2,
      };
      this.remoteAvatars.set(id, av);
    }

    if (info.name) av.name = info.name;
    if (info.phase) av.phase = info.phase;
    if (typeof info.x === 'number') {
      av.targetPos.set(info.x, info.y, info.z);
      av.poseBuffer.push({ t: now, x: info.x, y: info.y, z: info.z, yaw: info.yaw || 0 });
      if (av.poseBuffer.length > 24) av.poseBuffer.shift();
    }
    if (typeof info.yaw === 'number') av.targetYaw = info.yaw;

    const appearance = {};
    if (info.cosmetics) {
      av.cosmetics = info.cosmetics;
      const out = CONFIG.COSMETICS.outfits.find((o) => o.id === info.cosmetics.equippedOutfit);
      if (out) appearance.outfitColor = out.color;
      if (info.cosmetics.equippedHat) appearance.hatId = info.cosmetics.equippedHat;
      if (info.cosmetics.equippedAccessory) appearance.accessoryId = info.cosmetics.equippedAccessory;
    }
    if (info.bodyParts) {
      av.bodyParts = info.bodyParts;
      appearance.bodyParts = info.bodyParts;
    }
    if (Object.keys(appearance).length) av.character.applyAppearance(appearance);
  }

  removeRemoteAvatar(id) {
    const av = this.remoteAvatars.get(id);
    if (av) {
      this.scene.remove(av.group);
      this.remoteAvatars.delete(id);
    }
    const vc = this.voiceCalls.get(id);
    if (vc) {
      try { vc.call.close(); } catch (_) {}
      this.voiceCalls.delete(id);
    }
  }

  showAvatarEmote(id, label) {
    const av = this.remoteAvatars.get(id);
    if (!av) return;
    av.emote = label;
    av.emoteT = 3.2;
    av.tag.material.map = makeNameTagTexture(av.name, label);
    av.tag.material.needsUpdate = true;
  }

  sendEmote(label) {
    if (this.role === 'host') this.broadcast({ type: 'PEER_EMOTE', id: 'host', label });
    else if (this.role === 'client' && this.hostConn?.open) this.hostConn.send({ type: 'EMOTE', label });
  }

  triggerAvatarRagdoll(id) {
    const av = this.remoteAvatars.get(id);
    if (!av) return;
    av.ragdollT = 2.6;
    av.character?.triggerKnockdown?.();
  }

  tryWhackRemotePlayer(origin) {
    for (const [id, av] of this.remoteAvatars) {
      if (!av.group.visible) continue;
      if (origin.distanceTo(av.group.position) < 4.2) {
        this.triggerAvatarRagdoll(id);
        this.ui.toast(i18n.pick(`💥 Whacked ${av.name} into ragdoll!`, `💥 把 ${av.name} 打成了布娃娃！`));
        if (this.role === 'host') this.broadcast({ type: 'PEER_WHACK', targetId: id });
        else if (this.role === 'client' && this.hostConn?.open) this.hostConn.send({ type: 'WHACK', targetId: id });
        return true;
      }
    }
    return false;
  }

  spawnTestBot() {
    const id = 'bot_' + (this.remoteAvatars.size + 1);
    const p = this.player.body.position;
    this.upsertRemoteAvatar(id, {
      name: 'Co-op Bot ' + (this.remoteAvatars.size + 1),
      isBot: true,
      phase: this.state.data.phase,
      x: p.x + 2.4, y: 0, z: p.z - 2.4,
      cosmetics: { equippedHat: 'shark_fin', equippedOutfit: 'suit_pink' },
      bodyParts: { eye: false, mouth: true, body: true },
    });
    this.showAvatarEmote(id, '👋 Wave');
    this.notifyUI();
  }

  disconnect({ silent = false, keepStatus = false } = {}) {
    this._peerOpSeq++;
    this._dialInFlight = false;
    clearTimeout(this._joinTimeout);
    if (this._reconnectTimer) {
      clearInterval(this._reconnectTimer);
      this._reconnectTimer = null;
    }
    if (this.role === 'host') {
      this.broadcast({ type: 'HOST_CLOSING' });
    }
    for (const meta of this.connections.values()) {
      try { meta.conn.close(); } catch (_) {}
    }
    this.connections.clear();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch (_) {}
      this.hostConn = null;
    }
    for (const id of Array.from(this.remoteAvatars.keys())) this.removeRemoteAvatar(id);
    if (this.peer) {
      try { this.peer.destroy(); } catch (_) {}
      this.peer = null;
    }
    this.role = 'offline';
    this.localId = 'local';
    this.roomCode = '';
    this.pingMs = 0;
    this.clockOffsetMs = 0;
    this.readyZone = null;
    this.readyPlayers.clear();
    this.readyTimerActive = false;
    this.readyCountdown = 0;
    this.state.setAuthorityRole('offline');
    if (!keepStatus) this.setConnStatus('offline', '');
    if (!silent) this.notifyUI();
  }

  update(dt, camera) {
    const nowMs = Date.now();
    const perfNow = performance.now();

    // 1. Broadcast local pose at ~15 Hz
    if (this.role !== 'offline') {
      this._poseAccum += dt;
      if (this._poseAccum >= 1 / CONFIG.NET.POSE_HZ) {
        this._poseAccum = 0;
        const p = this.player.body.position;
        const pose = {
          type: 'POSE',
          name: this.localName,
          isHost: this.role === 'host',
          phase: this.state.data.phase,
          x: p.x, y: p.y, z: p.z,
          yaw: this.player.yaw,
          cosmetics: this.state.data.cosmetics,
          bodyParts: this.state.data.bodyParts,
        };
        if (this.role === 'host') this.broadcast({ ...pose, type: 'PEER_POSE', id: 'host' });
        else if (this.hostConn?.open) this.hostConn.send(pose);
      }
    }

    // 2. Host periodic duties: resync (5s), checksum (2s), guest timeout (10s), ready countdown
    if (this.role === 'host') {
      this._resyncAccum += dt * 1000;
      if (this._resyncAccum >= CONFIG.NET.RESYNC_MS) {
        this._resyncAccum = 0;
        this.broadcastStateSnapshot();
      }

      this._checksumAccum += dt * 1000;
      if (this._checksumAccum >= CONFIG.NET.CHECKSUM_MS) {
        this._checksumAccum = 0;
        const cs = this.state.computeChecksum();
        this.lastChecksum = cs.hash;
        if (this.connections.size > 0) {
          this.broadcast({ type: 'CHECKSUM', ...cs, serverTime: nowMs });
        }
      }

      for (const [pid, meta] of Array.from(this.connections.entries())) {
        if (nowMs - meta.lastSeen > CONFIG.NET.GUEST_TIMEOUT_MS) {
          this.ui.toast(i18n.pick(`${meta.name} timed out.`, `${meta.name} 连接超时。`));
          this.dropGuest(pid, 'timeout');
        }
      }

      if (this.readyTimerActive && this.readyZone) {
        const prevSec = Math.ceil(this.readyCountdown);
        this.readyCountdown = Math.max(0, this.readyCountdown - dt);
        if (this.readyCountdown <= 0) {
          const targetZone = this.readyZone;
          this.readyPlayers.clear();
          this.readyZone = null;
          this.readyTimerActive = false;
          this.broadcastReadyState();
          this.handlers.onGroupTransition?.(targetZone);
        } else if (Math.ceil(this.readyCountdown) !== prevSec) {
          this.broadcastReadyState();
        }
      }
    }

    // 3. Client periodic duties: 2s Heartbeat, 5s PING/PONG
    if (this.role === 'client' && this.hostConn?.open) {
      this._hbAccum += dt * 1000;
      if (this._hbAccum >= CONFIG.NET.HEARTBEAT_MS) {
        this._hbAccum = 0;
        this.hostConn.send({ type: 'HB', t: nowMs });
      }
      this._pingAccum += dt * 1000;
      if (this._pingAccum >= CONFIG.NET.PING_MS) {
        this._pingAccum = 0;
        this.hostConn.send({ type: 'PING', t0: nowMs });
      }
    }

    // 4. Web AudioListener for 3D proximity voice
    const ctx = this.sound.ctx;
    if (ctx && ctx.listener && this.voiceCalls.size > 0) {
      const cp = camera.position;
      if (ctx.listener.positionX) {
        ctx.listener.positionX.value = cp.x;
        ctx.listener.positionY.value = cp.y;
        ctx.listener.positionZ.value = cp.z;
      }
    }

    // 5. Interpolate remote avatars using 100ms buffer & hide cross-phase avatars
    const renderTime = perfNow - CONFIG.NET.POSE_BUFFER_MS;
    const localPhase = this.state.data.phase;
    for (const [id, av] of this.remoteAvatars) {
      av.group.visible = !av.phase || av.phase === localPhase;
      av.prevPos.copy(av.group.position);

      if (av.isBot) {
        av.botPhase += dt * 1.3;
        const vx = Math.cos(av.botPhase) * 2.2;
        const vz = Math.sin(av.botPhase) * 2.2;
        av.targetPos.x += vx * dt;
        av.targetPos.z += vz * dt;
        av.targetYaw = Math.atan2(vx, vz);
        av.group.position.lerp(av.targetPos, Math.min(1, dt * 12));
      } else if (av.poseBuffer.length >= 2) {
        const buf = av.poseBuffer;
        while (buf.length > 2 && buf[1].t <= renderTime) buf.shift();
        const a = buf[0];
        const b = buf[1];
        const span = Math.max(1, b.t - a.t);
        const alpha = Math.max(0, Math.min(1, (renderTime - a.t) / span));
        av.group.position.set(
          a.x + (b.x - a.x) * alpha,
          a.y + (b.y - a.y) * alpha,
          a.z + (b.z - a.z) * alpha
        );
        // Shortest-angle yaw lerp
        let dyaw = b.yaw - a.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        av.targetYaw = a.yaw + dyaw * alpha;
      } else {
        av.group.position.lerp(av.targetPos, Math.min(1, dt * 12));
      }

      const dx = av.group.position.x - av.prevPos.x;
      const dz = av.group.position.z - av.prevPos.z;
      const horizDist = Math.hypot(dx, dz);
      const actualSpeed = horizDist / Math.max(dt, 0.001);
      const airborne = av.group.position.y > 0.25;

      if (av.ragdollT > 0) {
        av.ragdollT = Math.max(0, av.ragdollT - dt);
        av.character.update(dt, 0, true, 0);
      } else {
        av.group.rotation.set(0, av.targetYaw, 0);
        av.character.update(dt, actualSpeed, airborne, horizDist);
      }

      if (av.emoteT > 0) {
        av.emoteT -= dt;
        if (av.emoteT <= 0) {
          av.emote = '';
          av.tag.material.map = makeNameTagTexture(av.name);
          av.tag.material.needsUpdate = true;
        }
      }
      const vc = this.voiceCalls.get(id);
      if (vc?.panner?.positionX) {
        vc.panner.positionX.value = av.group.position.x;
        vc.panner.positionY.value = av.group.position.y + 1.5;
        vc.panner.positionZ.value = av.group.position.z;
      }
    }
  }
}
