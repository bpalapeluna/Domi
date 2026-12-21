/** Illustrated presets for the standard 240 × 135 image and text renderer. */
(() => {
  const {h,state}=D;
  const ink='#402944', light='#FFF2C8';
  const card=(scene,name,text,color=ink,anim='none',size=2)=>({scene,name,text,color,anim,size});
  const groups=[
    {label:'De parte de Rocco', items:[
      card('park','Paseo al lago','¿Paseamos?',ink,'wave'),
      card('nap','La siesta','5 min más',light),
      card('mail','Correo perruno','Para Domi',ink,'typewriter'),
      card('snack','Hora del premio','¿Una galleta?',ink),
    ]},
    {label:'Cariñitos',items:[
      card('hug','Abrazo por correo','Va un abrazo',ink,'slide_in'),
      card('bouquet','Un ramito','Son para ti'),
      card('meteor','Estrella fugaz','Pide un deseo',light,'typewriter'),
      card('paw','La patita de Rocco','¡Choca esos 5!'),
    ]},
    {label:'Para el día a día',items:[
      card('harbor','Hora del puerto','{hora}',light,'none',3),
      card('calendar','Día y fecha','{dia}\n{fecha}'),
      card('battery','Energía del clip','{bat}%','#183C3A','none',3),
      card('reading','Tarde de lluvia','En mi mundo',light),
    ]},
    {label:'Días especiales',items:[
      card('cake','Cumpleaños','¡Feliz cumple!'),
      card('disco','A la pista','¿Bailamos?',light,'wave'),
      card('cabin','Noche de nieve','Feliz Navidad',light),
      card('tree','Árbol de luces',''),
    ]},
  ];
  const imageKey=item=>item.scene==='tree'?'':'domi-p1-'+item.scene;
  const catalog=new Map(groups.flatMap(group=>group.items.filter(imageKey).map(item=>[imageKey(item),item])));
  const lookup=key=>catalog.get(key);
  const withRocco=new Set(['park','nap','mail','snack','paw']);
  const sheet=new Image();
  sheet.src='rocco-sheet.png';

  function message(item) {
    const image=imageKey(item);
    const {name,text,color,anim,size}=item;
    return D.newMessage({name,text,font:'efont',size,autoSize:false,color,anim,speed:3,
      valign:['calendar','battery'].includes(item.scene)?'middle':'top',
      bg:image?'image':'xmas',image,bgColor:'#101628',duration:image?12:30});
  }

  /** Mirror the firmware's pixel glyph metrics and account for the longest token values. */
  function captionWarning(m) {
    if (m.bg!=='image' || !lookup(m.image) || m.font!=='efont' || m.autoSize) return '';
    const pad=m.outline+(m.shadow?2:0)+1;
    const scale=m.anim==='pulse'?1.15*m.size:m.size;
    const width=Math.floor((240-2*pad)/(8*scale));
    const height=Math.max(1,Math.floor((135-2*pad)/(16*scale)));
    const sample={dia:'Miércoles',fecha:'31/12',hora:'23:59',bat:'100'};
    const lines=m.text.replace(/\{(dia|fecha|hora|bat)\}/g,(_,key)=>sample[key]).split('\n');
    if (!['scroll_left','scroll_right'].includes(m.anim) && lines.some(s=>s.length>width))
      return 'A este tamaño caben '+width+' caracteres por línea. Puedes activar el ajuste automático en Estilo.';
    if (!['scroll_up','scroll_down'].includes(m.anim) && lines.length>height)
      return 'Usa hasta '+height+(height===1?' línea':' líneas')+' o activa el ajuste automático en Estilo.';
    return '';
  }

  /** Rendering the grid must never add files to the user's photo map. */
  function picture(scene) {
    const canvas=h('canvas',{width:240,height:135,class:'illustration','aria-hidden':'true'});
    const paint=()=>D.postcardScenes[scene](D.postcardArt(canvas,sheet));
    if (!withRocco.has(scene) || sheet.complete && sheet.naturalWidth) paint();
    else sheet.decode().then(paint).catch(()=>D.toast('No se pudo cargar a Rocco. Recarga la página.','err'));
    return canvas;
  }

  /** Encode only on an explicit save when this background is absent on the clip. */
  async function encode(name) {
    const item=lookup(name);
    if (!item) throw Error('Falta la imagen «'+name+'». Añádela en Dibujar.');
    if (withRocco.has(item.scene)) await sheet.decode();
    return D.draw.encode(picture(item.scene).getContext('2d'));
  }

  function stamp() {
    return h('div',{class:'postmark','aria-hidden':'true'},
      h('span',{},h('img',{src:'rocco.png',alt:''})));
  }

  function choice(item) {
    const draft=message(item);
    return h('button',{type:'button',class:'idea','aria-label':'Editar postal · '+item.name,
      'data-live':item.text.includes('{')?draft.image:null,
      onclick:()=>D.editor.open(state.config.messages.length,message(item))},
      D.mini(draft),h('span',{class:'caption'},item.name,D.icon('draw')));
  }

  /** Keep the user's focus on the same button when the clip reports its battery level. */
  function refresh() {
    const album=D.$('#v-ideas');
    if (album.hidden || document.hidden || !state.config) return;
    if (!album.childElementCount) return render();
    for (const button of album.querySelectorAll('[data-live]')) {
      const draft=message(lookup(button.dataset.live));
      button.querySelector('.mini').replaceWith(D.mini(draft));
    }
  }

  function render() {
    const intro=h('div',{class:'album-title'},
      h('div',{},h('h2',{},'Postales para Domi'),
        h('p',{class:'hint'},'Elige una postal y escribe tu mensaje.')),stamp());
    D.$('#v-ideas').replaceChildren(intro,...groups.map(group=>
      h('section',{class:'collection'},h('h3',{},group.label),
        h('div',{class:'ideas'},group.items.map(choice)))));
  }

  D.postcards={groups,message,lookup,picture,encode,captionWarning,refresh};
})();
