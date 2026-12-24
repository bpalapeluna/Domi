/* Message composer with a persistent 240 by 135 preview. */
(() => {
  const { h, state } = D;
  const ANIMS = [['none', 'Quieto'], ['scroll_left', 'Desliza ←'], ['scroll_right', 'Desliza →'], ['scroll_up', 'Sube ↑'], ['scroll_down', 'Baja ↓'],
    ['blink', 'Parpadea'], ['pulse', 'Late'], ['typewriter', 'Máquina de escribir'], ['bounce', 'Rebota'], ['shake', 'Tiembla'], ['wave', 'Ola'], ['zoom', 'Zoom'], ['slide_in', 'Entra deslizando']];
  const BGS = [['solid', 'Sólido'], ['gradient_h', 'Degradado horizontal'], ['gradient_v', 'Degradado vertical'], ['image', 'Imagen'], ['stars', 'Estrellas'],
    ['hearts', 'Corazones'], ['confetti', 'Confeti'], ['matrix', 'Matrix'], ['plasma', 'Plasma'], ['rainbow', 'Arcoíris'], ['fire', 'Fuego'],
    ['snow', 'Nieve'], ['bubbles', 'Burbujas'], ['xmas', 'Árbol navideño']];
  const TOKENS = [['{hora}', 'hora'], ['{fecha}', 'fecha'], ['{bat}', 'batería'], ['{dia}', 'día']];
  D.PALETTE = ['#FFFFFF', '#FF3D9A', '#FF2D2D', '#FF9500', '#FFE600', '#2DFF6B', '#00E5FF', '#3D6BFF', '#8B5CFF', '#000000'];
  D.ANIMS = ANIMS;
  const ACCENTS = /[áéíóúüñÁÉÍÓÚÜÑ¿¡]/;
  const HEX = /^#[0-9a-f]{6}$/i;

  let returnTo, active, draft, idx, ov, body, prevBox, info, stat, dirty, scroller, previewed;
  const dbPreview = D.debounce(async () => {
    if (ov.hidden || state.trial || !state.online || D.saving || D.bytes(draft.text)>200) return;
    if (draft.bg === 'image' && (D.photos.has(draft.image) || D.postcards.lookup(draft.image)) && !state.status.images.includes(draft.image)) {
      const photo = D.photos.get(draft.image);
      if (photo?.frames) {
        stat.textContent = D.animation.sendable(state.status, photo.buffer) ? 'El GIF se enviará al guardar.' : 'Actualiza el clip en Ajustes para enviar GIFs animados.';
        return;
      }
      stat.textContent = D.postcards.lookup(draft.image) ? 'La ilustración se enviará al guardar.' : 'La foto se enviará al guardar.';
      return;
    }
    const current = draft;
    previewed = true;
    const r = await D.api('preview', draft, { quiet: true });
    if (draft !== current || ov.hidden) return;
    stat.textContent = r ? 'Mostrándose en el clip' : 'Sin vista previa en el clip: ' + D.lastError;
  }, 350);

  function changed(edit=true) {
    if (edit) dirty = true;
    prevBox.replaceChildren(D.mini(draft,true));
    const n = D.bytes(draft.text), font = state.fonts.find((f) => f.id === draft.font);
    const warning = D.postcards.captionWarning(draft);
    info.replaceChildren(...[
      h('span', { class: 'cnt' + (n > 200 ? ' bad' : '') }, `${n}/200 bytes`),
      warning ? h('span', {class:'warn'}, warning) : null,
      font && !font.latin1 && ACCENTS.test(draft.text) ? h('span', { class: 'warn' }, 'Esta letra no tiene acentos ni ñ: saldrán sin ellos') : null,
      font?.latin1 && /[^\u0000-\u00ff]/u.test(D.stripEmoji(draft.text)) ? h('span', { class: 'warn' }, 'Algunos caracteres quedan fuera de Latin-1 y no se verán en el clip.') : null,
      D.stripEmoji(draft.text) !== draft.text.trim() ? h('span', { class: 'warn' }, 'Los emoji no se ven en el clip') : null].filter(Boolean));
    if (state.trial) return;
    if (n>200) stat.textContent='Acorta el mensaje para verlo en el clip.';
    else dbPreview();
  }
  const set = (k, v, redraw) => {
    draft[k] = v;
    dirty = true;
    redraw ? render() : changed();
  };
  const field = (label, ...c) => h('div', { class: 'field' }, h('span', { class: 'lbl' }, label), ...c);
  const groups=['Mensaje','Estilo','Fondo','Movimiento'];
  const section = (title,...c) => h('section',{class:'sec'},h('h3',{},title),...c);
  function switchGroup(index) {
    active=index;
    for(const [i,button] of ov.querySelectorAll('.parts button').entries())
      button.setAttribute('aria-pressed',String(i===index));
    scroller.scrollTop=0;
    render();
  }

  const range = (k, lab, min, max, fmt = (v) => v) => {
    const out = h('output', {}, fmt(draft[k]));
    return field(lab, h('div', { class: 'rng' }, h('input', { type: 'range', min, max, value: draft[k], 'aria-label': lab,
      oninput: (e) => { draft[k] = +e.target.value; out.textContent = fmt(draft[k]); changed(); },
      onchange: () => { if (k==='outline') render(); } }), out));
  };
  const chips = (k, lab, opts, cls = '') => h('div', { class: 'chips ' + cls, role: 'radiogroup', 'aria-label': lab },
    opts.map(([v, t]) => h('button', { type: 'button', class: 'chip' + (draft[k] === v ? ' on' : ''), role: 'radio', 'aria-checked': draft[k] === v, onclick: () => set(k, v, true) }, t)));
  const color = (k, lab) => field(lab, h('div', { class: 'colorrow' },
    h('input', { type: 'color', value: draft[k].toLowerCase(), 'aria-label': lab, oninput: (e) => { draft[k] = e.target.value.toUpperCase(); changed(); } }),
    h('div', { class: 'sw' }, D.PALETTE.map((c) => h('button', { type: 'button', class: 'swatch' + (draft[k]===c?' selected':''), style: `background:${c}`, 'aria-label': c, onclick: () => set(k, c, true) })))));
  const toggle = (k, lab) => h('label', { class: 'tog' }, h('input', { type: 'checkbox', checked: draft[k], onchange: (e) => set(k, e.target.checked, true) }), h('span', { class: 'knob' }), lab);

  function messageFields(d) {
    const ta = h('textarea', { rows: 3, 'aria-label': 'Texto del mensaje', placeholder: 'Escribe aquí…', value: d.text, oninput: (e) => { d.text = e.target.value; changed(); } });
    return [
      section('Texto',
        field('Nombre (solo para ti)', h('input', { type: 'text', maxlength: 24, value: d.name, 'aria-label': 'Nombre', oninput: (e) => { d.name = e.target.value; dirty = true; } })),
        ta,
        h('div', { class: 'chips' }, TOKENS.map(([t, l]) => h('button', { type: 'button', class: 'chip', title: 'Insertar ' + t, onclick: () => {
          ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); d.text = ta.value; changed(); ta.focus(); } }, l))),
        info),
    ];
  }

  function styleFields(d) {
    return [
      section('Letra',
        h('select',{'aria-label':'Tipo de letra',value:d.font,onchange:e=>set('font',e.target.value)},
          state.fonts.map(f=>h('option',{value:f.id},f.label+(f.latin1?'':' (sin acentos)')))),
        toggle('autoSize', 'Ajustar tamaño automático'),
        d.autoSize ? null : range('size', 'Tamaño', 1, 8, (v) => '×' + v)),
      section('Color',
        chips('textMode', 'Modo de color', [['solid', 'Sólido'], ['gradient', 'Degradado'], ['rainbow', 'Arcoíris']], 'seg'),
        d.textMode === 'rainbow' ? null : color('color', 'Color'),
        d.textMode === 'gradient' ? color('color2', 'Segundo color') : null,
        range('outline', 'Contorno', 0, 3, (v) => (v ? v + ' px' : 'no')),
        d.outline ? color('outlineColor', 'Color del contorno') : null,
        toggle('shadow', 'Sombra')),
      section('Posición',
        field('Horizontal', chips('align', 'Alineación horizontal', [['left', 'Izq.'], ['center', 'Centro'], ['right', 'Der.']], 'seg')),
        field('Vertical', chips('valign', 'Alineación vertical', [['top', 'Arriba'], ['middle', 'Medio'], ['bottom', 'Abajo']], 'seg'))),
    ];
  }

  function backgroundFields(d) {
    const images=D.images();
    if (D.postcards.lookup(d.image) && !images.includes(d.image)) images.unshift(d.image);
    const bgGrad=d.bg==='gradient_h'||d.bg==='gradient_v';
    return [
      section('Fondo', chips('bg', 'Fondo', BGS, 'grid'),
        d.bg === 'image' ? field('Imagen', images.length
          ? h('select', { 'aria-label': 'Imagen de fondo', value: d.image, onchange: (e) => set('image', e.target.value) },
            h('option', { value: '' }, '— elige una —'), images.map((n) => h('option', { value: n }, D.imageLabel(n)+(D.clipOnly(n)?' · solo en el clip':''))))
          : h('p', { class: 'hint' }, 'Aún no tienes imágenes. Crea una en la pestaña Dibujar.')) : null,
        ['solid', 'gradient_h', 'gradient_v', 'hearts', 'confetti', 'stars', 'snow', 'bubbles', 'matrix', 'xmas'].includes(d.bg) ? color('bgColor', 'Color de fondo') : null,
        bgGrad ? color('bgColor2', 'Segundo color de fondo') : null),
    ];
  }

  function motionFields(d) {
    return [
      section('Animación', chips('anim', 'Animación', ANIMS, 'grid'), range('speed', 'Velocidad', 1, 10)),
      section('Duración',
        field('Segundos en pantalla', h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 3600, value: d.duration, 'aria-label': 'Duración en segundos',
          onchange: (e) => set('duration', Math.min(3600, Math.max(1, Math.round(+e.target.value) || 10)), true) })),
        h('div', { class: 'chips' }, [3, 5, 10, 20, 60].map((s) => h('button', { type: 'button', class: 'chip' + (d.duration === s ? ' on' : ''), onclick: () => set('duration', s, true) }, s + ' s')))),
    ];
  }

  /** Build only the selected group and preserve focus after an option changes. */
  function render() {
    const top=scroller.scrollTop;
    const focused=body.contains(document.activeElement) ? document.activeElement : null;
    const field=focused?.closest('.field')?.querySelector('.lbl')?.textContent;
    const panel=[messageFields,styleFields,backgroundFields,motionFields][active];
    body.replaceChildren(...panel(draft));
    changed(false);
    if (focused) {
      const target=[...body.querySelectorAll('button,input')].find(el=>
        el.textContent===focused.textContent &&
        el.parentElement.getAttribute('aria-label')===focused.parentElement.getAttribute('aria-label') &&
        el.getAttribute('aria-label')===focused.getAttribute('aria-label') &&
        el.closest('.field')?.querySelector('.lbl')?.textContent===field);
      target?.focus({preventScroll:true});
    }
    scroller.scrollTop = top;
  }

  function close(show) {
    ov.hidden = true;
    D.$('#desk').inert=false;
    D.$('#update').inert=false;
    document.body.classList.remove('noscroll');
    const target = returnTo.isConnected ? returnTo : D.$('.tab.on');
    target.focus({preventScroll:true});
    if (state.online && (previewed || show!==undefined))
      D.api('action', {cmd:'goto',i:Math.min(show ?? state.config.current,state.config.messages.length-1)},{quiet:true});
  }

  async function exit() {
    if (D.saving || ov.hidden) return;
    if (!dirty || await D.ask('¿Salir sin guardar los cambios?', 'Salir', true)) close();
  }

  async function save(event) {
    const share=state.trial?null:D.support?.intent(event,'screen');
    if (D.bytes(draft.text) > 200) return D.toast('El texto es demasiado largo (máx. 200 bytes)', 'err');
    if (draft.bg === 'image' && !draft.image) return D.toast('Elige una imagen para el fondo', 'err');
    const cfg = D.clone(state.config), isNew = idx >= cfg.messages.length;
    if (isNew && cfg.messages.length >= 20) return D.toast('Máximo 20 mensajes: borra alguno primero', 'err');
    draft.name = draft.name.trim().slice(0, 24) || D.stripEmoji(draft.text).replace(/\s+/g, ' ').slice(0, 24) || 'Mensaje';
    if (isNew) { cfg.messages.push(draft); idx = cfg.messages.length - 1; } else cfg.messages[idx] = draft;
    if (!(await D.saveConfig(cfg,isNew?'message-created':'message-edited'))) return;
    share?.(state.config.messages[idx],idx);
    dirty = false;
    close(idx);
    D.toast(state.trial ? 'Guardado en esta pestaña' : '¡Guardado!');
  }

  /** Opens the editor on message i (i == length means a new message; `msg` supplies its initial content). */
  function open(i, msg) {
    const cfg = state.config;
    if (i >= cfg.messages.length && cfg.messages.length >= 20) return D.toast('Máximo 20 mensajes: borra alguno primero', 'err');
    idx = i; dirty = false; previewed=false; active=0; returnTo=document.activeElement;
    draft = D.newMessage(D.clone(msg || cfg.messages[i] || {}));
    ['color', 'color2', 'outlineColor', 'bgColor', 'bgColor2'].forEach((k) => { if (!HEX.test(draft[k])) draft[k] = '#FFFFFF'; });
    if (state.fonts.length && !state.fonts.some((f) => f.id === draft.font)) draft.font = state.fonts[0].id;
    ov = D.$('#editor');
    prevBox = h('div', { class: 'prevbox' });
    stat = h('small', { class: 'stat' }, state.trial ? 'Vista previa · Sin clip' : 'Preparando la vista previa…');
    info = h('div', { class: 'info' });
    body = h('div', { class: 'ebody' });
    scroller = h('div', { class: 'escroll' }, body);
    const parts=h('div',{class:'parts'},groups.map((name,i)=>
      h('button',{'aria-pressed':i===active,onclick:()=>switchGroup(i)},name)));
    ov.replaceChildren(
      h('header', { class: 'ehead' },
        h('button', {class:'btn ghost sm',onclick:exit},D.icon('back'),'Atrás'),
        h('strong', {id:'editor-title'}, i >= cfg.messages.length ? 'Nuevo mensaje' : 'Editar mensaje'),
        h('button', {class:'btn sm', onclick:save,id:'save-message'}, 'Guardar')),
      h('div',{class:'compose'},h('div',{class:'sticky'},prevBox,stat),
        h('div',{class:'options'},parts,scroller)));
    D.$('#desk').inert=true;
    D.$('#update').inert=true;
    ov.onkeydown=e=>{
      if (e.key!=='Escape' || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      exit();
    };
    ov.hidden = false;
    document.body.classList.add('noscroll');
    scroller.scrollTop = 0;
    render();
    D.$('.ehead button').focus({preventScroll:true});
  }

  D.editor = { open };
})();
