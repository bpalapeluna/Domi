/* Settings tab: display, playback, power, status, backup, actions. */
(() => {
  const { h, state } = D;
  let box, statBox;

  let timer;
  const change = (k, v) => {
    const current=state.config;
    current[k]=v;
    clearTimeout(timer);
    timer=setTimeout(async()=>{
      if (current!==state.config || !(state.trial || state.online)) return;
      if (await D.saveConfig(current,'settings-changed')) D.toast(state.trial ? 'Ajustes de prueba guardados' : 'Ajustes guardados');
    },350);
  };
  const section = (t, ...c) => h('section', { class: 'sec' }, h('h3', {}, t), ...c);
  const fmtB = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');

  /** <select> from minute options; keeps unknown current value selectable. */
  function minutes(k, lab, opts) {
    const cur = state.config[k], all = opts.includes(cur) ? opts : [...opts, cur].sort((a, b) => a - b);
    return h('label', { class: 'field' }, h('span', { class: 'lbl' }, lab),
      h('select', { value: cur, onchange: (e) => change(k, +e.target.value) }, all.map((m) => h('option', { value: m }, m ? m + ' min' : 'Nunca'))));
  }
  const toggle = (label, checked, update) => h('label', { class: 'tog' },
    h('input', { type: 'checkbox', checked, onchange: (e) => update(e.target.checked) }), h('span', { class: 'knob' }), label);

  function backupSection() {
    return section('Respaldo',
      h('p', { class: 'hint' }, 'El respaldo incluye mensajes y ajustes. Conserva las fotos originales por separado.'),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn ghost', onclick: exportCfg }, 'Exportar'),
        state.trial ? null : h('label', { class: 'btn ghost' }, 'Importar', h('input', { type: 'file', accept: 'application/json,.json', class: 'file', onchange: (e) => { importCfg(e.target.files[0]); e.target.value = ''; } }))));
  }
  function exportCfg() {
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state.config, null, 2)], { type: 'application/json' })), download: 'domi-respaldo.json' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  /** Validates the shape of an imported backup; returns an error string or ''. */
  const checkShape = (o) => {
    if (!o || typeof o !== 'object' || !Array.isArray(o.messages)) return 'El archivo no parece un respaldo de Domi';
    if (!o.messages.length || o.messages.length > 20) return 'El respaldo debe tener entre 1 y 20 mensajes';
    if (o.messages.some((m) => !m || typeof m !== 'object' || typeof m.text !== 'string' || D.bytes(m.text) > 200)) return 'Algún mensaje del respaldo no es válido';
    return '';
  };
  async function importCfg(file) {
    if (!file || !state.online) return;
    const session=state.config;
    let o;
    try { o = JSON.parse(await file.text()); } catch (e) { return D.toast('No se pudo leer el archivo: ' + e.message, 'err'); }
    if (!state.online || session!==state.config) return;
    const err = checkShape(o);
    if (err) return D.toast(err, 'err');
    if (!(await D.ask(`Se reemplazarán tus ${state.config.messages.length} mensajes por los ${o.messages.length} del archivo. ¿Continuar?`, 'Importar', true))) return;
    const next = D.clone(state.config);
    for (const key of ['rotation', 'cycle', 'order', 'sleepMin', 'current'])
      if (key in o) next[key] = o[key];
    next.messages = o.messages.map(m => D.newMessage(m));
    if (await D.saveConfig(next,'backup-imported')) { build(); D.toast('Respaldo importado'); }
  }

  const action = (cmd, lab, q) => h('button', { class: 'btn ghost', onclick: async () => { if (await D.ask(q, lab, true)) { const r = await D.api('action', { cmd }); if (r) D.toast(cmd === 'sleep' ? 'Buenas noches' : 'Reiniciando…'); } } }, lab);

  function renderStatus() {
    if (!statBox || state.trial) return;
    const s = state.status, pct = Math.max(0, Math.min(100, s.batPct ?? 0)), used = (s.fsTotal || 0) - (s.fsFree || 0);
    const up = s.uptime >= 3600 ? Math.floor(s.uptime / 3600) + ' h ' + Math.floor(s.uptime % 3600 / 60) + ' min' : Math.floor((s.uptime || 0) / 60) + ' min';
    statBox.replaceChildren(
      h('div', { class: 'gauge', role: 'img', 'aria-label': `Batería ${pct}%` }, h('div', { class: 'gfill ' + (pct < 20 ? 'low' : pct < 50 ? 'mid' : 'hi'), style: `width:${pct}%` }), h('span', {}, pct + '%')),
      h('p', { class: 'hint' }, `${s.usb ? 'Cargando por USB · ' : ''}${s.batV != null ? s.batV.toFixed(2) + ' V' : ''}`),
      s.fsTotal ? h('div', {}, h('div', { class: 'bar' }, h('div', { style: `width:${Math.round(used / s.fsTotal * 100)}%` })),
        h('p', { class: 'hint' }, `Ajustes: ${fmtB(used)} usados de ${fmtB(s.fsTotal)} · ${(s.images || []).length} de 15 imágenes en el clip`)) : '',
      h('p', { class: 'hint' }, `Versión ${s.version ?? '?'} · encendido hace ${up} · ${s.clients ?? 0} dispositivo(s) conectado(s)`));
  }

  function build() {
    const c = state.config;
    if (!c) return;
    const flipped = c.rotation === 3;
    const wakeHint = `Para encender el clip, mantén pulsado el botón de ${flipped ? 'abajo' : 'arriba'} un segundo.`;
    statBox = h('div', {});
    box.replaceChildren(
      h('div', { class: 'hd' }, h('h2', {}, 'Ajustes')),
      state.trial ? h('p',{class:'hint'},'Estos ajustes solo se aplican a tus ejemplos. Conecta tu clip para ver su batería y sus actualizaciones.') : section('Estado', statBox, h('button', { class: 'btn ghost sm', onclick: () => D.checkUpdate(true) }, 'Buscar actualizaciones')),
      section('Pantalla', toggle('Girar la pantalla 180°', flipped, on => change('rotation', on ? 3 : 1))),
      section('Reproducción', toggle('Cambiar de mensaje automáticamente', c.cycle, on => change('cycle', on)),
        h('div', { class: 'chips seg', role: 'radiogroup', 'aria-label': 'Orden' }, [['seq', 'En orden'], ['random', 'Al azar']].map(([v, l]) =>
          h('button', { type: 'button', role: 'radio', class: 'chip' + (c.order === v ? ' on' : ''), 'aria-checked': c.order === v, onclick: (e) => {
            change('order', v); e.currentTarget.parentNode.querySelectorAll('.chip').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-checked',String(b===e.currentTarget)); }); } }, l)))),
      section('Ahorro de energía', minutes('sleepMin', 'Dormir el clip tras', [0, 5, 15, 30, 60, 120]),
        h('p', { class: 'hint' }, wakeHint)),
      backupSection(),
      state.trial ? '' : section('Acciones', h('div', { class: 'row wrap' }, action('sleep', 'Dormir', `¿Dormir el clip? ${wakeHint}`), action('reboot', 'Reiniciar', '¿Reiniciar el clip? Tendrás que reconectarte por Bluetooth.'))));

    renderStatus();
  }

  D.settings = { mount(c) { box = c; D.on('state', () => { if (state.config) build(); }); D.on('status', renderStatus); if (state.config) build(); } };
})();
