/** Encode a looping 16:9 sequence in one 64 KiB image slot, excluding the existing slot header. */
(() => {
  const capacity=65536-32;
  const {W,H,rle,unrle,background,flat,bleeder,canvas,context,rgb565,rgb888}=D.mask;
  const NONE=new Uint8Array(0);
  const duration=frames=>frames.reduce((ms,f)=>ms+f.delay,0);
  const maskOf=frame=>frame.mask||NONE;
  const same=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
  const invalid=()=>Error('El GIF guardado está incompleto.');

  /** Longest common JPEG start, leaving at least two bytes of tail in every frame. */
  function shared(frames) {
    let size=Math.max(0,Math.min(...frames.map(f=>f.bytes.length))-2);
    for(const {bytes} of frames) {
      let i=0;
      while(i<size && bytes[i]===frames[0].bytes[i]) i++;
      size=i;
    }
    return size;
  }
  const length=(frames,prefix=shared(frames))=>
    frames.reduce((n,f)=>n+8+f.bytes.length-prefix+maskOf(f).length,16+prefix);

  /** Coalesce adjacent times without truncating the loop. */
  function sample(frames,count) {
    const selected=[];
    frames.forEach((frame,i)=>{
      const bin=Math.floor(i*count/frames.length);
      if(bin===selected.length) selected.push({...frame});
      else selected[bin].delay+=frame.delay;
    });
    return selected;
  }

  /** Little-endian lengths. Nothing is padded, so receivers use byte reads. */
  function pack(frames,width,height,fill=0) {
    const prefix=shared(frames), size=length(frames,prefix);
    if(size>capacity || frames.length<2 || frames.length>96) throw Error('El GIF no cabe en el clip.');
    const data=new Uint8Array(size), view=new DataView(data.buffer);
    data.set([68,71,65,50]); // DGA2
    [size,frames.length,width,height,fill,prefix].forEach((v,i)=>view.setUint16(4+2*i,v,true));
    data.set(frames[0].bytes.subarray(0,prefix),16);
    let offset=16+prefix;
    for(const frame of frames) {
      const tail=frame.bytes.subarray(prefix), mask=maskOf(frame);
      view.setUint32(offset,frame.delay,true);
      view.setUint16(offset+4,tail.length,true);
      view.setUint16(offset+6,mask.length,true);
      data.set(tail,offset+8);
      data.set(mask,offset+8+tail.length);
      offset+=8+tail.length+mask.length;
    }
    return data.buffer;
  }

  function jpeg(canvas,quality) {
    const url=canvas.toDataURL('image/jpeg',quality);
    if(!url.startsWith('data:image/jpeg;')) throw Error('Este navegador no puede preparar el GIF.');
    const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
    return {url,bytes};
  }

  /** Paint every source frame once, then separate its flat background into an exact mask. */
  async function prepare(frames,paint,current,source) {
    const painted=[];
    const stopped=async i=>{
      if(current() && i%10===0) await new Promise(resolve=>setTimeout(resolve,0));
      return !current();
    };
    for(const [i,{img,delay}] of frames.entries()) {
      if(await stopped(i)) return null;
      paint(source,img);
      painted.push({pixels:source.getImageData(0,0,W,H),delay,mask:NONE});
    }
    const colour=background(painted.map(f=>f.pixels.data));
    if(!colour) return {painted,fill:0};
    const bleed=bleeder(colour);
    for(const [i,frame] of painted.entries()) {
      if(await stopped(i)) return null;
      const flags=flat(frame.pixels.data,colour);
      frame.mask=rle(flags);
      frame.pixels=bleed(frame.pixels,flags);
    }
    return {painted,fill:rgb565(...colour)};
  }

  /** Prefer full resolution. Reduce size and then combine frames for longer loops. */
  async function encode(frames,paint,current) {
    const surface=canvas(W,H), small=document.createElement('canvas');
    const source=context(surface), pen=small.getContext('2d');
    const prepared=await prepare(frames,paint,current,source);
    if(!prepared) return null;
    const {painted,fill}=prepared;
    const ladder=[[240,.92],[240,.84],[240,.74],[240,.62],[192,.66],[160,.64],[128,.6],[96,.56],[80,.49]];
    let best;
    for(const [width,quality] of ladder) {
      small.width=width; small.height=width*9/16;
      const encoded=[];
      for(const [i,{pixels,delay,mask}] of painted.entries()) {
        if(!current()) return null;
        if(i%10===0) await new Promise(resolve=>setTimeout(resolve,0));
        source.putImageData(pixels,0,0);
        pen.drawImage(surface,0,0,width,small.height);
        const item=jpeg(small,quality);
        const prior=encoded.at(-1);
        if(prior?.url===item.url && same(prior.mask,mask)) prior.delay+=delay;
        else encoded.push({...item,delay,mask});
      }
      const choice=fit(encoded);
      if(!choice) continue;
      const score=Math.min(choice.length,Math.ceil(duration(frames)*.014))*Math.sqrt(width);
      if(!best || score>best.score) best={score,width,frames:choice};
      if(choice.length===encoded.length) break;
    }
    if(!best) throw Error('No se distingue movimiento en el GIF. Prueba con otro encuadre o archivo.');
    const buffer=pack(best.frames,best.width,best.width*9/16,fill);
    return {buffer,frames:await decode(best.frames.map(f=>({...f,fill})))};
  }

  /** Show masked pixels in the exact colour the clip repaints them with. */
  function repaint(img,mask,fill) {
    const out=canvas(W,H), pen=context(out);
    pen.drawImage(img,0,0,W,H);
    const pixels=pen.getImageData(0,0,W,H), colour=[...rgb888(fill),255];
    unrle(mask).forEach((flag,i)=>{ if(flag) pixels.data.set(colour,4*i); });
    pen.putImageData(pixels,0,0);
    return out;
  }

  async function decode(frames) {
    return Promise.all(frames.map(async({url,delay,mask,fill})=>{
      const img=new Image();
      img.src=url;
      await img.decode();
      return {img:mask?.length ? repaint(img,mask,fill) : img,delay};
    }));
  }

  /** 1 for DGA1, 2 for DGA2 and 0 for anything else, matching the clip's status.gif levels. */
  function level(buffer) {
    if(buffer.byteLength<4) return 0;
    return {0x44474131:1,0x44474132:2}[new DataView(buffer).getUint32(0)]||0;
  }
  const sendable=(status,buffer)=>(status.gif||0)>=level(buffer);

  function dataUrl(bytes) {
    let binary='';
    for(let k=0;k<bytes.length;k+=8192) binary+=String.fromCharCode(...bytes.subarray(k,k+8192));
    return 'data:image/jpeg;base64,'+btoa(binary);
  }

  /** Rehydrate a saved DGA1 or DGA2 sequence without recompressing JPEG frames. */
  function unpack(buffer) {
    const version=level(buffer), data=new DataView(buffer);
    const header=version===2?16:12, record=version===2?8:6;
    const word=i=>data.getUint16(i,true);
    if(!version || buffer.byteLength<header || buffer.byteLength>capacity || word(4)!==buffer.byteLength ||
       word(6)<2 || word(6)>96 || word(8)<80 || word(8)>240 || word(8)*9!==word(10)*16) throw invalid();
    const fill=version===2?word(12):0, size=version===2?word(14):0;
    if(header+size>buffer.byteLength) throw invalid();
    const prefix=new Uint8Array(buffer,header,size);
    const frames=[];
    let offset=header+size;
    for(let i=0;i<word(6);i++) {
      if(offset+record>buffer.byteLength) throw invalid();
      const delay=data.getUint32(offset,true), tail=word(offset+4), masked=version===2?word(offset+6):0;
      offset+=record;
      if(delay<20 || delay>393210000 || offset+tail+masked>buffer.byteLength) throw invalid();
      const bytes=new Uint8Array(size+tail);
      bytes.set(prefix);
      bytes.set(new Uint8Array(buffer,offset,tail),size);
      const mask=new Uint8Array(buffer,offset+tail,masked);
      const marks=bytes.length<4 ? [] : [bytes[0],bytes[1],...bytes.slice(-2)];
      if(!same(marks,[255,216,255,217]) || !unrle(mask)) throw invalid();
      frames.push({url:dataUrl(bytes),delay,mask,fill});
      offset+=tail+masked;
    }
    if(offset!==buffer.byteLength) throw invalid();
    return decode(frames);
  }

  function fit(frames) {
    const prefix=shared(frames); // Common to every subset, so pack() can only come out smaller.
    for(let count=frames.length;count>=2;count--) {
      const choice=sample(frames,count);
      if(length(choice,prefix)>capacity) continue;
      if(choice.some(f=>f.url!==choice[0].url || !same(maskOf(f),maskOf(choice[0])))) return choice;
    }
    return null;
  }

  /** A detached canvas stops its own timer. Hidden tabs skip painting. */
  function play(canvas,frames,draw) {
    const start=performance.now(), total=duration(frames);
    let timer;
    function tick() {
      if(!canvas.isConnected) return;
      let time=(performance.now()-start)%total;
      for(const frame of frames) {
        if(time<frame.delay) {
          if(!document.hidden && canvas.getClientRects().length) draw(frame.img);
          timer=setTimeout(tick,Math.max(16,Math.ceil(frame.delay-time)));
          return;
        }
        time-=frame.delay;
      }
    }
    draw(frames[0].img);
    timer=setTimeout(tick,frames[0].delay);
    return ()=>clearTimeout(timer);
  }

  function picture(frames) {
    const canvas=D.h('canvas',{width:240,height:135,class:'illustration'});
    const ctx=canvas.getContext('2d');
    play(canvas,frames,img=>ctx.drawImage(img,0,0,240,135));
    return canvas;
  }

  D.animation={pack,unpack,sample,encode,play,picture,duration,level,sendable};
})();
