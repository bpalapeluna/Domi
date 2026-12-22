/** A short tour in the connected editor. Only real tab changes drive the tips. */
(() => {
  const {$,state}=D;
  const box=$('#tour'), replay=$('#tour-start'), back=$('#tour-back'), next=$('#tour-next');
  const storageKey='domi.editor.seen';
  const steps=[
    ['msgs','Crea tu mensaje',
      'Toca <b>Editar</b> o <b>Nuevo mensaje</b>. Prueba una frase, un color y un movimiento. <b>Guardar</b> lo envía al clip. Con <b>Mostrar ahora</b> lo ves al instante.'],
    ['draw','Dibujos, fotos y GIFs',
      'También puedes subir <b>GIFs animados</b>. Toca <b>Subir foto o GIF</b> y <b>Añadir a la galería</b> para guardarlo en este navegador. Elige <b>Usar como fondo</b> y guarda el mensaje para verlo en tu clip.'],
    ['ideas','Ideas para empezar',
      'Elige una postal y cambia el texto a tu gusto. Puedes probar varias antes de decidirte. Toca <b>Guardar</b> para sumarla a tus mensajes.'],
    ['set','Ajustes del clip',
      'Aquí ves la batería y eliges si los mensajes cambian solos. En <b>Ahorro de energía</b> puedes decidir cuándo se duerme el clip.'],
  ];
  let index=0;

  function seen() {
    try { return localStorage.getItem(storageKey)==='1'; }
    catch { return false; }
  }

  function navigate(i) {
    $('#tab-'+steps[i][0]).click();
  }

  function start() {
    if(!state.online || state.trial) return;
    box.hidden=false;
    replay.hidden=true;
    navigate(0);
    $('#tab-msgs').focus({preventScroll:true});
  }

  function finish() {
    box.hidden=true;
    replay.hidden=false;
    try { localStorage.setItem(storageKey,'1'); }
    catch { /* Storage is optional. The tour can appear on the next connection. */ }
    $('#tab-'+steps[index][0]).focus({preventScroll:true});
  }

  function reset() {
    box.hidden=replay.hidden=true;
  }

  D.on('tab',id=>{
    if(box.hidden) return;
    const current=steps.findIndex(([tab])=>tab===id);
    if(current<0) return;
    index=current;
    const [,title,tip]=steps[index];
    $('#tour-title').textContent=title;
    $('#tour-tip').innerHTML=tip; // Fixed, local instructions only.
    $('#tour-step').textContent=(index+1)+' / '+steps.length;
    back.hidden=index===0;
    next.textContent=index===steps.length-1?'Volver a Mensajes':'Siguiente';
  });
  D.on('workspace',reset);
  D.on('offline',reset);
  D.on('online',fromGuide=>{
    replay.hidden=false;
    if(fromGuide || !seen()) start();
  });
  next.onclick=()=>{
    if(index<steps.length-1) return navigate(index+1);
    navigate(0);
    finish();
  };
  back.onclick=()=>{
    navigate(index-1);
    if(!index) next.focus({preventScroll:true});
  };
  $('#tour-close').onclick=finish;
  replay.onclick=start;
})();
