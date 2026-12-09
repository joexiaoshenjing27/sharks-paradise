import * as THREE from 'three';
import { CONFIG } from './config.js';
import { i18n } from './i18n.js';
import { SeededRNG } from './rng.js';
import { ALL_GAMES } from './games/floors23.js';
import { buildFloor23Controls, wireFloor23Table } from './table_ui.js';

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

    this.state.on('stateChanged', () => this.renderHUD());
    this.state.on('bodyPartsChanged', () => this.renderBodyOverlays());
    this.state.on('settingsChanged', () => this.renderSettingsInputs());
    this.state.on('challengeCompleted', (ch) => {
      this.sound.playWin();
      this.toast(i18n.t('toasts.challengeComplete', { title: i18n.challengeTitle(ch.id), reward: ch.rewardTickets }));
    });
    i18n.onChange(() => {
      this.renderHUD();
      if (this.activeModal === 'pause') this.openPauseModal();
      else if (this.activeModal === 'debug') this.openDebugModal();
    });
    this.state.on('daySettled', (summary) => {
      if (summary.met) this.openSummaryModal(summary);
      else this.openPunishmentModal(summary);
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
        this.sound.ensure();
        this.sound.playClick();
        i18n.setLanguage(btn.getAttribute('data-lang-btn'));
        this.toast(i18n.t('toasts.langSwitched'));
      });
    });

    this.el.startBtn.addEventListener('click', () => {
      this.sound.ensure();
      this.sound.playClick();
      this.el.startOverlay.classList.add('hidden');
      this.player.setPaused(false);
      this.player.domElement.requestPointerLock?.();
      this.toast(i18n.t('toasts.welcomeLobby'));
    });

    this.el.modalClose.addEventListener('click', () => this.closeModal());
    this.el.btnPause.addEventListener('click', () => this.togglePause());
    this.el.btnCoop.addEventListener('click', () => this.openCoopModal());
    this.el.btnDebug.addEventListener('click', () => this.openDebugModal());
    this.el.btnMute.addEventListener('click', () => {
      this.state.settings.muted = !this.state.settings.muted;
      this.state.saveSettings();
      this.el.btnMute.textContent = this.state.settings.muted ? '🔇' : '🔊';
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !this.activeModal && this.el.startOverlay.classList.contains('hidden')) { this.openCoopModal(); return; }
      if (e.code === 'F2') {
        e.preventDefault();
        if (this.activeModal === 'debug') this.closeModal();
        else this.openDebugModal();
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
    if (open && document.pointerLockElement) document.exitPointerLock?.();
  }

  openModal(id, title, html, wireFn, lockClose = false) {
    this.activeModal = id;
    this.modalLocked = lockClose;
    this.player.setPaused(true);
    this.el.modalTitle.textContent = title;
    this.el.modalBody.innerHTML = html;
    this.el.modalClose.classList.toggle('hidden', lockClose);
    this.el.modalBackdrop.classList.remove('hidden');
    if (wireFn) wireFn(this.el.modalBody);
  }

  closeModal() {
    if (!this.activeModal || this.modalLocked) return;
    if (this.tableCleanup) { this.tableCleanup(); this.tableCleanup = null; }
    this.activeModal = null;
    this.player.awaitingRebind = false;
    this.el.modalBackdrop.classList.add('hidden');
    this.player.setPaused(false);
    this.sound.playClick();
  }

  togglePause() {
    if (!this.el.startOverlay.classList.contains('hidden')) return;
    if (this.modalLocked) return;
    if (this.activeModal) this.closeModal();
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
    const heldLabel = d.heldItem
      ? i18n.t('hud.holding', { name: d.heldItem.id ? i18n.itemName(d.heldItem.id) : d.heldItem.name })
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
      this.toast(`Equipped ${it.icon} ${it.name} — Press LMB to use!`);
    }
    this.sound.playClick();
  }

  renderSettingsInputs() {
    this.el.btnMute.textContent = this.state.settings.muted ? '🔇' : '🔊';
  }

  // =========================================================================
  // BETTING KEYPAD + FLOOR 1 TABLE GAMES
  // =========================================================================
  openTableModal(gameId) {
    const floorCfg = this.state.getFloorConfig();
    const bal = this.state.data.balance;
    const minBet = Math.min(floorCfg.minBet, bal);
    const effectiveMax = this.getItems?.()?.getTableMaxBet(gameId, floorCfg.maxBet) ?? floorCfg.maxBet;
    const maxBet = Math.min(effectiveMax, bal);
    const game = ALL_GAMES[gameId];
    if (!game) return;

    if (bal <= 0) {
      this.state.settleDay('bankrupt');
      return;
    }

    this.bjState = null;
    let currentBet = Math.max(minBet, Math.min(maxBet, floorCfg.minBet));

    const buildGameControls = () => {
      if (gameId === 'roulette') {
        return `
          <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-2">
            <button data-opt="red" class="opt-btn py-2 rounded-lg bg-rose-600 text-white text-xs font-black ring-2 ring-yellow-300">RED (2x)</button>
            <button data-opt="black" class="opt-btn py-2 rounded-lg bg-slate-800 text-white text-xs font-black">BLACK (2x)</button>
            <button data-opt="odd" class="opt-btn py-2 rounded-lg bg-indigo-700 text-white text-xs font-black">ODD (2x)</button>
            <button data-opt="even" class="opt-btn py-2 rounded-lg bg-indigo-700 text-white text-xs font-black">EVEN (2x)</button>
            <button data-opt="dozen1" class="opt-btn py-2 rounded-lg bg-emerald-700 text-white text-xs font-black">1-12 (3x)</button>
            <button data-opt="single" class="opt-btn py-2 rounded-lg bg-amber-600 text-white text-xs font-black">SINGLE (36x)</button>
          </div>
          <div id="roulette-num-wrap" class="hidden mb-2 flex items-center gap-2 text-xs">
            <span>Number (0–36):</span>
            <input id="roulette-num" type="number" min="0" max="36" value="17" class="w-20 px-2 py-1 rounded bg-slate-800 border border-slate-600 text-white font-bold" />
          </div>
        `;
      }
      if (gameId === 'wheel_of_fortune') {
        const segs = CONFIG.GAMES.WHEEL_OF_FORTUNE.segments.filter((s) => s.id !== 'refund');
        return `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">` + segs.map((s, i) => `
          <button data-opt="${s.id}" class="opt-btn py-2.5 px-2 rounded-xl bg-slate-800 border border-slate-600 text-xs font-black text-white ${i === 0 ? 'ring-2 ring-yellow-300' : ''}">
            ${s.label}<br/><span class="text-amber-300">${s.hitMult}x</span>
          </button>`).join('') + `</div><p class="text-[11px] text-slate-400 mb-2">Landing on Refund returns 75% of your stake.</p>`;
      }
      if (gameId === 'duck_race') {
        return `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">` + CONFIG.GAMES.DUCK_RACE.ducks.map((d, i) => `
          <button data-opt="${d.id}" class="opt-btn py-2.5 px-2 rounded-xl bg-slate-800 border border-slate-600 text-xs font-black text-white ${i === 0 ? 'ring-2 ring-yellow-300' : ''}">
            🦆 ${d.name}<br/><span class="text-emerald-300">${CONFIG.GAMES.DUCK_RACE.winMultiplier}x</span>
          </button>`).join('') + `</div>`;
      }
      if (gameId === 'slots') {
        const legend = CONFIG.GAMES.SLOTS.symbols.map((s) => `${s.icon} 3×=${s.threeMult}x`).join(' · ');
        return `<div class="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-center mb-2">
          <div id="slot-reels" class="text-4xl tracking-widest py-2">👁️ ☥ 🪷</div>
          <div class="text-[11px] text-amber-200">${legend}</div>
        </div>`;
      }
      if (gameId === 'street_craps') {
        return `<div class="p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-center mb-2">
          <div id="craps-dice" class="text-3xl font-black text-white">🎲 🎲</div>
          <div class="text-[11px] text-emerald-200 mt-1">Come-out: 7/11 Wins (2x) · 2/3 Loses · 12 Refunds 50% · Else roll until Point or 7.</div>
        </div>`;
      }
      if (gameId === 'blackjack') {
        return `<div id="bj-area" class="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 mb-2 text-center">
          <div class="text-xs text-emerald-300">Place your bet on the keypad and click DEAL to start a hand.</div>
        </div>`;
      }
      return buildFloor23Controls(gameId);
    };

    const html = `
      <div class="space-y-3">
        <div class="flex items-center justify-between text-xs bg-slate-800/90 px-3 py-2 rounded-xl border border-slate-700">
          <span>Account: <strong id="tbl-bal" class="text-emerald-400">${formatMoney(bal)}</strong></span>
          <span>Limits: <strong class="text-amber-300">$${floorCfg.minBet} – $${effectiveMax.toLocaleString()}${effectiveMax > floorCfg.maxBet ? ' ⚡' : ''}</strong></span>
          <span>Quota: <strong class="text-sky-300">${formatMoney(this.state.data.quota)}</strong></span>
        </div>

        ${buildGameControls()}

        <!-- Betting Keypad -->
        <div class="p-3.5 rounded-2xl bg-slate-800/90 border-2 border-sky-500/50 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold uppercase text-sky-300">Betting Keypad</span>
            <input id="kp-bet" type="number" min="${minBet}" max="${maxBet}" value="${currentBet}" class="w-36 px-3 py-1.5 rounded-lg bg-slate-950 border border-sky-400 text-right font-mono font-black text-lg text-amber-300" />
          </div>
          <div class="grid grid-cols-5 gap-1.5 text-xs font-black">
            <button id="kp-min" class="py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600">MIN</button>
            <button id="kp-half" class="py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600">½</button>
            <button id="kp-double" class="py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600">2×</button>
            <button id="kp-max" class="py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600">MAX</button>
            <button id="kp-allin" class="py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white">ALL-IN</button>
          </div>
          <button id="kp-confirm" class="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-base shadow-lg">
            ${gameId === 'blackjack' ? 'DEAL HAND' : 'PLACE BET & PLAY'}
          </button>
        </div>

        <div id="tbl-result" class="min-h-[48px] p-3 rounded-xl bg-slate-950/90 border border-slate-700 text-center text-sm font-bold text-slate-300">
          Ready to wager!
        </div>
      </div>
    `;

    this.openModal('table', `🎰 ${game.name}`, html, (root) => {
      let selectedOpt = gameId === 'roulette' ? 'red' : (gameId === 'wheel_of_fortune' ? 'gold' : '0');
      const betInput = root.querySelector('#kp-bet');
      const resBox = root.querySelector('#tbl-result');
      const balEl = root.querySelector('#tbl-bal');
      const confirmBtn = root.querySelector('#kp-confirm');

      const clampBet = (v) => {
        const b = this.state.data.balance;
        const hi = Math.min(effectiveMax, b);
        const lo = Math.min(floorCfg.minBet, b);
        return Math.max(lo, Math.min(hi, Math.round(v)));
      };

      root.querySelectorAll('.opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          root.querySelectorAll('.opt-btn').forEach((b) => b.classList.remove('ring-2', 'ring-yellow-300'));
          btn.classList.add('ring-2', 'ring-yellow-300');
          selectedOpt = btn.dataset.opt;
          const numWrap = root.querySelector('#roulette-num-wrap');
          if (numWrap) numWrap.classList.toggle('hidden', selectedOpt !== 'single');
          this.sound.playClick();
        });
      });

      root.querySelector('#kp-min').addEventListener('click', () => { betInput.value = clampBet(floorCfg.minBet); this.sound.playClick(); });
      root.querySelector('#kp-half').addEventListener('click', () => { betInput.value = clampBet(Number(betInput.value) / 2); this.sound.playClick(); });
      root.querySelector('#kp-double').addEventListener('click', () => { betInput.value = clampBet(Number(betInput.value) * 2); this.sound.playClick(); });
      root.querySelector('#kp-max').addEventListener('click', () => { betInput.value = clampBet(effectiveMax); this.sound.playClick(); });
      root.querySelector('#kp-allin').addEventListener('click', () => { betInput.value = this.state.data.balance; this.sound.playClick(); });

      const finishRound = (bet, result, isAllIn) => {
        const mod = this.getItems?.()?.applyBetModifiers({ bet, payout: result.payout, won: result.won }) || { finalPayout: result.payout, notes: [] };
        const finalPayout = mod.finalPayout;
        const noteStr = mod.notes.length ? ' · ' + mod.notes.join(' | ') : '';

        if (finalPayout > 0) this.state.addBalance(finalPayout, game.name);
        else this.state.addBalance(0, game.name);

        this.state.recordBetOutcome({ gameId, bet, payout: finalPayout, won: finalPayout > bet, isAllIn });
        balEl.textContent = formatMoney(this.state.data.balance);

        const mult = bet > 0 ? finalPayout / bet : 0;
        const burstPos = this.player.camera.position.clone().add(new THREE.Vector3(0, 0.2, -1.8).applyQuaternion(this.player.camera.quaternion));
        if (mult >= 10) {
          this.particles?.emitCoins(burstPos, 36);
          this.particles?.emitConfetti(burstPos, 64);
          this.player.addShake(0.22, 0.55);
          this.postfx?.triggerFlash(0.62);
        } else if (finalPayout > bet) {
          this.particles?.emitCoins(burstPos, 20);
        }
        if (finalPayout > bet) {
          this.sound.playWin();
          resBox.className = 'min-h-[48px] p-3 rounded-xl bg-emerald-950/90 border border-emerald-400 text-center text-sm font-black text-emerald-300';
          resBox.textContent = `🎉 ${result.outcome}  (+${formatMoney(finalPayout - bet)} profit · Paid ${formatMoney(finalPayout)})${noteStr}`;
        } else if (finalPayout > 0) {
          this.sound.playClick();
          resBox.className = 'min-h-[48px] p-3 rounded-xl bg-amber-950/90 border border-amber-400 text-center text-sm font-bold text-amber-200';
          resBox.textContent = `↩️ ${result.outcome}  (Returned ${formatMoney(finalPayout)})${noteStr}`;
        } else {
          this.sound.playLose();
          resBox.className = 'min-h-[48px] p-3 rounded-xl bg-rose-950/90 border border-rose-500 text-center text-sm font-bold text-rose-300';
          resBox.textContent = `💀 ${result.outcome}  (-${formatMoney(bet)})${noteStr}`;
        }

        if (this.state.data.balance <= 0) {
          setTimeout(() => this.state.settleDay('bankrupt'), 750);
        } else {
          betInput.value = clampBet(Number(betInput.value));
        }
      };

      const renderBlackjack = (isAllIn) => {
        const st = this.bjState;
        const area = root.querySelector('#bj-area');
        const pv = ALL_GAMES.blackjack.handValue(st.player).total;
        const dCards = st.done ? st.dealer.map((c) => c.label).join(' ') : `${st.dealer[0].label} 🂠`;
        const dv = st.done ? ALL_GAMES.blackjack.handValue(st.dealer).total : '?';
        const canDouble = !st.done && st.player.length === 2 && this.state.data.balance >= st.bet;

        area.innerHTML = `
          <div class="text-xs text-slate-300">Dealer (${dv}): <span class="text-lg font-black text-white ml-1">${dCards}</span></div>
          <div class="text-xs text-emerald-300 mt-1">You (${pv}): <span class="text-lg font-black text-amber-300 ml-1">${st.player.map(c => c.label).join(' ')}</span></div>
          ${!st.done ? `
            <div class="flex justify-center gap-2 mt-3">
              <button id="bj-hit" class="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs">HIT</button>
              <button id="bj-stand" class="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs">STAND</button>
              ${canDouble ? `<button id="bj-dbl" class="px-4 py-1.5 rounded-lg bg-pink-500 hover:bg-pink-400 text-white font-black text-xs">DOUBLE</button>` : ''}
            </div>
          ` : ''}
        `;

        if (st.done) {
          confirmBtn.disabled = false;
          finishRound(st.bet, st.result, isAllIn);
          this.bjState = null;
          return;
        }

        area.querySelector('#bj-hit').addEventListener('click', () => {
          this.sound.playClick();
          this.bjState = ALL_GAMES.blackjack.hit(this.bjState, this.tableRng);
          renderBlackjack(isAllIn);
        });
        area.querySelector('#bj-stand').addEventListener('click', () => {
          this.sound.playClick();
          this.bjState = ALL_GAMES.blackjack.stand(this.bjState, this.tableRng);
          renderBlackjack(isAllIn);
        });
        area.querySelector('#bj-dbl')?.addEventListener('click', () => {
          this.sound.playClick();
          this.state.addBalance(-st.bet);
          this.bjState = ALL_GAMES.blackjack.double(this.bjState, this.tableRng);
          renderBlackjack(isAllIn);
        });
      };

      const f23 = wireFloor23Table({ gameId, root, rng: this.tableRng, sound: this.sound, finishRound, confirmBtn });
      this.tableCleanup = f23?.cleanup || null;

      confirmBtn.addEventListener('click', () => {
        if (this.bjState && !this.bjState.done) return;
        const rawBet = Math.round(Number(betInput.value));
        const balNow = this.state.data.balance;
        if (!rawBet || rawBet <= 0 || rawBet > balNow) {
          this.sound.playError();
          this.toast('Invalid bet amount!');
          return;
        }
        const isAllIn = rawBet >= balNow;
        this.state.addBalance(-rawBet);
        balEl.textContent = formatMoney(this.state.data.balance);

        if (f23) {
          f23.handleConfirm(rawBet, isAllIn, selectedOpt);
          return;
        }
        if (gameId === 'blackjack') {
          confirmBtn.disabled = true;
          this.sound.playClick();
          this.bjState = ALL_GAMES.blackjack.startHand(rawBet, this.tableRng);
          renderBlackjack(isAllIn);
          return;
        }

        let action = {};
        if (gameId === 'roulette') {
          action = { betType: selectedOpt, number: Number(root.querySelector('#roulette-num')?.value || 0) };
          this.sound.playSpinTick();
        } else if (gameId === 'wheel_of_fortune') {
          action = { segmentId: selectedOpt };
          this.sound.playSpinTick();
        } else if (gameId === 'duck_race') {
          action = { duckId: Number(selectedOpt) };
          this.sound.playPlushie('ducky');
        } else if (gameId === 'street_craps') {
          this.sound.playDiceRoll();
        } else if (gameId === 'slots') {
          this.sound.playSpinTick();
        }

        const result = game.play(rawBet, action, this.tableRng);
        if (gameId === 'slots') {
          root.querySelector('#slot-reels').textContent = result.details.reels.map((r) => r.icon).join(' ');
        } else if (gameId === 'street_craps') {
          const last = result.details.rolls[result.details.rolls.length - 1];
          root.querySelector('#craps-dice').textContent = `🎲 ${last.d1} + 🎲 ${last.d2} = ${last.sum} (${result.details.rolls.length} roll${result.details.rolls.length > 1 ? 's' : ''})`;
        }
        finishRound(rawBet, result, isAllIn);
      });
    });
  }

  // =========================================================================
  // END-OF-DAY SUMMARY (WITH P&L GRAPH) & PUNISHMENT SEQUENCE
  // =========================================================================
  openSummaryModal(summary) {
    this.sound.playWin();
    const html = `
      <div class="space-y-4">
        <div class="p-4 rounded-2xl bg-emerald-950/70 border-2 border-emerald-400 text-center">
          <div class="text-xs uppercase font-bold text-emerald-300">${i18n.t('summary.cleared', { day: summary.day })}</div>
          <div class="text-3xl font-black text-white mt-1">${formatMoney(summary.balance)} / ${formatMoney(summary.quota)}</div>
          <div class="text-sm font-bold text-amber-300 mt-1 cjk-safe">
            ${i18n.t('summary.ratioLine', { pct: summary.excessPct, total: summary.totalTicketsEarned, base: summary.baseTickets, bonus: summary.bonusTickets })}
          </div>
        </div>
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
        this.modalLocked = false;
        this.closeModal();
        this.state.advanceToNextDay();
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
    ctx.fillText(`Quota ${formatMoney(quota)}`, pad + 4, Math.max(14, qy - 5));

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
        <button id="btn-restart-run" class="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-lg">
          ${i18n.t('summary.restartBtn')}
        </button>
      </div>
    `;
    this.openModal('punishment', i18n.t('summary.punishmentTitle'), html, (root) => {
      root.querySelector('#btn-restart-run').addEventListener('click', () => {
        this.modalLocked = false;
        this.closeModal();
        this.state.resetRun();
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
    const tag = status.role === 'host' ? `Host ${status.roomCode}` : (status.role === 'client' ? `Room ${status.roomCode}` : 'Co-op');
    this.el.btnCoop.textContent = `👥 ${tag} (${status.playerCount}/${status.maxPlayers})`;
  }

  openCoopModal() {
    const net = this.getNet?.();
    if (!net) return;
    const st = net.getStatus();
    const playerRows = st.players.map((p) => `
      <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs">
        <span class="font-bold text-white">${p.name} ${p.isLocal ? '(You)' : ''} ${p.isBot ? '🤖' : ''}</span>
        <span class="text-[11px] font-bold ${p.isHost ? 'text-amber-300' : 'text-sky-300'}">${p.isHost ? 'HOST (Authoritative)' : 'GUEST'}</span>
      </div>
    `).join('');

    const html = `
      <div class="space-y-4 text-xs">
        <div class="flex items-center gap-2">
          <span class="text-slate-300 font-bold">Display Name:</span>
          <input id="coop-name" type="text" maxlength="14" value="${st.localName}" class="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white font-bold" />
          <button id="coop-save-name" class="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold">Set</button>
        </div>

        ${st.role === 'offline' ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="p-3.5 rounded-xl bg-indigo-950/70 border border-indigo-400/50 space-y-2">
              <div class="font-black text-indigo-200 text-sm">Host Private Room (1–6P)</div>
              <p class="text-slate-300">Your browser is authoritative for bank balance, RNG, and tables. Friends join via room code.</p>
              <button id="coop-host" class="w-full py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black">Create Room & Get Code</button>
            </div>
            <div class="p-3.5 rounded-xl bg-sky-950/70 border border-sky-400/50 space-y-2">
              <div class="font-black text-sky-200 text-sm">Join Friend's Room</div>
              <input id="coop-code" type="text" maxlength="6" placeholder="6-CHAR CODE" class="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-sky-400 text-center font-mono font-black text-base uppercase text-amber-300" />
              <button id="coop-join" class="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black">Join Room</button>
            </div>
          </div>
        ` : `
          <div class="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-400/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-emerald-300 font-bold uppercase">Connected (${st.role.toUpperCase()})</div>
              <div class="text-xl font-mono font-black text-amber-300 tracking-widest">${st.roomCode}</div>
            </div>
            <div class="flex gap-2">
              <button id="coop-copy" class="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black">Copy Code</button>
              <button id="coop-leave" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black">Disconnect</button>
            </div>
          </div>
        `}

        <div class="p-3 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-between">
          <div>
            <div class="font-black text-white">🎙️ Proximity Voice Chat (HRTF 3D Audio)</div>
            <div class="text-slate-400">${this.state.data.bodyParts.mouth ? 'Louder when teammates are nearby, silent when far away.' : '🤐 Disabled — your Mouth was sold at the Body Shredder!'}</div>
          </div>
          <button id="coop-voice" class="px-3.5 py-2 rounded-xl font-black ${st.voiceEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-white'}">
            ${st.voiceEnabled ? 'Mic ON' : 'Enable Mic'}
          </button>
        </div>

        <div class="space-y-1.5">
          <div class="text-slate-400 font-bold uppercase">Players in Room (${st.playerCount}/${st.maxPlayers})</div>
          ${playerRows}
        </div>
      </div>
    `;
    this.openModal('coop', '👥 Online Co-op & Proximity Voice (WebRTC)', html, (root) => {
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
        this.toast(`Copied Room Code: ${st.roomCode}`);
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
        <p class="text-slate-300">Configure rules for a new save slot. Rules lock once created!</p>
        <div class="grid grid-cols-2 gap-3">
          <label class="block">Save Slot
            <select id="ns-slot" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="0">Slot 1</option><option value="1">Slot 2</option><option value="2">Slot 3</option>
            </select>
          </label>
          <label class="block">Difficulty
            <select id="ns-diff" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="easy">Easy (0.85× quota)</option>
              <option value="normal" selected>Normal (1.0× quota)</option>
              <option value="hard">Hard (1.25× quota)</option>
            </select>
          </label>
          <label class="block">Timer Length
            <select id="ns-tlen" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="120">2 Minutes</option>
              <option value="300" selected>5 Minutes (Default)</option>
              <option value="480">8 Minutes</option>
            </select>
          </label>
          <label class="block">Starting Money
            <select id="ns-money" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="500">$500</option>
              <option value="1000" selected>$1,000 (Default)</option>
              <option value="2500">$2,500</option>
              <option value="10000">$10,000</option>
            </select>
          </label>
          <label class="block">Starting Tickets
            <select id="ns-tix" class="w-full mt-1 px-2 py-1.5 rounded bg-slate-800 border border-slate-600 text-white">
              <option value="0">0 Tickets</option>
              <option value="6" selected>6 Tickets (Default)</option>
              <option value="15">15 Tickets</option>
            </select>
          </label>
          <div class="flex flex-col justify-center gap-2 pt-3">
            <label class="flex items-center gap-2"><input id="ns-timer" type="checkbox" checked /> Casino Timer Enabled</label>
            <label class="flex items-center gap-2"><input id="ns-endless" type="checkbox" /> Endless Mode (No Day 13)</label>
          </div>
        </div>
        <button id="ns-create" class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm">
          Lock Rules & Start New Campaign
        </button>
      </div>
    `;
    this.openModal('newsave', '📝 Create New Save (Locked Rules)', html, (root) => {
      root.querySelector('#ns-create').addEventListener('click', () => {
        this.state.activeSlot = Number(root.querySelector('#ns-slot').value);
        this.state.resetRun({
          difficulty: root.querySelector('#ns-diff').value,
          timerEnabled: root.querySelector('#ns-timer').checked,
          timerSeconds: Number(root.querySelector('#ns-tlen').value),
          startingMoney: Number(root.querySelector('#ns-money').value),
          startingTickets: Number(root.querySelector('#ns-tix').value),
          endlessMode: root.querySelector('#ns-endless').checked,
        });
        this.tableRng = new SeededRNG(this.state.data.daySeed + '::tables');
        this.sound.playCashRegister();
        this.closeModal();
        this.toast(`Created Slot ${this.state.activeSlot + 1} with locked rules!`);
      });
    });
  }

  openEndingModal(kind) {
    const endings = {
      debt_paid: {
        title: '🏆 ENDING 1 / 3 — DEBT PAID!',
        emoji: '💵🏖️',
        bg: 'bg-emerald-950 border-emerald-400',
        headline: 'Free From the Loan Shark!',
        text: "You wired the full debt at the Penthouse ATM. The Loan Shark tips his hat, cancels your contract, and you walk out of Jeff Booth's Paradise with your freedom intact.",
      },
      coin_won: {
        title: '👑 ENDING 2 / 3 — DOUBLE OR NOTHING WON!',
        emoji: '🪙👑',
        bg: 'bg-amber-950 border-amber-400',
        headline: "HEADS! You Own Jeff Booth's Paradise!",
        text: 'The giant gold coin lands HEADS! The Loan Shark hands over the keys to the entire 4-floor casino tower. You are the new boss of Paradise!',
      },
      coin_lost: {
        title: '💀 ENDING 3 / 3 — DOUBLE OR NOTHING LOST!',
        emoji: '🪙🦈',
        bg: 'bg-rose-950 border-rose-500',
        headline: 'TAILS! Shark Bait Forever!',
        text: 'The coin lands TAILS! Every last dollar vanishes back into the vault, and the trapdoor beneath the penthouse opens straight into the shark tank.',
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
          Start New Campaign
        </button>
      </div>
    `;
    this.openModal('ending', endings.title, html, (root) => {
      root.querySelector('#btn-end-newrun').addEventListener('click', () => {
        this.modalLocked = false;
        this.closeModal();
        this.state.resetRun();
      });
    }, true);
  }

  openPhoneModal() {
    const d = this.state.data;
    const ch = d.challenge;
    const html = `
      <div class="space-y-4">
        <div class="p-4 rounded-xl bg-sky-950/70 border border-sky-400/40">
          <div class="text-xs uppercase tracking-wider text-sky-300 font-bold">Incoming Call — The Loan Shark</div>
          <p class="mt-1 text-base text-white">"Rise and shine, pal! Day ${d.day} quota is <span class="text-yellow-300 font-extrabold">${formatMoney(d.quota)}</span>. Hit 110% or more for bonus Tickets — miss it and you're shark bait."</p>
        </div>
        <div class="p-4 rounded-xl bg-slate-800/80 border border-slate-600">
          <div class="flex items-center justify-between">
            <span class="text-xs uppercase font-bold text-amber-300">Floor ${d.floor} Challenge</span>
            <span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-xs font-bold">+${ch.rewardTickets} Tickets</span>
          </div>
          <div class="text-lg font-extrabold text-white mt-1">${ch.title}</div>
          <p class="text-sm text-slate-300 mt-1">${ch.desc}</p>
          <button id="btn-reroll-challenge" class="mt-3 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold">
            Reroll Challenge (${CONFIG.SHOP.CHALLENGE_REROLL_COST} Ticket)
          </button>
        </div>
        <div class="text-xs text-slate-400">Day Seed: <code class="text-sky-300">${d.daySeed}</code> · Head to the Limo to depart for Jeff Booth's Paradise!</div>
      </div>
    `;
    this.openModal('phone', '📞 Loan Shark Hotline', html, (root) => {
      root.querySelector('#btn-reroll-challenge').addEventListener('click', () => {
        if (this.state.data.tickets < CONFIG.SHOP.CHALLENGE_REROLL_COST) {
          this.sound.playError();
          this.toast('Not enough Tickets to reroll challenge!');
          return;
        }
        this.state.addTickets(-CONFIG.SHOP.CHALLENGE_REROLL_COST);
        this.state.data.challengeRerolls++;
        this.state.rollChallenge();
        this.sound.playCashRegister();
        this.openPhoneModal();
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
            <div class="font-extrabold text-white">${info.name} <span class="text-xs ml-1 ${owned ? 'text-emerald-400' : 'text-rose-400'}">${owned ? 'ATTACHED' : 'SOLD'}</span></div>
            <div class="text-xs text-slate-300">${info.desc}</div>
          </div>
          ${owned
            ? `<button data-sell="${key}" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold">Sell (+${info.sellTickets} Tix)</button>`
            : `<button data-buy="${key}" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold">Buy Back (-${info.buybackTickets} Tix)</button>`
          }
        </div>
      `;
    }).join('');

    this.openModal('shredder', '⚙️ Body Shredder', `
      <p class="text-sm text-slate-300 mb-3">Sell body parts for emergency Tickets. Missing parts carry over every day until bought back!</p>
      <div class="space-y-2.5">${rows}</div>
    `, (root) => {
      root.querySelectorAll('[data-sell]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.sell;
          const info = CONFIG.BODY_PARTS[key];
          this.state.setBodyPart(key, false);
          this.state.addTickets(info.sellTickets);
          this.sound.playShredder();
          this.openShredderModal();
        });
      });
      root.querySelectorAll('[data-buy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.buy;
          const info = CONFIG.BODY_PARTS[key];
          if (this.state.data.tickets < info.buybackTickets) {
            this.sound.playError();
            this.toast(`Need ${info.buybackTickets} Tickets!`);
            return;
          }
          this.state.addTickets(-info.buybackTickets);
          this.state.setBodyPart(key, true);
          this.sound.playCashRegister();
          this.openShredderModal();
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
            ? `<span class="text-xs font-extrabold text-amber-300">EQUIPPED</span>`
            : owned
              ? `<button data-equip="${type}:${item.id}" class="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-xs font-bold text-white">Equip</button>`
              : `<button data-buy-cos="${type}:${item.id}:${item.price}" class="px-2.5 py-1 rounded bg-pink-600 hover:bg-pink-500 text-xs font-bold text-white">Buy (${item.price} Tix)</button>`
          }
        </div>
      `;
    }).join('');

    c.ownedAccessories = c.ownedAccessories || ['none'];
    c.equippedAccessory = c.equippedAccessory || 'none';
    this.openModal('wardrobe', '🧥 Second-Hand Shop & Wardrobe', `
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3 p-3 rounded-xl bg-slate-800/80 border border-slate-700">
        <canvas id="wardrobe-preview" width="120" height="120" class="rounded-xl bg-slate-950 border border-slate-600"></canvas>
        <div class="flex-1 text-xs text-slate-300 space-y-1">
          <div class="text-sm font-black text-white">Live Mirror Preview</div>
          <div>Tickets balance: <strong class="text-amber-300">${this.state.data.tickets}</strong> (shared with Item Trailer)</div>
          <div>Teammates in Co-op see your cosmetics & missing body parts!</div>
        </div>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div><div class="text-xs uppercase font-bold text-pink-300 mb-2">Hats</div><div class="space-y-1.5">${renderList(CONFIG.COSMETICS.hats, c.ownedHats, c.equippedHat, 'hat')}</div></div>
        <div><div class="text-xs uppercase font-bold text-sky-300 mb-2">Outfits</div><div class="space-y-1.5">${renderList(CONFIG.COSMETICS.outfits, c.ownedOutfits, c.equippedOutfit, 'outfit')}</div></div>
        <div><div class="text-xs uppercase font-bold text-amber-300 mb-2">Accessories</div><div class="space-y-1.5">${renderList(CONFIG.COSMETICS.accessories, c.ownedAccessories, c.equippedAccessory, 'acc')}</div></div>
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
          if (this.state.data.tickets < price) { this.sound.playError(); this.toast(`Need ${price} Tickets!`); return; }
          this.state.addTickets(-price);
          if (type === 'hat') { c.ownedHats.push(id); c.equippedHat = id; } else if (type === 'outfit') { c.ownedOutfits.push(id); c.equippedOutfit = id; } else { c.ownedAccessories.push(id); c.equippedAccessory = id; }
          this.sound.playCashRegister();
          this.openWardrobeModal();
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
      this.openModal('board', '♟️ Park Table Checkers', `
        <div class="flex items-center justify-between mb-3">
          <span class="text-sm font-bold text-white">Turn: <span class="${turn === 'R' ? 'text-rose-400' : 'text-sky-300'}">${turn === 'R' ? 'Red' : 'Black'}</span></span>
          <button id="btn-reset-checkers" class="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs font-bold text-white">Reset Board</button>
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
      ? d.purchasedForElevator.map((it) => `<li class="text-amber-300 font-bold">• ${it.name}</li>`).join('')
      : '<li class="text-slate-400">No items bought yet — you can still enter empty-handed!</li>';
    this.openModal('limo', "🚘 Departing to Jeff Booth's Paradise", `
      <div class="space-y-4">
        <p class="text-white text-sm">Day <strong>${d.day}</strong> · Quota: <strong class="text-yellow-300">${formatMoney(d.quota)}</strong> · Seed: <code class="text-sky-300">${d.daySeed}</code></p>
        <div class="p-3 rounded-xl bg-slate-800 border border-slate-700">
          <div class="text-xs uppercase font-bold text-slate-400 mb-1">Queued with Sketchy Guy in Elevator:</div>
          <ul class="text-sm space-y-1">${itemsList}</ul>
        </div>
        <button id="btn-depart-elevator" class="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-lg">
          Ride Limo to Casino Elevator →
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
        <span class="capitalize text-slate-300">${action}</span>
        <button data-rebind="${action}" class="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-amber-300 font-mono font-bold">${code}</button>
      </div>
    `).join('');

    const slotRows = slots.map((sl, i) => `
      <div class="flex items-center justify-between p-2 rounded-lg bg-slate-800 border border-slate-700 text-xs">
        <span>Slot ${i + 1}: ${sl.exists ? `Day ${sl.day} · ${formatMoney(sl.balance)} · ${sl.tickets} Tix` : 'Empty'}</span>
        <div class="flex gap-1.5">
          <button data-save="${i}" class="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold">Save</button>
          ${sl.exists ? `<button data-load="${i}" class="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold">Load</button>` : ''}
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
              <span class="text-xs font-bold text-slate-300">${i18n.t('settings.languageLabel')}</span>
              <div class="flex gap-1.5">
                <button data-pause-lang="en" class="px-2.5 py-1 rounded-lg text-xs font-extrabold ${curLang === 'en' ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'}">English</button>
                <button data-pause-lang="zh-CN" class="px-2.5 py-1 rounded-lg text-xs font-extrabold ${curLang === 'zh-CN' ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'}">简体中文</button>
              </div>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-300">${i18n.t('settings.graphicsPreset')}</span>
              <div class="flex gap-1">
                ${['low', 'medium', 'high'].map((p) => `<button data-gfx-preset="${p}" class="px-2 py-1 rounded-lg text-[11px] font-extrabold uppercase ${curPreset === p ? 'bg-sky-400 text-slate-950' : 'bg-slate-700 text-slate-200'}">${p}</button>`).join('')}
              </div>
            </div>
          </div>
          <label class="block text-xs text-slate-300">${i18n.t('settings.sensitivity')}: <strong id="sens-val">${s.sensitivity.toFixed(2)}</strong>
            <input id="inp-sens" type="range" min="0.2" max="2.5" step="0.05" value="${s.sensitivity}" class="w-full mt-1" />
          </label>
          <div class="flex flex-wrap gap-3 text-xs text-slate-200">
            <label class="flex items-center gap-1.5"><input id="inp-invx" type="checkbox" ${s.invertX ? 'checked' : ''} /> ${i18n.t('settings.invertX')}</label>
            <label class="flex items-center gap-1.5"><input id="inp-invy" type="checkbox" ${s.invertY ? 'checked' : ''} /> ${i18n.t('settings.invertY')}</label>
            <label class="flex items-center gap-1.5"><input id="inp-bgm" type="checkbox" ${s.musicEnabled !== false ? 'checked' : ''} /> ${i18n.t('settings.music')}</label>
          </div>
          <label class="block text-xs text-slate-300">${i18n.t('settings.volume')}: <strong id="vol-val">${Math.round(s.volume * 100)}%</strong>
            <input id="inp-vol" type="range" min="0" max="1" step="0.05" value="${s.volume}" class="w-full mt-1" />
          </label>
          <div class="pt-2 border-t border-slate-700 space-y-1.5">
            <div class="text-xs font-bold text-slate-400 uppercase">${i18n.t('settings.saveSlotsTitle')}</div>
            ${slotRows}
          </div>
          <div class="flex flex-wrap gap-2 pt-1">
            <button id="btn-reset-pos" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold">Unstuck</button>
            <button id="btn-new-save" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold">${i18n.t('settings.newRunBtn')}</button>
            <button id="btn-open-debug" class="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold">F2 Debug</button>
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
        this.toast(i18n.t('toasts.presetSwitched', { preset: preset.toUpperCase() }));
        this.openPauseModal();
      }));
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
      root.querySelectorAll('[data-load]').forEach((btn) => btn.addEventListener('click', () => { if (this.state.loadSlot(Number(btn.dataset.load))) { this.sound.playClick(); this.openPauseModal(); } }));
      root.querySelectorAll('[data-rebind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.rebind;
          btn.textContent = 'Press key...';
          this.player.awaitingRebind = true;
          const handler = (ev) => { ev.preventDefault(); s.keybinds[action] = ev.code; this.player.awaitingRebind = false; this.state.saveSettings(); window.removeEventListener('keydown', handler, true); this.openPauseModal(); };
          window.addEventListener('keydown', handler, true);
        });
      });
    });
  }

  openDebugModal() {
    const d = this.state.data;
    const p = this.player.body.position;
    this.openModal('debug', '🛠️ Debug & 100k-Round Table Self-Tests', `
      <div class="space-y-3 text-xs">
        <div class="p-3 rounded-lg bg-slate-800 font-mono text-sky-300">
          Phase: ${d.phase} · Day ${d.day} · Seed: ${d.daySeed} · Pos: (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})<br/>Renderer: ${this.getRenderer?.()?.info?.render?.calls ?? 0} draw calls · ${this.getRenderer?.()?.info?.render?.triangles ?? 0} tris
        </div>
        <div class="flex flex-wrap gap-2">
          <button id="dbg-money" class="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold">+$500</button>
          <button id="dbg-tix" class="px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold">+5 Tickets</button>
          <button data-jump-floor="1" class="px-2 py-1.5 rounded bg-purple-600 hover:bg-purple-500 text-white font-bold">Floor 1</button>
          <button data-jump-floor="2" class="px-2 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold">Floor 2</button>
          <button data-jump-floor="3" class="px-2 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold">Floor 3</button>
          <button data-jump-floor="4" class="px-2 py-1.5 rounded bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-bold">Floor 4</button>
          <button id="dbg-day13" class="px-2 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold">Day 13</button>
          <button id="dbg-timer10" class="px-2.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold">Set Timer 10s</button>
          <button id="dbg-ragdoll" class="px-2.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white font-bold">Reset Ragdoll</button>
          <button id="dbg-bot" class="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold">Spawn Co-op Test Bot</button>
          <button id="dbg-vfx" class="px-2.5 py-1.5 rounded bg-pink-600 hover:bg-pink-500 text-white font-bold">${i18n.t('debug.testFx')}</button>
          <button id="dbg-drink" class="px-2.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold">${i18n.t('debug.testDrinkFx')}</button>
        </div>
        <div class="p-3 rounded-xl bg-slate-800/90 border border-slate-700 flex flex-wrap items-center gap-2">
          <span class="font-bold text-pink-300">Grant Item (1–15):</span>
          <select id="dbg-item-sel" class="px-2 py-1 rounded bg-slate-950 border border-slate-600 text-white text-xs">
            ${CONFIG.ITEMS.map(it => `<option value="${it.id}">${it.icon} ${it.name} (${it.passive ? 'Passive' : 'Active'})</option>`).join('')}
          </select>
          <button id="dbg-grant-item" class="px-2.5 py-1 rounded bg-pink-600 hover:bg-pink-500 text-white font-bold">Add to Inventory</button>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-700 space-y-2">
          <div class="flex items-center justify-between">
            <strong class="text-amber-300">All 16 Tables Pure Logic Self-Test Suite (100k rounds each)</strong>
            <button id="btn-run-all-tests" class="px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black">Run All 16 Tests</button>
          </div>
          <div id="selftest-output" class="font-mono text-[11px] text-slate-300 space-y-1">
            Click "Run All 16 Tests" to simulate 1,600,000 total rounds and verify RTP & payout integrity.
          </div>
        </div>
      </div>
    `, (root) => {
      root.querySelector('#dbg-money').addEventListener('click', () => { this.state.addBalance(500); this.sound.playCashRegister(); });
      root.querySelector('#dbg-tix').addEventListener('click', () => { this.state.addTickets(5); this.sound.playCashRegister(); });
      root.querySelectorAll('[data-jump-floor]').forEach((b) => b.addEventListener('click', () => { this.state.answerPhone(); this.closeModal(); this.state.jumpToFloorForDebug(Number(b.dataset.jumpFloor)); }));
      root.querySelector('#dbg-day13').addEventListener('click', () => { this.closeModal(); this.state.jumpToDay13ForDebug(); });
      root.querySelector('#dbg-timer10').addEventListener('click', () => { this.state.data.timerRemaining = 10; this.state.emit('stateChanged', this.state.data); this.toast('Timer set to 10s!'); });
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

    if (fps) this.el.fps.textContent = `${Math.round(fps)} FPS`;
    const it = this.getItems?.();
    if (it && (it.drinkTimer > 0 || it.micTimer > 0)) this.renderHotbarAndBuffs();
  }
}
