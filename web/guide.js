/** First-visit instructions. The help key always opens the same six chapters. */
(() => {
  const {$,h}=D;
  const guide=$('#guide'), film=$('#film'), chapters=$('#chapters');
  const progress=$('#timeline'), play=$('#play-film'), fail=$('#film-error');
  const next=$('#forward'), back=$('#back'), notice=$('#guide-notice');
  const supported=window.isSecureContext && !!navigator.bluetooth?.requestDevice;
  const seenKey='domi.guide.seen', mediaVersion='?v=2';
  const steps=[
    ['wake','Enciende tu clip',
      'Pon la pantalla horizontal, con los botones a la derecha. Mantén presionado el <b>botón de arriba 1 segundo</b> y suelta cuando aparezca Rocco.'],
    ['care','Juega con Rocco',
      'Toca <b>abajo</b> para elegir «Jugar» y <b>arriba</b> para confirmar. También puedes darle comida o ponerlo a dormir. Si invertiste la pantalla en «Ajustes», sigue las flechas de Rocco.'],
    ['messages','Tus mensajes',
      'Busca «Mensajes» con el botón de <b>abajo</b> y confirma con el de <b>arriba</b>. Abajo pasas al siguiente mensaje y arriba vuelves a Rocco. Después podrás <b>personalizarlos en esta misma página</b>.'],
    ['velcro','Cambia el clip de lado',
      'Para cambiar de lado sin que Rocco quede de cabeza, separa <b>solo el velcro negro</b>. Gira la pinza metálica <b>180°</b> y vuelve a unir las tiras. La pantalla y la batería se quedan juntas.'],
    ['charge','Apaga y carga el clip',
      'Mantén presionado <b>arriba durante 2 segundos</b> hasta que se apague la pantalla. Para cargarlo, quítatelo del pelo y conecta el cable <b>USB-C</b> entre los dos botones.'],
    ['bluetooth','Personaliza tu clip', supported
      ? 'Con el clip encendido, mantén presionado <b>abajo 1 segundo</b>. Toca «Conectar mi clip» y elige <b>Domi-Clip</b> antes de que pase un minuto. Te mostraré cómo editar mensajes y subir <b>GIFs animados</b>.'
      : 'Este navegador no puede conectar el clip por Bluetooth. Copia el enlace y ábrelo en <b>Chrome en Android o en un computador compatible</b>. Llegarás a este mismo paso.'],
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
    notice.textContent='';
    const [name,title,instructions]=steps[index];
    $('#guide-title').textContent=title;
    $('#instructions').innerHTML=instructions; // Only local copy from steps above.
    chapters.value=String(index);
    $('#progress').textContent='Paso '+(index+1)+' de '+steps.length;
    back.textContent=index?'Atrás':'Saltar guía';
    next.textContent=index<steps.length-1?'Siguiente':supported?'Conectar mi clip':'Copiar enlace';
    film.pause();
    film.poster='guide/'+name+'.jpg'+mediaVersion;
    film.src='guide/'+name+'.mp4'+mediaVersion;
    film.setAttribute('aria-label',title);
    progress.value=0;
    fail.hidden=true;
    film.load();
    playback();
    guide.scrollTop=0;
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches) start();
  }

  function open(step=0) {
    guide.showModal();
    show(step);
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
  next.onclick=async ()=>{
    if(index<steps.length-1) return show(index+1);
    film.pause();
    if(!supported) return D.copyLink(notice);
    back.disabled=chapters.disabled=true;
    try { await D.connect(next,notice); }
    finally { back.disabled=chapters.disabled=false; }
  };
  $('.help').onclick=()=>open();
  function launch(){
    if(window.location?.hash==='#conectar') {
      open(steps.length-1);
      history.replaceState(null,'',location.pathname+location.search);
    } else if(!seen()) open();
  }
  if(D.support)D.support.start(launch);
  else launch();
})();
