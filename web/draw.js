/* Drawing, photo and animated GIF workspace. */
(() => {
  const { h, state } = D;
  const TOOLS = [['brush', 'Pincel'], ['eraser', 'Borrar'], ['fill', 'Rellenar'], ['line', 'Línea'], ['rect', 'Cuadro'], ['ellipse', 'Óvalo'], ['text', 'Texto']];

  const W = 240, H = 135;
  let cv, ctx, tool = 'brush', size = 4, color = '#FF3D9A', bgc = '#000000', txt = 'Hola', tsize = 28;
  let stack = [], drawing = false, start, last, ph = null, root, optBox, photoBox, gal, nameIn, undoBtn;

  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  const push = () => { if (stack.length >= 20) stack.shift(); stack.push(ctx.getImageData(0, 0, W, H)); undoBtn.disabled = false; };
  const undo = () => { finishPhoto(); const s = stack.pop(); if (s) ctx.putImageData(s, 0, 0); undoBtn.disabled = !stack.length; };
  const fillAll = (c) => { push(); ctx.fillStyle = c; ctx.fillRect(0, 0, W, H); };

  function initCanvas() {
    stack = []; undoBtn.disabled = true; finishPhoto();
    cv.width = W; cv.height = H;
    ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = bgc; ctx.fillRect(0, 0, W, H);
  }

  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: Math.floor((e.clientX - r.left) * W / r.width), y: Math.floor((e.clientY - r.top) * H / r.height) }; };

  /** Round-ish square-pixel brush stamp (crisp, no antialiasing). */
  function stamp(x, y) {
    ctx.fillStyle = tool === 'eraser' ? bgc : color;
    const s = size, c = (s - 1) / 2;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if ((i - c) ** 2 + (j - c) ** 2 <= (s / 2) ** 2) ctx.fillRect(Math.round(x - c + i), Math.round(y - c + j), 1, 1);
  }
  function line(a, b) { // Bresenham
    let { x, y } = a; const dx = Math.abs(b.x - x), dy = -Math.abs(b.y - y), sx = x < b.x ? 1 : -1, sy = y < b.y ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      stamp(x, y);
      if (x === b.x && y === b.y) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  function shape(a, b) {
    if (tool === 'line') return line(a, b);
    if (tool === 'rect') return [[a.x, a.y, b.x, a.y], [b.x, a.y, b.x, b.y], [b.x, b.y, a.x, b.y], [a.x, b.y, a.x, a.y]].forEach(([x1, y1, x2, y2]) => line({ x: x1, y: y1 }, { x: x2, y: y2 }));
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.abs(b.x - a.x) / 2, ry = Math.abs(b.y - a.y) / 2;
    const n = Math.max(16, Math.ceil(Math.max(rx, ry) * 6));
    for (let i = 0; i < n; i++) stamp(Math.round(cx + rx * Math.cos(i * 2 * Math.PI / n)), Math.round(cy + ry * Math.sin(i * 2 * Math.PI / n)));
  }

  function flood(p) {
    if (p.x < 0 || p.y < 0 || p.x >= W || p.y >= H) return;
    const img = ctx.getImageData(0, 0, W, H), d = img.data, [fr, fg, fb] = rgb(color), i0 = (p.y * W + p.x) * 4;
    const tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2];
    if (tr === fr && tg === fg && tb === fb) return;
    const seen = new Uint8Array(W * H), st = [p.y * W + p.x];
    while (st.length) {
      const n = st.pop();
      if (seen[n]) continue;
      seen[n] = 1;
      const i = n * 4;
      if (Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb) > 48) continue;
      d[i] = fr; d[i + 1] = fg; d[i + 2] = fb; d[i + 3] = 255;
      const x = n % W;
      if (x > 0) st.push(n - 1);
      if (x < W - 1) st.push(n + 1);
      if (n >= W) st.push(n - W);
      if (n < W * (H - 1)) st.push(n + W);
    }
    ctx.putImageData(img, 0, 0);
  }

  function bindCanvas() {
    cv.addEventListener('pointerdown', (e) => {
      if (ph) return;
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      const p = pt(e); push();
      if (tool === 'fill') return flood(p);
      if (tool === 'text') { ctx.fillStyle = color; ctx.font = `bold ${tsize}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; return ctx.fillText(txt, p.x, p.y); }
      drawing = true; start = last = p;
      if (tool === 'brush' || tool === 'eraser') stamp(p.x, p.y); else shape(p, p);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pt(e);
      if (tool === 'brush' || tool === 'eraser') { line(last, p); last = p; } else { ctx.putImageData(stack[stack.length - 1], 0, 0); shape(start, p); }
    });
    ['pointerup', 'pointercancel'].forEach((ev) => cv.addEventListener(ev, () => { drawing = false; }));
  }

  const drawPhoto=()=>paint(ctx,ph.img,ph);
  function paint(ctx,img,{rot,cover,br,ct}) {
    const odd = rot % 2, sw = odd ? img.height : img.width, sh = odd ? img.width : img.height;
    const k = cover ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
    ctx.save();
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.translate(W / 2, H / 2); ctx.rotate(rot * Math.PI / 2); ctx.scale(k, k);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
    if (!br && !ct) return;
    const im = ctx.getImageData(0, 0, W, H), d = im.data, f = (259 * (ct + 255)) / (255 * (259 - ct));
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = f * (d[i + c] - 128) + 128 + br * 1.5;
    ctx.putImageData(im, 0, 0);
  }
  let photoRequest = 0, addButton;
  function finishPhoto() {
    photoRequest++;
    resetUpload();
    ph?.stop?.();
    ph?.img.close?.();
    ph = null;
    renderPhotoBox();
  }

  /** Some formats (such as SVG) need the image element. The host allows data: but blocks blob:. */
  function readPhotoAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader(), img = new Image();
      reader.onerror = () => reject(Error('No se pudo leer el archivo. Vuelve a seleccionarlo.'));
      reader.onload = () => { img.src = reader.result; };
      img.onload = () => resolve(img);
      img.onerror = () => reject(Error('No se pudo abrir la imagen. Prueba con JPG, PNG o WebP.'));
      reader.readAsDataURL(file);
    });
  }

  const decode=file=>typeof createImageBitmap === 'function'
    ? createImageBitmap(file).catch(() => readPhotoAsDataURL(file)) : readPhotoAsDataURL(file);

  /** Decode before touching the previous canvas. Discard a late answer after undo or workspace change. */
  async function loadPhoto(file) {
    if (!file) return;
    const request=++photoRequest, current=()=>request===photoRequest;
    resetUpload();
    addButton.disabled=true;
    addButton.textContent='Abriendo imagen…';
    try {
      const animated=D.gif && await D.gif.matches(file);
      const frames=animated && await D.gif.load(file,decode,current);
      if(!current()) return;
      const img=frames ? frames[0].img : await decode(file);
      if(!current()) return img.close?.();
      push();
      ph?.stop?.();
      ph?.img.close?.();
      ph={img,frames,rot:0,cover:false,br:0,ct:0};
      if(frames) ph.stop=D.animation.play(cv,frames,frame=>{ph.img=frame;drawPhoto();});
      else drawPhoto();
      renderPhotoBox();
    } catch(error) {
      if(current()) D.toast(error.message,'err');
    } finally {
      if(current()) resetUpload();
    }
  }
  function renderPhotoBox() {
    if (!ph) return photoBox.replaceChildren();
    if(ph.collapsed) return photoBox.replaceChildren(h('div',{class:'row wrap'},
      h('button',{class:'btn ghost',onclick:()=>{ph.collapsed=false;renderPhotoBox();}},'Ajustar GIF'),
      h('button',{class:'btn ghost',onclick:finishPhoto},'Dejar foto fija')));
    const slide = (lab, k) => h('label', { class: 'field' }, h('span', { class: 'lbl' }, lab),
      h('input', { type: 'range', min: -100, max: 100, value: ph[k], oninput: (e) => { ph[k] = +e.target.value; drawPhoto(); } }));
    photoBox.replaceChildren(h('div', { class: 'sec' }, h('h3', {}, ph.frames?'GIF animado':'Ajustar foto'),
      ph.frames ? h('p',{class:'hint'},state.online && state.status.gif!==1 ?
        'Para enviar el GIF, actualiza tu clip desde Ajustes.' :
        'Se reproduce en bucle. Si es grande, se adapta al espacio del clip.') : null,
      h('div', { class: 'chips seg' }, [[false, 'Ajustar'], [true, 'Recortar']].map(([v, l]) =>
        h('button', { type: 'button', class: 'chip' + (ph.cover === v ? ' on' : ''), onclick: () => { ph.cover = v; drawPhoto(); renderPhotoBox(); } }, l))),
      slide('Brillo', 'br'), slide('Contraste', 'ct'),
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', onclick: () => { ph.rot = (ph.rot + 1) % 4; drawPhoto(); } }, '↻ Girar'),
        h('button',{class:'btn',onclick:ph.frames?()=>{ph.collapsed=true;renderPhotoBox();}:finishPhoto},'Listo'))));
  }

  function encode(source=ctx) {
    const px = source.getImageData(0, 0, W, H).data, buf = new ArrayBuffer(4 + W * H * 2), dv = new DataView(buf);
    dv.setUint16(0, W, true); dv.setUint16(2, H, true);
    for (let i = 0, o = 4; i < px.length; i += 4, o += 2) dv.setUint16(o, ((px[i] & 0xF8) << 8) | ((px[i + 1] & 0xFC) << 3) | (px[i + 2] >> 3), false);
    return buf;
  }
  function resetUpload() {
    addButton.disabled=photoBox.inert=false;
    addButton.textContent='Añadir a la galería';
  }
  async function upload() {
    const name = slug(nameIn.value) || (ph?.frames?'gif-':'dibujo-') + Date.now();
    if (D.postcards.lookup(name) || D.images().includes(name)) return D.toast('Elige otro nombre para conservar la foto actual.', 'err');
    let photo;
    if (ph?.frames) {
      const edits={...ph}, request=photoRequest, current=()=>request===photoRequest;
      addButton.disabled=photoBox.inert=true;
      addButton.textContent='Preparando GIF…';
      try {
        photo=await D.animation.encode(ph.frames,(pen,img)=>paint(pen,img,edits),current);
        if(!current() || !photo) return;
      } catch(error) {
        if(current()) D.toast(error.message,'err');
        return;
      } finally { if(current()) resetUpload(); }
    } else {
      finishPhoto();
      photo={buffer:encode(),thumb:cv.toDataURL('image/png')};
    }
    D.photos.set(name,photo);
    nameIn.value = '';
    renderGallery();
    const ready=photo.frames?'GIF listo. ¿Usarlo como fondo de un mensaje?':'Foto lista en esta pestaña. ¿Usarla como fondo de un mensaje?';
    if(await D.ask(ready,'Usar como fondo')) useBg(name);
  }
  function useBg(name) {
    const msgs = state.config.messages, i = msgs.findIndex((m) => m.bg === 'image' && m.image === name);
    if (i >= 0) return D.editor.open(i);
    D.editor.open(msgs.length, D.newMessage({ name: name.slice(0, 24), text: '', bg: 'image', image: name }));
  }
  async function remove(name) {
    if (state.config.messages.some(m=>m.bg==='image' && m.image===name))
      return D.toast('Cambia primero el fondo de los mensajes que usan esta imagen.','info');
    if (state.status.images.includes(name)) return D.toast('Al guardar la lista se eliminan del clip los fondos sin uso.', 'info');
    if (!await D.ask('¿Quitar esta foto de la pestaña?', 'Quitar', true)) return;
    D.photos.delete(name);
    renderGallery();
  }
  function galleryImage(name) {
    const frames=D.photos.get(name)?.frames;
    if(frames) return D.animation.picture(frames);
    const card=D.postcards.lookup(name);
    return card ? D.postcards.picture(card.scene) : h('div',{class:'ph'},D.icon('image'));
  }
  function renderGallery() {
    const imgs = D.images();
    gal.replaceChildren(h('h3', {}, `Mis imágenes (${imgs.length})`), imgs.length ? '' : h('p', { class: 'hint' }, 'Todavía no hay imágenes.'),
      h('div', { class: 'gal' }, imgs.map((n) => h('div', { class: 'gitem' },
        D.photos.get(n)?.thumb ? h('img', { src: D.photos.get(n)?.thumb, alt: n }) : galleryImage(n), h('strong', {}, D.postcards.lookup(n)?.name || n),
        h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => useBg(n) }, 'Fondo'),
          state.status.images.includes(n) ? h('small', { class: 'hint' }, 'En el clip') : h('button', { class: 'ib', 'aria-label': 'Borrar ' + n, onclick: () => remove(n) }, D.icon('trash')))))));
  }

  function renderOpts() {
    optBox.replaceChildren(
      tool === 'text' ? h('div', { class: 'field' }, h('input', { type: 'text', value: txt, maxlength: 30, 'aria-label': 'Texto a estampar', oninput: (e) => { txt = e.target.value; } }),
        h('label', { class: 'rng' }, h('span', { class: 'lbl' }, 'Letra'), h('input', { type: 'range', min: 8, max: 80, value: tsize, oninput: (e) => { tsize = +e.target.value; } })),
        h('small', { class: 'hint' }, 'Toca el lienzo para colocar el texto.'))
        : tool === 'fill' ? h('small', { class: 'hint' }, 'Toca una zona del dibujo para rellenarla.')
          : h('label', { class: 'rng' }, h('span', { class: 'lbl' }, 'Grosor'), h('input', { type: 'range', min: 1, max: 16, value: size, oninput: (e) => { size = +e.target.value; } })));
  }
  function mount(c) {
    root = c;
    cv = h('canvas', { class: 'cv', 'aria-label': 'Lienzo de dibujo' });
    optBox = h('div', {}); photoBox = h('div', {class:'photo'}); gal = h('section', { class:'sec gallery' });
    nameIn = h('input', { type: 'text', maxlength: 24, placeholder: 'mi-dibujo', 'aria-label': 'Nombre de la imagen' });
    undoBtn = h('button', { class: 'btn ghost sm', disabled: true, onclick: undo }, 'Deshacer');
    const toolBtns = () => h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Herramienta' }, TOOLS.map(([t, l]) =>
      h('button', { type: 'button', role: 'radio', class: 'chip' + (tool === t ? ' on' : ''), 'aria-checked': tool === t, onclick: () => { tool = t; tb.replaceWith((tb = toolBtns())); renderOpts(); } }, l)));
    let tb = toolBtns();
    addButton=h('button',{class:'btn',onclick:upload},'Añadir a la galería');
    const picker=h('label', {class:'btn sm'}, 'Subir foto o GIF',
      h('input',{type:'file',class:'file',accept:'image/*',onchange:e=>{loadPhoto(e.target.files[0]);e.target.value='';}}));
    const tools=h('div',{class:'stack paint'},tb,optBox,
      h('div',{class:'colorrow'},
        h('input',{type:'color',value:color.toLowerCase(),'aria-label':'Color del pincel',id:'dcolor',oninput:e=>{color=e.target.value.toUpperCase();}}),
        h('div',{class:'sw'},D.PALETTE.map(p=>h('button',{type:'button',class:'swatch',style:'background:'+p,
          'aria-label':p,onclick:()=>{color=p;D.$('#dcolor').value=p.toLowerCase();}})))),
      h('div',{class:'row wrap'},
        h('button',{class:'btn ghost sm',onclick:()=>{bgc=color;fillAll(color);}},'Fondo de color'),
        h('button',{class:'btn ghost sm',onclick:async()=>{
          if(await D.ask('¿Borrar todo el dibujo?','Limpiar',true)){bgc='#000000';fillAll(bgc);}
        }},'Limpiar')));
    root.append(
      h('div',{class:'hd'},h('h2',{},'Fotos y dibujos'),picker),
      h('div',{class:'studio'},
        h('div',{class:'stack canvas-block'},h('div',{class:'cvwrap'},cv),
          h('div',{class:'row'},h('small',{class:'hint'},'240 × 135 px'),undoBtn)),
        h('div',{class:'stack'},photoBox,tools)),
      h('div',{class:'add-image'},
        h('label',{class:'field'},h('span',{class:'lbl'},'Nombre de la imagen'),nameIn),
        addButton),
      h('p',{class:'hint'},'La galería dura hasta que cierres esta pestaña. Las fotos y los GIFs se envían al clip al guardar el mensaje.'),
      gal);
    initCanvas(); bindCanvas(); renderOpts(); renderGallery();
    let owner=D.photos;
    D.on('workspace',()=>{
      if(owner===D.photos) return;
      owner=D.photos;
      nameIn.value='';
      bgc='#000000';
      txt='Hola';
      initCanvas();
      renderOpts();
    });
    D.on('leave',()=>{photoRequest++;resetUpload();});
    D.on('state', renderGallery);
  }

  D.draw = { mount, useBg, encode };
})();
