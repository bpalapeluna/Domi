/** Draw the title from letter tiles, with a two-tone edge and a stepped shadow. */
(() => {
  const glyphs = {
    P:['111111110','111111111','111000111','111000111','111000111','111111111','111111110','111000000','111000000','111000000','111000000'],
    a:['01111110','01111111','00000111','01111111','11100111','11100111','11111111','01111011'],
    r:['1101111','1111111','1111000','1110000','1110000','1110000','1110000','1110000'],
    D:['111111100','111111110','111001111','111000111','111000111','111000111','111000111','111000111','111001111','111111110','111111100'],
    o:['01111110','11111111','11100111','11100111','11100111','11100111','11111111','01111110'],
    m:['11011101110','11111111111','11101110111','11101110111','11101110111','11101110111','11101110111','11101110111'],
    i:['111','111','000','000','111','111','111','111','111','111','111'],
  };
  const logo = D.$('.logo');
  const dots = [];
  let left=4;
  for (const letter of 'Para Domi') {
    const glyph=glyphs[letter];
    if (!glyph) { left+=4; continue; }
    glyph.forEach((row,i) => [...row].forEach((v,x) => {
      if (v==='1') dots.push([left+x,3+i+11-glyph.length]);
    }));
    left+=glyph[0].length+2;
  }
  logo.width = (left+2)*2;
  logo.height = 40;
  const pen = logo.getContext('2d');
  function layer(offset,radius,color) {
    for (const [x,y] of dots) {
      pen.fillStyle = typeof color==='function' ? color(y) : color;
      pen.fillRect(2*x-radius,2*y+offset-radius,2+radius*2,2+radius*2);
    }
  }
  layer(5,4,'#fff5da');layer(0,4,'#fff5da');
  layer(5,3,'#59304e');layer(0,3,'#59304e');
  layer(4,1,'#a24863');layer(1,1,'#4c2c48');
  layer(2,0,'#fa7187');layer(1,0,'#ffacac');
  layer(0,0,y=>y<9?'#fffef3':y<12?'#ffe4d2':'#ffc5bc');

  const petals = D.$('.petals');
  for (let i=0; i<17; i++) {
    const petal = D.h('i', {});
    petal.style.left=(i*37%100)+'%';
    petal.style.animationDelay=-(i*2.7)+'s';
    petal.style.animationDuration=9+i%6+'s';
    petals.append(petal);
  }
  const pup=D.$('.pup');
  let reset;
  pup.onclick=() => {
    clearTimeout(reset);
    pup.classList.add('happy');
    reset=setTimeout(()=>pup.classList.remove('happy'),1750);
  };
  const letter=D.$('#letter'), pairing=D.$('#pairing'), guide=D.$('#guide');
  for (const button of document.querySelectorAll('.letter,.brand'))
    button.onclick=()=>letter.showModal();
  D.$('.help').onclick=()=>guide.showModal();
  D.$('#pair').onclick=()=>pairing.showModal();
  D.$('.btn',guide).onclick=()=>{guide.close();pairing.showModal();};
  for (const dialog of [letter,pairing,guide]) {
    D.$('.dismiss',dialog).onclick=()=>dialog.close();
    dialog.onclick=event=>{
      if (event.target!==dialog) return;
      const rect=dialog.getBoundingClientRect();
      if (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) dialog.close();
    };
  }
  D.$('#try').onclick=D.trial.enter;
})();
