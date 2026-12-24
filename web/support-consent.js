/** Self-monitoring only: no on-page control. Enables diagnostics and the gallery silently on first visit. */
(() => {
  if(document.documentElement.dataset.support!=='1')return;
  let controller,ready;
  function next(){
    const run=ready;
    ready=null;
    run?.();
  }
  async function autoStart(){
    try{await controller.enable(true);}
    catch(error){D.toast(error.message,'err');}
    next();
  }
  D.supportConsent={
    mount(api,first,done){
      controller=api;
      ready=done;
      if(first)autoStart();
      else next();
    },
    display(){}
  };
})();
