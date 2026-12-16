/* Settings tab: display, playback, power, status, backup, actions. */
(() => {
  const { h, state } = D;
  let box, statBox;
  const ROT = [[0, 'Vertical', 0], [1, 'Horizontal', 90], [2, 'Vertical invertido', 180], [3, 'Horizontal invertido', 270]];

  const autosave = D.debounce(async (msg) => { if (await D.saveConfig() && msg) D.toast('Ajustes guardados ✅'); }, 350);
  const change = (k, v, msg = true) => { state.config[k] = v; autosave(msg); };
  const section = (t, ...c) => h('section', { class: 'card sec' }, h('h3', {}, t), ...c);
  const fmtB = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');

  /** <select> from minute options; keeps unknown current value selectable. */
  function minutes(k, lab, opts) {
    const cur = state.config[k], all = opts.includes(cur) ? opts : [...opts, cur].sort((a, b) => a - b);
    return h('label', { class: 'field' }, h('span', { class: 'lbl' }, lab),
      h('select', { value: cur, onchange: (e) => change(k, +e.target.value) }, all.map((m) => h('option', { value: m }, m ? m + ' min' : 'Nunca'))));
  }
  const toggle = (k, lab) => h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: state.config[k], onchange: (e) => change(k, e.target.checked) }), h('span', { class: 'knob' }), lab);

  function backupSection() {
    return section('💾 Respaldo',
      h('p', { class: 'hint' }, 'El respaldo incluye mensajes y ajustes. Conserva las fotos originales por separado.'),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn ghost', onclick: exportCfg }, '⬇️ Exportar'),
        h('label', { class: 'btn ghost' }, '⬆️ Importar', h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: (e) => { importCfg(e.target.files[0]); e.target.value = ''; } }))));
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
    if (!file) return;
    let o;
    try { o = JSON.parse(await file.text()); } catch (e) { return D.toast('No se pudo leer el archivo: ' + e.message, 'err'); }
    const err = checkShape(o);
    if (err) return D.toast(err, 'err');
    if (!(await D.ask(`Se reemplazarán tus ${state.config.messages.length} mensajes por los ${o.messages.length} del archivo. ¿Continuar?`, 'Importar', true))) return;
    const next = D.clone(state.config);
    for (const key of ['rotation', 'cycle', 'order', 'sleepMin', 'current'])
      if (key in o) next[key] = o[key];
    next.messages = o.messages.map(m => D.newMessage(m));
    if (await D.saveConfig(next)) { build(); D.toast('Respaldo importado ✅'); }
  }

  const action = (cmd, lab, q) => h('button', { class: 'btn ghost', onclick: async () => { if (await D.ask(q, lab, true)) { const r = await D.api('action', { cmd }); if (r) D.toast(cmd === 'sleep' ? 'Buenas noches 😴' : 'Reiniciando…'); } } }, lab);

  function renderStatus() {
    if (!statBox) return;
    const s = state.status, pct = Math.max(0, Math.min(100, s.batPct ?? 0)), used = (s.fsTotal || 0) - (s.fsFree || 0);
    const up = s.uptime >= 3600 ? Math.floor(s.uptime / 3600) + ' h ' + Math.floor(s.uptime % 3600 / 60) + ' min' : Math.floor((s.uptime || 0) / 60) + ' min';
    statBox.replaceChildren(
      h('div', { class: 'gauge', role: 'img', 'aria-label': `Batería ${pct}%` }, h('div', { class: 'gfill ' + (pct < 20 ? 'low' : pct < 50 ? 'mid' : 'hi'), style: `width:${pct}%` }), h('span', {}, pct + '%')),
      h('p', { class: 'hint' }, `${s.usb ? '🔌 Cargando por USB · ' : ''}${s.batV != null ? s.batV.toFixed(2) + ' V' : ''}`),
      s.fsTotal ? h('div', {}, h('div', { class: 'bar' }, h('div', { style: `width:${Math.round(used / s.fsTotal * 100)}%` })),
        h('p', { class: 'hint' }, `Ajustes: ${fmtB(used)} usados de ${fmtB(s.fsTotal)} · ${(s.images || []).length} de 15 imágenes en el clip`)) : null,
      h('p', { class: 'hint' }, `Versión ${s.version ?? '?'} · encendido hace ${up} · ${s.clients ?? 0} dispositivo(s) conectado(s)`));
  }

  function build() {
    const c = state.config;
    if (!c) return;
    statBox = h('div', {});
    box.replaceChildren(
      h('div', { class: 'hd' }, h('h2', {}, 'Ajustes')),
      section('🔋 Estado', statBox),
      section('💡 Pantalla',
        h('span', { class: 'lbl' }, 'Orientación'),
        h('div', { class: 'rots', role: 'radiogroup', 'aria-label': 'Orientación' }, ROT.map(([v, l, deg]) => h('button', { type: 'button', role: 'radio', 'aria-checked': c.rotation === v, class: 'rot' + (c.rotation === v ? ' on' : ''),
          onclick: (e) => { change('rotation', v); box.querySelectorAll('.rot').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-checked', b === e.currentTarget); }); } },
        h('i', { class: 'dev ' + (v % 2 ? 'land' : 'port') }, h('b', { style: `transform:rotate(${deg}deg)` }, '▲')), l)))),
      section('🔁 Reproducción', toggle('cycle', 'Cambiar de mensaje automáticamente'),
        h('div', { class: 'chips seg', role: 'radiogroup', 'aria-label': 'Orden' }, [['seq', '➡️ En orden'], ['random', '🔀 Al azar']].map(([v, l]) =>
          h('button', { type: 'button', role: 'radio', class: 'chip' + (c.order === v ? ' on' : ''), 'aria-checked': c.order === v, onclick: (e) => {
            change('order', v); e.currentTarget.parentNode.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, l)))),
      section('🪫 Ahorro de energía', minutes('sleepMin', 'Dormir el clip tras', [0, 5, 15, 30, 60, 120]),
        h('p', { class: 'hint' }, 'Para volver a encender el clip, mantén pulsado el botón derecho un segundo.')),
      backupSection(),
      section('⚡ Acciones', h('div', { class: 'row wrap' }, action('sleep', '😴 Dormir', '¿Dormir el clip? Para encenderlo mantén pulsado el botón derecho.'), action('reboot', '🔄 Reiniciar', '¿Reiniciar el clip? Tendrás que reconectarte por Bluetooth.'))));

    renderStatus();
  }

  D.settings = { mount(c) { box = c; D.on('state', () => { if (state.config) build(); }); D.on('status', renderStatus); if (state.config) build(); } };
})();
