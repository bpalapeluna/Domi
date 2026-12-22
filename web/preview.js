/** Approximate thumbnails. Live previews still use the clip's own renderer. */
(() => {
  const {h} = D;
  const rainbow='linear-gradient(90deg,#ff4545,#ffa344,#ffed6a,#3ddd74,#00cfff,#9060ff,#fa58ca)';
  const effects={
    plasma:'linear-gradient(135deg,#d41b78,#5031cb,#00bddf)',
    fire:'linear-gradient(0deg,#fb3b00,#ff9d00 42%,#280307 85%)',rainbow,
  };
  const shapes = {
    hearts:['0110110','1111111','1111111','0111110','0011100','0001000'],
    stars:['00100','00100','11111','00100','00100'],
    snow:['101','010','101'],
    confetti:['11','11','11'],
    bubbles:['01110','10001','10001','10001','01110'],
    matrix:['010','110','010','010','111'],
  };
  const colors={hearts:'#ff658e',stars:'#ffe7a0',matrix:'#57f782',bubbles:'#bde7ff',snow:'#ecfcff'};

  function decor(bg) {
    const layer=h('canvas',{width:120,height:68});
    const pen=layer.getContext('2d');
    for (let i=0;i<28;i++) {
      const x=(i*37+3)%116, y=(i*i*7+13*i+5)%64;
      if (x>12 && x<102 && y>18 && y<45) continue;
      pen.fillStyle = colors[bg] || ['#ffbe44','#fb608f','#69e3cb'][i%3];
      if (i%3===0) { pen.fillRect(x,y,1,1); continue; }
      shapes[bg].forEach((row,j)=>[...row].forEach((bit,k)=>{
        if (bit==='1') pen.fillRect(x+k,y+j,1,1);
      }));
    }
    return layer;
  }

  function background(m) {
    if (m.bg==='image') {
      const thumb=D.photos.get(m.image)?.thumb;
      return thumb ? '#15111c center / contain no-repeat url('+thumb+')' : '#382f46';
    }
    if (m.bg==='gradient_h' || m.bg==='gradient_v')
      return 'linear-gradient('+(m.bg==='gradient_h'?90:180)+'deg,'+m.bgColor+','+m.bgColor2+')';
    return effects[m.bg] || m.bgColor;
  }

  function text(m) {
    const now=new Date();
    const day=now.toLocaleDateString('es',{weekday:'long'});
    const samples={hora:now.toTimeString().slice(0,5),dia:day[0].toUpperCase()+day.slice(1),
      fecha:now.toLocaleDateString('es',{day:'2-digit',month:'2-digit'}),bat:D.state.status.batPct??'--'};
    return m.text.replace(/\{(hora|fecha|bat|dia)\}/g,(_,key)=>samples[key]);
  }

  function typeface(id) {
    if (/serif/.test(id)) return 'Georgia,serif';
    if (/efont|tiny|font[24]/.test(id)) return 'var(--pixel)';
    if (/mono|seg7/.test(id)) return 'monospace';
    if (/satisfy|yellowtail/.test(id)) return 'cursive';
    return 'Arial,sans-serif';
  }

  /** Keep short text large while fitting multiple lines in a 240:135 viewport. */
  function caption(m) {
    const lines=text(m).split('\n');
    const longest=Math.max(...lines.map(line=>line.length),1);
    const size=m.autoSize ? Math.max(4,Math.min(22,44/lines.length,123/longest)) : 3+m.size*2.4;
    const span=h('span',{class:'mt'},lines.join('\n'));
    Object.assign(span.style,{
      fontFamily:typeface(m.font),fontSize:size+'cqw',fontWeight:/_b$|efont/.test(m.font)?700:500,
      fontStyle:/_i$/.test(m.font)?'italic':'normal',textAlign:m.align,
      color:m.color,webkitTextStroke:(m.outline*.8)+'px '+m.outlineColor,
      filter:m.shadow?'drop-shadow(1px 2px 0 #000b)':'',
    });
    if (m.textMode!=='solid') {
      span.style.backgroundImage=m.textMode==='gradient'?'linear-gradient(90deg,'+m.color+','+m.color2+')':rainbow;
      span.style.backgroundClip='text';
      span.style.color='transparent';
    }
    return span;
  }

  /** Only animate the single editor sample, never the whole list of messages. */
  function motion(mini,m) {
    const effects = {
      pulse:'beat',blink:'blink',typewriter:'type',shake:'shake',wave:m.valign==='top'?'greeting':'bob',bounce:'bob',
      scroll_left:'slide',scroll_right:'slide',scroll_up:'rise',scroll_down:'rise',
      zoom:'zoom',slide_in:'enter',
    };
    const name=effects[m.anim];
    if (!name) return;
    const seconds = Math.max(.6,3.2-m.speed*.25);
    const duration = ['rise','slide','type'].includes(name) ? seconds*2 : seconds;
    const caption=mini.querySelector('.mt');
    caption.style.animation=name+' '+duration+'s infinite';
    if (m.anim==='scroll_right' || m.anim==='scroll_down') caption.style.animationDirection='reverse';
    if (name==='type') caption.style.animationTimingFunction='steps('+Math.max(1,m.text.length)+')';
  }

  D.mini=(m,animate=false)=>{
    const missing=m.bg==='image' && !D.photos.has(m.image);
    const scene=m.bg==='xmas'?'tree':missing && D.postcards.lookup(m.image)?.scene;
    const frames=m.bg==='image' && D.photos.get(m.image)?.frames;
    const art=frames ? D.animation.picture(frames) : scene ? D.postcards.picture(scene) : null;
    const label=caption(m);
    if (scene && m.font==='efont' && !m.autoSize) {
      label.classList.add('pixel-caption');
      label.style.fontSize=m.size*5.35+'cqw';
    }
    if (scene==='battery' && m.text==='{bat}%' && D.state.status.batPct==null) {
      label.textContent='Sin clip';
      label.style.fontSize='10cqw';
    }
    const mini=h('div',{class:'mini','aria-hidden':'true'},
      shapes[m.bg] ? decor(m.bg) : art,missing && !scene ? D.icon('image') : null,label);
    mini.style.background=background(m);
    mini.style.justifyContent=({left:'flex-start',right:'flex-end'})[m.align]||'center';
    mini.style.alignItems=({top:'flex-start',bottom:'flex-end'})[m.valign]||'center';
    if (animate) motion(mini,m);
    return mini;
  };
})();
