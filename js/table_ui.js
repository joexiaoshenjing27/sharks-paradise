import { CONFIG } from './config.js';
import { ALL_GAMES } from './games/floors23.js';

/**
 * Interactive UI controllers for the 10 Floor 2 & Floor 3 tables
 * (Penguin Cross, Crash, HiLo, Keno, Plinko w/ rapid-drop physics canvas,
 *  Money Wheel, Dragon Tower, 1P Poker, Mine Sweeper, Baccarat).
 */
export function buildFloor23Controls(gameId) {
  if (gameId === 'penguin_cross') {
    return `<div id="pg-area" class="p-3 rounded-xl bg-sky-950/70 border border-sky-400/50 text-center mb-2">
      <div class="text-sm font-bold text-sky-200">🐧 Guide the penguin across up to 6 ice steps. Cash out anytime!</div>
    </div>`;
  }
  if (gameId === 'crash') {
    return `<div id="cr-area" class="p-4 rounded-xl bg-slate-950 border border-orange-500/50 text-center mb-2">
      <div id="cr-mult" class="text-4xl font-black text-orange-400">1.00×</div>
      <div id="cr-status" class="text-xs text-slate-400 mt-1">Place bet to launch rocket — click CASH OUT before it crashes!</div>
      <button id="cr-cashout" class="hidden mt-3 px-6 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base">CASH OUT NOW!</button>
    </div>`;
  }
  if (gameId === 'hilo') {
    return `<div class="p-3 rounded-xl bg-indigo-950/70 border border-indigo-400/50 mb-2 space-y-2">
      <div class="flex items-center justify-between text-xs font-bold">
        <span>Yellow Reference Dial: <strong id="hl-dial-val" class="text-amber-300">50</strong></span>
        <span id="hl-arrow-val" class="text-sky-300">Arrow: —</span>
      </div>
      <input id="hl-dial" type="range" min="${CONFIG.GAMES.HILO.minDial}" max="${CONFIG.GAMES.HILO.maxDial}" value="50" class="w-full" />
      <div class="grid grid-cols-2 gap-2">
        <button data-opt="above" class="opt-btn py-2 rounded-xl bg-emerald-700 text-white text-xs font-black ring-2 ring-yellow-300">ABOVE (<span id="hl-above-m">1.94</span>×)</button>
        <button data-opt="below" class="opt-btn py-2 rounded-xl bg-rose-700 text-white text-xs font-black">BELOW (<span id="hl-below-m">1.94</span>×)</button>
      </div>
    </div>`;
  }
  if (gameId === 'keno') {
    const cells = Array.from({ length: 25 }, (_, i) =>
      `<button data-keno="${i}" class="keno-cell py-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200">${i + 1}</button>`
    ).join('');
    return `<div class="mb-2">
      <div class="flex justify-between text-xs text-teal-300 mb-1.5 font-bold">
        <span>Pick 1–6 tiles (8 💎 drawn):</span>
        <span id="keno-count">Selected: 0/6</span>
      </div>
      <div class="grid grid-cols-5 gap-1">${cells}</div>
    </div>`;
  }
  if (gameId === 'plinko') {
    const mults = CONFIG.GAMES.PLINKO.multipliers.map((m) => `<span class="text-[10px] font-black ${m >= 2 ? 'text-amber-300' : 'text-slate-400'}">${m}×</span>`).join('');
    return `<div class="p-2 rounded-xl bg-slate-950 border border-pink-500/50 mb-2">
      <canvas id="plinko-canvas" width="440" height="190" class="w-full h-44 rounded-lg"></canvas>
      <div class="grid grid-cols-9 text-center mt-1">${mults}</div>
      <div class="text-[11px] text-center text-pink-300 mt-1">Click PLACE BET rapidly to drop multiple balls at once!</div>
    </div>`;
  }
  if (gameId === 'money_wheel') {
    return `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">` + CONFIG.GAMES.MONEY_WHEEL.colors.map((c, i) => `
      <button data-opt="${c.id}" class="opt-btn py-2.5 rounded-xl bg-slate-800 border-2 text-xs font-black text-white ${i === 0 ? 'ring-2 ring-yellow-300' : ''}" style="border-color:${c.color}">
        ${c.label}<br/><span style="color:${c.color}">${c.mult}×</span>
      </button>`).join('') + `</div>`;
  }
  if (gameId === 'dragon_tower') {
    return `<div id="dt-area" class="p-3 rounded-xl bg-rose-950/70 border border-amber-500/50 text-center mb-2">
      <div class="text-sm font-bold text-amber-200">🐉 Climb 5 levels picking 1 of 3 tiles. Avoid the Dragon Eye!</div>
    </div>`;
  }
  if (gameId === 'poker_1p') {
    return `<div id="pk-area" class="p-3 rounded-xl bg-blue-950/70 border border-sky-400/50 text-center mb-2">
      <div class="text-sm font-bold text-sky-200">🃏 4-Card Draw Poker — Deal, click cards to HOLD, then Draw once!</div>
    </div>`;
  }
  if (gameId === 'mine_sweeper') {
    const opts = CONFIG.GAMES.MINE_SWEEPER.mineOptions.map((m, i) =>
      `<button data-mines="${m}" class="mine-opt px-3 py-1 rounded-lg bg-slate-800 border border-slate-600 text-xs font-black ${i === 1 ? 'ring-2 ring-yellow-300' : ''}">${m} Mines</button>`
    ).join('');
    return `<div class="space-y-2 mb-2">
      <div class="flex items-center justify-between text-xs"><span class="font-bold text-rose-300">Mine Count:</span><div class="flex gap-1.5">${opts}</div></div>
      <div id="ms-area" class="p-2 rounded-xl bg-slate-950 border border-slate-700 text-center text-xs text-slate-400">Place bet to generate the 5×5 minefield.</div>
    </div>`;
  }
  if (gameId === 'baccarat') {
    return `<div class="grid grid-cols-3 gap-2 mb-2">
      <button data-opt="player" class="opt-btn py-2.5 rounded-xl bg-blue-700 text-white text-xs font-black ring-2 ring-yellow-300">PLAYER (2.0×)</button>
      <button data-opt="banker" class="opt-btn py-2.5 rounded-xl bg-rose-700 text-white text-xs font-black">BANKER (1.95×)</button>
      <button data-opt="tie" class="opt-btn py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-black">TIE (9.0×)</button>
    </div>`;
  }
  return '';
}

