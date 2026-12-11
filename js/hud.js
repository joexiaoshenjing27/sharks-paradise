import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { SeededRNG } from './rng.js';
import { ALL_GAMES } from './games/floors23.js';
import { verifyRoulette200Rounds } from './machines/roulette/logic.js';
import { verifyWof200Rounds } from './machines/wheel_of_fortune/logic.js';
import { verifySlots200Rounds } from './machines/slots/logic.js';
import { verifyDuckRace200Rounds } from './machines/duck_race/logic.js';
import { verifyBlackjack200Rounds } from './machines/blackjack/logic.js';
import { verifyCraps200Rounds } from './machines/street_craps/logic.js';
import { verifyMoneyWheel200Rounds } from './machines/money_wheel/logic.js';
import { verifyPenguinCross200Rounds } from './machines/penguin_cross/logic.js';
import { verifyCrash200Rounds } from './machines/crash/logic.js';
import { verifyHiLo200Rounds } from './machines/hilo/logic.js';
import { verifyKeno200Rounds } from './machines/keno/logic.js';
import { verifyPlinko200Rounds } from './machines/plinko/logic.js';
import { verifyBaccarat200Rounds } from './machines/baccarat/logic.js';
import { verifyPoker1P200Rounds } from './machines/poker_1p/logic.js';
import { verifyDragonTower200Rounds } from './machines/dragon_tower/logic.js';
import { verifyMineSweeper200Rounds } from './machines/mine_sweeper/logic.js';

