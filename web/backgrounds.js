/** Show browser and clip backgrounds together without copying remote-only image data. */
(() => {
  const {h,state}=D;
  const index=id=>state.config.messages.findIndex(m=>m.bg==='image' && m.image===id);

  function useBg(id) {
    const i=index(id);
    if(i>=0) return D.editor.open(i);
    const draft=D.newMessage({name:D.imageLabel(id),text:'',bg:'image',image:id});
    D.editor.open(state.config.messages.length,draft);
  }

  async function remove(id) {
    if(index(id)>=0) return D.toast('Cambia primero el fondo de los mensajes que lo usan.','info');
    const question='¿Borrar «'+D.imageLabel(id)+'» de la galería de este navegador? Esto no modifica tu clip.';
    if(!await D.ask(question,'Borrar',true)) return;
    try { await D.gallery.remove(id); }
    catch(error) { D.toast(error.message,'err'); }
  }

  function picture(id,photo) {
    if(photo?.frames) return D.animation.picture(photo.frames);
    if(photo?.thumb) return h('img',{src:photo.thumb,alt:'',loading:'lazy'});
    const card=D.postcards.lookup(id);
    return card ? D.postcards.picture(card.scene) : h('div',{class:'ph'},D.icon('image'));
  }

  function locationLabel(id,photo,onClip) {
    if(photo?.temporary) return onClip?'En el clip y esta pestaña':'Solo en esta pestaña';
    if(!photo) return D.clipOnly(id)?'Solo en el clip':'En Ideas y en el clip';
    return onClip?'Aquí y en el clip':'En este navegador';
  }

  function item(id) {
    const label=D.imageLabel(id), photo=D.photos.get(id);
    const onClip=state.online && state.status.images.includes(id);
    const used=state.config && index(id)>=0;
    return h('article',{class:'gitem'},picture(id,photo),
      h('div',{},h('strong',{},label),
        h('small',{class:'hint'+(photo?.temporary?' warn':'')},locationLabel(id,photo,onClip))),
      h('div',{class:'row'},
        h('button',{class:'btn sm'+(used?' ghost':''),onclick:()=>useBg(id)},used?'Editar':'Usar'),
        !onClip && !used && h('button',{class:'ib','aria-label':'Borrar '+label,onclick:()=>remove(id)},D.icon('trash'))));
  }

  function render(gal,jump) {
    const ids=D.images();
    jump.hidden=!ids.length;
    jump.textContent='Mis fondos ('+ids.length+')';
    const saved=Array.from(D.photos.values()).filter(photo=>!photo.temporary).length;
    const count=saved+' en este navegador'+(state.online?' · '+state.status.images.length+' de 15 en el clip':'');
    gal.replaceChildren(h('h3',{},'Mis fondos'),h('p',{class:'hint'},count),
      state.online && state.status.images.length && saved
        ? h('p',{class:'hint'},'Para cambiar un fondo del clip, toca Editar y elige otro en Fondo.') : '',
      D.gallery.warning ? h('p',{class:'warn',role:'alert'},D.gallery.warning) : '',
      ids.length ? h('div',{class:'gal'},ids.map(item)) : h('p',{class:'hint'},'Aquí aparecerán tus fotos, GIFs y dibujos.'));
  }

  D.backgrounds={useBg,render};
})();
