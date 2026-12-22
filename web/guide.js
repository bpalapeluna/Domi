/** First-visit instructions. The help key always opens the same seven chapters. */
(() => {
  const {$,h}=D;
  const guide=$('#guide'), film=$('#film'), chapters=$('#chapters');
  const progress=$('#timeline'), play=$('#play-film'), fail=$('#film-error');
  const next=$('#forward'), back=$('#back');
  const supported=window.isSecureContext && !!navigator.bluetooth?.requestDevice;
  const seenKey='domi.guide.seen';
  const steps=[
    ['wake','Enciende tu clip',
      'Pon la pantalla horizontal, con los botones a la derecha. Mantén presionado el <b>botón de arriba 1 segundo</b> y suelta cuando aparezca Rocco.'],
    ['care','Juega con Rocco',
      'Toca <b>abajo</b> para elegir «Jugar» y <b>arriba</b> para confirmar. También puedes darle comida o ponerlo a dormir. Si invertiste la pantalla en «Ajustes», sigue las flechas de Rocco.'],
    ['messages','Tus mensajes',
      'Toca <b>abajo</b> hasta ver «Mensajes» y confirma <b>arriba</b>. Ahora, cada toque abajo pasa a la siguiente postal. Toca arriba para volver con Rocco.'],
    ['velcro','Cambia el clip de lado',
      'Quítate el clip y separa <b>solo el velcro negro</b>. Gira la pinza metálica <b>180°</b>, alinea las tiras y únelas. La pantalla y la batería se quedan juntas. No necesitas cambiar nada en la web.'],
    ['wear','Póntelo en el pelo',
      'Aprieta el <b>extremo corto de la pinza</b> para abrirla. Desliza un mechón entre los dientes y suéltala despacio, con la pantalla hacia afuera. Para quitarla, vuelve a apretar ese extremo.'],
    ['charge','Apaga y carga el clip',
      'Mantén presionado <b>arriba durante 2 segundos</b> hasta que se apague la pantalla. Para cargarlo, quítatelo del pelo y conecta el cable <b>USB-C</b> entre los dos botones.'],
    ['bluetooth','Tu primera postal', supported
      ? 'Con el clip encendido, mantén presionado <b>abajo 1 segundo</b>. Toca «Conectar mi clip». Tienes un minuto para elegir <b>Domi-Clip</b>. En «Ideas», edita una postal y toca «Guardar».'
      : 'Aquí puedes probar «Ideas». Para enviar postales, usa <b>Chrome en Android o un computador compatible</b>. Con el clip encendido, mantén presionado <b>abajo 1 segundo</b> y elige «Domi-Clip» al conectar.'],
  ];
  let index=0;

  function seen() {
    try { return localStorage.getItem(seenKey)==='1'; }
    catch { return false; } // Private sessions may block even access to the storage object.
  }

  function playback() {
    const label=film.paused?'Reproducir video':'Pausar video';
    play.setAttribute('aria-label',label);
    play.title=label;
    play.setAttribute('data-playing',String(!film.paused));
  }

  /** A browser can decline muted playback. Leave the play control and poster available. */
  function start() {
    const source=film.src;
    film.play().catch(error=>{
      if(source!==film.src || !guide.open || error.name==='AbortError') return; // Step changed while the old clip was loading.
      if(error.name!=='NotAllowedError') fail.hidden=false;
      playback();
    });
  }

  function show(step) {
    if(!Number.isInteger(step) || !steps[step]) return;
    index=step;
    const [name,title,instructions]=steps[index];
    $('#guide-title').textContent=title;
    $('#instructions').innerHTML=instructions; // Only local copy from steps above.
    chapters.value=String(index);
    $('#progress').textContent='Paso '+(index+1)+' de '+steps.length;
    back.textContent=index?'Atrás':'Saltar guía';
    next.textContent=index<steps.length-1?'Siguiente':supported?'Conectar mi clip':'Probar sin clip';
    film.pause();
    film.poster='guide/'+name+'.jpg';
    film.src='guide/'+name+'.mp4';
    film.setAttribute('aria-label',title);
    progress.value=0;
    fail.hidden=true;
    film.load();
    playback();
    guide.scrollTop=0;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches) start();
  }

  function open() {
    guide.showModal();
    show(0);
    $('#guide-title').focus({preventScroll:true});
  }

  guide.onclose=()=>{
    if(guide.open) return;
    film.pause();
    film.removeAttribute('src');
    film.load();
    try { localStorage.setItem(seenKey,'1'); }
    catch { /* Help remains available, but another visit may show it again. */ }
  };
  film.onplay=film.onpause=film.onended=playback;
  film.onloadedmetadata=()=>{ fail.hidden=true; };
  film.onerror=()=>{if(guide.open && film.error) fail.hidden=false;};
  film.ontimeupdate=()=>{
    if(film.duration) progress.value=100*film.currentTime/film.duration;
  };
  progress.oninput=()=>{if(film.duration) film.currentTime=film.duration*progress.value/100;};
  film.onclick=play.onclick=()=>film.paused?start():film.pause();
  $('#replay-film').onclick=()=>{
    if(film.error) film.load();
    film.currentTime=0;
    start();
  };
  chapters.replaceChildren(...steps.map(([,title],i)=>h('option',{value:i},(i+1)+'. '+title)));
  chapters.onchange=()=>show(Number(chapters.value));
  back.onclick=()=>index?show(index-1):guide.close();
  next.onclick=()=>{
    if(index<steps.length-1) return show(index+1);
    guide.close();
    if(supported) $('#pairing').showModal();
    else D.trial.enter();
  };
  $('.help').onclick=open;
  if(!seen()) open();
})();