function formatMoney(n) {
  return i18n.formatMoney(n);
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class HudManager {
  constructor({ state, sound, player, postfx, particles, getLobby, getItems, getNet, getRenderer, onTriggerDebugDrink, onEnterElevator, onEnterCasino }) {
    this.state = state;
    this.sound = sound;
    this.player = player;
    this.postfx = postfx;
    this.particles = particles;
    this.getLobby = getLobby;
    this.getItems = getItems;
    this.getNet = getNet;
    this.getRenderer = getRenderer;
    this.onTriggerDebugDrink = onTriggerDebugDrink;
    this.onEnterElevator = onEnterElevator;
    this.onEnterCasino = onEnterCasino;

    this.displayedBalance = state.data.balance;
    if (this.tableCleanup) { this.tableCleanup(); this.tableCleanup = null; }
    this.activeModal = null;
    this.emoteOpen = false;
    this.toastTimer = null;
    this.tableRng = new SeededRNG(state.data.daySeed + '::tables');
    this.bjState = null;

    this.checkers = this.initCheckers();

    this.cacheEls();
    this.bindUI();
    this.renderHUD();

    this.state.on('stateChanged', () => {
      this.renderHUD();
      if (this._scoreboardOpen) this.renderScoreboard();
    });
    this.state.on('playerStatsChanged', () => {
      if (this._scoreboardOpen) this.renderScoreboard();
    });
    this.state.on('bodyPartsChanged', () => this.renderBodyOverlays());
    this.state.on('settingsChanged', () => this.renderSettingsInputs());
    this.state.on('challengeCompleted', (ch) => {
      this.sound.playWin();
      this.toast(i18n.t('toasts.challengeComplete', { title: i18n.challengeTitle(ch.id), reward: ch.rewardTickets }));
    });
    i18n.onChange(() => {
      this.renderHUD();
      const net = this.getNet?.();
      this.updateCoopBadge(net ? net.getStatus() : { role: 'offline', roomCode: '', playerCount: 1, maxPlayers: 6 });
      if (this.activeModal === 'pause') this.openPauseModal();
      else if (this.activeModal === 'debug') this.openDebugModal();
      else if (this.activeModal === 'coop') this.openCoopModal();
      else if (this.activeModal === 'phone') this.openPhoneModal();
      else if (this.activeModal === 'shredder') this.openShredderModal();
      else if (this.activeModal === 'wardrobe') this.openWardrobeModal();
      else if (this.activeModal === 'limo') this.openLimoModal();
      else if (this.activeModal === 'newsave') this.openNewSaveModal();
      else if (this.activeModal === 'board') this.openBoardGameModal();
      else if (this.activeModal === 'summary' && this.state.data.lastSummary) this.openSummaryModal(this.state.data.lastSummary);
      else if (this.activeModal === 'punishment' && this.state.data.lastSummary) this.openPunishmentModal(this.state.data.lastSummary);
      if (this._scoreboardOpen) this.renderScoreboard();
    });
    this.updateCoopBadge({ role: 'offline', roomCode: '', playerCount: 1, maxPlayers: 6 });
    this.state.on('daySettled', (summary) => {
      if (summary.met) this.openSummaryModal(summary);
      else this.openPunishmentModal(summary);
    });
    this.state.on('phaseChanged', (ph) => {
      if ((this.activeModal === 'summary' || this.activeModal === 'punishment') && ph !== 'summary' && ph !== 'punishment') {
        this.modalLocked = false;
        this.closeModal();
      }
    });
  }

  cacheEls() {
    this.el = {
      balance: document.getElementById('hud-balance'),
      quota: document.getElementById('hud-quota'),
      quotaBar: document.getElementById('hud-quota-bar'),
      day: document.getElementById('hud-day'),
      timer: document.getElementById('hud-timer'),
      tickets: document.getElementById('hud-tickets'),
      challenge: document.getElementById('hud-challenge'),
      held: document.getElementById('hud-held'),
      prompt: document.getElementById('hud-prompt'),
      chargeWrap: document.getElementById('hud-charge-wrap'),
      chargeFill: document.getElementById('hud-charge-fill'),
      toast: document.getElementById('hud-toast'),
      fps: document.getElementById('hud-fps'),
      eyeOverlay: document.getElementById('eye-blackout'),
      statusBadges: document.getElementById('hud-status-badges'),
      buffs: document.getElementById('hud-buffs'),
      hotbar: document.getElementById('hud-hotbar'),
      modalBackdrop: document.getElementById('modal-backdrop'),
      modalTitle: document.getElementById('modal-title'),
      modalBody: document.getElementById('modal-body'),
      modalClose: document.getElementById('modal-close'),
      emoteWheel: document.getElementById('emote-wheel'),
      startOverlay: document.getElementById('start-overlay'),
      startBtn: document.getElementById('start-btn'),
      btnPause: document.getElementById('btn-pause'),
      btnDebug: document.getElementById('btn-debug'),
      btnMute: document.getElementById('btn-mute'),
      btnCoop: document.getElementById('btn-coop'),
    };
  }

  bindUI() {
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock?.();
        this.sound.playClick();
        i18n.setLanguage(btn.getAttribute('data-lang-btn'));
        this.toast(i18n.t('toasts.langSwitched'));
      });
    });

    this.el.startBtn.addEventListener('click', () => {
      this.sound.unlock?.();
      this.sound.playClick();
      this.el.startBtn.blur();
      this.el.startOverlay.classList.add('hidden');
      if (this.state.data.inCardboardBox) {
        this.state.data.inCardboardBox = false;
        this.player.teleport(0, 0.1, 8.2);
      }
      this.player.domElement?.focus?.({ preventScroll: true });
      this.player.setPaused(false, { relock: true, viaEsc: false });
      this.toast(i18n.t('toasts.welcomeLobby'));
    });

    this.el.modalClose.addEventListener('click', () => this.closeModal());
    this.el.btnPause.addEventListener('click', () => { this.el.btnPause.blur(); this.togglePause(); });
    this.el.btnCoop.addEventListener('click', () => { this.el.btnCoop.blur(); this.openCoopModal(); });
    this.el.btnDebug.addEventListener('click', () => { this.el.btnDebug.blur(); this.openDebugModal(); });
    this.el.btnMute.addEventListener('click', () => {
      this.el.btnMute.blur();
      this.state.settings.muted = !this.state.settings.muted;
      this.state.saveSettings();
      this.el.btnMute.textContent = this.state.settings.muted ? '🔇' : '🔊';
    });

    const isTypingTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    window.addEventListener('keydown', (e) => {
      if (this.player.awaitingRebind) return;
      if (isTypingTarget(e.target)) return;
      if (!this.el.startOverlay.classList.contains('hidden')) return;
      if (e.code === 'KeyM' && !this.activeModal && !this.player.paused) {
        this.openCoopModal();
        return;
      }
      if (e.code === 'F2') {
        if (this.activeModal === 'debug') {
          e.preventDefault();
          this.closeModal();
        } else if (!this.activeModal && !this.player.paused) {
          e.preventDefault();
          this.openDebugModal();
        }
      }
    });

    this.el.emoteWheel.querySelectorAll('[data-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.emote;
        const label = i18n.t(`emotes.${key}`);
        this.sound.playEmote(label);
        this.setEmoteWheel(false);
        this.getNet?.()?.sendEmote(label);
        this.toast(i18n.t('emotes.toasted', { label }));
      });
    });
  }

  toast(msg) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('opacity-0', 'translate-y-2');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.add('opacity-0', 'translate-y-2');
    }, 3400);
  }

  setPrompt(text) {
    if (text) {
      this.el.prompt.textContent = text;
      this.el.prompt.classList.remove('hidden');
    } else {
      this.el.prompt.classList.add('hidden');
    }
  }

  setEmoteWheel(open) {
    if (this.activeModal) return;
    this.emoteOpen = open;
    this.el.emoteWheel.classList.toggle('hidden', !open);
    if (open) {
      if (document.pointerLockElement) document.exitPointerLock?.();
    } else if (!this.player.paused) {
      this.player.wantsPointerLock = true;
      this.player.requestLockNow();
    }
  }

  openModal(id, title, html, wireFn, lockClose = false) {
    if (this._rebindCleanup) { this._rebindCleanup(); this._rebindCleanup = null; }
    this.setScoreboardOpen?.(false);
    this.emoteOpen = false;
    this.el.emoteWheel?.classList.add('hidden');
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur?.();
    }
    this.activeModal = id;
    this.modalLocked = lockClose;
    this.player.setPaused(true);
    this.el.modalTitle.textContent = title;
    this.el.modalBody.innerHTML = html;
    this.el.modalClose.classList.toggle('hidden', lockClose);
    this.el.modalBackdrop.classList.remove('hidden');
    if (wireFn) wireFn(this.el.modalBody);
  }

  closeModal({ viaEsc = false } = {}) {
    if (!this.activeModal || this.modalLocked) return;
    if (this._rebindCleanup) { this._rebindCleanup(); this._rebindCleanup = null; }
    if (this.tableCleanup) { this.tableCleanup(); this.tableCleanup = null; }
    this.activeModal = null;
    this.player.awaitingRebind = false;
    this.el.modalBackdrop.classList.add('hidden');
    this.player.setPaused(false, { relock: !viaEsc, viaEsc });
    this.sound.playClick();
  }

  togglePause(viaEsc = false) {
    if (!this.el.startOverlay.classList.contains('hidden')) return;
    if (this.modalLocked) return;
    if (this.activeModal) this.closeModal({ viaEsc });
    else this.openPauseModal();
  }

  renderHUD() {
    const d = this.state.data;
    this.el.day.textContent = i18n.t('hud.dayFloor', { day: d.day, floor: d.floor });
    this.el.quota.textContent = i18n.t('hud.quota', { amount: formatMoney(d.quota) });
    const pct = Math.min(100, Math.round((d.balance / Math.max(1, d.quota)) * 100));
    this.el.quotaBar.style.width = `${pct}%`;

    const urgent = d.timerRunning && d.timerRemaining <= CONFIG.CAMPAIGN.WARNING_TIMER_SECONDS;
    this.el.timer.textContent = !d.rules.timerEnabled
      ? i18n.t('hud.timerOff')
      : (d.timerRunning ? formatTime(d.timerRemaining) : i18n.t('hud.timerLobby', { time: formatTime(d.timerRemaining) }));
    this.el.timer.className = urgent
      ? 'text-sm font-black text-rose-400 animate-pulse'
      : 'text-sm font-extrabold text-white';

    this.el.tickets.textContent = `${d.tickets}`;
    if (d.phoneAnswered && d.challenge) {
      const cTitle = i18n.challengeTitle(d.challenge.id);
      const cDesc = i18n.challengeDesc(d.challenge.id);
      this.el.challenge.textContent = d.challenge.completed
        ? i18n.t('hud.challengeDone', { title: cTitle, reward: d.challenge.rewardTickets })
        : i18n.t('hud.challengeLabel', { title: cTitle, desc: cDesc });
    } else {
      this.el.challenge.textContent = i18n.t('hud.answerPhonePrompt');
    }
    const heldName = d.heldItem
      ? (d.heldItem.id
        ? i18n.itemName(d.heldItem.id)
        : (d.heldItem.kind === 'bat'
          ? i18n.pick('Baseball Bat', '棒球棍')
          : (d.heldItem.kind === 'ball' ? i18n.pick('Basketball', '篮球') : d.heldItem.name)))
      : '';
    const heldLabel = d.heldItem
      ? i18n.t('hud.holding', { name: heldName })
      : i18n.t('hud.handsEmpty');
    this.el.held.textContent = heldLabel;
    this.el.btnMute.textContent = this.state.settings.muted ? '🔇' : '🔊';
    this.renderBodyOverlays();
    this.renderHotbarAndBuffs();
  }

  renderBodyOverlays() {
    const bp = this.state.data.bodyParts;
    this.el.eyeOverlay.classList.toggle('hidden', bp.eye);
    const badges = [];
    if (!bp.eye) badges.push(i18n.t('hud.missingEye'));
    if (!bp.mouth) badges.push(i18n.t('hud.missingMouth'));
    if (!bp.body) badges.push(i18n.t('hud.missingBody'));
    this.el.statusBadges.innerHTML = badges
      .map((b) => `<span class="px-2 py-0.5 rounded bg-red-600/90 text-white text-xs font-bold cjk-safe">${b}</span>`)
      .join('');
  }

  renderHotbarAndBuffs() {
    const items = this.getItems?.();
    if (!items) return;
    const pills = [];
    if (items.goldenChipArmed) pills.push(`<span class="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-xs font-black">${i18n.t('hud.buffGoldenChip')}</span>`);
    if (items.drinkTimer > 0) pills.push(`<span class="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-xs font-black">${i18n.t('hud.buffDrink', { sec: Math.ceil(items.drinkTimer) })}</span>`);
    if (items.micTimer > 0) pills.push(`<span class="px-2 py-0.5 rounded bg-pink-500 text-white text-xs font-black">${i18n.t('hud.buffMic', { pct: Math.round(CONFIG.ITEM_TUNING.MIC_MAX_PROFIT_BONUS * 100), sec: Math.ceil(items.micTimer) })}</span>`);
    if (items.holyStatues.length > 0) pills.push(`<span class="px-2 py-0.5 rounded bg-yellow-400 text-slate-950 text-xs font-black">${i18n.t('hud.buffHoly', { charges: items.holyStatues.reduce((a,b)=>a+b.charges,0) })}</span>`);
    for (const p of items.getPassiveSummary()) {
      pills.push(`<span class="px-2 py-0.5 rounded bg-indigo-700/90 border border-indigo-400/50 text-white text-xs font-bold">${i18n.t('hud.buffPassive', { icon: p.icon, name: i18n.itemName(p.id), count: p.count })}</span>`);
    }
    this.el.buffs.innerHTML = pills.join('');

    const actives = items.getActiveItems();
    const heldUid = this.state.data.heldItem?.uid;
    if (actives.length === 0) {
      this.el.hotbar.innerHTML = '';
      return;
    }
    this.el.hotbar.innerHTML = actives.slice(0, 9).map((it, i) => {
      const sel = it.uid === heldUid;
      return `<button data-slot-idx="${i}" class="px-2.5 py-1.5 rounded-xl bg-slate-900/90 border-2 ${sel ? 'border-amber-400 scale-105' : 'border-slate-600'} text-xs font-bold text-white shadow-lg flex items-center gap-1 cursor-pointer">
        <span class="text-[10px] text-amber-300 font-mono">[${i + 1}]</span> ${it.icon} <span class="hidden sm:inline">${i18n.itemName(it.id)}</span>
      </button>`;
    }).join('');
    this.el.hotbar.querySelectorAll('[data-slot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.equipHotbarSlot(Number(btn.dataset.slotIdx));
      });
    });
  }

  equipHotbarSlot(idx) {
    const actives = this.getItems?.()?.getActiveItems() || [];
    const it = actives[idx];
    if (!it) return;
    if (this.state.data.heldItem?.uid === it.uid) {
      this.state.setHeldItem(null);
    } else {
      this.state.setHeldItem({ kind: 'item', ...it });
      this.toast(i18n.pick(`Equipped ${it.icon} ${it.name} — Press LMB to use!`, `已装备 ${it.icon} ${i18n.itemName(it.id)} — 点击左键使用！`));
    }
    this.sound.playClick();
  }

  renderSettingsInputs() {
    this.el.btnMute.textContent = this.state.settings.muted ? '🔇' : '🔊';
  }

  // =========================================================================
  // PER-PLAYER PROFIT & LOSS (TAB SCOREBOARD + END-OF-DAY SUMMARY TABLE)
  // =========================================================================
  formatSignedNet(val) {
    const n = Math.round(val || 0);
    if (n > 0) return `+$${n.toLocaleString('en-US')}`;
    if (n < 0) return `−$${Math.abs(n).toLocaleString('en-US')}`;
    return '$0';
  }

  netColorClass(val) {
    const n = Math.round(val || 0);
    if (n > 0) return 'text-emerald-400';
    if (n < 0) return 'text-rose-400';
    return 'text-slate-300';
  }

  collectPlayerStatRows(statsMap = null) {
    const src = statsMap || this.state.data.playerStats || {};
    const merged = new Map();

    for (const [rawId, rec] of Object.entries(src)) {
      if (!rec) continue;
      const id = (!rawId || rawId === 'local' || rawId === 'host') ? 'host' : rawId;
      merged.set(id, {
        id,
        name: rec.name || 'Player',
        dayBets: rec.dayBets || 0,
        dayWagered: rec.dayWagered || 0,
        dayWon: rec.dayWon || 0,
        dayNet: (rec.dayWon || 0) - (rec.dayWagered || 0),
        runBets: rec.runBets || 0,
        runWagered: rec.runWagered || 0,
        runWon: rec.runWon || 0,
        runNet: (rec.runWon || 0) - (rec.runWagered || 0),
        isLocal: false,
        isHost: id === 'host',
      });
    }

    const net = this.getNet?.();
    const st = net?.getStatus?.();
    const localNormId = (!net?.localId || net.localId === 'local' || net.localId === 'host') ? 'host' : net.localId;

    for (const p of st?.players || []) {
      if (p.isBot) continue;
      const id = (!p.id || p.id === 'local' || p.id === 'host') ? 'host' : p.id;
      if (!merged.has(id)) {
        merged.set(id, {
          id,
          name: p.name || 'Player',
          dayBets: 0,
          dayWagered: 0,
          dayWon: 0,
          dayNet: 0,
          runBets: 0,
          runWagered: 0,
          runWon: 0,
          runNet: 0,
          isLocal: id === localNormId,
          isHost: !!p.isHost || id === 'host',
        });
      } else {
        const ex = merged.get(id);
        if (p.name) ex.name = p.name;
        ex.isLocal = id === localNormId;
        ex.isHost = !!p.isHost || id === 'host';
      }
    }

    if (merged.size === 0) {
      merged.set('host', {
        id: 'host',
        name: net?.localName || i18n.pick('You', '你'),
        dayBets: 0,
        dayWagered: 0,
        dayWon: 0,
        dayNet: 0,
        runBets: 0,
        runWagered: 0,
        runWon: 0,
        runNet: 0,
        isLocal: true,
        isHost: true,
      });
    }

    const rows = Array.from(merged.values());
    for (const r of rows) {
      if (r.id === localNormId) r.isLocal = true;
    }
    rows.sort((a, b) => (b.dayNet - a.dayNet) || (b.dayBets - a.dayBets) || a.name.localeCompare(b.name));
    return rows;
  }

  setScoreboardOpen(open) {
    this._scoreboardOpen = !!open;
    let el = document.getElementById('sp-scoreboard');
    if (!this._scoreboardOpen) {
      if (el) el.classList.add('hidden');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'sp-scoreboard';
      el.className = 'fixed top-24 left-1/2 -translate-x-1/2 z-30 w-[min(560px,92vw)] rounded-2xl bg-slate-950/92 border-2 border-amber-400/75 shadow-2xl backdrop-blur-md p-4 pointer-events-none';
      document.body.appendChild(el);
    }
    el.classList.remove('hidden');
    this.renderScoreboard();
  }

  renderScoreboard() {
    if (!this._scoreboardOpen) return;
    const el = document.getElementById('sp-scoreboard');
    if (!el) return;
    const rows = this.collectPlayerStatRows();
    const d = this.state.data;
    const trHtml = rows.map((r) => `
      <tr class="border-t border-slate-800/90">
        <td class="py-1.5 pr-3 font-bold text-white">
          ${r.name}
          ${r.isLocal ? `<span class="text-[10px] text-amber-300 ml-1">${i18n.pick('(You)', '（你）')}</span>` : ''}
          ${r.isHost ? `<span class="text-[10px] text-sky-300 ml-1">${i18n.pick('HOST', '房主')}</span>` : ''}
        </td>
        <td class="py-1.5 px-3 text-right font-mono text-slate-200">${r.dayBets}</td>
        <td class="py-1.5 pl-3 text-right font-mono font-black ${this.netColorClass(r.dayNet)}">${this.formatSignedNet(r.dayNet)}</td>
      </tr>
    `).join('');

    el.innerHTML = `
      <div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-700/80">
        <div class="text-sm font-black text-amber-300">${i18n.t('scoreboard.title', { day: d.day })}</div>
        <div class="text-[11px] font-bold text-slate-300">${i18n.t('scoreboard.hint', { bank: formatMoney(d.balance) })}</div>
      </div>
      <table class="w-full text-xs">
        <thead>
          <tr class="text-[10px] uppercase tracking-wider text-slate-400">
            <th class="text-left pb-1.5">${i18n.t('scoreboard.colPlayer')}</th>
            <th class="text-right pb-1.5 px-3">${i18n.t('scoreboard.colBetsToday')}</th>
            <th class="text-right pb-1.5 pl-3">${i18n.t('scoreboard.colNetToday')}</th>
          </tr>
        </thead>
        <tbody>${trHtml}</tbody>
      </table>
    `;
  }

  buildPlayerStatsTableHtml(summary) {
    const rows = this.collectPlayerStatRows(summary?.playerStats);
    const maxNet = rows.reduce((m, r) => Math.max(m, r.dayNet), -Infinity);
    const minNet = rows.reduce((m, r) => Math.min(m, r.dayNet), Infinity);
    const multiSpread = rows.length >= 2 && maxNet !== minNet;

    let totBets = 0, totWag = 0, totWon = 0, totDayNet = 0, totRunNet = 0;
    const bodyHtml = rows.map((r) => {
      totBets += r.dayBets;
      totWag += r.dayWagered;
      totWon += r.dayWon;
      totDayNet += r.dayNet;
      totRunNet += r.runNet;

      const isBigWinner = (multiSpread && r.dayNet === maxNet) || (!multiSpread && r.dayNet > 0 && r.dayNet === maxNet);
      const isBigLoser = (multiSpread && r.dayNet === minNet) || (!multiSpread && r.dayNet < 0 && r.dayNet === minNet);
      const badges = [
        isBigWinner ? `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/60 text-emerald-300 text-[10px] font-black">${i18n.t('summary.biggestWinner')}</span>` : '',
        isBigLoser ? `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/60 text-rose-300 text-[10px] font-black">${i18n.t('summary.biggestLoser')}</span>` : '',
      ].filter(Boolean).join('');

      return `
        <tr class="border-t border-slate-700/80">
          <td class="py-1.5 pr-2 font-bold text-white text-left">${r.name}${badges}</td>
          <td class="py-1.5 px-1.5 text-right font-mono text-slate-200">${r.dayBets}</td>
          <td class="py-1.5 px-1.5 text-right font-mono text-slate-300">${formatMoney(r.dayWagered)}</td>
          <td class="py-1.5 px-1.5 text-right font-mono text-slate-200">${formatMoney(r.dayWon)}</td>
          <td class="py-1.5 px-1.5 text-right font-mono font-black ${this.netColorClass(r.dayNet)}">${this.formatSignedNet(r.dayNet)}</td>
          <td class="py-1.5 pl-1.5 text-right font-mono font-bold ${this.netColorClass(r.runNet)}">${this.formatSignedNet(r.runNet)}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="p-3 rounded-xl bg-slate-800/90 border border-slate-700 text-left">
        <div class="text-xs font-bold uppercase text-slate-300 mb-2">${i18n.t('summary.playerStatsTitle')}</div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs">
            <thead>
              <tr class="text-[10px] uppercase text-slate-400">
                <th class="text-left pb-1.5 pr-2">${i18n.t('summary.colPlayer')}</th>
                <th class="text-right pb-1.5 px-1.5">${i18n.t('summary.colBets')}</th>
                <th class="text-right pb-1.5 px-1.5">${i18n.t('summary.colWagered')}</th>
                <th class="text-right pb-1.5 px-1.5">${i18n.t('summary.colWon')}</th>
                <th class="text-right pb-1.5 px-1.5">${i18n.t('summary.colDayNet')}</th>
                <th class="text-right pb-1.5 pl-1.5">${i18n.t('summary.colRunNet')}</th>
              </tr>
            </thead>
            <tbody>${bodyHtml}</tbody>
            <tfoot>
              <tr class="border-t-2 border-slate-600 font-black">
                <td class="pt-1.5 pr-2 text-amber-300">${i18n.t('summary.totalRow')}</td>
                <td class="pt-1.5 px-1.5 text-right font-mono text-white">${totBets}</td>
                <td class="pt-1.5 px-1.5 text-right font-mono text-slate-200">${formatMoney(totWag)}</td>
                <td class="pt-1.5 px-1.5 text-right font-mono text-slate-200">${formatMoney(totWon)}</td>
                <td class="pt-1.5 px-1.5 text-right font-mono ${this.netColorClass(totDayNet)}">${this.formatSignedNet(totDayNet)}</td>
                <td class="pt-1.5 pl-1.5 text-right font-mono ${this.netColorClass(totRunNet)}">${this.formatSignedNet(totRunNet)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // END-OF-DAY SUMMARY (WITH P&L GRAPH + PER-PLAYER TABLE) & PUNISHMENT SEQUENCE
  // =========================================================================
  openSummaryModal(summary) {
    this.sound.playWin();
    const statsTableHtml = this.buildPlayerStatsTableHtml(summary);
    const html = `
      <div class="space-y-4">
        <div class="p-4 rounded-2xl bg-emerald-950/70 border-2 border-emerald-400 text-center">
          <div class="text-xs uppercase font-bold text-emerald-300">${i18n.t('summary.cleared', { day: summary.day })}</div>
          <div class="text-3xl font-black text-white mt-1">${formatMoney(summary.balance)} / ${formatMoney(summary.quota)}</div>
          <div class="text-sm font-bold text-amber-300 mt-1 cjk-safe">
            ${i18n.t('summary.ratioLine', { pct: summary.excessPct, total: summary.totalTicketsEarned, base: summary.baseTickets, bonus: summary.bonusTickets })}
          </div>
        </div>
        ${statsTableHtml}
        <div class="p-3 rounded-xl bg-slate-800/90 border border-slate-700">
          <div class="text-xs font-bold uppercase text-slate-400 mb-2">${i18n.t('summary.pnlTitle', { day: summary.day })}</div>
          <canvas id="pnl-canvas" width="560" height="190" class="w-full h-44 rounded-lg bg-slate-950"></canvas>
        </div>
        <button id="btn-next-day" class="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-lg">
          ${i18n.t('summary.nextDayBtn', { nextDay: summary.day + 1 })}
        </button>
      </div>
    `;
    this.openModal('summary', i18n.t('summary.title', { day: summary.day }), html, (root) => {
      this.drawPnlGraph(root.querySelector('#pnl-canvas'), summary.pnlHistory, summary.quota);
      root.querySelector('#btn-next-day').addEventListener('click', () => {
        if (!this.state.isAuthority()) {
          this.getNet?.()?.sendLobbyRequest('next_day');
          this.toast(i18n.pick('Requested host to start next day…', '已请求房主进入下一天…'));
          return;
        }
        this.modalLocked = false;
        this.closeModal();
        this.getNet?.()?.sendLobbyRequest('next_day');
        this.tableRng = new SeededRNG(this.state.data.daySeed + '::tables');
        this.sound.playCardboardOut();
        this.toast(i18n.t('toasts.welcomeDay', { day: this.state.data.day, quota: formatMoney(this.state.data.quota) }));
      });
    }, true);
  }

  drawPnlGraph(canvas, history, quota) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    const pts = history.length >= 2 ? history : [...history, history[0]];
    const vals = pts.map((p) => p.balance).concat([quota]);
    const maxV = Math.max(100, ...vals) * 1.1;
    const pad = 28;

    const toY = (v) => h - pad - ((v / maxV) * (h - pad * 2));
    const toX = (i) => pad + (i / Math.max(1, pts.length - 1)) * (w - pad * 2);

    // Quota dashed line
    const qy = toY(quota);
    ctx.strokeStyle = '#facc15';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pad, qy); ctx.lineTo(w - pad, qy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillText(`${i18n.pick('Quota', '配额')} ${formatMoney(quota)}`, pad + 4, Math.max(14, qy - 5));

    // Balance line
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = toX(i), y = toY(p.balance);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Points
    ctx.fillStyle = '#ffffff';
    pts.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(toX(i), toY(p.balance), 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  openPunishmentModal(summary) {
    this.sound.playPunishment();
    const statsTableHtml = this.buildPlayerStatsTableHtml(summary);
    const reasonText = summary.reason === 'bankrupt'
      ? i18n.t('summary.bankruptReason')
      : i18n.t('summary.timeOutReason', { balance: formatMoney(summary.balance), quota: formatMoney(summary.quota) });
    const html = `
      <div class="space-y-4 text-center">
        <div class="p-6 rounded-2xl bg-rose-950 border-2 border-rose-500 animate-pulse">
          <div class="text-6xl mb-2">🦈💥</div>
          <div class="text-2xl font-black text-rose-300 uppercase tracking-wider">${i18n.t('summary.executionHeader')}</div>
          <p class="text-sm text-rose-100 mt-2">${reasonText}</p>
          <p class="text-xs text-rose-300/80 mt-2 italic">${i18n.t('summary.sharkQuote')}</p>
        </div>
        ${statsTableHtml}
        <button id="btn-restart-run" class="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-lg">
          ${i18n.t('summary.restartBtn')}
        </button>
      </div>
    `;
    this.openModal('punishment', i18n.t('summary.punishmentTitle'), html, (root) => {
      root.querySelector('#btn-restart-run').addEventListener('click', () => {
        if (!this.state.isAuthority()) {
          this.getNet?.()?.sendLobbyRequest('restart_run');
          this.toast(i18n.pick('Requested host to restart run…', '已请求房主重新开始…'));
          return;
        }
        this.modalLocked = false;
        this.closeModal();
        this.getNet?.()?.sendLobbyRequest('restart_run');
        this.tableRng = new SeededRNG(this.state.data.daySeed + '::tables');
        this.toast(i18n.t('toasts.freshRun'));
      });
    }, true);
  }

  // =========================================================================
  // LOBBY MODALS (Phone, Shredder, Wardrobe, Checkers, Limo, Pause, Debug)
  // =========================================================================


  updateCoopBadge(status) {
    if (!this.el.btnCoop) return;
    const sigDot = status.signal === 'red' ? '🔴' : (status.signal === 'yellow' ? '🟡' : '🟢');
    const pingStr = status.role === 'client' && status.pingMs > 0 ? ` · ${status.pingMs}ms` : '';
    const tag = status.role === 'host'
      ? `${sigDot} ${i18n.pick('Host', '房主')} ${status.roomCode}`
      : (status.role === 'client' ? `${sigDot} ${i18n.pick('Guest', '成员')} ${status.roomCode}` : i18n.t('hud.coopBtn'));
    this.el.btnCoop.textContent = `👥 ${tag} (${status.playerCount}/${status.maxPlayers}${pingStr})`;

    const rs = status.readyState;
    if (status.role !== 'offline' && rs && rs.readyCount > 0 && rs.zone) {
      const cd = rs.countdown > 0 ? ` · ${rs.countdown}s` : '';
      this.setReadyBanner(i18n.pick(
        `⏳ Waiting for players ${rs.readyCount}/${rs.totalPlayers}${cd}`,
        `⏳ 等待玩家就绪 ${rs.readyCount}/${rs.totalPlayers}${cd}`
      ));
    } else {
      this.setReadyBanner(null);
    }
    if (this.activeModal === 'coop' && !this._refreshingCoop) {
      this._refreshingCoop = true;
      setTimeout(() => {
        this._refreshingCoop = false;
        if (this.activeModal === 'coop') this.openCoopModal();
      }, 60);
    }
  }

  setReadyBanner(text) {
    let el = document.getElementById('sp-ready-banner');
    if (!text) {
      if (el) el.classList.add('hidden');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'sp-ready-banner';
      el.className = 'fixed top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-full bg-amber-400/95 text-slate-950 font-black text-xs shadow-lg pointer-events-none';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  openCoopModal() {
    const net = this.getNet?.();
    if (!net) return;
    const st = net.getStatus();
    const playerRows = st.players.map((p) => `
      <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs">
        <span class="font-bold text-white">${p.name} ${p.isLocal ? i18n.pick('(You)', '（你）') : ''} ${p.isBot ? '🤖' : ''}</span>
        <span class="text-[11px] font-bold ${p.isHost ? 'text-amber-300' : 'text-sky-300'}">${p.isHost ? i18n.pick('HOST (Authoritative)', '房主（权威主机）') : i18n.pick('GUEST', '成员')}</span>
      </div>
    `).join('');

    const html = `
      <div class="space-y-4 text-xs">
        <div class="flex items-center gap-2">
          <span class="text-slate-300 font-bold">${i18n.pick('Display Name:', '显示名称：')}</span>
          <input id="coop-name" type="text" maxlength="14" value="${st.localName}" class="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold" />
          <button id="coop-save-name" class="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold">${i18n.pick('Set', '设置')}</button>
        </div>

        ${st.connMessage ? `<div class="px-3 py-2 rounded-lg bg-slate-900 border border-sky-500/40 text-sky-200 font-bold">${st.connMessage}</div>` : ''}
        ${st.role === 'offline' ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="p-3.5 rounded-xl bg-indigo-950/70 border border-indigo-400/50 space-y-2">
              <div class="font-black text-indigo-200 text-sm">${i18n.pick('Host Private Room (1–6P)', '创建私人房间 (1–6人)')}</div>
              <p class="text-slate-300">${i18n.pick('Your browser is authoritative for bank balance, RNG, and tables. Friends join via room code.', '你的浏览器负责同步余额、随机数与牌桌，好友通过房间码加入。')}</p>
              <button id="coop-host" class="w-full py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black">${i18n.pick('Create Room & Get Code', '创建房间并获取房间码')}</button>
            </div>
            <div class="p-3.5 rounded-xl bg-sky-950/70 border border-sky-400/50 space-y-2">
              <div class="font-black text-sky-200 text-sm">${i18n.pick("Join Friend's Room", '加入好友房间')}</div>
              <input id="coop-code" type="text" maxlength="6" placeholder="${i18n.pick('6-CHAR CODE', '输入6位房间码')}" class="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-sky-400 text-center font-mono font-black text-base uppercase text-amber-300" />
              <button id="coop-join" class="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black">${i18n.pick('Join Room', '加入房间')}</button>
            </div>
          </div>
        ` : `
          <div class="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-400/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-emerald-300 font-bold uppercase">${i18n.pick('Connected', '已连接')} (${st.role === 'host' ? i18n.pick('HOST', '房主') : i18n.pick('GUEST', '成员')})</div>
              <div class="text-xl font-mono font-black text-amber-300 tracking-widest">${st.roomCode}</div>
            </div>
            <div class="flex gap-2">
              <button id="coop-copy" class="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black">${i18n.pick('Copy Code', '复制房间码')}</button>
              <button id="coop-leave" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black">${i18n.pick('Disconnect', '断开连接')}</button>
            </div>
          </div>
        `}

        <div class="p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-between">
          <div>
            <div class="font-black text-white">🎙️ ${i18n.pick('Proximity Voice Chat (HRTF 3D Audio)', '近距离 3D 语音聊天')}</div>
            <div class="text-slate-400">${this.state.data.bodyParts.mouth ? i18n.pick('Louder when teammates are nearby, silent when far away.', '队友越近声音越大，远离则静音。') : i18n.pick('🤐 Disabled — your Mouth was sold at the Body Shredder!', '🤐 已禁用——你的嘴巴已在身体粉碎机中售出！')}</div>
          </div>
          <button id="coop-voice" class="px-3.5 py-2 rounded-xl font-black ${st.voiceEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-white'}">
            ${st.voiceEnabled ? i18n.pick('Mic ON', '麦克风已开') : i18n.pick('Enable Mic', '开启麦克风')}
          </button>
        </div>

        <div class="space-y-1.5">
          <div class="text-slate-400 font-bold uppercase">${i18n.pick('Players in Room', '房间内玩家')} (${st.playerCount}/${st.maxPlayers})</div>
          ${playerRows}
        </div>
      </div>
    `;
    this.openModal('coop', i18n.pick('👥 Online Co-op & Proximity Voice', '👥 在线联机与近距离语音'), html, (root) => {
      root.querySelector('#coop-save-name').addEventListener('click', () => {
        net.setPlayerName(root.querySelector('#coop-name').value);
        this.sound.playClick();
        this.openCoopModal();
      });
      root.querySelector('#coop-host')?.addEventListener('click', () => { net.hostRoom(); setTimeout(() => this.openCoopModal(), 350); });
      root.querySelector('#coop-join')?.addEventListener('click', () => { net.joinRoom(root.querySelector('#coop-code').value); setTimeout(() => this.openCoopModal(), 450); });
      root.querySelector('#coop-leave')?.addEventListener('click', () => { net.disconnect(); this.openCoopModal(); });
      root.querySelector('#coop-copy')?.addEventListener('click', () => {
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(st.roomCode).catch(() => {});
        this.toast(i18n.pick(`Copied Room Code: ${st.roomCode}`, `已复制房间码：${st.roomCode}`));
      });
      root.querySelector('#coop-voice').addEventListener('click', async () => {
        await net.toggleVoiceChat();
        this.openCoopModal();
      });
    });
  }

  openNewSaveModal() {
    const html = `
      <div class="space-y-3 text-xs">
        <p class="text-slate-300">${i18n.pick('Configure rules for a new save slot. Rules lock once created!', '配置新存档的规则，创建后规则将锁定！')}</p>
        <div class="grid grid-cols-2 gap-3">
          <label class="block">${i18n.pick('Save Slot', '存档槽位')}
            <select id="ns-slot" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="0">${i18n.pick('Slot 1', '存档 1')}</option><option value="1">${i18n.pick('Slot 2', '存档 2')}</option><option value="2">${i18n.pick('Slot 3', '存档 3')}</option>
            </select>
          </label>
          <label class="block">${i18n.pick('Difficulty', '难度')}
            <select id="ns-diff" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="easy">${i18n.pick('Easy (0.85× quota)', '简单 (0.85× 配额)')}</option>
              <option value="normal" selected>${i18n.pick('Normal (1.0× quota)', '普通 (1.0× 配额)')}</option>
              <option value="hard">${i18n.pick('Hard (1.25× quota)', '困难 (1.25× 配额)')}</option>
            </select>
          </label>
          <label class="block">${i18n.pick('Timer Length', '倒计时长度')}
            <select id="ns-tlen" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="120">${i18n.pick('2 Minutes', '2 分钟')}</option>
              <option value="300" selected>${i18n.pick('5 Minutes (Default)', '5 分钟（默认）')}</option>
              <option value="480">${i18n.pick('8 Minutes', '8 分钟')}</option>
            </select>
          </label>
          <label class="block">${i18n.pick('Starting Money', '初始资金')}
            <select id="ns-money" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="500">$500</option>
              <option value="1000" selected>${i18n.pick('$1,000 (Default)', '$1,000（默认）')}</option>
              <option value="2500">$2,500</option>
              <option value="10000">$10,000</option>
            </select>
          </label>
          <label class="block">${i18n.pick('Starting Tickets', '初始奖券')}
            <select id="ns-tix" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="0">${i18n.pick('0 Tickets', '0 张奖券')}</option>
              <option value="6" selected>${i18n.pick('6 Tickets (Default)', '6 张奖券（默认）')}</option>
              <option value="15">${i18n.pick('15 Tickets', '15 张奖券')}</option>
            </select>
          </label>
          <div class="flex flex-col justify-center gap-2 pt-3">
            <label class="flex items-center gap-2"><input id="ns-timer" type="checkbox" checked /> ${i18n.pick('Casino Timer Enabled', '启用赌场倒计时')}</label>
            <label class="flex items-center gap-2"><input id="ns-endless" type="checkbox" /> ${i18n.pick('Endless Mode (No Day 13)', '无尽模式（无第13天结局）')}</label>
          </div>
        </div>
        <button id="ns-create" class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm">
          ${i18n.pick('Lock Rules & Start New Campaign', '锁定规则并开始新周目')}
        </button>
      </div>
    `;
    this.openModal('newsave', i18n.pick('📝 Create New Save (Locked Rules)', '📝 新建存档（锁定规则）'), html, (root) => {
      root.querySelector('#ns-create').addEventListener('click', () => {
        if (!this.state.isAuthority()) {
          this.sound.playError();
          this.toast(i18n.pick('Only the host can start a new run!', '只有房主可以开启新周目！'));
          return;
        }
        this.state.activeSlot = Number(root.querySelector('#ns-slot').value);
        this.state.resetRun({
          difficulty: root.querySelector('#ns-diff').value,
          timerEnabled: root.querySelector('#ns-timer').checked,
          timerSeconds: Number(root.querySelector('#ns-tlen').value),
          startingMoney: Number(root.querySelector('#ns-money').value),
          startingTickets: Number(root.querySelector('#ns-tix').value),
          endlessMode: root.querySelector('#ns-endless').checked,
        });
        const net = this.getNet?.();
        if (net) {
          this.state.ensurePlayerStats('host', net.localName);
          for (const [pid, meta] of net.connections || []) {
            this.state.ensurePlayerStats(pid, meta?.name || 'Guest');
          }
          if (net.role === 'host') net.broadcastPhase(this.state.data.phase);
        }
        this.tableRng = new SeededRNG(this.state.data.daySeed + '::tables');
        this.sound.playCashRegister();
        this.closeModal();
        this.toast(i18n.pick(`Created Slot ${this.state.activeSlot + 1} with locked rules!`, `已创建并锁定存档 ${this.state.activeSlot + 1}！`));
      });
    });
  }

  openEndingModal(kind) {
    const endings = {
      debt_paid: {
        title: i18n.pick('🏆 ENDING 1 / 3 — DEBT PAID!', '🏆 结局 1 / 3 — 还清债务！'),
        emoji: '💵🏖️',
        bg: 'bg-emerald-950 border-emerald-400',
        headline: i18n.pick('Free From the Loan Shark!', '彻底摆脱高利贷鲨鱼！'),
        text: i18n.pick("You wired the full debt at the Penthouse ATM. The Loan Shark tips his hat, cancels your contract, and you walk out of Jeff Booth's Paradise with your freedom intact.", '你在顶层提款机还清了全部债务。高利贷鲨鱼脱帽致意并销毁了契约，你重获自由走出鲨鱼天堂！'),
      },
      coin_won: {
        title: i18n.pick('👑 ENDING 2 / 3 — DOUBLE OR NOTHING WON!', '👑 结局 2 / 3 — 孤注一掷大获全胜！'),
        emoji: '🪙👑',
        bg: 'bg-amber-950 border-amber-400',
        headline: i18n.pick("HEADS! You Own Jeff Booth's Paradise!", '正面！你成了鲨鱼天堂的新老板！'),
        text: i18n.pick('The giant gold coin lands HEADS! The Loan Shark hands over the keys to the entire 4-floor casino tower. You are the new boss of Paradise!', '巨型金币正面朝上！高利贷鲨鱼交出了整座四层赌场的钥匙，你成了新主人！'),
      },
      coin_lost: {
        title: i18n.pick('💀 ENDING 3 / 3 — DOUBLE OR NOTHING LOST!', '💀 结局 3 / 3 — 孤注一掷满盘皆输！'),
        emoji: '🪙🦈',
        bg: 'bg-rose-950 border-rose-500',
        headline: i18n.pick('TAILS! Shark Bait Forever!', '反面！沦为鲨鱼饵！'),
        text: i18n.pick('The coin lands TAILS! Every last dollar vanishes back into the vault, and the trapdoor beneath the penthouse opens straight into the shark tank.', '金币反面朝上！所有资金瞬间清零，顶层地板打开，你掉进了鲨鱼池。'),
      },
    }[kind];

    const html = `
      <div class="space-y-4 text-center">
        <div class="p-6 rounded-2xl border-2 ${endings.bg}">
          <div class="text-6xl mb-2">${endings.emoji}</div>
          <div class="text-2xl font-black text-white">${endings.headline}</div>
          <p class="text-sm text-slate-200 mt-2">${endings.text}</p>
        </div>
        <button id="btn-end-newrun" class="w-full py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-lg">
          ${i18n.pick('Start New Campaign', '开始新周目')}
        </button>
      </div>
    `;
    this.openModal('ending', endings.title, html, (root) => {
      root.querySelector('#btn-end-newrun').addEventListener('click', () => {
        if (!this.state.isAuthority()) {
          this.getNet?.()?.sendLobbyRequest('restart_run');
          return;
        }
        this.modalLocked = false;
        this.closeModal();
        this.getNet?.()?.sendLobbyRequest('restart_run');
      });
    }, true);
  }

  openPhoneModal() {
    const d = this.state.data;
    const ch = d.challenge;
    const html = `
      <div class="space-y-4">
        <div class="p-4 rounded-xl bg-sky-950/70 border border-sky-400/40">
          <div class="text-xs uppercase tracking-wider text-sky-300 font-bold">${i18n.pick('Incoming Call — The Loan Shark', '来电 — 高利贷鲨鱼')}</div>
          <p class="mt-1 text-base text-white">${i18n.pick(`"Rise and shine, pal! Day ${d.day} quota is <span class="text-yellow-300 font-extrabold">${formatMoney(d.quota)}</span>. Hit 110% or more for bonus Tickets — miss it and you're shark bait."`, `“起床干活了伙计！第 ${d.day} 天配额是 <span class="text-yellow-300 font-extrabold">${formatMoney(d.quota)}</span>。超过 110% 有额外奖券，没达标就喂鲨鱼。”`)}</p>
        </div>
        <div class="p-4 rounded-xl bg-slate-800/80 border border-slate-600">
          <div class="flex items-center justify-between">
            <span class="text-xs uppercase font-bold text-amber-300">${i18n.pick(`Floor ${d.floor} Challenge`, `第 ${d.floor} 层挑战`)}</span>
            <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-xs font-bold">+${ch.rewardTickets} ${i18n.pick('Tickets', '奖券')}</span>
          </div>
          <div class="text-lg font-extrabold text-white mt-1">${i18n.challengeTitle(ch.id)}</div>
          <p class="text-sm text-slate-300 mt-1">${i18n.challengeDesc(ch.id)}</p>
          <button id="btn-reroll-challenge" class="mt-3 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold">
            ${i18n.pick(`Reroll Challenge (${CONFIG.SHOP.CHALLENGE_REROLL_COST} Ticket)`, `刷新挑战 (${CONFIG.SHOP.CHALLENGE_REROLL_COST} 奖券)`)}
          </button>
        </div>
        <div class="text-xs text-slate-400">${i18n.pick('Day Seed', '本日种子')}: <code class="text-sky-300">${d.daySeed}</code> · ${i18n.pick("Head to the Limo to depart for Jeff Booth's Paradise!", '前往豪华轿车出发去鲨鱼天堂赌场！')}</div>
      </div>
    `;
    this.openModal('phone', i18n.pick('📞 Loan Shark Hotline', '📞 高利贷鲨鱼热线'), html, (root) => {
      root.querySelector('#btn-reroll-challenge').addEventListener('click', () => {
        this.getNet?.()?.sendLobbyRequest('challenge_reroll');
      });
    });
  }

  openShredderModal() {
    const bp = this.state.data.bodyParts;
    const rows = Object.entries(CONFIG.BODY_PARTS).map(([key, info]) => {
      const owned = bp[key];
      return `
        <div class="flex items-center justify-between p-3 rounded-xl bg-slate-800/90 border border-slate-700">
          <div>
            <div class="font-extrabold text-white">${i18n.bodyPartName(key)} <span class="text-xs ml-1 ${owned ? 'text-emerald-400' : 'text-rose-400'}">${owned ? i18n.pick('ATTACHED', '完好') : i18n.pick('SOLD', '已售出')}</span></div>
            <div class="text-xs text-slate-300">${i18n.bodyPartDesc(key)}</div>
          </div>
          ${owned
            ? `<button data-sell="${key}" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold">${i18n.pick(`Sell (+${info.sellTickets} Tix)`, `出售 (+${info.sellTickets} 奖券)`)}</button>`
            : `<button data-buy="${key}" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold">${i18n.pick(`Buy Back (-${info.buybackTickets} Tix)`, `赎回 (-${info.buybackTickets} 奖券)`)}</button>`
          }
        </div>
      `;
    }).join('');

    this.openModal('shredder', i18n.pick('⚙️ Body Shredder', '⚙️ 身体粉碎机'), `
      <p class="text-sm text-slate-300 mb-3">${i18n.pick('Sell body parts for emergency Tickets. Missing parts carry over every day until bought back!', '出售身体部位换取应急奖券。缺失部位会持续到你赎回为止！')}</p>
      <div class="space-y-2.5">${rows}</div>
    `, (root) => {
      root.querySelectorAll('[data-sell]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.sell;
          const info = CONFIG.BODY_PARTS[key];
          if (!info || !this.state.data.bodyParts[key]) return;
          this.getNet?.()?.sendLobbyRequest('body_shredder_sell', { partKey: key, value: info.sellTickets });
        });
      });
      root.querySelectorAll('[data-buy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.buy;
          const info = CONFIG.BODY_PARTS[key];
          if (!info || this.state.data.bodyParts[key]) return;
          if (this.state.data.tickets < info.buybackTickets) {
            this.sound.playError();
            this.toast(i18n.pick(`Need ${info.buybackTickets} Tickets!`, `需要 ${info.buybackTickets} 张奖券！`));
            return;
          }
          this.getNet?.()?.sendLobbyRequest('body_shredder_buy', { partKey: key, cost: info.buybackTickets });
        });
      });
    });
  }

  openWardrobeModal() {
    const c = this.state.data.cosmetics;
    const renderList = (items, ownedArr, equippedId, type) => items.map((item) => {
      const owned = ownedArr.includes(item.id);
      const eq = equippedId === item.id;
      return `
        <div class="flex items-center justify-between p-2.5 rounded-lg bg-slate-800 border border-slate-700">
          <div class="flex items-center gap-2">
            <span class="w-4 h-4 rounded-full inline-block border border-white/40" style="background:${item.color ? '#' + item.color.toString(16).padStart(6, '0') : '#475569'}"></span>
            <span class="text-sm font-bold text-white">${item.name}</span>
          </div>
          ${eq
            ? `<span class="text-xs font-extrabold text-amber-300">${i18n.pick('EQUIPPED', '已装备')}</span>`
            : owned
              ? `<button data-equip="${type}:${item.id}" class="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white">${i18n.pick('Equip', '装备')}</button>`
              : `<button data-buy-cos="${type}:${item.id}:${item.price}" class="px-2.5 py-1 rounded bg-pink-600 hover:bg-pink-500 text-xs font-bold text-white">${i18n.pick(`Buy (${item.price} Tix)`, `购买 (${item.price} 奖券)`)}</button>`
          }
        </div>
      `;
    }).join('');

    c.ownedAccessories = c.ownedAccessories || ['none'];
    c.equippedAccessory = c.equippedAccessory || 'none';
    this.openModal('wardrobe', i18n.pick('🧥 Second-Hand Shop & Wardrobe', '🧥 二手服装店与衣柜'), `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3 p-3 rounded-xl bg-slate-800/80 border border-slate-700">
        <canvas id="wardrobe-preview" width="120" height="120" class="rounded-xl bg-slate-950 border border-slate-600"></canvas>
        <div class="flex-1 text-xs text-slate-300 space-y-1">
          <div class="text-sm font-black text-white">${i18n.pick('Live Mirror Preview', '实时试衣镜预览')}</div>
          <div>${i18n.pick('Tickets balance:', '当前奖券：')} <strong class="text-amber-300">${this.state.data.tickets}</strong> ${i18n.pick('(shared with Item Trailer)', '（与道具拖车共用）')}</div>
          <div>${i18n.pick('Teammates in Co-op see your cosmetics & missing body parts!', '联机队友可以看到你的外观和缺失部位！')}</div>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div><div class="text-xs uppercase font-bold text-pink-300 mb-2">${i18n.pick('Hats', '帽子')}</div><div class="space-y-1.5">${renderList(CONFIG.COSMETICS.hats, c.ownedHats, c.equippedHat, 'hat')}</div></div>
        <div><div class="text-xs uppercase font-bold text-sky-300 mb-2">${i18n.pick('Outfits', '服装')}</div><div class="space-y-1.5">${renderList(CONFIG.COSMETICS.outfits, c.ownedOutfits, c.equippedOutfit, 'outfit')}</div></div>
        <div><div class="text-xs uppercase font-bold text-amber-300 mb-2">${i18n.pick('Accessories', '配饰')}</div><div class="space-y-1.5">${renderList(CONFIG.COSMETICS.accessories, c.ownedAccessories, c.equippedAccessory, 'acc')}</div></div>
      </div>
    `, (root) => {
      // Draw live cartoon mirror preview
      const cv = root.querySelector('#wardrobe-preview');
      const cx = cv.getContext('2d');
      cx.fillStyle = '#0f172a'; cx.fillRect(0, 0, 120, 120);
      const out = CONFIG.COSMETICS.outfits.find(x => x.id === c.equippedOutfit);
      const hat = CONFIG.COSMETICS.hats.find(x => x.id === c.equippedHat);
      const acc = CONFIG.COSMETICS.accessories.find(x => x.id === c.equippedAccessory);
      const bp = this.state.data.bodyParts;
      if (bp.body) {
        cx.fillStyle = out?.color ? '#' + out.color.toString(16).padStart(6, '0') : '#14b8a6';
        cx.fillRect(36, 66, 48, 44);
      }
      cx.fillStyle = '#ffd6a5';
      cx.beginPath(); cx.arc(60, bp.body ? 46 : 86, 22, 0, Math.PI * 2); cx.fill();
      const hy = bp.body ? 46 : 86;
      if (hat?.color) {
        cx.fillStyle = '#' + hat.color.toString(16).padStart(6, '0');
        cx.fillRect(38, hy - 32, 44, 14);
      }
      cx.fillStyle = '#0f172a';
      cx.beginPath(); cx.arc(52, hy - 2, 3, 0, Math.PI * 2); cx.arc(68, hy - 2, 3, 0, Math.PI * 2); cx.fill();
      if (!bp.eye) { cx.fillStyle = '#000'; cx.fillRect(46, hy - 7, 12, 10); }
      if (!bp.mouth) { cx.fillStyle = '#ef4444'; cx.fillRect(50, hy + 7, 20, 6); }
      if (acc?.color) {
        cx.strokeStyle = '#' + acc.color.toString(16).padStart(6, '0');
        cx.lineWidth = 4;
        if (acc.id === 'gold_chain' && bp.body) { cx.beginPath(); cx.arc(60, 74, 14, 0, Math.PI); cx.stroke(); }
        else { cx.strokeRect(45, hy - 7, 30, 10); }
      }
      root.querySelectorAll('[data-equip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [type, id] = btn.dataset.equip.split(':');
          if (type === 'hat') c.equippedHat = id; else if (type === 'outfit') c.equippedOutfit = id; else c.equippedAccessory = id;
          this.state.emit('stateChanged', this.state.data);
          this.sound.playClick();
          this.openWardrobeModal();
        });
      });
      root.querySelectorAll('[data-buy-cos]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [type, id, priceStr] = btn.dataset.buyCos.split(':');
          const price = Number(priceStr);
          if (this.state.data.tickets < price) {
            this.sound.playError();
            this.toast(i18n.pick(`Need ${price} Tickets!`, `需要 ${price} 张奖券！`));
            return;
          }
          this.getNet?.()?.sendLobbyRequest('wardrobe_buy', { type, id, price });
        });
      });
    });
  }

  initCheckers() {
    const board = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) board[r][c] = 'B';
    for (let r = 5; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) board[r][c] = 'R';
    return { board, turn: 'R', selected: null };
  }

  openBoardGameModal() {
    const renderBoard = () => {
      const { board, turn, selected } = this.checkers;
      let cells = '';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const dark = (r + c) % 2 === 1;
          const piece = board[r][c];
          const isSel = selected && selected[0] === r && selected[1] === c;
          cells += `<button data-rc="${r},${c}" class="w-9 h-9 flex items-center justify-center ${dark ? 'bg-slate-700' : 'bg-amber-100'} ${isSel ? 'ring-2 ring-yellow-400' : ''}">
            ${piece ? `<span class="w-6 h-6 rounded-full border-2 border-white shadow ${piece === 'R' ? 'bg-rose-500' : 'bg-slate-900'}"></span>` : ''}
          </button>`;
        }
      }
      this.openModal('board', i18n.pick('♟️ Park Table Checkers', '♟️ 公园跳棋桌'), `
        <div class="flex items-center justify-between mb-3">
          <span class="text-sm font-bold text-white">${i18n.pick('Turn:', '当前回合：')} <span class="${turn === 'R' ? 'text-rose-400' : 'text-sky-300'}">${turn === 'R' ? i18n.pick('Red', '红方') : i18n.pick('Black', '黑方')}</span></span>
          <button id="btn-reset-checkers" class="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs font-bold text-white">${i18n.pick('Reset Board', '重置棋盘')}</button>
        </div>
        <div class="grid grid-cols-8 w-fit mx-auto border-4 border-amber-800 rounded overflow-hidden">${cells}</div>
      `, (root) => {
        root.querySelector('#btn-reset-checkers').addEventListener('click', () => { this.checkers = this.initCheckers(); this.sound.playClick(); renderBoard(); });
        root.querySelectorAll('[data-rc]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const [r, c] = btn.dataset.rc.split(',').map(Number);
            const cell = board[r][c];
            if (cell === turn) { this.checkers.selected = [r, c]; this.sound.playClick(); renderBoard(); return; }
            if (selected && !cell && (r + c) % 2 === 1) {
              const [sr, sc] = selected;
              const dr = r - sr, dc = c - sc, forward = turn === 'R' ? -1 : 1;
              if (dr === forward && Math.abs(dc) === 1) {
                board[r][c] = turn; board[sr][sc] = null; this.checkers.turn = turn === 'R' ? 'B' : 'R'; this.checkers.selected = null; this.sound.playClick(); renderBoard();
              } else if (dr === forward * 2 && Math.abs(dc) === 2) {
                const mr = sr + forward, mc = sc + dc / 2;
                if (board[mr][mc] && board[mr][mc] !== turn) {
                  board[r][c] = turn; board[sr][sc] = null; board[mr][mc] = null; this.checkers.turn = turn === 'R' ? 'B' : 'R'; this.checkers.selected = null; this.sound.playCashRegister(); renderBoard();
                }
              }
            }
          });
        });
      });
    };
    renderBoard();
  }

  openLimoModal() {
    const d = this.state.data;
    const itemsList = d.purchasedForElevator.length
      ? d.purchasedForElevator.map((it) => `<li class="text-amber-300 font-bold">• ${i18n.itemName(it.id)}</li>`).join('')
      : `<li class="text-slate-400">${i18n.pick('No items bought yet — you can still enter empty-handed!', '尚未购买道具——你也可以空手进入赌场！')}</li>`;
    this.openModal('limo', i18n.pick("🚘 Departing to Shark's Paradise", '🚘 乘豪华轿车前往鲨鱼天堂'), `
      <div class="space-y-4">
        <p class="text-white text-sm">${i18n.pick(`Day <strong>${d.day}</strong> · Quota: <strong class="text-yellow-300">${formatMoney(d.quota)}</strong> · Seed: <code class="text-sky-300">${d.daySeed}</code>`, `第 <strong>${d.day}</strong> 天 · 配额：<strong class="text-yellow-300">${formatMoney(d.quota)}</strong> · 种子：<code class="text-sky-300">${d.daySeed}</code>`)}</p>
        <div class="p-3 rounded-xl bg-slate-800 border border-slate-700">
          <div class="text-xs uppercase font-bold text-slate-400 mb-1">${i18n.pick('Queued with Sketchy Guy in Elevator:', '已寄存在电梯可疑家伙处的道具：')}</div>
          <ul class="text-sm space-y-1">${itemsList}</ul>
        </div>
        <button id="btn-depart-elevator" class="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-lg">
          ${i18n.pick('Ride Limo to Casino Elevator →', '乘车前往赌场电梯 →')}
        </button>
      </div>
    `, (root) => {
      root.querySelector('#btn-depart-elevator').addEventListener('click', () => {
        this.closeModal();
        this.onEnterElevator();
      });
    });
  }

  openPauseModal() {
    const s = this.state.settings;
    const slots = this.state.listSlots();
    const kbRows = Object.entries(s.keybinds).map(([action, code]) => `
      <div class="flex items-center justify-between text-xs py-1">
        <span class="capitalize text-slate-300">${i18n.t(`settings.kbLabels.${action}`)}</span>
        <button data-rebind="${action}" class="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-amber-300 font-mono font-bold">${code}</button>
      </div>
    `).join('');

    const slotRows = slots.map((sl, i) => `
      <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-800 border border-slate-700 text-xs">
        <span class="min-w-0">${i18n.t('settings.slotLabel', { n: i + 1 })}: ${sl.exists ? i18n.t('settings.slotInfo', { day: sl.day, floor: sl.floor || 1, balance: formatMoney(sl.balance), tickets: sl.tickets }) : i18n.t('settings.slotEmpty')}</span>
        <div class="flex gap-1.5 shrink-0">
          <button data-save="${i}" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold whitespace-nowrap">${i18n.t('settings.saveBtn')}</button>
          ${sl.exists ? `<button data-load="${i}" class="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold whitespace-nowrap">${i18n.t('settings.loadBtn')}</button>` : ''}
        </div>
      </div>
    `).join('');

    const curPreset = s.graphicsPreset || 'medium';
    const curLang = i18n.getLang();
    this.openModal('pause', i18n.t('settings.pauseTitle'), `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="space-y-3">
          <div class="p-2.5 rounded-xl bg-slate-800/90 border border-slate-700 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-300 whitespace-nowrap">${i18n.t('settings.languageLabel')}</span>
              <div class="flex gap-1.5 shrink-0">
                <button data-pause-lang="en" class="px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap ${curLang === 'en' ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'}">English</button>
                <button data-pause-lang="zh-CN" class="px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap ${curLang === 'zh-CN' ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'}">简体中文</button>
              </div>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-300 whitespace-nowrap">${i18n.t('settings.graphicsPreset')}</span>
              <div class="flex gap-1 shrink-0">
                ${[['low', 'presetLowShort'], ['medium', 'presetMediumShort'], ['high', 'presetHighShort']].map(([p, k]) => `<button data-gfx-preset="${p}" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold whitespace-nowrap ${curPreset === p ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-200'}">${i18n.t('settings.' + k)}</button>`).join('')}
              </div>
            </div>
            <label class="block text-xs text-slate-300">${i18n.t('settings.bloom')}: <strong id="bloom-val">${Math.round((s.bloomStrength ?? 1.0) * 100)}%</strong>
              <input id="inp-bloom" type="range" min="0" max="2" step="0.05" value="${s.bloomStrength ?? 1.0}" class="w-full mt-0.5" />
            </label>
            <label class="block text-xs text-slate-300">${i18n.t('settings.reflections')}: <strong id="refl-val">${Math.round((s.reflectionsIntensity ?? 1.0) * 100)}%</strong>
              <input id="inp-refl" type="range" min="0" max="2" step="0.05" value="${s.reflectionsIntensity ?? 1.0}" class="w-full mt-0.5" />
            </label>
          </div>
          <label class="block text-xs text-slate-300">${i18n.t('settings.sensitivity')}: <strong id="sens-val">${s.sensitivity.toFixed(2)}</strong>
            <input id="inp-sens" type="range" min="0.2" max="2.5" step="0.05" value="${s.sensitivity}" class="w-full mt-1" />
          </label>
          <div class="flex flex-wrap gap-3 text-xs text-slate-200">
            <label class="flex items-center gap-1.5"><input id="inp-invx" type="checkbox" ${s.invertX ? 'checked' : ''} /> ${i18n.t('settings.invertX')}</label>
            <label class="flex items-center gap-1.5"><input id="inp-invy" type="checkbox" ${s.invertY ? 'checked' : ''} /> ${i18n.t('settings.invertY')}</label>
            <label class="flex items-center gap-1.5"><input id="inp-bgm" type="checkbox" ${s.musicEnabled !== false ? 'checked' : ''} /> ${i18n.t('settings.music')}</label>
            <label class="flex items-center gap-1.5"><input id="inp-headbob" type="checkbox" ${s.headBobEnabled !== false ? 'checked' : ''} /> ${i18n.t('settings.headBob')}</label>
          </div>
          <label class="block text-xs text-slate-300">${i18n.t('settings.volume')}: <strong id="vol-val">${Math.round(s.volume * 100)}%</strong>
            <input id="inp-vol" type="range" min="0" max="1" step="0.05" value="${s.volume}" class="w-full mt-1" />
          </label>
          <div class="pt-2 border-t border-slate-700 space-y-1.5">
            <div class="text-xs font-bold text-slate-400 uppercase">${i18n.t('settings.saveSlotsTitle')}</div>
            ${slotRows}
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button id="btn-reset-pos" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold">${i18n.t('settings.unstuck')}</button>
            <button id="btn-new-save" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold">${i18n.t('settings.newRunBtn')}</button>
            <button id="btn-open-debug" class="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold">${i18n.t('settings.debugBtn')}</button>
          </div>
        </div>
        <div class="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
          <div class="text-xs font-bold text-slate-400 uppercase mb-2">${i18n.t('settings.keybindsTitle')}</div>
          ${kbRows}
        </div>
      </div>
    `, (root) => {
      root.querySelectorAll('[data-pause-lang]').forEach((btn) => btn.addEventListener('click', () => {
        this.sound.playClick();
        i18n.setLanguage(btn.dataset.pauseLang);
        this.toast(i18n.t('toasts.langSwitched'));
      }));
      root.querySelectorAll('[data-gfx-preset]').forEach((btn) => btn.addEventListener('click', () => {
        const preset = btn.dataset.gfxPreset;
        s.graphicsPreset = preset;
        this.state.saveSettings();
        this.postfx?.applyPreset(preset);
        this.particles?.setPreset(preset);
        this.sound.playClick();
        const presetKey = preset === 'low' ? 'presetLowShort' : (preset === 'high' ? 'presetHighShort' : 'presetMediumShort');
        this.toast(i18n.t('toasts.presetSwitched', { preset: i18n.t('settings.' + presetKey) }));
        this.openPauseModal();
      }));
      root.querySelector('#inp-bloom').addEventListener('input', (e) => {
        s.bloomStrength = parseFloat(e.target.value);
        root.querySelector('#bloom-val').textContent = `${Math.round(s.bloomStrength * 100)}%`;
        this.postfx?.setBloomScale(s.bloomStrength);
        this.state.saveSettings();
      });
      root.querySelector('#inp-refl').addEventListener('input', (e) => {
        s.reflectionsIntensity = parseFloat(e.target.value);
        root.querySelector('#refl-val').textContent = `${Math.round(s.reflectionsIntensity * 100)}%`;
        this.postfx?.setReflectionsScale(s.reflectionsIntensity);
        this.state.saveSettings();
      });
      root.querySelector('#inp-headbob').addEventListener('change', (e) => {
        s.headBobEnabled = e.target.checked;
        this.state.saveSettings();
      });
      root.querySelector('#inp-sens').addEventListener('input', (e) => { s.sensitivity = parseFloat(e.target.value); root.querySelector('#sens-val').textContent = s.sensitivity.toFixed(2); this.state.saveSettings(); });
      root.querySelector('#inp-invx').addEventListener('change', (e) => { s.invertX = e.target.checked; this.state.saveSettings(); });
      root.querySelector('#inp-invy').addEventListener('change', (e) => { s.invertY = e.target.checked; this.state.saveSettings(); });
      root.querySelector('#inp-bgm').addEventListener('change', (e) => { s.musicEnabled = e.target.checked; this.state.saveSettings(); });
      root.querySelector('#inp-vol').addEventListener('input', (e) => { s.volume = parseFloat(e.target.value); root.querySelector('#vol-val').textContent = `${Math.round(s.volume * 100)}%`; this.state.saveSettings(); });
      root.querySelector('#btn-reset-pos').addEventListener('click', () => {
        const ph = this.state.data.phase;
        if (ph === 'lobby') this.player.teleport(0, 1.0, 8.2);
        else if (ph === 'elevator') this.player.teleport(0, 0.5, 1.5);
        else this.player.teleport(0, 0.5, 11.5);
        this.closeModal();
      });
      root.querySelector('#btn-new-save').addEventListener('click', () => this.openNewSaveModal());
      root.querySelector('#btn-open-debug').addEventListener('click', () => this.openDebugModal());
      root.querySelectorAll('[data-save]').forEach((btn) => btn.addEventListener('click', () => { this.state.saveSlot(Number(btn.dataset.save)); this.sound.playCashRegister(); this.openPauseModal(); }));
      root.querySelectorAll('[data-load]').forEach((btn) => btn.addEventListener('click', () => {
        if (!this.state.isAuthority()) {
          this.sound.playError();
          this.toast(i18n.pick('Only the host can load a save slot!', '只有房主可以读取存档！'));
          return;
        }
        if (this.state.loadSlot(Number(btn.dataset.load))) {
          const net = this.getNet?.();
          if (net?.role === 'host') net.broadcastPhase(this.state.data.phase);
          this.sound.playClick();
          this.openPauseModal();
        }
      }));
      root.querySelectorAll('[data-rebind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this._rebindCleanup) { this._rebindCleanup(); this._rebindCleanup = null; }
          const action = btn.dataset.rebind;
          btn.textContent = i18n.t('settings.pressKey');
          this.player.awaitingRebind = true;
          const handler = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            if (ev.code && ev.code !== 'Escape') {
              s.keybinds[action] = ev.code;
              this.state.saveSettings();
            }
            this.player.awaitingRebind = false;
            window.removeEventListener('keydown', handler, true);
            this._rebindCleanup = null;
            this.openPauseModal();
          };
          this._rebindCleanup = () => {
            this.player.awaitingRebind = false;
            window.removeEventListener('keydown', handler, true);
          };
          window.addEventListener('keydown', handler, true);
        });
      });
    });
  }

  openDebugModal() {
    const d = this.state.data;
    const p = this.player.body.position;
    this.openModal('debug', i18n.pick('🛠️ Debug & 100k-Round Table Self-Tests', '🛠️ 调试面板与十万局赔率自检'), `
      <div class="space-y-3 text-xs">
        <div class="p-3 rounded-lg bg-slate-800 font-mono text-sky-300">
          Phase: ${d.phase} · Day ${d.day} · Seed: ${d.daySeed} · Pos: (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})<br/>Renderer: ${this.getRenderer?.()?.info?.render?.calls ?? 0} draw calls · ${this.getRenderer?.()?.info?.render?.triangles ?? 0} tris
        </div>
        <div class="flex flex-wrap gap-2">
          <button id="dbg-money" class="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold">+$500</button>
          <button id="dbg-tix" class="px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold">+5 ${i18n.pick('Tickets', '奖券')}</button>
          <button data-jump-floor="1" class="px-2 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold">${i18n.pick('Floor 1', '第 1 层')}</button>
          <button data-jump-floor="2" class="px-2 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold">${i18n.pick('Floor 2', '第 2 层')}</button>
          <button data-jump-floor="3" class="px-2 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold">${i18n.pick('Floor 3', '第 3 层')}</button>
          <button data-jump-floor="4" class="px-2 py-1.5 rounded bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-bold">${i18n.pick('Floor 4', '第 4 层')}</button>
          <button id="dbg-day13" class="px-2 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold">${i18n.pick('Day 13', '第 13 天')}</button>
          <button id="dbg-timer10" class="px-2.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold">${i18n.pick('Set Timer 10s', '倒计时设为10秒')}</button>
          <button id="dbg-ragdoll" class="px-2.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white font-bold">${i18n.pick('Reset Ragdoll', '重置布娃娃')}</button>
          <button id="dbg-bot" class="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold">${i18n.pick('Spawn Co-op Test Bot', '生成联机测试机器人')}</button>
          <button id="dbg-vfx" class="px-2.5 py-1.5 rounded bg-pink-600 hover:bg-pink-500 text-white font-bold">${i18n.t('debug.testFx')}</button>
          <button id="dbg-drink" class="px-2.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold">${i18n.t('debug.testDrinkFx')}</button>
          <button id="dbg-verify-200" class="px-2.5 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold">${i18n.pick('Verify 200 Rounds (16 Machines)', '200局视觉逻辑核验 (16台机器)')}</button>
        </div>
        <div class="p-3 rounded-xl bg-slate-800/90 border border-slate-700 flex flex-wrap items-center gap-2">
          <span class="font-bold text-pink-300">${i18n.pick('Grant Item (1–15):', '发放道具 (1–15)：')}</span>
          <select id="dbg-item-sel" class="px-2 py-1 rounded bg-slate-950 border border-slate-600 text-white text-xs">
            ${CONFIG.ITEMS.map(it => `<option value="${it.id}">${it.icon} ${i18n.itemName(it.id)} (${it.passive ? i18n.pick('Passive', '被动') : i18n.pick('Active', '主动')})</option>`).join('')}
          </select>
          <button id="dbg-grant-item" class="px-2.5 py-1 rounded bg-pink-600 hover:bg-pink-500 text-white font-bold">${i18n.pick('Add to Inventory', '加入背包')}</button>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-700 space-y-2">
          <div class="flex items-center justify-between">
            <strong class="text-amber-300">${i18n.pick('All 16 Tables Pure Logic Self-Test Suite (100k rounds each)', '全部 16 台机器纯逻辑赔率自检（每台十万局）')}</strong>
            <button id="btn-run-all-tests" class="px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black">${i18n.pick('Run All 16 Tests', '运行全部 16 项测试')}</button>
          </div>
          <div id="selftest-output" class="font-mono text-[11px] text-slate-300 space-y-1">
            ${i18n.pick('Click "Run All 16 Tests" to simulate 1,600,000 total rounds and verify RTP & payout integrity.', '点击“运行全部 16 项测试”以模拟 160 万局并验证回报率与赔付逻辑。')}
          </div>
        </div>
      </div>
    `, (root) => {
      root.querySelector('#dbg-money').addEventListener('click', () => {
        if (!this.state.isAuthority()) return this.toast(i18n.pick('Host only!', '仅限房主操作！'));
        this.state.addBalance(500, 'Debug');
        const net = this.getNet?.();
        if (net?.role === 'host') net.broadcastBankEvent(500, 'Debug');
        this.sound.playCashRegister();
      });
      root.querySelector('#dbg-tix').addEventListener('click', () => {
        if (!this.state.isAuthority()) return this.toast(i18n.pick('Host only!', '仅限房主操作！'));
        this.state.addTickets(5, 'Debug');
        const net = this.getNet?.();
        if (net?.role === 'host') net.broadcastBankEvent(0, 'Debug', null, 5);
        this.sound.playCashRegister();
      });
      root.querySelectorAll('[data-jump-floor]').forEach((b) => b.addEventListener('click', () => {
        if (!this.state.isAuthority()) return this.toast(i18n.pick('Host only!', '仅限房主操作！'));
        const net = this.getNet?.();
        this.state.answerPhone();
        this.closeModal();
        this.state.jumpToFloorForDebug(Number(b.dataset.jumpFloor), net?.getPlayerCount?.() || 1);
        if (net?.role === 'host') net.broadcastPhase(this.state.data.phase);
      }));
      root.querySelector('#dbg-day13').addEventListener('click', () => {
        if (!this.state.isAuthority()) return this.toast(i18n.pick('Host only!', '仅限房主操作！'));
        this.closeModal();
        this.state.jumpToDay13ForDebug();
        const net = this.getNet?.();
        if (net?.role === 'host') net.broadcastPhase(this.state.data.phase);
      });
      root.querySelector('#dbg-timer10').addEventListener('click', () => {
        if (!this.state.isAuthority()) return this.toast(i18n.pick('Host only!', '仅限房主操作！'));
        this.state.setTimerRemainingForDebug(10);
        const net = this.getNet?.();
        if (net?.role === 'host') net.broadcastStateSnapshot();
        this.toast(i18n.pick('Timer set to 10s!', '倒计时已设为 10 秒！'));
      });
      root.querySelector('#dbg-ragdoll').addEventListener('click', () => { this.getLobby()?.resetRagdolls(); this.toast('Ragdoll reset!'); });
      root.querySelector('#dbg-bot').addEventListener('click', () => { this.getNet?.()?.spawnTestBot(); this.toast('Spawned simulated Co-op teammate with cosmetics & missing eye!'); });
      root.querySelector('#dbg-vfx').addEventListener('click', () => {
        this.closeModal();
        const origin = this.player.camera.position.clone().add(new THREE.Vector3(0, 0.2, -2.5).applyQuaternion(this.player.camera.quaternion));
        this.particles?.emitCoins(origin, 36);
        this.particles?.emitConfetti(origin, 64);
        this.particles?.emitSparkles(origin, 0x38bdf8, 24);
        this.player.addShake(0.22, 0.55);
        this.postfx?.triggerFlash(0.6);
        this.sound.playWin();
      });
      root.querySelector('#dbg-drink').addEventListener('click', () => {
        this.closeModal();
        this.onTriggerDebugDrink?.();
        this.sound.playWin();
      });
      root.querySelector('#dbg-verify-200').addEventListener('click', () => {
        const res = [verifyRoulette200Rounds(), verifyWof200Rounds(), verifySlots200Rounds(), verifyDuckRace200Rounds(), verifyBlackjack200Rounds(), verifyCraps200Rounds(), verifyMoneyWheel200Rounds(), verifyPenguinCross200Rounds(), verifyCrash200Rounds(), verifyHiLo200Rounds(), verifyKeno200Rounds(), verifyPlinko200Rounds(), verifyBaccarat200Rounds(), verifyPoker1P200Rounds(), verifyDragonTower200Rounds(), verifyMineSweeper200Rounds()];
        const summary = res.map((r) => `${r.machine}: ${r.mismatches}/${r.rounds} (${r.passed ? 'PASS' : 'FAIL'})`).join(' | ');
        this.toast(summary);
      });
      root.querySelector('#dbg-grant-item').addEventListener('click', () => {
        const id = root.querySelector('#dbg-item-sel').value;
        const entry = this.state.grantItem(id);
        this.sound.playCashRegister();
        this.toast(`Granted ${entry.icon} ${entry.name}! ${entry.passive ? '(Passive active!)' : '(Press 1-9 to equip, LMB to use!)'}`);
      });
      root.querySelector('#btn-run-all-tests').addEventListener('click', () => {
        const out = root.querySelector('#selftest-output');
        out.innerHTML = '<span class="text-amber-300">Running 1,600,000 simulated rounds...</span>';
        setTimeout(() => {
          const rows = Object.values(ALL_GAMES).map((g) => {
            const t0 = performance.now();
            const r = g.selfTest(CONFIG.GAMES.SELF_TEST_ROUNDS);
            const ms = (performance.now() - t0).toFixed(0);
            const badge = r.pass
              ? '<span class="text-emerald-400 font-black">PASS</span>'
              : '<span class="text-rose-400 font-black">FAIL</span>';
            return `<div class="flex justify-between border-b border-slate-800 py-0.5">
              <span>${r.name} (${r.rounds.toLocaleString()})</span>
              <span>RTP <strong>${(r.rtp * 100).toFixed(2)}%</strong> [${(r.range[0] * 100).toFixed(0)}–${(r.range[1] * 100).toFixed(0)}%] · Err:${r.payoutErrors} · ${ms}ms · ${badge}</span>
            </div>`;
          });
          out.innerHTML = rows.join('');
          this.sound.playCashRegister();
        }, 20);
      });
    });
  }

  handleLobbyResult(msg) {
    if (!msg) return;
    if (!msg.ok) return;
    const { action, payload } = msg;
    if (action === 'challenge_reroll') {
      this.sound.playCashRegister();
      if (this.activeModal === 'phone') this.openPhoneModal();
    } else if (action === 'body_shredder_sell' && payload?.partKey) {
      this.state.setBodyPart(payload.partKey, false);
      this.sound.playShredder();
      if (this.activeModal === 'shredder') this.openShredderModal();
    } else if (action === 'body_shredder_buy' && payload?.partKey) {
      this.state.setBodyPart(payload.partKey, true);
      this.sound.playCashRegister();
      if (this.activeModal === 'shredder') this.openShredderModal();
    } else if (action === 'wardrobe_buy' && payload?.type && payload?.id) {
      const c = this.state.data.cosmetics;
      if (payload.type === 'hat') {
        if (!c.ownedHats.includes(payload.id)) c.ownedHats.push(payload.id);
        c.equippedHat = payload.id;
      } else if (payload.type === 'outfit') {
        if (!c.ownedOutfits.includes(payload.id)) c.ownedOutfits.push(payload.id);
        c.equippedOutfit = payload.id;
      } else {
        c.ownedAccessories = c.ownedAccessories || ['none'];
        if (!c.ownedAccessories.includes(payload.id)) c.ownedAccessories.push(payload.id);
        c.equippedAccessory = payload.id;
      }
      this.state.emit('stateChanged', this.state.data);
      this.sound.playCashRegister();
      if (this.activeModal === 'wardrobe') this.openWardrobeModal();
    } else if (action === 'shop_reroll' || action === 'shop_buy') {
      this.sound.playCashRegister();
    }
  }

  showBankDelta(msg) {
    if (!msg || !msg.delta) return;
    const sign = msg.delta > 0 ? '+' : '-';
    const amt = formatMoney(Math.abs(msg.delta));
    if (msg.delta > 0) {
      this.toast(`${sign}${amt} · ${msg.reason || ''} (${msg.byPlayer || ''})`);
    }
  }

  openHostLeftModal(lastSnapshot) {
    const html = `
      <div class="space-y-4 text-sm">
        <p class="text-rose-300 font-bold">${i18n.pick(
          'The host has left the room. You can return to the main menu or continue this exact day solo from the last synchronized snapshot.',
          '房主已离开房间。你可以返回主菜单，或从最后一次同步的进度快照继续单人游玩本日。'
        )}</p>
        <div class="flex gap-3">
          <button id="hl-solo" class="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black">${i18n.pick('Continue Solo from Snapshot', '从快照继续单人游玩')}</button>
          <button id="hl-menu" class="flex-1 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-black">${i18n.pick('Main Menu', '返回主菜单')}</button>
        </div>
      </div>
    `;
    this.openModal('host_left', i18n.pick('🔌 Host Left the Room', '🔌 房主已离开房间'), html, (root) => {
      root.querySelector('#hl-solo').addEventListener('click', () => {
        if (lastSnapshot) this.state.applySharedSnapshot(lastSnapshot, { forceRewind: true });
        this.closeModal();
      });
      root.querySelector('#hl-menu').addEventListener('click', () => {
        this.closeModal();
        this.state.resetRun();
        this.el.startOverlay.classList.remove('hidden');
        this.player.setPaused(true);
      });
    });
  }

  toggleNetDebugOverlay() {
    this._netDebugOpen = !this._netDebugOpen;
    let el = document.getElementById('sp-net-debug');
    if (!this._netDebugOpen) {
      if (el) el.classList.add('hidden');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'sp-net-debug';
      el.className = 'fixed bottom-16 left-4 z-40 px-3 py-2.5 rounded-xl bg-slate-950/88 border border-sky-500/50 text-sky-200 font-mono text-[11px] leading-relaxed shadow-xl pointer-events-none';
      document.body.appendChild(el);
    }
    el.classList.remove('hidden');
    this.renderNetDebugOverlay();
  }

  renderNetDebugOverlay() {
    if (!this._netDebugOpen) return;
    const el = document.getElementById('sp-net-debug');
    if (!el) return;
    const net = this.getNet?.();
    const d = this.state.data;
    const cs = this.state.computeChecksum();
    const age = net ? net.getSnapshotAgeSeconds().toFixed(1) : '0.0';
    const ping = net ? `${net.pingMs}ms` : '0ms';
    el.innerHTML = [
      `<div class="text-amber-300 font-bold">NET DEBUG (F3) · ${net?.role?.toUpperCase() || 'OFFLINE'} ${net?.roomCode || ''}</div>`,
      `Phase: <b>${d.phase}</b> | Day: <b>${d.day}</b> (F${d.floor}) | Seed: <b>${d.daySeed}</b>`,
      `Bank: <b>${formatMoney(d.balance)}</b> | Tickets: <b>${d.tickets}</b> | Timer: <b>${Math.ceil(d.timerRemaining)}s</b>`,
      `Last Snap: <b>${age}s ago</b> | Ping: <b>${ping}</b> | Desyncs: <b>${net?.desyncCount || 0}</b>`,
      `Checksum: <b>${cs.hash}</b> | Machines: <b>${d.floorLayout?.length || 0}</b>`,
    ].join('<br>');
  }

  update(dt, fps) {
    const target = this.state.data.balance;
    if (Math.abs(this.displayedBalance - target) > 0.5) {
      this.displayedBalance += (target - this.displayedBalance) * Math.min(1, dt * 10);
    } else {
      this.displayedBalance = target;
    }
    this.el.balance.textContent = formatMoney(this.displayedBalance);

    if (this.player.chargingThrow) {
      this.el.chargeWrap.classList.remove('hidden');
      this.el.chargeFill.style.width = `${Math.min(100, (this.player.throwCharge / CONFIG.PLAYER.THROW_CHARGE_TIME) * 100)}%`;
    } else {
      this.el.chargeWrap.classList.add('hidden');
    }

    if (fps) this.el.fps.textContent = `${Math.round(fps)} ${i18n.t('hud.fpsSuffix')}`;
    if (this._netDebugOpen) this.renderNetDebugOverlay();
    const it = this.getItems?.();
    if (it && (it.drinkTimer > 0 || it.micTimer > 0)) this.renderHotbarAndBuffs();
  }
}
