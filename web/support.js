/** The editor requests gallery access. Only the server can authorize a session. */
(() => {
  if(document.documentElement.dataset.support!=='1' || !D.supportData || window.top!==window.self)return;
  const {state,supportData:data}=D;
  let session=null,checking=false,nextCheck=Infinity,warned=false;
  const inflight=new Set();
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
  /** Only a stale cookie may trigger registration. Recheck other failures without sending data. */
  async function connect(event,renew=false){
    if(checking)return;
    checking=true;
    try{
      const result=renew?await register():await permission();
      if(result.library!==true)throw Error('El panel no autorizó la galería.');
      session={last:''};
    }catch(error){
      nextCheck=Date.now()+30000;
      console.warn('Support permission check failed',error.status||error.name);
      return;
    }finally{checking=false;}
    if(event)metric(event,false);
  }
  function failed(error,version,{content=false,event,retry=true}){
    if(version!==session)return;
    if(error.status===401 || error.status===403){
      if(content)D.toast('Se guardó aquí, pero no se sincronizó.','info');
      session=null;
      inflight.forEach(controller=>controller.abort());
      nextCheck=retry?0:Date.now()+30000;
      if(error.status===401 && retry)return connect(event,true);
      return;
    }
    if(content)return D.toast('Se guardó aquí, pero no se sincronizó.','err');
    if(!warned)D.toast('El diagnóstico no llegó al panel. Puedes seguir usando el clip.','info');
    warned=true;
  }

  function metric(event,retry=true){
    if(document.hidden)return;
    if(!session){
      if(Date.now()>=nextCheck)connect(event);
      return;
    }
    const info=data.metrics(event), signature=JSON.stringify(info);
    if(event==='sync' && signature===session.last)return;
    if(event==='sync')session.last=signature;
    const version=session;
    post('event',info).then(()=>{warned=false;}).catch(e=>failed(e,version,{event,retry}));
  }

  /** Capture intent at the visible button press. Recheck scope after asynchronous BLE/encoding. */
  function intent(event,kind){
    if(!event?.isTrusted || !session || document.hidden)return;
    const version=session;
    return async (value,index)=>{
      if(version!==session || !session || document.hidden)return;
      try{
        const item=kind==='screen'?data.screen(value,index):data.background(value);
        await post('send',{items:[item]});
        return version===session;
      }catch(error){failed(error,version,{content:true});}
    };
  }

  async function permission(){
    try{return await post('permission');}
    catch(error){
      if(error.status!==401)throw error;
      return register();
    }
  }
  async function register(){
    try{await post('enable',{version:1,diagnostics:true,library:true});}
    catch(error){if(error.status!==409)throw error;}
    return post('permission');
  }
  async function start(){
    await connect();
    if(!session)return;
    metric('visit');
    if(state.online)metric('online');
  }
  D.on('online',()=>metric('online'));
  D.on('offline',()=>metric('offline'));
  D.on('status',()=>metric('sync'));
  D.on('tab',tab=>{if(state.online || state.trial)metric(tab);});
  D.support={start,metric,intent};
})();
