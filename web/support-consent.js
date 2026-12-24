/** Self-monitoring only: first visit setup. */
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
    }
  };
})();