/**
 * Wires interactive handlers for Floor 2 & 3 games inside openTableModal.
 * Returns { handleConfirm(rawBet, isAllIn, selectedOpt), cleanup() } or null if handled by standard one-shot flow.
 */
export function wireFloor23Table({ gameId, root, rng, sound, finishRound, confirmBtn }) {
  // HiLo dial live multiplier preview
  if (gameId === 'hilo') {
    const dialEl = root.querySelector('#hl-dial');
    const valEl = root.querySelector('#hl-dial-val');
    const abEl = root.querySelector('#hl-above-m');
    const blEl = root.querySelector('#hl-below-m');
    const sync = () => {
      const d = Number(dialEl.value);
      valEl.textContent = d;
      abEl.textContent = ALL_GAMES.hilo.getMultiplier(d, 'above').toFixed(2);
      blEl.textContent = ALL_GAMES.hilo.getMultiplier(d, 'below').toFixed(2);
    };
    dialEl.addEventListener('input', sync);
    sync();
    return {
      handleConfirm(bet, isAllIn, opt) {
        sound.playSpinTick();
        const res = ALL_GAMES.hilo.play(bet, { dial: Number(dialEl.value), guess: opt || 'above' }, rng);
        root.querySelector('#hl-arrow-val').textContent = `Arrow: ${res.details.arrow.toFixed(1)}`;
        finishRound(bet, res, isAllIn);
      },
      cleanup() {},
    };
  }

  // Keno 5x5 tile picker
  if (gameId === 'keno') {
    const picks = new Set([0, 6, 12, 18]);
    const countEl = root.querySelector('#keno-count');
    const paint = (drawn = []) => {
      const dSet = new Set(drawn);
      countEl.textContent = `Selected: ${picks.size}/6`;
      root.querySelectorAll('.keno-cell').forEach((btn) => {
        const i = Number(btn.dataset.keno);
        const isPick = picks.has(i);
        const isDrawn = dSet.has(i);
        btn.textContent = isDrawn ? (isPick ? '💎✓' : '💎') : String(i + 1);
        btn.className = 'keno-cell py-2 rounded border text-xs font-black ' + (
          isPick && isDrawn ? 'bg-emerald-500 text-slate-950 border-white' :
          isPick ? 'bg-amber-400 text-slate-950 border-amber-200' :
          isDrawn ? 'bg-sky-700 text-white border-sky-400' :
          'bg-slate-800 text-slate-200 border-slate-600'
        );
      });
    };
    root.querySelectorAll('.keno-cell').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.keno);
        if (picks.has(i)) picks.delete(i);
        else if (picks.size < 6) picks.add(i);
        sound.playClick();
        paint();
      });
    });
    paint();
    return {
      handleConfirm(bet, isAllIn) {
        if (picks.size === 0) { picks.add(12); }
        sound.playSpinTick();
        const res = ALL_GAMES.keno.play(bet, { picks: Array.from(picks) }, rng);
        paint(res.details.drawn);
        finishRound(bet, res, isAllIn);
      },
      cleanup() {},
    };
  }

  // Plinko real-time multi-ball physics canvas (rapid repeated drops!)
  if (gameId === 'plinko') {
    const canvas = root.querySelector('#plinko-canvas');
    const ctx = canvas.getContext('2d');
    const balls = [];
    const rows = CONFIG.GAMES.PLINKO.rows;
    let rafId = 0;

    const render = () => {
      rafId = requestAnimationFrame(render);
      ctx.fillStyle = '#090d1f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw pegs
      ctx.fillStyle = '#94a3b8';
      for (let r = 0; r < rows; r++) {
        const cols = r + 3;
        const y = 22 + r * 19;
        for (let c = 0; c < cols; c++) {
          const x = canvas.width / 2 + (c - (cols - 1) / 2) * 38;
          ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Animate active balls along their seeded peg path with bounce arc
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.progress += 0.14;
        const step = Math.min(rows, Math.floor(b.progress));
        const frac = b.progress - Math.floor(b.progress);
        let rightSoFar = 0;
        for (let k = 0; k < step; k++) rightSoFar += b.path[k];
        const prevX = canvas.width / 2 + (rightSoFar - step / 2) * 38;
        const nextDir = b.path[step] ?? 0;
        const nextX = prevX + (nextDir ? 19 : -19);
        const bx = step < rows ? prevX + (nextX - prevX) * frac : prevX;
        const by = 14 + Math.min(rows, b.progress) * 19 - Math.sin(frac * Math.PI) * 5;

        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI * 2); ctx.fill();

        if (b.progress >= rows + 0.4) {
          finishRound(b.bet, b.result, b.isAllIn);
          balls.splice(i, 1);
        }
      }
    };
    render();
    return {
      handleConfirm(bet, isAllIn) {
        sound.playBounce(6);
        const result = ALL_GAMES.plinko.play(bet, {}, rng);
        balls.push({ bet, isAllIn, result, path: result.details.path, progress: 0 });
      },
      cleanup() { cancelAnimationFrame(rafId); },
    };
  }

  // Crash real-time climbing rocket
  if (gameId === 'crash') {
    let timerId = null;
    let active = null;
    const multEl = root.querySelector('#cr-mult');
    const stEl = root.querySelector('#cr-status');
    const coBtn = root.querySelector('#cr-cashout');

    coBtn.addEventListener('click', () => {
      if (!active) return;
      clearInterval(timerId);
      const mult = Number(active.cur.toFixed(2));
      const payout = Math.round(active.bet * mult);
      const res = { payout, net: payout - active.bet, won: true, outcome: `🚀 Cashed out at ${mult.toFixed(2)}×! (Would crash at ${active.crashAt.toFixed(2)}×)`, details: { mult } };
      coBtn.classList.add('hidden');
      confirmBtn.disabled = false;
      const bet = active.bet, allIn = active.isAllIn;
      active = null;
      finishRound(bet, res, allIn);
    });

    return {
      handleConfirm(bet, isAllIn) {
        if (active) return;
        const crashAt = ALL_GAMES.crash.sampleCrashPoint(rng);
        active = { bet, isAllIn, crashAt, cur: 1.0 };
        confirmBtn.disabled = true;
        coBtn.classList.remove('hidden');
        stEl.textContent = '🚀 Rocket climbing! Click CASH OUT before it blows!';
        timerId = setInterval(() => {
          if (!active) return;
          active.cur = Number((active.cur * 1.028 + 0.01).toFixed(2));
          multEl.textContent = `${active.cur.toFixed(2)}×`;
          if (active.cur >= active.crashAt) {
            clearInterval(timerId);
            multEl.textContent = `💥 ${active.crashAt.toFixed(2)}×`;
            coBtn.classList.add('hidden');
            confirmBtn.disabled = false;
            const res = { payout: 0, net: -active.bet, won: false, outcome: `💥 Crashed at ${active.crashAt.toFixed(2)}×!` };
            const b = active.bet, a = active.isAllIn;
            active = null;
            finishRound(b, res, a);
          }
        }, 55);
      },
      cleanup() { clearInterval(timerId); },
    };
  }

  // Penguin Cross interactive step-by-step
  if (gameId === 'penguin_cross') {
    let st = null;
    const area = root.querySelector('#pg-area');
    const draw = (isAllIn) => {
      const steps = Array.from({ length: CONFIG.GAMES.PENGUIN_CROSS.maxSteps }, (_, i) =>
        `<span class="px-2 py-1 rounded text-xs font-black ${i < st.step ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${i < st.step ? '🐧' : ALL_GAMES.penguin_cross.multiplierAt(i + 1) + '×'}</span>`
      ).join('');
      area.innerHTML = `<div class="flex justify-center gap-1.5 flex-wrap mb-3">${steps}</div>
        ${!st.done ? `<div class="flex justify-center gap-2">
          <button id="pg-step" class="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs">STEP FORWARD</button>
          ${st.step > 0 ? `<button id="pg-co" class="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs">CASH OUT (${st.mult}×)</button>` : ''}
        </div>` : ''}`;
      if (st.done) { confirmBtn.disabled = false; finishRound(st.bet, st.result, isAllIn); st = null; return; }
      area.querySelector('#pg-step').addEventListener('click', () => { sound.playJump(false); st = ALL_GAMES.penguin_cross.stepForward(st, rng); draw(isAllIn); });
      area.querySelector('#pg-co')?.addEventListener('click', () => { st = ALL_GAMES.penguin_cross.cashOut(st); draw(isAllIn); });
    };
    return {
      handleConfirm(bet, isAllIn) {
        confirmBtn.disabled = true;
        st = { bet, step: 0, mult: 1.0, done: false, failed: false, result: null };
        draw(isAllIn);
      },
      cleanup() {},
    };
  }

  // Dragon Tower interactive 5-level climber
  if (gameId === 'dragon_tower') {
    let st = null;
    const area = root.querySelector('#dt-area');
    const draw = (isAllIn) => {
      area.innerHTML = `<div class="text-xs font-bold text-amber-300 mb-2">Level ${st.level + 1} / ${CONFIG.GAMES.DRAGON_TOWER.levels} · Current: ${st.mult}×</div>
        ${!st.done ? `<div class="grid grid-cols-3 gap-2 mb-2">
          <button data-dt="0" class="py-3 rounded-xl bg-rose-800 hover:bg-rose-700 font-black text-sm">🥚 Tile 1</button>
          <button data-dt="1" class="py-3 rounded-xl bg-rose-800 hover:bg-rose-700 font-black text-sm">🥚 Tile 2</button>
          <button data-dt="2" class="py-3 rounded-xl bg-rose-800 hover:bg-rose-700 font-black text-sm">🥚 Tile 3</button>
        </div>
        ${st.level > 0 ? `<button id="dt-co" class="px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-black text-xs">CASH OUT (${st.mult}×)</button>` : ''}` : ''}`;
      if (st.done) { confirmBtn.disabled = false; finishRound(st.bet, st.result, isAllIn); st = null; return; }
      area.querySelectorAll('[data-dt]').forEach((b) => b.addEventListener('click', () => { sound.playClick(); st = ALL_GAMES.dragon_tower.pickTile(st, Number(b.dataset.dt), rng); draw(isAllIn); }));
      area.querySelector('#dt-co')?.addEventListener('click', () => { st = ALL_GAMES.dragon_tower.cashOut(st); draw(isAllIn); });
    };
    return {
      handleConfirm(bet, isAllIn) {
        confirmBtn.disabled = true;
        st = { bet, level: 0, mult: 1.0, done: false, failed: false, history: [], result: null };
        draw(isAllIn);
      },
      cleanup() {},
    };
  }

  // 1P Poker (4-card Hold & Draw)
  if (gameId === 'poker_1p') {
    let st = null;
    const area = root.querySelector('#pk-area');
    const draw = (isAllIn) => {
      area.innerHTML = `<div class="grid grid-cols-4 gap-2 mb-3">` + st.hand.map((c, i) => `
        <button data-hold="${i}" class="py-3 rounded-xl bg-slate-900 border-2 ${st.holds[i] ? 'border-amber-400 text-amber-300' : 'border-slate-600 text-white'} font-black text-lg">
          ${c.label}<div class="text-[10px]">${st.holds[i] ? 'HELD' : 'DRAW'}</div>
        </button>`).join('') + `</div>
        ${!st.done ? `<button id="pk-draw" class="px-6 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs">DRAW CARDS</button>` : ''}`;
      if (st.done) { confirmBtn.disabled = false; finishRound(st.bet, st.result, isAllIn); st = null; return; }
      area.querySelectorAll('[data-hold]').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.hold); st.holds[i] = !st.holds[i]; sound.playClick(); draw(isAllIn); }));
      area.querySelector('#pk-draw').addEventListener('click', () => { sound.playClick(); st = ALL_GAMES.poker_1p.draw(st); draw(isAllIn); });
    };
    return {
      handleConfirm(bet, isAllIn) {
        confirmBtn.disabled = true;
        sound.playClick();
        st = ALL_GAMES.poker_1p.deal(bet, rng);
        draw(isAllIn);
      },
      cleanup() {},
    };
  }

  // Mine Sweeper 5x5
  if (gameId === 'mine_sweeper') {
    let mines = 5;
    let st = null;
    const area = root.querySelector('#ms-area');
    root.querySelectorAll('.mine-opt').forEach((b) => {
      b.addEventListener('click', () => {
        if (st) return;
        mines = Number(b.dataset.mines);
        root.querySelectorAll('.mine-opt').forEach((x) => x.classList.remove('ring-2', 'ring-yellow-300'));
        b.classList.add('ring-2', 'ring-yellow-300');
        sound.playClick();
      });
    });
    const draw = (isAllIn) => {
      const cells = Array.from({ length: 25 }, (_, i) => {
        const rev = st.revealed.has(i);
        const isMine = st.mineSet.has(i);
        const show = rev || st.done;
        const txt = show ? (isMine ? '💣' : '💎') : '?';
        const cls = show ? (isMine ? 'bg-rose-600' : 'bg-emerald-600') : 'bg-slate-800 hover:bg-slate-700';
        return `<button data-ms="${i}" class="py-1.5 rounded text-xs font-black ${cls}">${txt}</button>`;
      }).join('');
      area.innerHTML = `<div class="grid grid-cols-5 gap-1 mb-2">${cells}</div>
        ${!st.done && st.revealed.size > 0 ? `<button id="ms-co" class="px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-black text-xs">CASH OUT (${st.mult}×)</button>` : ''}`;
      if (st.done) { confirmBtn.disabled = false; finishRound(st.bet, st.result, isAllIn); st = null; return; }
      area.querySelectorAll('[data-ms]').forEach((b) => b.addEventListener('click', () => { sound.playClick(); st = ALL_GAMES.mine_sweeper.reveal(st, Number(b.dataset.ms)); draw(isAllIn); }));
      area.querySelector('#ms-co')?.addEventListener('click', () => { st = ALL_GAMES.mine_sweeper.cashOut(st); draw(isAllIn); });
    };
    return {
      handleConfirm(bet, isAllIn) {
        confirmBtn.disabled = true;
        st = ALL_GAMES.mine_sweeper.start(bet, mines, rng);
        draw(isAllIn);
      },
      cleanup() {},
    };
  }

  // Money Wheel & Baccarat one-shot
  if (gameId === 'money_wheel' || gameId === 'baccarat') {
    return {
      handleConfirm(bet, isAllIn, opt) {
        sound.playSpinTick();
        const action = gameId === 'money_wheel' ? { colorId: opt || 'green' } : { side: opt || 'player' };
        const res = ALL_GAMES[gameId].play(bet, action, rng);
        finishRound(bet, res, isAllIn);
      },
      cleanup() {},
    };
  }

  return null;
}
