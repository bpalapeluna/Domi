/** Flat GIF backgrounds: find them, store them as lossless run lengths and hide their edge from JPEG. */
(() => {
  const W=240, H=135;
  const NONE=new Uint8Array(0);

  /** Alternating keep/fill run lengths: 255 continues a run and a smaller byte ends it. */
  function rle(flags) {
    if(!flags.includes(1)) return NONE;
    const out=[];
    let state=0, run=0;
    const emit=()=>{
      for(;run>=255;run-=255) out.push(255);
      out.push(run);
      run=0;
    };
    for(const flag of flags) {
      if(flag!==state) { emit(); state=flag; }
      run++;
    }
    emit();
    return Uint8Array.from(out);
  }

  /** One flag per canvas pixel, or null unless a non-empty mask covers the canvas exactly. */
  function unrle(mask) {
    const flags=new Uint8Array(W*H);
    let at=0, run=0, state=0;
    for(const byte of mask) {
      run+=byte;
      if(byte===255) continue;
      if(at+run>flags.length) return null;
      flags.fill(state,at,at+run);
      at+=run;
      run=0;
      state^=1;
    }
    return !mask.length || (at===flags.length && mask[mask.length-1]<255) ? flags : null;
  }

  const rgb565=(r,g,b)=>((r&248)<<8)|((g&252)<<3)|(b>>3);
  const rgb888=c=>[(c>>11)*255/31,(c>>5&63)*255/63,(c&31)*255/31].map(Math.round);

  /** The most common colour of the loop, if it covers enough of it to be a background. */
  function background(images) {
    const counts=new Uint32Array(65536);
    for(const px of images) for(let i=0;i<px.length;i+=4) counts[rgb565(px[i],px[i+1],px[i+2])]++;
    let top=0;
    for(let c=1;c<counts.length;c++) if(counts[c]>counts[top]) top=c;
    if(counts[top]<images.length*W*H*.08) return null;
    const sum=[0,0,0];
    for(const px of images) for(let i=0;i<px.length;i+=4) {
      if(rgb565(px[i],px[i+1],px[i+2])===top) for(let k=0;k<3;k++) sum[k]+=px[i+k];
    }
    const colour=sum.map(v=>Math.round(v/counts[top]));
    return colour.every(v=>v<12) ? [0,0,0] : colour;
  }

  /** Flag background pixels. Runs shorter than four in a row stay with the JPEG. */
  function flat(px,colour) {
    const flags=new Uint8Array(W*H);
    const near=i=>Math.abs(px[i]-colour[0])<=12 && Math.abs(px[i+1]-colour[1])<=12 &&
      Math.abs(px[i+2]-colour[2])<=12;
    for(let y=0;y<H;y++) {
      let start=0;
      for(let x=0;x<=W;x++) {
        if(x<W && near(4*(y*W+x))) continue;
        if(x-start>=4) flags.fill(1,y*W+start,y*W+x);
        start=x+1;
      }
    }
    return flags;
  }

  function canvas(width,height) {
    const element=document.createElement('canvas');
    element.width=width;
    element.height=height;
    return element;
  }
  const context=element=>element.getContext('2d',{willReadFrequently:true});

  /** Pull-push: spread the character's colours into the background so JPEG has no hard edge to ring on. */
  function bleeder(colour) {
    const levels=[canvas(W,H)];
    for(let w=W,h=H;w>1 || h>1;) {
      w=Math.ceil(w/2); h=Math.ceil(h/2);
      levels.push(canvas(w,h));
    }
    const pens=levels.map(context), base=pens[0];
    return (pixels,flags)=>{
      flags.forEach((flag,i)=>{ if(flag) pixels.data[4*i+3]=0; });
      base.putImageData(pixels,0,0);
      for(let i=1;i<levels.length;i++) {
        pens[i].globalCompositeOperation='copy';
        pens[i].drawImage(levels[i-1],0,0,levels[i].width,levels[i].height);
      }
      base.globalCompositeOperation='destination-over';
      for(const level of levels.slice(1)) base.drawImage(level,0,0,W,H);
      base.fillStyle='rgb('+colour+')';
      base.fillRect(0,0,W,H);
      return base.getImageData(0,0,W,H);
    };
  }

  D.mask={W,H,rle,unrle,background,flat,bleeder,canvas,context,rgb565,rgb888};
})();
