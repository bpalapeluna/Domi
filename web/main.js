/* Tabs, message playlist, "Ideas" presets and boot. */
(() => {
  const { h, state } = D;
  const $ = D.$;
  const TABS = [['msgs','Mensajes'],['draw','Dibujar'],['ideas','Ideas'],['set','Ajustes']];
  const MAX = 20;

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
    if (id==='ideas') D.postcards.refresh();
    D.emit('tab',id);
    window.scrollTo(0, 0);
  }

  // ---- playlist ----
  /** Applies fn to a copy of the config and saves it. */
  async function mutate(action,fn,deleted) {
    const next = D.clone(state.config);
    fn(next);
    next.current = Math.max(0, Math.min(next.current, next.messages.length - 1));
    await D.saveConfig(next,action,deleted);
  }
  const move = (i, d) => mutate('message-moved',(c) => { [c.messages[i], c.messages[i + d]] = [c.messages[i + d], c.messages[i]]; });
  const dup = (i) => {
    if (state.config.messages.length >= MAX) return D.toast('Máximo 20 mensajes: borra alguno primero', 'err');
    return mutate('message-duplicated',(c) => { const m = D.clone(c.messages[i]); m.name = (m.name + ' copia').slice(0, 24); c.messages.splice(i + 1, 0, m); });
  };
  async function del(i) {
    if (state.config.messages.length <= 1) return D.toast('Debe quedar al menos un mensaje', 'err');
    const message=state.config.messages[i];
    if(!await D.ask(`¿Borrar «${message.name}»?`,'Borrar',true))return;
    if(state.config?.messages[i]!==message)return;
    await mutate('message-deleted',c=>c.messages.splice(i,1),{message,index:i});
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
      state.trial ? h('p',{class:'hint'},'Estos mensajes son de prueba. Los fondos que añadas en Dibujar se guardan en este navegador.') : '',
      n>=MAX ? h('p',{class:'hint'},'Llegaste al máximo de 20 mensajes.') : '',
      h('div',{class:'playlist'},c.messages.map((m,i)=>card(m,i,n))));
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
  D.on('workspace',()=>{
    const tab=state.trial?'draw':'msgs';
    go(tab);
    session();
    $('#tab-'+tab).focus({preventScroll:true});
  });
  D.on('status',session);
  D.on('state',renderList);
  D.on('gallery',renderList);
  D.on('status',D.postcards.refresh);
  setInterval(()=>{ if (state.trial) D.postcards.refresh(); },30000);
  renderList();
  D.draw.mount($('#v-draw')); D.settings.mount($('#v-set')); D.start();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) D.load(); });
})();
