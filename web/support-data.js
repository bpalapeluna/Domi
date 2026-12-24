/** Shared saves and diagnostics use disjoint projections. Never pass a File or a whole config. */
(() => {
  if(document.documentElement.dataset.support!=='1')return;
  const {state}=D;
  const fields=['text','bg','duration','font','textMode','anim','align','valign','size','speed',
    'outline','outlineColor','color','color2','shadow','autoSize','bgColor','bgColor2'];
  function settings(){
    const {usb,fsFree}=state.status;
    const {sleepMin,rotation,cycle,order}=state.config;
    const device={};
    if(typeof usb==='boolean')device.usb=usb;
    if(Number.isInteger(fsFree) && fsFree>=0)device.freeKiB=Math.floor(fsFree/1024);
    if(Number.isInteger(sleepMin))device.sleepMin=sleepMin;
    if([1,3].includes(rotation))device.rotation=rotation;
    if(typeof cycle==='boolean')device.cycle=cycle;
    if(['seq','random'].includes(order))device.order=order;
    return device;
  }
  function metrics(input){
    const event=typeof input==='string'?input:input.event;
    const info={event};
    if(event==='saved'){
      if(input.action)info.action=input.action;
      if(input.removed)info.removed=input.removed;
    }
    if(!state.online || state.trial)return info;
    const {batPct,version,images}=state.status;
    if(Number.isInteger(batPct) && batPct>=0 && batPct<=100)info.battery=batPct;
    if(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version))info.firmware=version;
    if(Array.isArray(images))info.images=images.length;
    info.screens=state.config.messages.length;
    if(event==='online'||event==='saved'){
      const device=settings();
      if(Object.keys(device).length)info.device=device;
      info.layout=state.config.messages.map(({bg,duration,anim})=>({bg,duration,anim}));
    }
    return info;
  }

  /** Only use the edited copy prepared for the 240 × 135 clip. */
  function background(photo){
    const bytes=new Uint8Array(photo.buffer);
    let binary='';
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {kind:photo.frames?'gif':'photo',data:btoa(binary)};
  }

  function screen(message,index){
    if(!state.online || state.trial)throw Error('Conecta tu clip primero.');
    const item={kind:'screen',position:index+1};
    for(const key of fields)if(key in message)item[key]=message[key];
    if(message.bg==='image'){
      const photo=D.photos.get(message.image);
      if(photo)item.art=background(photo);
      else if(D.postcards.lookup(message.image))item.card=message.image;
    }
    return item;
  }
  /** Preserve display order and mark backgrounds whose bytes are unavailable. */
  function deletion(input,{id,photo,message,index,ids=[]}){
    const items=[],names=[],keys=[];
    function add(item,name,key=''){
      items.push(item);
      names.push(name);
      keys.push(key);
    }
    if(photo)add(background(photo),photo.label,id);
    if(message)add(screen(message,index),message.name || 'Mensaje '+(index+1),message.bg==='image'?message.image:'');
    for(const key of ids){
      const local=D.photos.get(key);
      add(local?background(local):{kind:'reference'},D.imageLabel(key),key);
    }
    return {items,deletion:{activity:metrics(input),names,ids:keys}};
  }
  /** Only the editable label, gallery key and fitted copy leave this browser. */
  function upload(photo,id){
    const item=background(photo);
    return {items:[item],upload:{name:photo.label,id,activity:metrics(item.kind)}};
  }
  D.supportData={metrics,background,screen,deletion,upload};
})();
