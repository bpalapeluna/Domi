/** Read GIF89a blocks locally. Let the browser decode LZW and interlaced pixels for each patch. */
(() => {
  const invalid=()=>Error('No pude leer el GIF. Comprueba que el archivo esté completo.');
  const large=()=>Error('Este GIF es muy grande. Prueba con uno más corto o de menor resolución.');
  const tableSize=packed=>packed&128 ? 6<<(packed&7) : 0;
  const word=(data,i)=>data[i] | (data[i+1]<<8);

  /** Reject unbounded work before allocating a canvas or decoding compressed data. */
  function parse(data) {
    if(!/^GIF8[79]a$/.test(String.fromCharCode(...data.subarray(0,6)))) throw invalid();
    const width=word(data,6),height=word(data,8);
    if(!width || !height) throw invalid();
    if(width>4096 || height>4096 || width*height>4194304) throw large();
    const header=data.subarray(0,13+tableSize(data[10]));
    let pos=header.length, control, pixels=0;
    const frames=[];
    function take(count) {
      if(pos+count>data.length) throw invalid();
      pos+=count;
      return data.subarray(pos-count,pos);
    }
    function blocks() {
      let length;
      while((length=take(1)[0])) take(length);
    }
    function extension() {
      const type=take(1)[0];
      if(type!==249) return blocks();
      control=take(6);
      if(control[0]!==4 || control[5]) throw invalid();
    }
    function descriptor() {
      const start=pos;
      const desc=take(9);
      const x=word(desc,0),y=word(desc,2),w=word(desc,4),h=word(desc,6);
      if(!w || !h || x+w>width || y+h>height) throw invalid();
      pixels+=w*h;
      if(frames.length>=600 || pixels>180000000) throw large();
      take(tableSize(desc[8])+1);
      blocks();
      const delay=control?word(control,2)*10:0;
      frames.push({x,y,w,h,delay:delay<20?100:delay,disposal:(control?.[1]>>2)&7,
        transparent:!!(control?.[1]&1),index:control?.[4]||0,body:data.subarray(start+8,pos)});
      control=undefined;
    }
    for(;;) {
      const marker=take(1)[0];
      if(marker===59 && frames.length) return {width,height,header,frames};
      if(marker===33) extension();
      else if(marker===44) descriptor();
      else if(marker!==0) throw invalid();
    }
  }

  /** Rebase the patch to (0,0) without changing either color table or its data blocks. */
  function patch(header,f) {
    const h=new Uint8Array(header);
    const dims=Uint8Array.of(f.w,f.w>>8,f.h,f.h>>8);
    h.set(dims,6);
    const setup=Uint8Array.of(33,249,4,Number(f.transparent),0,0,f.index,0,44,0,0,0,0);
    return new Blob([h,setup,dims,f.body,Uint8Array.of(59)],{type:'image/gif'});
  }

  function canvas(w,h) {
    const layer=document.createElement('canvas');
    layer.width=w;
    layer.height=h;
    return layer;
  }

  /** Retain the composited screen before disposal, including before a restore-previous frame. */
  async function apply(ctx,info,f,decode) {
    const rect=[f.x,f.y,f.w,f.h];
    const previous=f.disposal===3 ? ctx.getImageData(...rect) : null;
    const image=await decode(patch(info.header,f));
    try { ctx.drawImage(image,f.x,f.y); }
    finally { image.close?.(); }
    return ()=>{
      if(previous) ctx.putImageData(previous,f.x,f.y);
      else if(f.disposal===2) ctx.clearRect(...rect);
    };
  }

  /** Bound retained screen memory independently of input dimensions. */
  async function load(file,decode,current) {
    if(file.size>16*1024*1024) throw large();
    const info=parse(new Uint8Array(await file.arrayBuffer()));
    if(info.frames.length===1) return null;
    const screen=canvas(info.width,info.height);
    const ctx=screen.getContext('2d',{willReadFrequently:true});
    const scale=Math.min(1,360/Math.max(screen.width,screen.height));
    const w=Math.max(1,Math.round(screen.width*scale)),h=Math.max(1,Math.round(screen.height*scale));
    const frames=[];
    for(const [i,f] of info.frames.entries()) {
      if(!current()) return null;
      const dispose=await apply(ctx,info,f,decode);
      const keep=Math.floor(i*Math.min(96,info.frames.length)/info.frames.length);
      if(keep===frames.length) {
        const img=canvas(w,h);
        img.getContext('2d').drawImage(screen,0,0,w,h);
        frames.push({img,delay:0});
      }
      frames[keep].delay+=f.delay;
      dispose();
    }
    return frames;
  }

  async function matches(file) {
    if(file.type==='image/gif' || /[.]gif$/i.test(file.name)) return true;
    const header=await file.slice(0,6).arrayBuffer();
    return /^GIF8[79]a$/.test(String.fromCharCode(...new Uint8Array(header)));
  }

  D.gif={parse,load,matches};
})();
