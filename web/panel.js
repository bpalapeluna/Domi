/** Read-only owner console. Never accept markup, URLs or device commands from a shared record. */
(() => {
  const {h,$}=D;
  const names={
    visit:'Abrió la web',online:'Conectó el clip',offline:'Desconectó el clip',sync:'Estado del clip',
    msgs:'Mensajes',draw:'Dibujar',ideas:'Ideas',set:'Ajustes',saved:'Guardó cambios en el clip',
    photo:'Añadió un fondo',gif:'Añadió un GIF','pair-error':'No pudo conectar el clip',
    'save-error':'Error al guardar','update-error':'Error de actualización','ble-error':'Error de Bluetooth',
    'transfer-error':'Error de transferencia',
    'gif-deleted':'Eliminó un GIF de la galería del navegador',
    'background-deleted':'Eliminó un fondo estático de la galería del navegador',
    'message-created':'Creó un mensaje','message-edited':'Editó un mensaje',
    'message-deleted':'Eliminó un mensaje','message-duplicated':'Duplicó un mensaje',
    'message-moved':'Cambió el orden de los mensajes','settings-changed':'Guardó los ajustes',
    'backup-imported':'Importó un respaldo'
  };
  const backgrounds={solid:'Color',image:'Imagen o GIF',gradient_h:'Degradado horizontal',gradient_v:'Degradado vertical',
    stars:'Estrellas',hearts:'Corazones',confetti:'Confeti',matrix:'Matrix',plasma:'Plasma',rainbow:'Arcoíris',
    fire:'Fuego',snow:'Nieve',bubbles:'Burbujas',xmas:'Árbol de Navidad'};
  const stamp=at=>new Date(at).toLocaleString('es-CL',{dateStyle:'short',timeStyle:'medium'});
  const by=row=>'Navegador '+row.browser+' · '+stamp(row.at);
  const login=$('#login'), panel=$('#panel'), dialog=$('#detail'), art=$('#art'), notice=$('#notice');
  let serial=0,current=0,loading=false,expanded=false,newest=0,signature='',lastOpened=0;
  const message=text=>{notice.textContent=text;};
  function close(){
    current=0;
    art.replaceChildren();
    D.photos.clear();
    if(dialog.open)dialog.close();
  }
  function reset(){
    serial++;close();
    $('#activity').replaceChildren();
    $('#library').replaceChildren();
    newest=0;lastOpened=0;signature='';expanded=false;
    panel.hidden=true;login.hidden=false;
    $('#password').value='';
  }
  async function post(path,body={}){
    const response=await fetch('/ayuda/'+path,{method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    if(response.status===401){
      reset();
      throw Error(path==='login'?'La contraseña no coincide.':'Inicia sesión para ver el panel.');
    }
    if(response.status===429)throw Error('Demasiados intentos. Prueba en un minuto.');
    if(!response.ok)throw Error('El contenido ya no está disponible.');
    return response.json();
  }

  const motions={none:'Quieto',scroll_left:'Hacia la izquierda',scroll_right:'Hacia la derecha',
    scroll_up:'Sube',scroll_down:'Baja',blink:'Parpadea',pulse:'Late',typewriter:'Máquina de escribir',
    bounce:'Rebota',shake:'Tiembla',wave:'Ola',zoom:'Zoom',slide_in:'Entra deslizando'};
  function settings(device={}){
    const parts=[];
    if(device.usb!=null)parts.push(device.usb?'USB conectado':'Con batería');
    if(device.freeKiB!=null)parts.push(device.freeKiB+' KiB libres');
    if(device.rotation)parts.push(device.rotation===3?'Giro de 180°':'Sin giro');
    if(device.sleepMin!=null)parts.push(device.sleepMin?'Reposo a los '+device.sleepMin+' min':'Sin reposo');
    if(device.cycle!=null)parts.push(device.cycle?'Cambio automático':'Cambio manual');
    if(device.order)parts.push(device.order==='random'?'Al azar':'En orden');
    return parts.join(' · ');
  }
  function activity(row){
    const parts=[row.battery!=null && row.battery+' %',row.firmware && 'v'+row.firmware,
      row.screens!=null && row.screens+(row.screens===1?' pantalla':' pantallas'),row.images!=null && row.images+(row.images===1?' fondo':' fondos')].filter(Boolean);
    if(row.removed)parts.unshift(row.removed===1?'Quitó 1 fondo del clip':'Quitó '+row.removed+' fondos del clip');
    return h('article',{class:'event'},
      h('strong',{},names[row.action]||names[row.event]),h('small',{},by(row)),
      row.upload || row.snapshot?h('span',{},row.name||row.names.join(' · ')):null,
      row.upload || row.snapshot?h('button',{class:'btn ghost sm',onclick:()=>view({id:row.upload||row.snapshot})},
        row.upload?'Ver lo añadido':'Ver lo eliminado'):null,
      parts.length?h('span',{},parts.join(' · ')):null,
      row.layout?.length?h('details',{},h('summary',{},'Configuración del clip y sus pantallas'),
        h('span',{},settings(row.device)),
        h('ol',{},row.layout.map(m=>h('li',{},(backgrounds[m.bg]||'Fondo')+' · '+m.duration+' s · '+motions[m.anim])))):null);
  }
  function shared(row){
    if(['backup','deletion'].includes(row.kind))return h('button',{class:'share',onclick:()=>view(row)},
      h('strong',{},(row.kind==='backup'?'Respaldo previo · ':'Copia de eliminación · ')+row.count),h('small',{},by(row)),D.icon('image'));
    const kind=row.count===1?({photo:'Foto o dibujo',screen:'Pantalla guardada',gif:'GIF animado'})[row.kind]:'Ver '+row.count+' pantallas';
    return h('button',{class:'share',onclick:()=>view(row)},
      h('strong',{},row.name||kind),h('small',{},row.name?kind+' · '+by(row):by(row)),D.icon('image'));
  }
  async function photo(item){
    const bytes=Uint8Array.from(atob(item.data),c=>c.charCodeAt(0));
    if(item.kind==='gif'){
      const frames=await D.animation.unpack(bytes.buffer);
      const header=new DataView(bytes.buffer);
      const seconds=frames.reduce((sum,frame)=>sum+frame.delay,0)/1000;
      return {frames,details:header.getUint16(8,true)+' × '+header.getUint16(10,true)+' px · '+
        frames.length+' cuadros · '+seconds.toLocaleString('es-CL')+' s · '+bytes.length.toLocaleString('es-CL')+' bytes'};
    }
    const canvas=D.mask.canvas(240,135),ctx=canvas.getContext('2d');
    const image=ctx.createImageData(240,135),source=new DataView(bytes.buffer);
    for(let i=0;i<32400;i++){
      const rgb=D.mask.rgb888(source.getUint16(4+i*2));
      image.data.set([...rgb,255],i*4);
    }
    ctx.putImageData(image,0,0);
    return {thumb:canvas.toDataURL('image/png'),details:'240 × 135 px · '+bytes.length.toLocaleString('es-CL')+' bytes'};
  }
  async function preview(item,index,id,{deletion,upload}){
    const title=upload?.name||deletion?.names[index],key=upload?.id||deletion?.ids[index];
    const heading=title?h('h3',{},title):null;
    const identifier=key?h('small',{},'ID del fondo · '+key):null;
    if(item.kind==='reference'){
      const card=D.postcards.lookup(key);
      art.append(h('article',{},heading,identifier,card?D.postcards.picture(card.scene):
        h('p',{},'Solo se pudo conservar la referencia del clip.')));
      return;
    }
    const screen=item.kind==='screen',raw=screen?item.art:item;
    const image=item.card||'shared-'+index;
    const decoded=raw && await photo(raw);
    if(current!==id)return;
    if(decoded)D.photos.set(image,decoded);
    const draft=D.newMessage(screen?{...item,image}:{text:'',bg:'image',image});
    const label=screen?'Pantalla '+item.position+' · '+item.duration+' s':item.kind==='gif'?'GIF animado':'Foto o dibujo';
    art.append(h('article',{},heading,identifier,D.mini(draft,true),h('strong',{},label),
      decoded?h('small',{},decoded.details):null,
      screen && item.text?h('p',{},item.text):null,
      screen && item.bg==='image' && !decoded && !item.card?h('p',{},'Fondo disponible solo en el clip'):null));
  }

  async function view(row){
    close();
    current=row.id;
    dialog.showModal();
    art.textContent='Abriendo…';
    try{
      const result=await post('view',{id:row.id});
      if(current!==row.id)return;
      $('#detail h2').textContent=result.deletion?'Respaldo previo al borrado':'Contenido compartido';
      art.replaceChildren();
      for(const [i,item] of result.items.entries()){
        if(current!==row.id)return;
        await preview(item,i,row.id,result);
      }
    }catch{
      if(current===row.id)art.textContent='No se pudo abrir el envío. Puede que se haya borrado o caducado.';
    }
  }
  function alertVisit(row){
    if(!row){if(lastOpened)message('');lastOpened=0;return;}
    if(signature && row.id>newest){
      message('Nueva visita compartida · '+stamp(row.at));
      if(window.Notification?.permission==='granted'){
        try { new Notification('Soporte del clip',{body:'Hay una nueva visita compartida.'}); }
        catch { $('#notify').hidden=true; }
      }
    }
    lastOpened=row.at;
  }
  function render(feed){
    const key=JSON.stringify([feed.events.map(row=>row.id),feed.shares.map(row=>[row.id,row.kind])]);
    login.hidden=true;panel.hidden=false;
    alertVisit(feed.visit);
    newest=feed.events[0]?.id||0;
    $('#fresh').textContent=(lastOpened?'Última visita · '+stamp(lastOpened)+'  ·  ':'')+'Actualizado a las '+new Date().toLocaleTimeString('es-CL');
    if(signature===key)return;
    signature=key;
    if(current && !feed.shares.some(row=>row.id===current) && !feed.events.some(row=>row.snapshot===current || row.upload===current))close();
    $('#activity').replaceChildren(...feed.events.map(activity));
    $('#library').replaceChildren(...feed.shares.map(shared));
    if(!feed.events.length)$('#activity').textContent='Aún no hay actividad compartida.';
    if(!feed.shares.length)$('#library').textContent='Aún no hay envíos.';
    $('#more').hidden=feed.events.length<100;
    $('#older').hidden=feed.shares.length<40;
    $('#more').onclick=()=>older('events',feed.events.at(-1).id);
    $('#older').onclick=()=>older('shares',feed.shares.at(-1).id);
    expanded=false;
  }

  async function older(kind,id){
    const events=kind==='events',button=$(events?'#more':'#older');
    const ticket=serial;
    button.disabled=true;
    try{
      const response=await post('feed',events?{before:id}:{older:id});
      if(ticket!==serial)return;
      const rows=response[kind];
      $(events?'#activity':'#library').append(...rows.map(events?activity:shared));
      button.hidden=rows.length<(events?100:40);
      button.onclick=()=>older(kind,rows.at(-1).id);
      expanded=true;
    }catch(error){message(error.message);}
    finally{button.disabled=false;}
  }

  async function refresh(initial=false){
    if(loading || (!initial && panel.hidden))return;
    const ticket=serial;
    loading=true;
    try{
      const feed=await post('feed');
      if(ticket!==serial)return;
      render(feed);
      if(expanded && current && !feed.shares.some(row=>row.id===current))await post('view',{id:current});
    }catch(error){
      if(!initial || error.message!=='Inicia sesión para ver el panel.')message(error.message);
      if(!panel.hidden){close();$('#fresh').textContent='Sin conexión con el panel.';}
    }finally{loading=false;}
  }
  $('form').onsubmit=async event=>{
    event.preventDefault();message('');
    const password=$('#password').value;
    $('#password').value='';
    try{await post('login',{password});await refresh(true);}
    catch(error){message(error.message);}
  };
  $('#exit').onclick=async()=>{
    reset();message('');
    try{await post('logout');}catch{message('No se pudo cerrar la sesión del servidor. Vuelve a intentarlo.');}
  };
  $('#notify').hidden=!window.Notification || Notification.permission!=='default';
  $('#notify').onclick=async()=>{
    try{
      const permission=await Notification.requestPermission();
      message(permission==='granted'?'Recibirás avisos con el panel abierto.':'Los avisos de este navegador están desactivados.');
    }catch{message('Este navegador no admite avisos.');}
    $('#notify').hidden=true;
  };
  $('.dismiss').onclick=close;
  dialog.onclose=()=>{if(!dialog.open)close();};
  window.addEventListener('pagehide',reset);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh(true);});
  refresh(true);
  setInterval(()=>refresh(),6000);
})();
