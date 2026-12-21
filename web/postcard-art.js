/** Draw on a 120 × 68 grid, with two display pixels per step. */
D.postcardArt = (canvas,sheet) => {
  const pen=canvas.getContext('2d');
  pen.imageSmoothingEnabled=false;
  pen.scale(2,2);
  const ink='#482d49', cream='#fff4d5';
  const rect=(x,y,w,h,c)=>{
    pen.fillStyle=c;
    pen.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  };
  const dot=(x,y,c)=>rect(x,y,1,1,c);
  const sky=(...colors)=>colors.forEach((c,i)=>rect(0,68*i/colors.length,120,1+68/colors.length,c));
  function line(x,y,a,b,c,w=1) {
    const steps=Math.max(1,Math.abs(a-x),Math.abs(b-y));
    for(let i=0;i<=steps;i++) rect(x+(a-x)*i/steps,y+(b-y)*i/steps,w,w,c);
  }
  function oval(x,y,rx,ry,c) {
    for(let j=-ry;j<=ry;j++) {
      const n=Math.floor((rx+.3)*Math.sqrt(1-(j/(ry+.3))**2));
      rect(x-n,y+j,n*2+1,1,c);
    }
  }
  function box(x,y,w,h,c,r=2) {
    rect(x+r,y,w-2*r,h,c);
    rect(x,y+r,w,h-2*r,c);
    if(r>1) rect(x+1,y+1,w-2,h-2,c);
  }
  function tile(x,y,rows,colors,s=1) {
    rows.forEach((row,j)=>[...row].forEach((k,i)=>{
      if (k!=='.') rect(x+i*s,y+j*s,s,s,colors[k]);
    }));
  }
  function rocco(row,frame,x,y) {
    pen.drawImage(sheet,32*frame,32*row,32,32,x,y,32,32);
  }
  function shine(x,y,c=cream) {
    rect(x-2,y,5,1,c);rect(x,y-2,1,5,c);
  }
  function heart(x,y,c='#ed466b',s=1) {
    tile(x,y,['.rr.rr.','rwrrrrr','rrrrrrr','.rrrrr.','..rrr..','...r...'],{r:c,w:cream},s);
  }
  function cloud(x,y,c=cream) {
    oval(x,y,7,3,c);oval(x+6,y-2,6,4,c);oval(x+12,y,5,3,c);
    rect(x-10,y+2,31,2,c); rect(x-14,y+3,3,1,c);
  }
  function stars(color=cream,top=16) {
    for(let i=0;i<65;i++) dot((7+i*53)%120,top+(i*i*3+i*13+17)%(47-top),color);
    for(const [x,y] of [[5,19],[31,26],[85,21],[111,27],[102,37],[42,36]]) shine(x,y,color);
  }
  function ridge(base,amp,c,shift=0) {
    for(let x=0;x<120;x++) {
      const y=base+amp*(Math.sin((x+shift)*.124)*.6+Math.sin((x+shift)*.067)*.4);
      rect(x,y,1,68,c);
    }
  }
  function pine(x,y,n,c,light) {
    rect(x-1,y-n,3,n,c);
    for(let j=0;j<3;j++) {
      const start=y-n+j*4;
      for(let k=0;k<n/2;k++) {
        const r=Math.floor(k*.55);
        rect(x-r,start+k,2*r+1,1,k<3?light:c);
      }
    }
  }
  function water(y,c,light,gold,sun=60) {
    rect(0,y,120,68,c);
    for(let j=0;j<90;j++) rect((j*43)%120,y+(j*7)%23,2+j%6,1,light);
    for(let j=1;j<68-y;j+=2) rect(sun-j%7-1,y+j,j%10+3,1,gold);
  }
  function flower(x,y,c) {
    rect(x,y,1,5,'#457750');rect(x-2,y+2,2,1,'#55934e');
    rect(x-2,y,5,1,c);rect(x-1,y-1,3,3,c);dot(x,y,'#ff9c39');
  }
  function lawn(y) {
    rect(0,y,120,68,'#83be62');rect(0,y,120,3,'#cce873');
    for(let i=0;i<95;i++) rect((i*47)%119,y+1+i%(68-y),2+i%4,1,i%2?'#b6db66':'#64a259');
    for(let i=0;i<17;i++) {
      const x=(i*37)%120;
      if(x<38 || x>84) flower(x,y+3+(i*7)%(65-y),[cream,'#ff86a2','#ffda5f'][i%3]);
    }
  }
  function blossom(x,y) {
    line(x-1,y,x-4,y-24,'#8e5156',4);line(x-2,y-8,x+9,y-23,'#8e5156',2);
    for(const [a,b,r] of [[0,0,14],[11,-4,9],[-10,-3,11],[1,-11,12]]) {
      oval(x+a,y-24+b,r,r-3,'#ba5680');
      oval(x+a,y-27+b,r,r-3,'#f4789a');
      oval(x+a,y-29+b,r-1,r-4,'#ffa5b4');
      for(let j=0;j<10;j++) rect(x+a-r+2+(j*7)%(r*2-3),y-31+b-j%5,3,2,'#ffd0c7');
    }
  }
  function bunting() {
    for(let x=0;x<120;x++) {
      const y=15+Math.round(5*Math.sin(x*Math.PI/120));
      dot(x,y,ink);
      if(x%12!==6) continue;
      for(let j=0;j<6;j++) {
        const r=3-Math.floor(j*.65);
        rect(x-r,y+1+j,2*r+1,1,['#ed516b','#ffc64a','#4cbbb0','#9c76d2'][Math.floor(x/12)%4]);
      }
    }
  }
  function gingham(c,shade,accent) {
    sky(c);
    for(let x=0;x<120;x+=12) rect(x,0,6,68,shade);
    for(let y=0;y<68;y+=12) {
      rect(0,y,120,6,shade);
      for(let x=0;x<120;x+=12) rect(x,y,6,6,accent);
    }
  }
  function moon(x,y,r,c) {
    for(let j=-r;j<=r;j++) for(let i=-r;i<=r;i++) {
      if(i*i+j*j<=(r+.3)**2 && (i-4)**2+(j+3)**2>(r-.7)**2) dot(x+i,y+j,c);
    }
  }
  function envelope(x,y) {
    box(x,y,34,23,ink);box(x+1,y+1,32,21,'#ffb7a6',1);
    for(let i=0;i<14;i++) rect(x+2+i,y+1+i,30-i*2,1,cream);
    for(const sign of [-1,1]) {
      line(x+17,y+12,x+17+sign*15,y+2,'#a64c61');
      line(x+17+sign*5,y+10,x+17+sign*15,y+20,'#db7c7c');
    }
    heart(x+10,y+7,'#ed466b',2);
  }
  return {rect,dot,sky,line,oval,box,tile,rocco,shine,heart,cloud,stars,ridge,pine,water,flower,lawn,
    blossom,bunting,gingham,moon,envelope,ink,cream};
};
