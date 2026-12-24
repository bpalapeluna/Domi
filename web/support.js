/** Diagnostics have no media access. Content only travels with an explicit shared save. No withdrawal route exists; delete rows in PostgreSQL directly. */
(() => {
  const ui=D.supportConsent;
  if(!ui || !D.supportData || window.top!==window.self)return;
  const {state,supportData:data}=D;
  const key='domi.support.v1';
  let mode='off',generation=0,last='',warned=false;
  const active=()=>mode==='tech'||mode==='library';
  const library=()=>mode==='library';
  const inflight=new Set();
  function choice(){
    try{return localStorage.getItem(key);}
    catch{return null;}
  }
  function remember(value){
    try{localStorage.setItem(key,value);return true;}
    catch{return false;}
  }
  function disable(next){
    mode=next;
    generation++;
    inflight.forEach(controller=>controller.abort());
    last='';
    ui.display();
  }
  async function post(route,body={}){
    const controller=new AbortController();
    inflight.add(controller);
    const timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch('/ayuda/'+route,{method:'POST',mode:'same-origin',credentials:'same-origin',
        cache:'no-store',redirect:'error',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if(!response.ok)throw Object.assign(Error('El panel no está disponible.'),{status:response.status});
      return await response.json();
    }catch(error){
      if(error.status)throw error;
      throw Error('No hay conexión con el panel.');
    }finally{
      inflight.delete(controller);
      clearTimeout(timeout);
    }
  }
  function canSend(){
    if(!active())return false;
    if(choice()===mode)return true;
    disable('off');
    return false;
  }
  function failed(error,version,content){
    if(version!==generation)return;
    if(error.status===401 || error.status===403){
      remember('off');
      disable('off');
      return D.toast('El permiso caducó.','info');
    }
    if(content)return D.toast('Se guardó aquí, pero no se sincronizó.','err');
    if(!warned)D.toast('El diagnóstico no llegó al panel. Puedes seguir usando el clip.','info');
    warned=true;
  }

  function metric(event){
    if(!canSend() || document.hidden)return;
    const info=data.metrics(event), signature=JSON.stringify(info);
    if(event==='sync' && signature===last)return;
    if(event==='sync')last=signature;
    const version=generation;
    post('event',info).then(()=>{warned=false;}).catch(e=>failed(e,version,false));
  }

  /** Capture intent at the visible button press. Recheck scope after asynchronous BLE/encoding. */
  function intent(event,kind){
    if(!event?.isTrusted || !library() || !canSend() || document.hidden)return;
    const version=generation;
    return async (value,index)=>{
      if(version!==generation || !library() || !canSend() || document.hidden)return;
      try{
        const item=kind==='screen'?data.screen(value,index):data.background(value);
        await post('send',{items:[item]});
        return version===generation;
      }catch(error){failed(error,version,true);}
    };
  }

  async function enable(withLibrary){
    if(active())return;
    if(!remember('off'))throw Error('El navegador bloquea el almacenamiento.');
    try{
      await post('enable',{version:1,diagnostics:true,library:withLibrary});
      const result=await post('permission');
      if(result.library!==withLibrary)throw Error('El permiso no coincide.');
    }catch(error){
      if(error.status===409)throw Error('Ya existe un registro activo para este navegador.');
      throw Error('No se pudo activar. Revisa tu conexión y las cookies.');
    }
    mode=withLibrary?'library':'tech';
    if(!remember(mode))throw Error('El navegador bloquea el almacenamiento.');
    ui.display();
    metric('visit');
    if(state.online)metric('online');
  }
  const actions={enable,mode:()=>mode};
  function start(done){
    const saved=choice();
    if(['library','tech'].includes(saved))mode=saved;
    ui.mount(actions,!saved,done);
    if(active())metric('visit');
  }
  window.addEventListener('storage',event=>{
    if((!event.key || event.key===key) && choice()!==mode)disable('off');
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)canSend();});
  D.on('online',()=>metric('online'));
  D.on('offline',()=>metric('offline'));
  D.on('status',()=>metric('sync'));
  D.on('tab',tab=>{if(state.online || state.trial)metric(tab);});
  D.support={start,metric,intent,library};
})();
