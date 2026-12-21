/* Message editor (full-screen sheet) + mini preview renderer shared with the list. */
(() => {
  const { h, state } = D;
  const ANIMS = [['none', 'Quieto'], ['scroll_left', 'Desliza ←'], ['scroll_right', 'Desliza →'], ['scroll_up', 'Sube ↑'], ['scroll_down', 'Baja ↓'],
    ['blink', 'Parpadea'], ['pulse', 'Late'], ['typewriter', 'Máquina de escribir'], ['bounce', 'Rebota'], ['shake', 'Tiembla'], ['wave', 'Ola'], ['zoom', 'Zoom'], ['slide_in', 'Entra deslizando']];
  const BGS = [['solid', '🎨 Sólido'], ['gradient_h', '🌅 Degradado ↔'], ['gradient_v', '🌄 Degradado ↕'], ['image', '🖼️ Imagen'], ['stars', '✨ Estrellas'],
    ['hearts', '💖 Corazones'], ['confetti', '🎊 Confeti'], ['matrix', '🟩 Matrix'], ['plasma', '🔮 Plasma'], ['rainbow', '🌈 Arcoíris'], ['fire', '🔥 Fuego'],
    ['snow', '❄️ Nieve'], ['bubbles', '🫧 Burbujas'], ['xmas', '🎄 Árbol navideño']];
  const TOKENS = [['{hora}', '🕒 hora'], ['{fecha}', '📅 fecha'], ['{bat}', '🔋 batería'], ['{dia}', '📆 día']];
  const SAMPLE = { '{hora}': '12:34', '{fecha}': '24/12', '{bat}': '87', '{dia}': 'Lunes' };
  const RAINBOW = 'linear-gradient(90deg,#f33,#fa0,#ee0,#3d3,#0cf,#63f,#f3c)';
  const BGCSS = { stars: '#05061a', hearts: '#3a0a22', confetti: '#14102e', matrix: '#001a05', snow: '#0b1d3a', bubbles: '#062a45', xmas: '#0b0f17', image: '#222',
    plasma: 'linear-gradient(135deg,#ff2d95,#5b2bff,#00d4ff)', rainbow: RAINBOW, fire: 'linear-gradient(0deg,#ff3b00,#ff9d00 55%,#220000)' };
  const BGMARK = { stars: '✦ ✧ ✦', hearts: '♥ ♥ ♥', confetti: '▪ ▫ ▪', matrix: '01 10', snow: '❄ ❄', bubbles: '○ ◦ ○', xmas: '🎄', image: '🖼️' };
  D.PALETTE = ['#FFFFFF', '#FF3D9A', '#FF2D2D', '#FF9500', '#FFE600', '#2DFF6B', '#00E5FF', '#3D6BFF', '#8B5CFF', '#000000'];
  D.ANIMS = ANIMS;
  const ACCENTS = /[áéíóúüñÁÉÍÓÚÜÑ¿¡]/;
  const HEX = /^#[0-9a-f]{6}$/i;

  /** Approximate CSS rendering of a message (not pixel-exact: the clip is the real preview). */
  D.mini = (m) => {
    const bg = m.bg === 'image' && D.photos.has(m.image) ? 'center / contain no-repeat url(' + D.photos.get(m.image).thumb + ')'
      : m.bg === 'solid' ? m.bgColor : m.bg === 'gradient_h' ? `linear-gradient(90deg,${m.bgColor},${m.bgColor2})`
      : m.bg === 'gradient_v' ? `linear-gradient(180deg,${m.bgColor},${m.bgColor2})` : BGCSS[m.bg] || '#111';
    const fill = m.textMode === 'solid' ? m.color : m.textMode === 'gradient' ? `linear-gradient(90deg,${m.color},${m.color2})` : RAINBOW;
    const fs = m.autoSize ? 15 : 3 + m.size * 2.4;
    const jc = { left: 'flex-start', center: 'center', right: 'flex-end' }[m.align] || 'center';
    const ai = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[m.valign] || 'center';
    const font = /serif/.test(m.font) ? 'Georgia,serif' : /mono|pixel/.test(m.font) ? 'ui-monospace,monospace' : 'system-ui,sans-serif';
    const txt = (m.text || '').replace(/\{\w+\}/g, (t) => SAMPLE[t] ?? t);
    const span = h('span', { class: 'mt' }, txt);
    span.style.cssText = `font:${/_b$/.test(m.font) ? 700 : 500} ${fs}cqw/1.1 ${font};text-align:${m.align};white-space:pre-wrap;`
      + (m.textMode === 'solid' ? `color:${m.color};` : `background:${fill};-webkit-background-clip:text;background-clip:text;color:transparent;`)
      + (m.outline ? `-webkit-text-stroke:${m.outline * 0.8}px ${m.outlineColor};paint-order:stroke fill;` : '')
      + (m.shadow ? 'filter:drop-shadow(1px 2px 0 rgba(0,0,0,.8));' : '');
    const el = h('div', { class: 'mini', 'aria-hidden': 'true' }, span, BGMARK[m.bg] ? h('i', { class: 'bgmark' }, BGMARK[m.bg]) : null);
    el.style.cssText = `background:${bg};justify-content:${jc};align-items:${ai}`;
    return el;
  };

  let draft, idx, ov, body, prevBox, info, stat, dirty, scroller;
  const dbPreview = D.debounce(async () => {
    if (ov.hidden || D.saving) return;
    if (draft.bg === 'image' && D.photos.has(draft.image) && !state.status.images.includes(draft.image)) {
      stat.textContent = 'La foto se enviará al guardar.';
      return;
    }
    const r = await D.api('preview', draft, { quiet: true });
    stat.textContent = r ? '📡 Mostrándose en el clip' : '⚠️ Sin vista previa en el clip: ' + D.lastError;
  }, 350);

  function changed() {
    dirty = true;
    prevBox.replaceChildren(D.mini(draft));
    const n = D.bytes(draft.text), font = state.fonts.find((f) => f.id === draft.font);
    info.replaceChildren(...[
      h('span', { class: 'cnt' + (n > 200 ? ' bad' : '') }, `${n}/200 bytes`),
      font && !font.latin1 && ACCENTS.test(draft.text) ? h('span', { class: 'warn' }, '⚠️ Esta letra no tiene acentos ni ñ: saldrán sin ellos') : null,
      font?.latin1 && /[^\u0000-\u00ff]/u.test(D.stripEmoji(draft.text)) ? h('span', { class: 'warn' }, 'Algunos caracteres quedan fuera de Latin-1 y no se verán en el clip.') : null,
      D.stripEmoji(draft.text) !== draft.text.trim() ? h('span', { class: 'warn' }, '⚠️ Los emoji no se ven en el clip') : null].filter(Boolean));
    dbPreview();
  }
  const set = (k, v, redraw) => { draft[k] = v; redraw ? render() : changed(); };
  const field = (label, ...c) => h('div', { class: 'field' }, h('span', { class: 'lbl' }, label), ...c);
  const section = (title, ...c) => h('section', { class: 'card sec' }, h('h3', {}, title), ...c);

  const range = (k, lab, min, max, fmt = (v) => v) => {
    const out = h('output', {}, fmt(draft[k]));
    return field(lab, h('div', { class: 'rng' }, h('input', { type: 'range', min, max, value: draft[k], 'aria-label': lab,
      oninput: (e) => { draft[k] = +e.target.value; out.textContent = fmt(draft[k]); changed(); } }), out));
  };
  const chips = (k, lab, opts, cls = '') => h('div', { class: 'chips ' + cls, role: 'radiogroup', 'aria-label': lab },
    opts.map(([v, t]) => h('button', { type: 'button', class: 'chip' + (draft[k] === v ? ' on' : ''), role: 'radio', 'aria-checked': draft[k] === v, onclick: () => set(k, v, true) }, t)));
  const color = (k, lab) => field(lab, h('div', { class: 'colorrow' },
    h('input', { type: 'color', value: draft[k].toLowerCase(), 'aria-label': lab, oninput: (e) => { draft[k] = e.target.value.toUpperCase(); changed(); } }),
    h('div', { class: 'sw' }, D.PALETTE.map((c) => h('button', { type: 'button', class: 'swatch', style: `background:${c}`, 'aria-label': c, onclick: () => set(k, c, true) })))));
  const toggle = (k, lab) => h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: draft[k], onchange: (e) => set(k, e.target.checked, true) }), h('span', { class: 'knob' }), lab);

  function render() {
    const top = scroller.scrollTop, d = draft, images = D.images();
    const ta = h('textarea', { rows: 3, 'aria-label': 'Texto del mensaje', placeholder: 'Escribe aquí…', value: d.text, oninput: (e) => { d.text = e.target.value; changed(); } });
    const gradient = d.textMode !== 'solid', bgGrad = d.bg === 'gradient_h' || d.bg === 'gradient_v';
    body.replaceChildren(
      section('✍️ Texto',
        field('Nombre (solo para ti)', h('input', { type: 'text', maxlength: 24, value: d.name, 'aria-label': 'Nombre', oninput: (e) => { d.name = e.target.value; dirty = true; } })),
        ta,
        h('div', { class: 'chips' }, TOKENS.map(([t, l]) => h('button', { type: 'button', class: 'chip', title: 'Insertar ' + t, onclick: () => {
          ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); d.text = ta.value; changed(); ta.focus(); } }, l))),
        info),
      section('🔤 Letra',
        chips('font', 'Tipo de letra', state.fonts.map((f) => [f.id, f.label + (f.latin1 ? '' : ' (sin acentos)')])),
        toggle('autoSize', 'Ajustar tamaño automático'),
        d.autoSize ? null : range('size', 'Tamaño', 1, 8, (v) => '×' + v)),
      section('🎨 Color',
        chips('textMode', 'Modo de color', [['solid', 'Sólido'], ['gradient', 'Degradado'], ['rainbow', 'Arcoíris']], 'seg'),
        d.textMode === 'rainbow' ? null : color('color', 'Color'),
        d.textMode === 'gradient' ? color('color2', 'Segundo color') : null,
        range('outline', 'Contorno', 0, 3, (v) => (v ? v + ' px' : 'no')),
        d.outline ? color('outlineColor', 'Color del contorno') : null,
        toggle('shadow', 'Sombra')),
      section('📐 Posición',
        field('Horizontal', chips('align', 'Alineación horizontal', [['left', '⬅️ Izq.'], ['center', '↔️ Centro'], ['right', 'Der. ➡️']], 'seg')),
        field('Vertical', chips('valign', 'Alineación vertical', [['top', '⬆️ Arriba'], ['middle', '↕️ Medio'], ['bottom', 'Abajo ⬇️']], 'seg'))),
      section('🎬 Animación', chips('anim', 'Animación', ANIMS, 'grid'), range('speed', 'Velocidad', 1, 10)),
      section('🌌 Fondo', chips('bg', 'Fondo', BGS, 'grid'),
        d.bg === 'image' ? field('Imagen', images.length
          ? h('select', { 'aria-label': 'Imagen de fondo', value: d.image, onchange: (e) => set('image', e.target.value) },
            h('option', { value: '' }, '— elige una —'), images.map((n) => h('option', { value: n }, n)))
          : h('p', { class: 'hint' }, 'Aún no tienes imágenes. Crea una en la pestaña Dibujar 🖌️')) : null,
        ['solid', 'gradient_h', 'gradient_v', 'hearts', 'confetti', 'stars', 'snow', 'bubbles', 'matrix', 'xmas'].includes(d.bg) ? color('bgColor', 'Color de fondo') : null,
        bgGrad ? color('bgColor2', 'Segundo color de fondo') : null),
      section('⏱️ Duración',
        field('Segundos en pantalla', h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 3600, value: d.duration, 'aria-label': 'Duración en segundos',
          onchange: (e) => set('duration', Math.min(3600, Math.max(1, Math.round(+e.target.value) || 10)), true) })),
        h('div', { class: 'chips' }, [3, 5, 10, 20, 60].map((s) => h('button', { type: 'button', class: 'chip' + (d.duration === s ? ' on' : ''), onclick: () => set('duration', s, true) }, s + ' s')))));
    changed();
    scroller.scrollTop = top;
  }

  function close() {
    ov.hidden = true;
    document.body.classList.remove('noscroll');
    D.api('action', { cmd: 'goto', i: Math.min(state.config.current, state.config.messages.length - 1) }, { quiet: true });
  }

  async function save() {
    if (D.bytes(draft.text) > 200) return D.toast('El texto es demasiado largo (máx. 200 bytes)', 'err');
    if (draft.bg === 'image' && !draft.image) return D.toast('Elige una imagen para el fondo', 'err');
    const cfg = D.clone(state.config), isNew = idx >= cfg.messages.length;
    if (isNew && cfg.messages.length >= 20) return D.toast('Máximo 20 mensajes: borra alguno primero', 'err');
    draft.name = draft.name.trim().slice(0, 24) || D.stripEmoji(draft.text).replace(/\s+/g, ' ').slice(0, 24) || 'Mensaje';
    if (isNew) { cfg.messages.push(draft); idx = cfg.messages.length - 1; } else cfg.messages[idx] = draft;
    if (!(await D.saveConfig(cfg))) return;
    dirty = false;
    ov.hidden = true;
    document.body.classList.remove('noscroll');
    D.toast('¡Guardado! ✅');
    D.api('action', { cmd: 'goto', i: idx }, { quiet: true });
  }

  /** Opens the editor on message i (i == length means a new message; `msg` supplies its initial content). */
  function open(i, msg) {
    const cfg = state.config;
    if (i >= cfg.messages.length && cfg.messages.length >= 20) return D.toast('Máximo 20 mensajes: borra alguno primero', 'err');
    idx = i; dirty = false;
    draft = D.newMessage(D.clone(msg || cfg.messages[i] || {}));
    ['color', 'color2', 'outlineColor', 'bgColor', 'bgColor2'].forEach((k) => { if (!HEX.test(draft[k])) draft[k] = '#FFFFFF'; });
    if (state.fonts.length && !state.fonts.some((f) => f.id === draft.font)) draft.font = state.fonts[0].id;
    ov = D.$('#editor');
    prevBox = h('div', { class: 'prevbox' });
    stat = h('small', { class: 'stat' }, '…');
    info = h('div', { class: 'info' });
    body = h('div', { class: 'ebody' });
    scroller = h('div', { class: 'escroll' }, h('div', { class: 'sticky' }, prevBox, stat), body);
    ov.replaceChildren(
      h('header', { class: 'ehead' },
        h('button', { class: 'btn ghost sm', onclick: async () => { if (!dirty || await D.ask('¿Salir sin guardar los cambios?', 'Salir', true)) close(); } }, '← Atrás'),
        h('strong', {}, i >= cfg.messages.length ? 'Nuevo mensaje' : 'Editar mensaje'),
        h('button', { class: 'btn sm', onclick: save }, '💾 Guardar')),
      scroller);
    ov.hidden = false;
    document.body.classList.add('noscroll');
    scroller.scrollTop = 0;
    render();
  }

  D.editor = { open };
})();
