import * as THREE from 'three';
import { CONFIG } from './config.js';
import { ALL_GAMES } from './games/floors23.js';
import { StylizedCharacter } from './characters.js';

function makeNameTagTexture(name, emote = '') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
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
 * + 3D Cartoon Remote Avatars (Cosmetics & Missing Body Parts) + HRTF Proximity Voice Chat.
 */
export class MultiplayerManager {
  constructor({ scene, state, sound, player, ui, getCasino }) {
    this.scene = scene;
    this.state = state;
    this.sound = sound;
    this.player = player;
    this.ui = ui;
    this.getCasino = getCasino;

    this.maxPlayers = 6;
    this.peer = null;
    this.role = 'offline'; // 'offline' | 'host' | 'client'
    this.roomCode = '';
    this.localName = 'Player_' + Math.floor(100 + Math.random() * 899);
    this.connections = new Map(); // peerId -> DataConnection
    this.voiceCalls = new Map();  // peerId -> { call, panner, gain }
    this.remoteAvatars = new Map(); // peerId -> { group, targetPos, targetYaw, name, ragdollT, emote, emoteT, ... }

    this.localStream = null;
    this.voiceEnabled = false;
    this.syncAccum = 0;
    this.listeners = new Set();

    this.state.on('bodyPartsChanged', () => this.syncMicMuteFromBodyParts());
    this.state.on('stateChanged', () => {
      if (this.role === 'host') this.broadcastStateSnapshot();
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  notifyUI() {
    for (const fn of this.listeners) fn(this.getStatus());
  }

  getStatus() {
    const players = [{ id: 'local', name: this.localName, isHost: this.role !== 'client', isLocal: true }];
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
    };
  }

  setPlayerName(name) {
    const clean = (name || '').trim().slice(0, 14);
    if (clean) this.localName = clean;
    this.notifyUI();
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  ensurePeerLib() {
    if (typeof window.Peer === 'undefined') {
      this.ui.toast('PeerJS library is still loading or blocked — check network connection.');
      return false;
    }
    return true;
  }

  hostRoom() {
    if (!this.ensurePeerLib()) return;
    this.disconnect();
    const code = this.generateRoomCode();
    const peerId = `sp-room-${code}`;
    this.roomCode = code;
    this.role = 'host';

    this.peer = new window.Peer(peerId);
    this.peer.on('open', () => {
      this.sound.playCashRegister();
      this.ui.toast(`Hosting Room ${code}! Share this code with up to 5 friends.`);
      this.notifyUI();
    });

    this.peer.on('connection', (conn) => {
      if (this.connections.size >= this.maxPlayers - 1) {
        conn.on('open', () => {
          conn.send({ type: 'REJECT', reason: 'Room is full (6/6 players).' });
          setTimeout(() => conn.close(), 200);
        });
        return;
      }
      this.wireHostConnection(conn);
    });

    this.peer.on('call', (call) => this.handleIncomingVoiceCall(call));
    this.peer.on('error', (err) => {
      this.sound.playError();
      this.ui.toast(`Co-op error: ${err.type || err.message}`);
    });
    this.notifyUI();
  }

  joinRoom(rawCode) {
    if (!this.ensurePeerLib()) return;
    const code = (rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code.length < 4) {
      this.sound.playError();
      this.ui.toast('Enter a valid 6-character room code!');
      return;
    }
    this.disconnect();
    this.roomCode = code;
    this.role = 'client';
    const hostPeerId = `sp-room-${code}`;

    this.peer = new window.Peer();
    this.peer.on('open', () => {
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      this.wireClientConnection(conn);
    });
    this.peer.on('call', (call) => this.handleIncomingVoiceCall(call));
    this.peer.on('error', (err) => {
      this.sound.playError();
      this.ui.toast(`Could not join ${code}: ${err.type || err.message}`);
      this.disconnect();
    });
    this.notifyUI();
  }

  wireHostConnection(conn) {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      // Send immediate authoritative snapshot to the new guest
      conn.send({ type: 'STATE_SNAPSHOT', data: this.state.data, hostName: this.localName });
      this.notifyUI();
    });

    conn.on('data', (msg) => this.handleHostMessage(conn, msg));
    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.removeRemoteAvatar(conn.peer);
      this.broadcast({ type: 'PEER_LEFT', id: conn.peer });
      this.notifyUI();
    });
  }

  wireClientConnection(conn) {
    this.hostConn = conn;
    conn.on('open', () => {
      this.sound.playCashRegister();
      this.ui.toast(`Joined Room ${this.roomCode}! Synced with host.`);
      conn.send({ type: 'HELLO', name: this.localName, cosmetics: this.state.data.cosmetics, bodyParts: this.state.data.bodyParts });
      if (this.voiceEnabled && this.localStream) {
        const call = this.peer.call(conn.peer, this.localStream);
        this.attachVoiceStream(conn.peer, call);
      }
      this.notifyUI();
    });

    conn.on('data', (msg) => this.handleClientMessage(msg));
    conn.on('close', () => {
      this.ui.toast('Disconnected from host.');
      this.disconnect();
    });
  }

  broadcast(payload, exceptPeerId = null) {
    for (const [pid, conn] of this.connections) {
      if (pid !== exceptPeerId && conn.open) conn.send(payload);
    }
  }

  broadcastStateSnapshot() {
    if (this.role !== 'host' || this.connections.size === 0) return;
    this.broadcast({ type: 'STATE_SNAPSHOT', data: this.state.data, hostName: this.localName });
  }

  handleHostMessage(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'HELLO') {
      this.upsertRemoteAvatar(conn.peer, { name: msg.name, isHost: false, cosmetics: msg.cosmetics, bodyParts: msg.bodyParts });
      this.ui.toast(`${msg.name} joined the room!`);
      this.notifyUI();
    } else if (msg.type === 'POSE') {
      this.upsertRemoteAvatar(conn.peer, msg);
      this.broadcast({ type: 'PEER_POSE', id: conn.peer, ...msg }, conn.peer);
    } else if (msg.type === 'EMOTE') {
      this.showAvatarEmote(conn.peer, msg.label);
      this.broadcast({ type: 'PEER_EMOTE', id: conn.peer, label: msg.label }, conn.peer);
    } else if (msg.type === 'WHACK') {
      if (msg.targetId === 'local') {
        this.sound.playBatWhack();
        this.player.body.velocity.y = 9.5;
        this.ui.toast('💥 A teammate whacked you with the Baseball Bat!');
      } else {
        this.triggerAvatarRagdoll(msg.targetId);
        this.broadcast({ type: 'PEER_WHACK', targetId: msg.targetId }, conn.peer);
      }
    } else if (msg.type === 'BET_INTENT') {
      // Authoritative host validates & resolves client bet
      const game = ALL_GAMES[msg.gameId];
      if (!game || this.state.data.balance < msg.bet) return;
      this.state.addBalance(-msg.bet);
      const res = game.play ? game.play(msg.bet, msg.action || {}, this.ui.tableRng) : null;
      if (res) {
        if (res.payout > 0) this.state.addBalance(res.payout, `${msg.sender}: ${game.name}`);
        this.state.recordBetOutcome({ gameId: msg.gameId, bet: msg.bet, payout: res.payout, won: res.won, isAllIn: false });
        conn.send({ type: 'BET_RESOLVED', gameId: msg.gameId, bet: msg.bet, result: res });
        this.broadcastStateSnapshot();
      }
    }
  }

  handleClientMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'REJECT') {
      this.sound.playError();
      this.ui.toast(msg.reason);
      this.disconnect();
    } else if (msg.type === 'STATE_SNAPSHOT') {
      const prevPhase = this.state.data.phase;
      // Preserve local bodyParts/cosmetics while syncing authoritative shared bank/quota/day/timer
      const localBP = this.state.data.bodyParts;
      const localCos = this.state.data.cosmetics;
      Object.assign(this.state.data, msg.data, { bodyParts: localBP, cosmetics: localCos });
      if (prevPhase !== this.state.data.phase) this.state.emit('phaseChanged', this.state.data.phase);
      this.state.emit('stateChanged', this.state.data);
    } else if (msg.type === 'PEER_POSE') {
      this.upsertRemoteAvatar(msg.id, msg);
    } else if (msg.type === 'PEER_LEFT') {
      this.removeRemoteAvatar(msg.id);
      this.notifyUI();
    } else if (msg.type === 'PEER_EMOTE') {
      this.showAvatarEmote(msg.id, msg.label);
    } else if (msg.type === 'PEER_WHACK') {
      this.triggerAvatarRagdoll(msg.targetId);
    }
  }

  // ---- Proximity Voice Chat (WebRTC + Web Audio HRTF PannerNode) ----
  async toggleVoiceChat() {
    if (!this.state.data.bodyParts.mouth) {
      this.sound.playError();
      this.ui.toast('🤐 Cannot use voice chat while your Mouth is sold! Buy it back at the Body Shredder.');
      return;
    }
    if (this.voiceEnabled) {
      this.voiceEnabled = false;
      this.localStream?.getTracks().forEach((t) => t.stop());
      this.localStream = null;
      this.ui.toast('Proximity Voice Chat muted.');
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
      this.ui.toast('🎙️ Proximity Voice Chat ON! Louder when near teammates.');
      this.notifyUI();
    } catch (_) {
      this.sound.playError();
      this.ui.toast('Microphone permission denied or unavailable.');
    }
  }

  syncMicMuteFromBodyParts() {
    if (!this.localStream) return;
    const hasMouth = !!this.state.data.bodyParts.mouth;
    this.localStream.getAudioTracks().forEach((t) => { t.enabled = hasMouth && this.voiceEnabled; });
  }

  handleIncomingVoiceCall(call) {
    call.answer(this.localStream || undefined);
    this.attachVoiceStream(call.peer, call);
  }

  attachVoiceStream(peerId, call) {
    call.on('stream', (remoteStream) => {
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
    });
  }

  // ---- 3D Remote Cartoon Avatars (with Cosmetics & Missing Body Parts) ----
  upsertRemoteAvatar(id, info) {
    let av = this.remoteAvatars.get(id);
    if (!av) {
      const group = new THREE.Group();
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.88, 0.38), new THREE.MeshToonMaterial({ color: 0x14b8a6 }));
      bodyMesh.position.y = 0.85;
      const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), new THREE.MeshToonMaterial({ color: 0xffd6a5 }));
      headMesh.position.y = 1.56;
      const hatMesh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 8), new THREE.MeshToonMaterial({ color: 0xfacc15 }));
      hatMesh.position.y = 1.98;
      hatMesh.visible = false;
      const eyePatch = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.08), new THREE.MeshBasicMaterial({ color: 0x0f172a }));
      eyePatch.position.set(-0.1, 1.6, 0.28);
      eyePatch.visible = false;
      const mouthTape = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.08), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      mouthTape.position.set(0, 1.44, 0.29);
      mouthTape.visible = false;

      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeNameTagTexture(info.name || 'Friend'), transparent: true }));
      tag.position.y = 2.45;
      tag.scale.set(1.8, 0.68, 1);

      group.add(bodyMesh, headMesh, hatMesh, eyePatch, mouthTape, tag);
      this.scene.add(group);
      av = {
        id, group, bodyMesh, headMesh, hatMesh, eyePatch, mouthTape, tag,
        name: info.name || 'Friend',
        isHost: !!info.isHost,
        isBot: !!info.isBot,
        targetPos: new THREE.Vector3(info.x || 2, info.y || 0, info.z || 6),
        targetYaw: info.yaw || 0,
        ragdollT: 0,
        emote: '',
        emoteT: 0,
        botPhase: Math.random() * Math.PI * 2,
      };
      this.remoteAvatars.set(id, av);
    }

    if (typeof info.x === 'number') av.targetPos.set(info.x, info.y, info.z);
    if (typeof info.yaw === 'number') av.targetYaw = info.yaw;
    if (info.cosmetics) {
      const out = CONFIG.COSMETICS.outfits.find((o) => o.id === info.cosmetics.equippedOutfit);
      if (out) av.bodyMesh.material.color.setHex(out.color);
      const hat = CONFIG.COSMETICS.hats.find((h) => h.id === info.cosmetics.equippedHat);
      av.hatMesh.visible = !!(hat && hat.color);
      if (hat?.color) av.hatMesh.material.color.setHex(hat.color);
    }
    if (info.bodyParts) {
      av.eyePatch.visible = !info.bodyParts.eye;
      av.mouthTape.visible = !info.bodyParts.mouth;
      av.bodyMesh.visible = !!info.bodyParts.body;
      av.headMesh.position.y = info.bodyParts.body ? 1.56 : 0.34;
      av.hatMesh.position.y = info.bodyParts.body ? 1.98 : 0.72;
    }
  }

  removeRemoteAvatar(id) {
    const av = this.remoteAvatars.get(id);
    if (av) {
      this.scene.remove(av.group);
      this.remoteAvatars.delete(id);
    }
    const vc = this.voiceCalls.get(id);
    if (vc) { vc.call.close(); this.voiceCalls.delete(id); }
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

  sendMachinePlay(payload) {
    if (this.role === 'host') this.broadcast({ type: 'PEER_MACHINE_PLAY', payload });
    else if (this.role === 'client' && this.hostConn?.open) this.hostConn.send({ type: 'MACHINE_PLAY', payload });
  }

  triggerAvatarRagdoll(id) {
    const av = this.remoteAvatars.get(id);
    if (!av) return;
    av.ragdollT = 2.6;
  }

  tryWhackRemotePlayer(origin, dir) {
    for (const [id, av] of this.remoteAvatars) {
      if (origin.distanceTo(av.group.position) < 4.2) {
        this.triggerAvatarRagdoll(id);
        this.ui.toast(`💥 Whacked ${av.name} into ragdoll!`);
        if (this.role === 'host') this.broadcast({ type: 'PEER_WHACK', targetId: id });
        else if (this.role === 'client' && this.hostConn?.open) this.hostConn.send({ type: 'WHACK', targetId: id });
        return true;
      }
    }
    return false;
  }

  /** Solo testing helper: spawns a simulated co-op teammate with cosmetics & missing eye */
  spawnTestBot() {
    const id = 'bot_' + (this.remoteAvatars.size + 1);
    const p = this.player.body.position;
    this.upsertRemoteAvatar(id, {
      name: 'Co-op Bot ' + (this.remoteAvatars.size + 1),
      isBot: true,
      x: p.x + 2.4, y: 0, z: p.z - 2.4,
      cosmetics: { equippedHat: 'shark_fin', equippedOutfit: 'suit_pink' },
      bodyParts: { eye: false, mouth: true, body: true },
    });
    this.showAvatarEmote(id, '👋 Wave');
    this.notifyUI();
  }

  disconnect() {
    for (const c of this.connections.values()) c.close();
    this.connections.clear();
    if (this.hostConn) { this.hostConn.close(); this.hostConn = null; }
    for (const id of Array.from(this.remoteAvatars.keys())) this.removeRemoteAvatar(id);
    if (this.peer) { this.peer.destroy(); this.peer = null; }
    this.role = 'offline';
    this.roomCode = '';
    this.notifyUI();
  }

  update(dt, camera) {
    // 1. Broadcast local pose at ~15 Hz
    if (this.role !== 'offline') {
      this.syncAccum += dt;
      if (this.syncAccum >= 0.066) {
        this.syncAccum = 0;
        const p = this.player.body.position;
        const pose = {
          type: 'POSE',
          name: this.localName,
          isHost: this.role === 'host',
          x: p.x, y: p.y, z: p.z,
          yaw: this.player.yaw,
          cosmetics: this.state.data.cosmetics,
          bodyParts: this.state.data.bodyParts,
        };
        if (this.role === 'host') this.broadcast({ ...pose, type: 'PEER_POSE', id: 'host' });
        else if (this.hostConn?.open) this.hostConn.send(pose);
      }
    }

    // 2. Update Web AudioListener for 3D proximity voice
    const ctx = this.sound.ctx;
    if (ctx && ctx.listener && this.voiceCalls.size > 0) {
      const cp = camera.position;
      if (ctx.listener.positionX) {
        ctx.listener.positionX.value = cp.x;
        ctx.listener.positionY.value = cp.y;
        ctx.listener.positionZ.value = cp.z;
      }
    }

    // 3. Interpolate remote avatars, ragdoll tumbles, and proximity panners
    for (const [id, av] of this.remoteAvatars) {
      if (av.isBot) {
        av.botPhase += dt * 1.4;
        av.targetPos.x += Math.cos(av.botPhase) * dt * 0.9;
        av.targetPos.z += Math.sin(av.botPhase) * dt * 0.9;
      }
      av.group.position.lerp(av.targetPos, Math.min(1, dt * 12));
      if (av.ragdollT > 0) {
        av.ragdollT = Math.max(0, av.ragdollT - dt);
        av.group.rotation.x = Math.sin(av.ragdollT * 8) * 1.4;
        av.group.rotation.z = Math.cos(av.ragdollT * 7) * 1.2;
        av.group.position.y = Math.sin(Math.min(1, av.ragdollT / 2.6) * Math.PI) * 2.2;
      } else {
        av.group.rotation.set(0, av.targetYaw, 0);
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
