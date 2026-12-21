/* Tabs, message playlist, "Ideas" presets and boot. */
(() => {
  const { h, state } = D;
  const $ = D.$;
  const TABS = [['msgs','Mensajes'],['draw','Dibujar'],['ideas','Ideas'],['set','Ajustes']];
  const MAX = 20;

  const IDEAS = [
    ['Paseo con Rocco', {text:'¡A pasear!',font:'efont',color:'#ffe599',bg:'stars',bgColor:'#234565',anim:'bounce'}],
    ['Feliz cumpleaños', { text: 'Feliz\ncumpleaños', textMode: 'rainbow', bg: 'confetti', bgColor: '#14102E', anim: 'pulse', outline: 1 }],
    ['No molestar', { text: 'NO\nMOLESTAR', color: '#FF2D2D', anim: 'blink', speed: 6, outline: 1, outlineColor: '#FFFFFF' }],
    ['Te quiero', { text: 'Te quiero', textMode: 'gradient', color: '#FF3D9A', color2: '#FFD1E8', bg: 'hearts', bgColor: '#2A0016', anim: 'pulse' }],
    ['Reloj', { text: '{hora}', textMode: 'gradient', color: '#FFFFFF', color2: '#00E5FF', bg: 'plasma', outline: 1, shadow: true }],
    ['Batería', { text: 'Batería\n{bat}%', color: '#2DFF6B', bg: 'gradient_v', bgColor: '#001A0A', bgColor2: '#003D1A' }],
    ['Fiesta', { text: 'PARTY!', textMode: 'rainbow', bg: 'rainbow', anim: 'bounce', outline: 3, speed: 7 }],
    ['Pregúntame', { text: '¡Pregúntame lo que quieras!', textMode: 'gradient', color: '#FFE600', color2: '#FF3D9A', bg: 'stars', anim: 'scroll_left', autoSize: false, size: 4 }],
    ['En llamas', { text: 'HOT', color: '#FFE600', outline: 2, outlineColor: '#B00000', bg: 'fire', anim: 'shake', speed: 4 }],
    ['Navidad', { text: 'Feliz\nNavidad', color: '#FFFFFF', bg: 'snow', bgColor: '#0B1D3A', anim: 'wave', outline: 1, outlineColor: '#0B1D3A' }],
    ['Árbol', { text: '', bg: 'xmas', bgColor: '#0B0F17', duration: 30 }],
    ['Matrix', { text: 'Despierta, Neo...', color: '#2DFF6B', bg: 'matrix', bgColor: '#001A05', anim: 'typewriter', speed: 4 }],
    ['Fecha', { text: '{dia}\n{fecha}', textMode: 'gradient', color: '#FFFFFF', color2: '#FFD1E8', bg: 'gradient_h', bgColor: '#8B5CFF', bgColor2: '#FF3D9A', shadow: true }],
    ['Respira', { text: 'Respira', color: '#FFFFFF', bg: 'bubbles', bgColor: '#062A45', anim: 'pulse', speed: 2 }],
    ['Eres una estrella', { text: 'Eres una estrella', textMode: 'gradient', color: '#FFE600', color2: '#FF9500', bg: 'stars', anim: 'scroll_left', autoSize: false, size: 4 }],
    ['Hola', { text: '¡Hola!', color: '#FFFFFF', bg: 'gradient_h', bgColor: '#3D6BFF', bgColor2: '#FF3D9A', anim: 'zoom', outline: 2 }],
  ];

  const animLabel = (a) => (D.ANIMS.find((x) => x[0] === a) || [0, a])[1];

  // ---- tabs ----
  function go(id) {
    for (const [tab] of TABS) {
      const active = tab === id;
      $('#v-'+tab).hidden = !active;
      const button = $('#tab-'+tab);
      button.classList.toggle('on',active);
      button.setAttribute('aria-selected',String(active));
      button.tabIndex = active ? 0 : -1;
    }
    window.scrollTo(0, 0);
  }

  // ---- playlist ----
  /** Applies fn to a copy of the config and saves it. */
  async function mutate(fn) {
    const next = D.clone(state.config);
    fn(next);
    next.current = Math.max(0, Math.min(next.current, next.messages.length - 1));
    await D.saveConfig(next);
  }
  const move = (i, d) => mutate((c) => { [c.messages[i], c.messages[i + d]] = [c.messages[i + d], c.messages[i]]; });
  const dup = (i) => {
    if (state.config.messages.length >= MAX) return D.toast('Máximo 20 mensajes: borra alguno primero', 'err');
    return mutate((c) => { const m = D.clone(c.messages[i]); m.name = (m.name + ' copia').slice(0, 24); c.messages.splice(i + 1, 0, m); });
  };
  async function del(i) {
    if (state.config.messages.length <= 1) return D.toast('Debe quedar al menos un mensaje', 'err');
    if (await D.ask(`¿Borrar «${state.config.messages[i].name}»?`, 'Borrar', true)) mutate((c) => { c.messages.splice(i, 1); });
  }
  async function show(i) {
    if (await D.api('action', { cmd:'goto', i })) D.toast('Mostrándose en el clip');
  }
  const ib = (icon, label, fn, disabled) => h('button', { class: 'ib', title: label, 'aria-label': label, disabled, onclick: fn }, D.icon(icon));

  function card(m, i, n) {
    const edit = () => D.editor.open(i);
    const play = state.trial ? null : h('button', {class:'btn sm ghost',onclick:()=>show(i)},D.icon('play'),'Mostrar ahora');
    return h('article', {class:'msg'},
      h('button', {class:'open', 'aria-label':'Editar '+m.name,onclick:edit},D.mini(m),
        h('span',{class:'meta'},h('strong',{},m.name),
          h('small',{},animLabel(m.anim)+' · '+m.duration+' s'),
          h('span',{class:'tap'},D.icon('draw'),'Editar'))),
      h('div',{class:'acts'},play,
        ib('up','Subir',()=>move(i,-1),i===0),ib('down','Bajar',()=>move(i,1),i===n-1),
        ib('copy','Duplicar',()=>dup(i),n===MAX),ib('trash','Borrar',()=>del(i))));
  }

  function renderList() {
    const box=$('#v-msgs'), c=state.config;
    if (!c) return;
    const n=c.messages.length;
    box.replaceChildren(
      h('div',{class:'hd'},
        h('h2',{},'Tus mensajes ',h('small',{class:'count'},n+'/'+MAX)),
        h('button',{class:'btn new',disabled:n>=MAX,onclick:()=>D.editor.open(n)},D.icon('plus'),'Nuevo mensaje')),
      state.trial ? h('p',{class:'hint'},'Puedes jugar con estos ejemplos. Los cambios se quedan en esta pestaña.') : '',
      n>=MAX ? h('p',{class:'hint'},'Llegaste al máximo de 20 mensajes.') : '',
      h('div',{class:'playlist'},c.messages.map((m,i)=>card(m,i,n))));
  }

  // ---- ideas ----
  function useIdea([title, p]) {
    const n = state.config.messages.length;
    D.editor.open(n, D.newMessage({ ...p, name: D.stripEmoji(title).slice(0, 24), text: D.stripEmoji(p.text) }));
  }
  function renderIdeas() {
    const box = $('#v-ideas');
    box.replaceChildren(h('div', { class: 'hd' }, h('h2', {}, 'Ideas para tu clip')), h('p', { class: 'hint' }, 'Elige una para editarla y añadirla a tus mensajes.'),
      h('div', { class: 'ideas' }, IDEAS.map((it) => h('button', { class: 'idea', disabled: !state.config, onclick: () => useIdea(it) },
        D.mini(D.newMessage({ ...it[1], text: D.stripEmoji(it[1].text) })), h('strong', {}, it[0])))));
  }

  // ---- boot ----
  for (const [id,label] of TABS) {
    $('#tabs').append(h('button',{id:'tab-'+id,role:'tab','aria-controls':'v-'+id,class:'tab',
      onclick:()=>go(id)}, D.icon(id), label));
  }
  $('#tabs').onkeydown = e => {
    const i = TABS.findIndex(([t])=>e.target.id==='tab-'+t);
    const next = {ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:TABS.length-1}[e.key];
    if (next===undefined) return;
    e.preventDefault();
    const [id] = TABS[(next+TABS.length)%TABS.length];
    go(id);
    $('#tab-'+id).focus();
  };
  function session() {
    const power=state.status.batPct;
    $('#session').textContent = state.trial ? 'Sin clip' : 'Domi-Clip' + (power==null?'':' · '+power+'%');
  }
  D.on('workspace',()=>{go('msgs');session();$('#tab-msgs').focus({preventScroll:true});});
  D.on('status',session);
  D.on('state', () => { renderList(); renderIdeas(); });
  renderList();
  D.draw.mount($('#v-draw')); D.settings.mount($('#v-set')); D.start();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) D.load(); });
})();
