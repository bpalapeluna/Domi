/** The automatic endpoint accepts fixed metrics only. The separate selection endpoint accepts clip-sized data. */
const events=new Set(['visit','online','offline','msgs','draw','ideas','set','saved','sync',
  'photo','gif','background-deleted','gif-deleted','pair-error','save-error','transfer-error','update-error','ble-error']);
const check=(condition)=>{ if(!condition) throw Object.assign(Error('Solicitud inválida.'),{status:400}); };
const integer=(value,min,max)=>Number.isInteger(value) && value>=min && value<=max;
const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
function fields(value,keys){
  check(object(value) && Object.keys(value).every(k=>keys.includes(k)));
}
const animations=new Set('none scroll_left scroll_right scroll_up scroll_down blink pulse typewriter bounce shake wave zoom slide_in'.split(' '));
function layout(value) {
  check(['online','saved'].includes(value.event) && Array.isArray(value.layout) && value.layout.length===value.screens);
  for(const item of value.layout){
    fields(item,['bg','duration','anim']);
    check(backgrounds.has(item.bg) && integer(item.duration,1,3600) && animations.has(item.anim));
  }
}
function settings({event,device}){
  check(['online','saved'].includes(event));
  fields(device,['usb','freeKiB','sleepMin','rotation','cycle','order']);
  for(const key of ['usb','cycle'])if(key in device)check(typeof device[key]==='boolean');
  if('freeKiB' in device)check(integer(device.freeKiB,0,4096));
  if('sleepMin' in device)check(integer(device.sleepMin,0,1440));
  if('rotation' in device)check([1,3].includes(device.rotation));
  if('order' in device)check(['seq','random'].includes(device.order));
}
const saveActions=new Set(['message-created','message-edited','message-deleted','message-moved',
  'message-duplicated','settings-changed','backup-imported']);
function event(value){
  fields(value,['event','battery','firmware','screens','images','layout','device','action','removed']);
  if('action' in value)check(value.event==='saved' && saveActions.has(value.action));
  if('removed' in value)check(value.event==='saved' && integer(value.removed,1,15));
  check(events.has(value.event));
  if(value.battery!==undefined) check(integer(value.battery,0,100));
  if(value.firmware!==undefined) check(typeof value.firmware==='string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(value.firmware));
  if(value.screens!==undefined) check(integer(value.screens,0,20));
  if(value.images!==undefined) check(integer(value.images,0,15));
  if(value.layout!==undefined)layout(value);
  if(value.device!==undefined)settings(value);
  return JSON.stringify(value);
}

function media(value){
  fields(value,['kind','data']);
  check(['gif','photo'].includes(value.kind));
  check(typeof value.data==='string' && value.data.length<=87340);
  const bytes=Buffer.from(value.data,'base64');
  check(bytes.length>=12 && bytes.toString('base64')===value.data);
  if(value.kind==='photo'){
    check(bytes.length===64804 && bytes.readUInt16LE(0)===240 && bytes.readUInt16LE(2)===135);
    return;
  }
  check(['DGA1','DGA2'].includes(bytes.toString('latin1',0,4)) &&
    bytes.length<=65504 && bytes.readUInt16LE(4)===bytes.length && integer(bytes.readUInt16LE(6),2,96));
  check(integer(bytes.readUInt16LE(8),80,240) && bytes.readUInt16LE(8)*9===bytes.readUInt16LE(10)*16);
}
const backgrounds=new Set('solid image gradient_h gradient_v stars hearts confetti matrix plasma rainbow fire snow bubbles xmas'.split(' '));
const tokens=['font','textMode','anim','align','valign'];
const colors=['color','color2','outlineColor','bgColor','bgColor2'];
const numbers={position:[1,20],duration:[1,3600],size:[1,8],outline:[0,3],speed:[1,10]};
function style(item){
  for(const key of tokens) if(key in item) check(typeof item[key]==='string' && /^[a-z0-9_]{1,24}$/.test(item[key]));
  for(const key of colors) if(key in item) check(typeof item[key]==='string' && /^#[\da-f]{6}$/i.test(item[key]));
  for(const [key,range] of Object.entries(numbers)) if(key in item) check(integer(item[key],...range));
  for(const key of ['shadow','autoSize']) if(key in item) check(typeof item[key]==='boolean');
}
function screen(item){
  fields(item,['kind','bg','text','autoSize','shadow','art','card',...tokens,...colors,...Object.keys(numbers)]);
  check(backgrounds.has(item.bg) && typeof item.text==='string' && Buffer.byteLength(item.text)<=200);
  check(integer(item.position,1,20) && integer(item.duration,1,3600));
  style(item);
  if('art' in item){
    check(item.bg==='image' && !('card' in item));
    media(item.art);
  }
  if('card' in item) check(item.bg==='image' && typeof item.card==='string' && /^domi-p1-[a-z]{1,15}$/.test(item.card));
}
/** A copy can only describe the items actually removed by this operation. */
function validateDeletion({activity,names,ids},items){
  event(activity);
  const count=items.length;
  check(Array.isArray(names) && names.length===count && Array.isArray(ids) && ids.length===count);
  check(names.every(name=>typeof name==='string' && name.length<=80 && !name.includes('\0')));
  check(ids.every(id=>typeof id==='string' && /^[a-zA-Z0-9_.-]{0,64}$/.test(id)));
  if(activity.event==='saved'){
    const message=activity.action==='message-deleted';
    check(count===(activity.removed||0)+Number(message));
    check(items.every((item,i)=>object(item) && (item.kind==='screen')===(message && i===0)));
    return;
  }
  const kind=activity.event==='gif-deleted'?'gif':'photo';
  check(['gif-deleted','background-deleted'].includes(activity.event) && count===1 && items[0]?.kind===kind);
}

/** A named upload describes one clip-format background and its gallery identity. */
function validateUpload(upload,items){
  fields(upload,['name','id','activity']);
  const {name,id,activity}=upload;
  check(typeof name==='string' && name.trim().length>0 && name.length<=24 && !/[\x00-\x1f]/.test(name));
  check(typeof id==='string' && /^[a-z0-9_-]{1,12}--[a-f0-9]{10}$/.test(id));
  event(activity);
  check(items.length===1 && ['photo','gif'].includes(activity.event) && items[0]?.kind===activity.event);
}

function selection(value){
  fields(value,['items','deletion','upload']);
  check(Array.isArray(value.items) && integer(value.items.length,1,20));
  if('upload' in value){
    check(!('deletion' in value));
    validateUpload(value.upload,value.items);
  }
  if('deletion' in value){
    fields(value.deletion,['activity','names','ids']);
    validateDeletion(value.deletion,value.items);
  }
  for(const item of value.items){
    check(object(item));
    if(item.kind==='reference' && value.deletion)fields(item,['kind']);
    else if(item.kind==='screen')screen(item);
    else media(item);
  }
  return JSON.stringify(value);
}
module.exports={event,selection,check,fields,integer};
