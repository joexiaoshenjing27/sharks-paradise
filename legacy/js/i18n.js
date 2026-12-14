/**
 * Bilingual i18n Manager (English + Simplified Chinese)
 * - Loads lang/en.json & lang/zh-CN.json (or inline window.__BUNDLED_LANGS__ in single-file mode)
 * - Persists chosen language to localStorage and defaults to browser language
 * - Instant switching without reload: updates DOM [data-i18n], fires listeners, redraws 3D canvas signs
 * - Dual-language display for tables & items in zh-CN ("Roulette 轮盘"), English-only in en
 * - Uniform currency formatting ($1.2K, $3.5M) across both languages
 */
const STORAGE_KEY = 'sharks_paradise_lang';

class I18nManager {
  constructor() {
    this.dicts = { en: {}, 'zh-CN': {} };
    this.lang = this.detectInitialLang();
    this.listeners = new Set();
    this.canvasSigns = new Set();
    this.ready = false;
  }

  detectInitialLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'zh-CN') return saved;
    } catch { /* ignore */ }
    const nav = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
    return nav.startsWith('zh') ? 'zh-CN' : 'en';
  }

  async init() {
    const bundled = typeof window !== 'undefined' && (window.__BUNDLED_LANGS__ || window.__SP_LANG__);
    if (bundled) {
      this.dicts = bundled;
      this.ready = true;
      this.applyDom();
      return;
    }
    try {
      const [enRes, zhRes] = await Promise.all([
        fetch('./lang/en.json'),
        fetch('./lang/zh-CN.json'),
      ]);
      if (enRes.ok) this.dicts.en = await enRes.json();
      if (zhRes.ok) this.dicts['zh-CN'] = await zhRes.json();
    } catch (e) {
      console.warn('i18n fetch fallback:', e);
    }
    this.ready = true;
    this.applyDom();
  }

  getLang() {
    return this.lang;
  }

  setLanguage(nextLang) {
    const normalized = nextLang === 'zh-CN' ? 'zh-CN' : 'en';
    if (this.lang === normalized && this.ready) return;
    this.lang = normalized;
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch { /* ignore */ }
    document.documentElement.lang = normalized;
    this.applyDom();
    this.redrawAllSigns();
    for (const fn of this.listeners) {
      try { fn(normalized); } catch (e) { console.error(e); }
    }
  }

  toggleLanguage() {
    this.setLanguage(this.lang === 'en' ? 'zh-CN' : 'en');
    return this.lang;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  registerCanvasSign(redrawFn, runNow = true) {
    this.canvasSigns.add(redrawFn);
    if (runNow) {
      try { redrawFn(this.lang); } catch (e) { console.error(e); }
    }
    return () => this.canvasSigns.delete(redrawFn);
  }

  redrawAllSigns() {
    for (const fn of this.canvasSigns) {
      try { fn(this.lang); } catch (e) { console.error(e); }
    }
  }

  lookup(dict, key) {
    const parts = key.split('.');
    let cur = dict;
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in cur) cur = cur[p];
      else return undefined;
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  t(key, params = null) {
    let str = this.lookup(this.dicts[this.lang], key);
    if (str === undefined) str = this.lookup(this.dicts.en, key);
    if (str === undefined) return key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  /**
   * Table name: English-only in en ("Roulette"), bilingual in zh-CN ("Roulette 轮盘").
   */
  pick(enStr, zhStr) {
    return this.lang === 'zh-CN' ? zhStr : enStr;
  }

  tableName(tableId) {
    if (this.lang === 'zh-CN') {
      const zhName = this.lookup(this.dicts['zh-CN'], `tables.${tableId}`);
      if (zhName) return zhName;
    }
    return this.lookup(this.dicts.en, `tables.${tableId}`) || tableId;
  }

  itemName(itemId) {
    if (this.lang === 'zh-CN') {
      const zhName = this.lookup(this.dicts['zh-CN'], `items.${itemId}.name`);
      if (zhName) return zhName;
    }
    return this.lookup(this.dicts.en, `items.${itemId}.name`) || itemId;
  }

  itemEffect(itemId) {
    return this.t(`items.${itemId}.effect`);
  }

  floorName(floorNum) {
    return this.t(`floors.${floorNum}`);
  }

  bodyPartName(partKey) {
    return this.t(`bodyParts.${partKey}.name`);
  }

  bodyPartDesc(partKey) {
    return this.t(`bodyParts.${partKey}.desc`);
  }

  challengeTitle(chId) {
    return this.t(`challenges.${chId}.title`);
  }

  challengeDesc(chId) {
    return this.t(`challenges.${chId}.desc`);
  }

  formatMoney(n) {
    const abs = Math.abs(n);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1000000) return sign + '$' + (abs / 1000000).toFixed(2).replace(/\.?0+$/, '') + 'M';
    if (abs >= 10000) return sign + '$' + (abs / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    if (abs >= 1000 && abs % 100 === 0 && abs < 10000) return sign + '$' + Math.round(abs).toLocaleString('en-US');
    return sign + '$' + Math.round(abs).toLocaleString('en-US');
  }

  applyDom() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = this.lang;
    document.title = this.lang === 'zh-CN' ? '鲨鱼天堂 — 3D 赌场' : "Shark's Paradise — 3D Casino";
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = this.t(key);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.title = this.t(key);
    });
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-lang-btn') === this.lang;
      btn.classList.toggle('ring-2', active);
      btn.classList.toggle('ring-amber-400', active);
      btn.classList.toggle('bg-amber-400', active);
      btn.classList.toggle('text-slate-950', active);
      btn.classList.toggle('bg-slate-800', !active);
      btn.classList.toggle('text-slate-200', !active);
    });
  }
}

export const i18n = new I18nManager();
