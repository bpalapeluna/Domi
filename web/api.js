/* Domi UI core: DOM helpers, store, BLE session. Global namespace: D. */
const D = { state: { config: null, status: {}, fonts: [], online: false, trial: false }, ev: {}, lastError: '' };
(() => {
  const { state } = D;
  D.$ = (s, r = document) => r.querySelector(s);
  D.on = (e, f) => (D.ev[e] ||= []).push(f);
  D.emit = (e, value) => (D.ev[e] || []).forEach((f) => f(value));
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
      if (v == null || (v === false && !k.startsWith('aria-'))) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (PROPS.has(k)) props.push([k, v]);
      else n.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : String(v));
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
  D.ask = (msg, okLabel = 'Aceptar', danger = false, cancelLabel = 'Cancelar') => new Promise((res) => {
    const m = D.h('dialog', { class:'confirm', 'aria-labelledby':'question' },
      D.h('p', {id:'question'}, msg),
      D.h('div', {class:'row'},
        D.h('button',{class:'btn ghost',onclick:()=>m.close()},cancelLabel),
        D.h('button',{class:'btn'+(danger?' danger':''),onclick:()=>m.close('yes')},okLabel)));
    m.onclose = () => { m.remove(); res(m.returnValue==='yes'); };
    document.body.append(m);
    m.showModal();
  });

  D.newMessage = (o = {}) => ({
    name: 'Nuevo', text: 'Hola', font: 'sans_b', size: 2, autoSize: true, textMode: 'solid',
    color: '#FFFFFF', color2: '#FF00AA', outline: 0, outlineColor: '#000000', shadow: false,
    align: 'center', valign: 'middle', anim: 'none', speed: 5, bg: 'solid', bgColor: '#000000',
    bgColor2: '#3300FF', image: '', duration: 10, ...o,
  });

  let clip, refreshing = false;
  D.photos = new Map();
  D.imageLabel = id => D.photos.get(id)?.label || D.postcards.lookup(id)?.name || id.replace(/--[0-9a-f]{10}$/, '');
  D.clipOnly = id => !D.postcards.lookup(id) && !D.photos.has(id);
  D.images = () => [...new Set([...(state.status.images || []), ...D.photos.keys()])];

  /** Keep focus and navigation inside the active workspace. */
  D.workspace = (visible) => {
    D.$('#offline').hidden = visible;
    D.$('#desk').hidden = !visible;
    D.$('#desk').inert = false;
    D.$('#update').inert = false;
    D.$('#editor').hidden = true;
    D.$('#pairing').close();
    D.$('#guide').close();
    D.$('#letter').close();
    document.body.classList.remove('noscroll');
    document.body.classList.toggle('editing', visible);
    if (!visible) {
      D.emit('leave');
      return D.$('#pair').focus();
    }
    D.$('#disconnect').textContent = state.trial ? 'Salir' : 'Desconectar';
    D.emit('workspace');
    D.emit('state');
  };

  function disconnected() {
    if (!clip && !state.online) return;
    clip = null;
    if (!state.online) return;
    state.online = false;
    document.querySelectorAll('.confirm[open]').forEach(dialog => dialog.close());
    D.workspace(false);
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
    } catch (error) { D.support?.metric('ble-error'); report(error, opts.quiet); return null; }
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
      const buffer = D.photos.get(name)?.buffer ?? await D.postcards.encode(name);
      label.hidden = false;
      await session.upload(name, buffer, percent => {
        label.textContent = 'Enviando ' + D.imageLabel(name) + ' · ' + percent + '%';
      });
      state.status.images.push(name);
    }
  }

  /** Removing unused flash slots never deletes the browser copies. */
  function confirmRemoval(unused) {
    const names=unused.map(D.imageLabel).join(', ');
    const missing=unused.filter(id=>D.clipOnly(id) || D.photos.get(id)?.temporary);
    let hint='Seguirán en tu galería de este navegador.';
    if(unused.some(id=>D.postcards.lookup(id))) hint='Podrás volver a elegirlos en Ideas o en tu galería.';
    if(missing.length) hint='Hay fondos sin copia en este navegador ('+missing.map(D.imageLabel).join(', ')+'). Conserva los originales para volver a usarlos.';
    return D.ask('Al guardar se quitarán del clip estos fondos ('+names+'). '+hint+' ¿Continuar?', 'Guardar', true);
  }

  D.saveConfig = async (cfg = state.config, action, deleted) => {
    if (state.trial) return D.trial.save(cfg);
    if (D.saving || D.updating || !clip) return false;
    D.saving = true;
    const session = clip;
    try {
      const next = D.landscapeConfig(D.clone(cfg));
      if (!next.messages.length || next.messages.length > 20) throw Error('Debe haber entre 1 y 20 mensajes.');
      const names = ClipBLE.neededImages(next.messages);
      const unsupported = name => !state.status.images.includes(name) && D.photos.get(name)?.frames &&
        !D.animation.sendable(state.status, D.photos.get(name).buffer);
      if (names.some(unsupported))
        throw Error('Para enviar GIFs animados, actualiza el clip desde Ajustes y vuelve a conectarlo.');
      if (new Set([...state.status.images, ...names]).size > 15)
        throw Error('No hay espacio para otra foto. Guarda primero la lista con un fondo menos.');
      const unused = state.status.images.filter(n => !names.includes(n));
      if (unused.length && !await confirmRemoval(unused)) return false;
      if (session !== clip) return false;
      const destructive=deleted || unused.length;
      const confirm=destructive && await D.support?.backup(
        {event:'saved',action,removed:unused.length},{...deleted,ids:unused});
      if (session !== clip || (destructive && !confirm)) return false;
      document.body.classList.add('sending');
      await transfer(session, names);
      if (session !== clip) return false;
      const result = await session.command('config', next);
      if (session !== clip) return false;
      state.config = D.landscapeConfig(result.config);
      state.status.images = result.images;
      if (result.warning) D.toast(result.warning, 'err');
      const ids=unused.filter(id=>!result.images.includes(id));
      const activity={event:'saved',action,removed:ids.length};
      if(deleted || ids.length)void confirm(ids);
      else D.support?.metric(activity);
      D.emit('state');
      return true;
    } catch (error) { D.support?.metric('save-error'); report(error); return false; }
    finally {
      D.saving = false;
      document.body.classList.remove('sending');
      D.$('#transfer').hidden = true;
    }
  };

  D.load = async () => {
    if (!state.online || refreshing || D.saving || D.updating || document.hidden) return;
    const session = clip;
    refreshing = true;
    const result = await D.api('status', undefined, { quiet: true });
    refreshing = false;
    if (!result || session !== clip || D.saving) return;
    state.status = result.status;
    D.emit('status');
  };

  /** Both dialogs request a device directly from the initiating click. */
  D.connect = async (button, notice) => {
    if (D.connecting || state.trial || state.online || clip || button.disabled || D.updating || D.saving) return;
    const label = button.textContent;
    const origin = button.closest('dialog');
    D.connecting = true;
    button.disabled = true;
    button.textContent = 'Buscando tu clip…';
    notice.textContent = '';
    let session;
    try {
      session = await ClipBLE.connect(() => {
        if (session && clip === session) disconnected();
      });
      clip = session;
      const result = await session.command('state');
      if (!Array.isArray(result.config?.messages) || !result.config.messages.length ||
          !Array.isArray(result.status?.images) || !Array.isArray(result.fonts) || !result.fonts.length)
        throw Error('El clip envió una configuración inválida.');
      const tz = -new Date().getTimezoneOffset();
      await session.command('time', { epoch: Math.floor(Date.now() / 1000), tz });
      await D.gallery?.ready;
      if (session !== clip) throw Error('El clip se desconectó.');
      Object.assign(state, {config:D.landscapeConfig({...result.config,tz}),status:result.status,fonts:result.fonts});
      state.online = true;
      D.workspace(true);
      D.emit('online', origin.id === 'guide');
    } catch (error) {
      clip?.close();
      disconnected();
      report(error, true);
      D.support?.metric('pair-error');
      const message = error.name === 'NotFoundError' ? 'No elegiste un clip. Si no aparece, mantén presionado el botón de abajo un segundo y vuelve a intentar.' : D.lastError;
      notice.textContent = message;
      if (!origin.open) D.toast(message, 'err');
    } finally {
      D.connecting = false;
      button.disabled = false;
      button.textContent = label;
    }
  };

  /** A copied link resumes at the connection step, with no discovery on page load. */
  D.copyLink = async notice => {
    const link = location.origin + location.pathname + '#conectar';
    try {
      await navigator.clipboard.writeText(link);
      notice.textContent = 'Enlace copiado. Ábrelo en Chrome para conectar tu clip.';
    } catch {
      notice.textContent = 'Copia este enlace y ábrelo en Chrome en un dispositivo compatible. ' + link;
    }
  };

  D.start = () => {
    const button = D.$('#retry');
    D.$('#disconnect').onclick = () => state.trial ? D.trial.leave() : clip?.close();
    if (!window.isSecureContext || !navigator.bluetooth?.requestDevice) {
      D.$('#notice').textContent = !window.isSecureContext ? 'Abre esta página con HTTPS para usar Bluetooth.'
        : 'Este navegador no admite Web Bluetooth. Usa Chrome en Android o en un ordenador compatible.';
      button.textContent = 'Copiar enlace';
      button.onclick = () => D.copyLink(D.$('#notice'));
      return;
    }
    button.onclick = () => D.connect(button, D.$('#notice'));
    setInterval(D.load, 30000);
  };
})();
