/** Print four 90 × 116 mm cards. Read the QR back from a raster of the finished PDF. */
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import qrcode from 'qrcode-generator';
import jsQR from 'jsqr';
import {html,studio} from './browser.mjs';

const site='https://domi.aguasiquique.cl/';
const file='../../output/pdf/domi-christmas.pdf';
mkdirSync('../../output/pdf',{recursive:true});

function symbol() {
  const qr=qrcode(0,'Q');
  qr.addData(site);
  qr.make();
  return qr.createSvgTag({cellSize:1,margin:4,scalable:true});
}

/** Import the exact seasonal tile without calling any sprite exporters. */
function rocco() {
  const script=`import json
from rocco_christmas import tile, PALETTE, build_frames
rows = tile("happy", 1, build_frames()["happy"][1][1])
print(json.dumps({"rows": ["".join(row) for row in rows], "colors": {k:"#"+v for k,v in PALETTE.items()}}))`;
  return JSON.parse(execFileSync('python3',['-B','-c',script],{cwd:'../pixelart'}));
}

async function compose({qr,dog,url}) {
  const $=s=>document.querySelector(s);
  const studio=await import('/tools/guide/studio.mjs');
  const scene=$('canvas');
  scene.width*=6;
  scene.height*=6;
  scene.getContext('2d').scale(6,6);
  const ink=D.postcardArt(scene);
  D.postcardScenes.cabin(ink);
  ink.oval(91,61,17,2,'#9db9db');
  ink.tile(75,20,dog.rows,dog.colors);
  ink.heart(107,12);
  ink.shine(22,11);
  ink.shine(62,10);
  $('.buttons img').src=studio.illustration('wake',3);
  $('.flip img').src=studio.illustration('velcro',2.9);
  $('.url').textContent=new URL(url).host;
  $('.code').innerHTML=qr;
  for(const a of document.querySelectorAll('a')) a.href=url;
  for(const article of document.querySelectorAll('article'))
    article.prepend(...Array.from({length:4},()=>document.createElement('i')));
  for(const side of ['left','right']) {
    $('.scan').insertAdjacentHTML('beforeend',
      '<svg class="spark '+side+'" viewBox="0 0 18 32"><path fill="currentColor" d="M8 0h2v6h6v2h-6v6H8V8H2V6h6zm-4 18h2v3h3v2H6v3H4v-3H1v-2h3zM14 28h3v3h-3z"/></svg>');
  }
  await Promise.all([...document.images].map(image=>image.decode()));
  await document.fonts.ready;
  return [...document.querySelectorAll('section')].map(s=>[
    s.className,Math.round(s.getBoundingClientRect().bottom-(s.querySelector('.tip')||s.lastElementChild).getBoundingClientRect().bottom)
  ]);
}

async function verify(page) {
  const png=execFileSync('pdftoppm',['-r','144','-png','-singlefile',file],{maxBuffer:8e6});
  const {data,width,height}=await page.evaluate(async src=>{
    const image=new Image();
    image.src='data:image/png;base64,'+src;
    await image.decode();
    const c=document.createElement('canvas').getContext('2d');
    const width=c.canvas.width=Math.ceil(image.width/2);
    const height=c.canvas.height=Math.ceil(image.height/2);
    c.drawImage(image,width-image.width,0);
    const pixels=c.getImageData(0,0,width,height).data;
    const data=[];
    for(let i=0;i<pixels.length;i+=32768) data.push(String.fromCharCode(...pixels.subarray(i,i+32768)));
    return {data:btoa(data.join('')),width,height};
  },png.toString('base64'));
  const decoded=jsQR(new Uint8ClampedArray(Buffer.from(data,'base64')),width,height);
  if(decoded?.data!==site) throw Error('The printed QR did not decode to '+site);
  console.log('PDF QR verified',decoded.data);
}

await studio(html+readFileSync('cards.html','utf8'),async page=>{
  const space=await page.evaluate(compose,{qr:symbol(),dog:rocco(),url:site});
  console.log('Bottom clearance in CSS pixels',space);
  if(space.some(([,gap])=>gap<13)) throw Error('Insufficient space inside the cut line');
  await page.pdf({path:file,preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
  await verify(page);
});
