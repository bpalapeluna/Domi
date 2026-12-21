/** A pixel landscape drawn once per viewport size. Coordinates are in virtual pixels. */
(() => {
  const canvas = document.querySelector('#meadow');
  const ctx = canvas.getContext('2d', {alpha:false});
  let width, height, seed;
  const rand = () => (seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296;
  const pick = list => list[Math.floor(rand() * list.length)];
  const px = (x,y,w,h,c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function oval(x,y,rx,ry,color) {
    const n = Math.round(ry);
    for (let i=-n; i<=n; i++) {
      const half = Math.floor(rx * Math.sqrt(1-(i/(n+.4))**2));
      px(x-half,y+i,half*2+1,1,color);
    }
  }
  function stroke(x,y,a,b,r,c) {
    const n = Math.ceil(Math.hypot(a-x,b-y));
    for (let i=0;i<=n;i++) oval(x+(a-x)*i/n,y+(b-y)*i/n,r,r,c);
  }
  function sky() {
    const air = ctx.createLinearGradient(0,0,0,height*.56);
    air.addColorStop(0,'#69bcf9');
    air.addColorStop(.55,'#a5e5ff');
    air.addColorStop(.92,'#fff2d8');
    px(0,0,width,height,air);
    for (let i=0;i<width/4;i++) {
      const y=rand()*height*.44;
      px(rand()*width,y,2+rand()*13,1,'#ffffff32');
    }
  }
  /** Layered, sunlit cloud banks. Keep the headline area open. */
  function cloud(x,y,s) {
    const lobes = [[-29,1,10],[-21,-3,9],[-12,-6,10],[-6,-9,12],[4,-8,11],[15,-4,9],[24,0,7],[31,2,5]];
    const bunch=lobes.map(([dx,dy,r])=>[x+dx*s,y+dy*s,r*s,r*s*(.65+rand()*.55)]);
    for(const [offset,color] of [[0,'#c0dcfa'],[2,'#ffebda'],[4,'#fffdf0']]) {
      for(const [a,b,w,h] of bunch) oval(a,b-offset*s,w*1.24,h,color);
    }
    for (let i=0;i<36;i++) {
      const dx=(rand()-.5)*86*s;
      px(x+dx,y+(rand()*9-2)*s,(1+rand()*7)*s,1,pick(['#fff7e7','#ffebda','#fffdf0']));
    }
  }
  function hills(base,amp,color,shade,snow) {
    let jitter=0;
    for(let x=0;x<width;x++) {
      jitter=jitter*.92+rand()-.5;
      const d = x+base*612;
      const ridge = Math.abs(Math.sin(d*.036)+.55*Math.sin(d*.076)+.29*Math.sin(d*.19));
      const y = Math.round(height*base-amp*ridge+jitter);
      const light = Math.cos(d*.036)*Math.sin(d*.036) > -.1;
      px(x,y,1,height,light ? color : shade);
      if(snow && ridge>1.1) px(x,y,1,Math.ceil((ridge-1.1)*5+rand()*2),light ? '#fff8e7' : '#d3e0ff');
    }
  }
  function lake() {
    const edge = height*.55;
    px(0,edge,width,height,'#75cede');
    px(0,edge,width,1,'#dbfff4');
    for(let i=0;i<width*.6;i++) {
      px(rand()*width,edge+rand()*height*.07,1+rand()*9,1,pick(['#a0ebf1','#cbffff','#59bcd5','#fffbd2']));
    }
  }
  const greens=['#327174','#44896c','#65aa60','#9acc63','#d3e96c'];
  const pinks=['#934575','#c05883','#eb7798','#ff98ac','#ffb8c1','#ffe3cb'];
  /** Uneven scallops with pockets of darker leaves and small light catches. */
  function leaves(cx,cy,r,palette) {
    for (let layer=0;layer<palette.length;layer++) {
      const t=layer/(palette.length-1), y=cy+r*(.28-t*.94);
      const size=r*(1.08-t*.4);
      const color=palette[layer];
      for(let i=0;i<19;i++) {
        const a = (rand()-.5)*1.8, b=rand()*.54-.3;
        const x=cx+a*size, h=y+b*size-Math.sqrt(1-a*a)*r*.12;
        const s=(.15+rand()*.25)*size;
        oval(x,h,s,s*.87,color);
        for(let k=0;k<10;k++) {
          const dx=(rand()-.5)*s*3.2, dy=(rand()-.5)*s*2.8;
          px(x+dx,h+dy,1+rand()*1.7,1,color);
        }
      }
    }
  }
  function woodland() {
    for(let i=0;i<width;i+=3+rand()*4) {
      const y=height*.55, n=2+rand()*6;
      oval(i,y-n/2,n*.77,n*.65,'#54a6a0');
      oval(i,y-n*.81,n*.67,n*.46,'#88c5a4');
      px(i-1,y-2,2,2,'#4798a0');
    }
    lake();
    for (const edge of [0,width]) {
      for(let j=0;j<width*.29;j+=7) {
        const x=edge ? width-j : j;
        const y=height*.59-9+21*j/width;
        leaves(x,y,7+rand()*5,greens);
      }
    }
  }
  function grass() {
    for(let x=0;x<width;x++) {
      const y=height*.603-7*Math.cos(6.28*x/width)+Math.sin(x*.08);
      px(x,y,1,height,'#7bc75d');
      px(x,y+1,1,3,'#d4ec76');
      px(x,y+4,1,9,'#b6e46a');
      px(x,y+13,1,14,'#a3d960');
    }
    for(let i=0;i<width*1.4;i++) {
      const d=rand(), x=rand()*width;
      px(x,(.64+.36*d)*height,rand()*12+2,rand()*2+1,d>.48 ? '#8dd35b' : '#bae562');
    }
  }
  function fence(length,y) {
    for (const offset of [0,6]) {
      for (let x=0;x<length;x++) {
        const b=y+offset+Math.floor(x*.05);
        px(x,b,1,5,'#854d4b'); px(x,b,1,4,'#cc7952'); px(x,b,1,1,'#ffe19b');
      }
    }
    for(let x=9;x<length;x+=19) {
      const b=y+Math.floor(x*.05)-5;
      px(x-1,b+1,7,20,'#884b4e');px(x,b,5,20,'#874347');
      px(x,b+1,4,17,'#df9162');px(x,b+1,2,17,'#ffbe77');
      px(x,b,5,2,'#ffda94');px(x+2,b+6,1,1,'#864244');
      oval(x+1,b+19,6,2,'#60b552');
    }
  }
  function cherry(x,y,r) {
    const trunk=['#573650','#89435a','#ac5b63','#e2896e'];
    const limb=(a,b,c,d,w) => {
      for(let i=0;i<4;i++) stroke(x+a*r+i,y+b*r,x+c*r+i,y+d*r,w*r*(1-i*.26),trunk[i]);
    };
    limb(.03,0,-.14,-1.42,.22);
    limb(-.08,-.87,.46,-1.46,.125);
    limb(.45,-1.46,1.2,-1.75,.076);
    limb(.53,-1.45,.73,-2.2,.06);
    limb(0,-.33,.35,.04,.08);
    for(const [a,b,s] of [[1.24,-1.9,.51],[.4,-1.93,.7],[-.3,-1.54,.6],[.9,-2.48,.57],[.1,-2.64,.9]]) {
      leaves(x+r*a,y+r*b,r*s,pinks);
    }
  }
  const flowers=[['#fffdf0','#ffae46'],['#ffe55d','#e87a39'],['#ff809b','#fff4ca'],['#fff9de','#ffcc46']];
  function bloom(x,y,s) {
    const [petal,center]=pick(flowers);
    px(x,y,1,3*s,'#439657');
    px(x-2*s,y+2*s,2*s,s,'#439657');
    px(x+s,y+s,2*s,s,'#57ac4f');
    px(x-s,y-s*2,2*s,4*s,'#d38979');
    px(x-2*s,y-s,4*s,2*s,petal);
    px(x-s,y-s*2,2*s,s*3,petal);
    px(x-1,y-1,2,s+1,center);
  }
  function field() {
    for(let i=0;i<width*4;i++) {
      const x=rand()*width, t=rand(), y=height*(.64+.36*t);
      if(Math.abs(x-width/2)<width*.30 && t<.77 && rand()<.8) continue;
      const c=pick(['#68bb55','#d6ea73','#a6db60','#66b958','#e4ed80']);
      px(x,y,2+t*2,1,c);px(x+1,y-1,1,1,c);
      if (rand()<.2) px(x,y,1+rand()*2,1,pick(flowers)[0]);
    }
    for (const side of [1,-1]) {
      ctx.save();
      if(side<0){ctx.translate(width,0);ctx.scale(-1,1);}
      const r=Math.min(width*.13,height*.188);
      fence(width*(side===1?.28:.24),height*.64);
      cherry(r*.22,height*.716,r*(side===1?1:.81));
      for(let i=0;i<width*.145;i+=8) leaves(i,height*.73+rand()*7,8+rand()*8,greens);
      for(let i=0;i<width*.115;i++) {
        const x=rand()*Math.min(width*.31,Math.max(width*.16,width*.5-38));
        bloom(x,height*(.7+rand()*.29),pick([1,1,1,2]));
      }
      for(let i=0;i<width*.55;i+=8) leaves(i,height*.94+Math.sin(i*.19)*3+Math.min(i/width,.4)*height*.21,12+rand()*9,greens);
      for(let i=0;i<width*.11;i++) {
        const x=rand()*width*.46;
        bloom(x,height*(.87+x/width*.22+rand()*.09),pick([1,1,2]));
      }
      ctx.restore();
    }
  }
  function paint() {
    const scale=Math.max(2,Math.min(6,Math.round(canvas.clientHeight/236),Math.floor(canvas.clientWidth/125)));
    width=canvas.width=Math.max(1,Math.floor(canvas.clientWidth/scale));
    height=canvas.height=Math.max(1,Math.floor(canvas.clientHeight/scale));
    seed=322;
    sky();
    const zoom=Math.min(width/194,1);
    cloud(width*.08,height*.18,.85*zoom);cloud(width*.91,height*.19,zoom);
    cloud(width*.24,height*.39,.7*zoom);cloud(width*.76,height*.43,.65*zoom);
    hills(.515,10,'#abc6f2','#92afe0',true);
    hills(.54,6,'#82b8d6','#75a9c9',false);
    woodland();grass();field();
  }
  new ResizeObserver(paint).observe(canvas);
})();
