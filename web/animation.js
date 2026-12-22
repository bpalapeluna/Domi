/** Encode a looping 16:9 sequence in one 64 KiB image slot, excluding the existing slot header. */
(() => {
  const capacity=65536-32;
  const duration=frames=>frames.reduce((ms,f)=>ms+f.delay,0);
  const length=frames=>frames.reduce((n,f)=>n+6+f.bytes.length,12);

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

  /** Little-endian lengths. JPEG bytes have no padding, so receivers use byte reads. */
  function pack(frames,width,height) {
    const size=length(frames);
    if(size>capacity || frames.length<2 || frames.length>96) throw Error('El GIF no cabe en el clip.');
    const data=new Uint8Array(size), view=new DataView(data.buffer);
    data.set([68,71,65,49]); // DGA1
    [size,frames.length,width,height].forEach((v,i)=>view.setUint16(4+2*i,v,true));
    let offset=12;
    for(const {delay,bytes} of frames) {
      view.setUint32(offset,delay,true);
      view.setUint16(offset+4,bytes.length,true);
      data.set(bytes,offset+6);
      offset+=6+bytes.length;
    }
    return data.buffer;
  }

  function jpeg(canvas,quality) {
    const url=canvas.toDataURL('image/jpeg',quality);
    if(!url.startsWith('data:image/jpeg;')) throw Error('Este navegador no puede preparar el GIF.');
    const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
    return {url,bytes};
  }

  /** Prefer full resolution. Reduce size and then combine frames for longer loops. */
  async function encode(frames,paint,current) {
    const surface=document.createElement('canvas'), small=document.createElement('canvas');
    surface.width=240; surface.height=135;
    const source=surface.getContext('2d',{willReadFrequently:true});
    const pen=small.getContext('2d');
    let best;
    for(const [width,quality] of [[240,.86],[192,.74],[160,.67],[128,.62],[96,.56],[80,.49]]) {
      small.width=width; small.height=width*9/16;
      const encoded=[];
      for(const [i,{img,delay}] of frames.entries()) {
        if(!current()) return null;
        if(i%10===0) await new Promise(resolve=>setTimeout(resolve,0));
        paint(source,img);
        pen.drawImage(surface,0,0,width,small.height);
        const item=jpeg(small,quality);
        const prior=encoded.at(-1);
        if(prior?.url===item.url) prior.delay+=delay;
        else encoded.push({...item,delay});
      }
      const choice=fit(encoded);
      if(!choice) continue;
      const score=Math.min(choice.length,Math.ceil(duration(frames)*.014))*Math.sqrt(width);
      if(!best || score>best.score) best={score,width,frames:choice};
      if(choice.length===encoded.length) break;
    }
    if(!best) throw Error('No se distingue movimiento en el GIF. Prueba con otro encuadre o archivo.');
    const buffer=pack(best.frames,best.width,best.width*9/16);
    return {buffer,frames:await decode(best.frames)};
  }

  async function decode(frames) {
    return Promise.all(frames.map(async({url,delay})=>{
      const img=new Image();
      img.src=url;
      await img.decode();
      return {img,delay};
    }));
  }

  /** Rehydrate a saved DGA1 sequence without recompressing JPEG frames. */
  function unpack(buffer) {
    const invalid=()=>Error('El GIF guardado está incompleto.');
    const data=new DataView(buffer);
    const word=i=>data.getUint16(i,true);
    if(buffer.byteLength<12 || buffer.byteLength>capacity || data.getUint32(0)!==0x44474131 ||
       word(4)!==buffer.byteLength || word(6)<2 || word(6)>96 || word(8)<80 || word(8)>240 ||
       word(8)*9!==word(10)*16) throw invalid();
    const frames=[];
    let offset=12;
    for(let i=0;i<word(6);i++) {
      if(offset+6>buffer.byteLength) throw invalid();
      const delay=data.getUint32(offset,true),size=word(offset+4);
      offset+=6;
      if(delay<20 || delay>393210000 || size<4 || offset+size>buffer.byteLength ||
         data.getUint16(offset)!==0xffd8 || data.getUint16(offset+size-2)!==0xffd9) throw invalid();
      const bytes=new Uint8Array(buffer,offset,size);
      let binary='';
      for(let k=0;k<size;k+=8192) binary+=String.fromCharCode(...bytes.subarray(k,k+8192));
      frames.push({url:'data:image/jpeg;base64,'+btoa(binary),delay});
      offset+=size;
    }
    if(offset!==buffer.byteLength) throw invalid();
    return decode(frames);
  }

  function fit(frames) {
    for(let count=frames.length;count>=2;count--) {
      const choice=sample(frames,count);
      if(length(choice)>capacity) continue;
      if(choice.some(f=>f.url!==choice[0].url)) return choice;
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

  D.animation={pack,unpack,sample,encode,play,picture,duration};
})();
