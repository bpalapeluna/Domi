/* Domi UI core: DOM helpers, store, BLE session. Global namespace: D. */
const D = { state: { config: null, status: {}, fonts: [], online: false }, ev: {}, lastError: '' };
(() => {
  const { state } = D;
  D.$ = (s, r = document) => r.querySelector(s);
  D.on = (e, f) => (D.ev[e] ||= []).push(f);
  D.emit = (e) => (D.ev[e] || []).forEach((f) => f());
  D.clone = (o) => JSON.parse(JSON.stringify(o));
  /** Older devices and backups may supply an unsupported display rotation. */
  D.landscapeConfig = (cfg) => ({ ...cfg, rotation: cfg.rotation === 3 ? 3 : 1 });
  D.bytes = (s) => new TextEncoder().encode(s).length;
  D.stripEmoji = (s) => s.replace(/[\p{Extended_Pictographic}️‍⃣]/gu, '').replace(/ {2,}/g, ' ').trim();
  D.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  const PROPS = new Set(['value', 'checked', 'disabled', 'selected']);
  /** Tiny hyperscript: h('div', {class, onclick, value}, ...children). Props are set after children (select.value). */
  D.h = (tag, attrs, ...kids) => {
    const n = document.createElement(tag), props = [];
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (PROPS.has(k)) props.push([k, v]);
      else n.setAttribute(k, v === true ? '' : v);
    }
    const add = (c) => (Array.isArray(c) ? c.forEach(add) : c != null && c !== false && n.append(c instanceof Node ? c : String(c)));
    kids.forEach(add);
    props.forEach(([k, v]) => { n[k] = v; });
    return n;
  };

  D.toast = (msg, kind = 'ok') => {
    const t = D.h('div', { class: 'toast ' + kind, role: 'status' }, msg);
    D.$('#toasts').append(t);
    setTimeout(() => t.remove(), kind === 'err' ? 5000 : 3000);
  };

  /** Confirm dialog -> Promise<boolean>. */
  D.ask = (msg, okLabel = 'Aceptar', danger = false) => new Promise((res) => {
    const done = (v) => { m.remove(); res(v); };
    const m = D.h('div', { class: 'modal', onclick: (e) => e.target === m && done(false) },
      D.h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, D.h('p', {}, msg),
        D.h('div', { class: 'row' },
          D.h('button', { class: 'btn ghost', onclick: () => done(false) }, 'Cancelar'),
          D.h('button', { class: 'btn' + (danger ? ' danger' : ''), onclick: () => done(true) }, okLabel))));
    document.body.append(m);
    D.$('.btn:last-child', m).focus();
  });

  D.newMessage = (o = {}) => ({
    name: 'Nuevo', text: 'Hola', font: 'sans_b', size: 2, autoSize: true, textMode: 'solid',
    color: '#FFFFFF', color2: '#FF00AA', outline: 0, outlineColor: '#000000', shadow: false,
    align: 'center', valign: 'middle', anim: 'none', speed: 5, bg: 'solid', bgColor: '#000000',
    bgColor2: '#3300FF', image: '', duration: 10, ...o,
  });

  let clip, refreshing = false;
  D.photos = new Map();
  D.images = () => [...new Set([...(state.status.images || []), ...D.photos.keys()])];

  function connected(value) {
    state.online = value;
    D.$('#offline').hidden = value;
    for (const selector of ['main', '#tabs', '#disconnect']) D.$(selector).hidden = !value;
    if (value) return;
    D.$('#editor').hidden = true;
    document.body.classList.remove('noscroll');
    clip = null;
    D.emit('offline');
  }

  function report(error, quiet = false) {
    D.lastError = error instanceof DOMException ? 'Revisa el Bluetooth y vuelve a conectar el clip.' : error.message;
    if (!quiet) D.toast(D.lastError, 'err');
  }

  D.api = async (op, body, opts = {}) => {
    try {
      if (D.updating) throw Error('Espera a que termine la actualización.');
      if (!clip) throw Error('Conecta el clip primero.');
      return await clip.command(op, body);
    } catch (error) { report(error, opts.quiet); return null; }
  };

  /** Keep an install tied to the same BLE session through download and transfer. */
  D.installRelease = async (release, download, progress) => {
    if (!clip || D.saving || D.updating) throw Error('Espera a que el clip esté disponible.');
    const session = clip;
    D.updating = true;
    try {
      const bytes = await download();
      if (session !== clip) throw Error('Vuelve a conectar el clip para actualizarlo.');
      return await session.install(release, bytes, progress);
    } finally {
      D.updating = false;
    }
  };

  /** Stage each missing photo once. The clip prunes unused slots after committing JSON. */
  async function transfer(session, names) {
    const label = D.$('#transfer');
    for (const name of names) {
      if (state.status.images.includes(name)) continue;
      const photo = D.photos.get(name);
      if (!photo) throw Error('Falta la imagen «' + name + '». Añádela en Dibujar.');
      label.hidden = false;
      await session.upload(name, photo.buffer, percent => {
        label.textContent = 'Enviando ' + name + ' · ' + percent + '%';
      });
      state.status.images.push(name);
    }
  }

  D.saveConfig = async (cfg = state.config) => {
    if (D.saving || D.updating || !clip) return false;
    D.saving = true;
    const session = clip;
    try {
      const next = D.landscapeConfig(D.clone(cfg));
      if (!next.messages.length || next.messages.length > 20) throw Error('Debe haber entre 1 y 20 mensajes.');
      const names = ClipBLE.neededImages(next.messages);
      if (new Set([...state.status.images, ...names]).size > 15)
        throw Error('No hay espacio para otra foto. Guarda primero la lista con un fondo menos.');
      const unused = state.status.images.filter(n => !names.includes(n));
      if (unused.length && !await D.ask('Al guardar se borrarán del clip los fondos sin uso (' + unused.join(', ') + '). ¿Continuar?', 'Guardar', true)) return false;
      if (session !== clip) return false;
      document.body.classList.add('sending');
      await transfer(session, names);
      const result = await session.command('config', next);
      state.config = D.landscapeConfig(result.config);
      state.status.images = result.images;
      if (result.warning) D.toast(result.warning, 'err');
      D.emit('state');
      return true;
    } catch (error) { report(error); return false; }
    finally {
      D.saving = false;
      document.body.classList.remove('sending');
      D.$('#transfer').hidden = true;
    }
  };

  D.load = async () => {
    if (!state.online || refreshing || D.saving || D.updating || document.hidden) return;
    refreshing = true;
    const result = await D.api('status', undefined, { quiet: true });
    refreshing = false;
    if (!result) return;
    state.status = result.status;
    D.emit('status');
  };

  async function connect() {
    const button = D.$('#retry');
    button.disabled = true;
    try {
      clip = await ClipBLE.connect(() => connected(false));
      const result = await clip.command('state');
      if (!result.config?.messages?.length || !result.status?.images || !result.fonts?.length)
        throw Error('El clip envió una configuración inválida.');
      Object.assign(state, { config: D.landscapeConfig(result.config), status: result.status, fonts: result.fonts });
      const tz = -new Date().getTimezoneOffset();
      state.config.tz = tz;
      await clip.command('time', { epoch: Math.floor(Date.now() / 1000), tz });
      connected(true);
      D.emit('state');
      D.emit('online');
    } catch (error) {
      clip?.close();
      connected(false);
      if (error.name !== 'NotFoundError') report(error);
    } finally { button.disabled = false; }
  }

  D.start = () => {
    const button = D.$('#retry');
    if (!window.isSecureContext || !navigator.bluetooth?.requestDevice) {
      D.$('#notice').textContent = !window.isSecureContext ? 'Abre esta página con HTTPS para usar Bluetooth.'
        : 'Este navegador no admite Web Bluetooth. Usa Chrome en Android o en un ordenador compatible.';
      button.disabled = true;
      return;
    }
    button.onclick = connect;
    D.$('#disconnect').onclick = () => clip?.close();
    setInterval(D.load, 30000);
  };
})();
