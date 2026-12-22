/** Offline studio. Render the rigid 3D assembly, hand and portrait at the same scale. */
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {finger} from './finger.mjs';
import {portrait} from './portrait.mjs';
import {build,group} from './model.mjs';
import {position,timings} from './motion.mjs';

const width=1120,height=672;
function context(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas.getContext('2d');
}
const frame=context(width,height), panel=context(480,270);
const texture=new T.CanvasTexture(panel.canvas);
texture.colorSpace=T.SRGBColorSpace;
texture.anisotropy=4;
const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,30,-30,1,700);
camera.position.z=300;
const rig=group(scene), model=build(rig,texture);
const poseHand=finger(rig), poseHead=portrait(scene);
const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
renderer.setSize(width,height);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
rig.traverse(item=>{if(item.isMesh) item.castShadow=item.receiveShadow=true;});
const generator=new T.PMREMGenerator(renderer);
scene.environment=generator.fromScene(new RoomEnvironment(),.025).texture;
scene.environmentIntensity=.5;
function light(color,energy,x,y,z) {
  const lamp=new T.DirectionalLight(color,energy);
  lamp.position.set(x,y,z);
  if(z===5) {
    lamp.castShadow=true;
    lamp.position.multiplyScalar(10);
    Object.assign(lamp.shadow.camera,{top:55,bottom:-55,left:-55,right:55,near:5,far:160});
    lamp.shadow.camera.updateProjectionMatrix();
    lamp.shadow.mapSize.set(2048,2048);
    lamp.shadow.normalBias=.065;
  }
  scene.add(lamp);
}
light(0xffeedf,1.85,-4,6,5);
light(0xffe6cd,2.15,3,4,-6);
light(0xc3dfff,1.05,-2,-6,-3);

const idle=new Image();
idle.src='/assets/rocco_christmas/states.png';
const data=await (await fetch('/assets/rocco_christmas/play.gif')).arrayBuffer();
const decoder=new ImageDecoder({type:'image/gif',data});
await Promise.all([idle.decode(),document.fonts.load('700 42px Pixel'),document.fonts.load('850 36px Nunito')]);
const play=[];
for(let i=0;i<70;i++) {
  const {image}=await decoder.decode({frameIndex:i+25});
  play.push(await createImageBitmap(image)); image.close();
}
decoder.close();
const cards={};
for(const key of ['battery','reading']) {
  const art=context(240,135);
  D.postcardScenes[key](D.postcardArt(art.canvas));
  cards[key]=art.canvas;
}

function words(text,y,size,ink) {
  panel.fillStyle=ink;
  panel.textAlign='center';
  panel.font='700 '+size+'px Pixel';
  panel.fillText(text,240,y);
}

/** Use the simulated Christmas panel, the actual play frames and the factory backgrounds. */
function screen({screen:key,play:time}) {
  const c=panel;
  c.imageSmoothingEnabled=false;
  c.fillStyle='#11141e';
  c.fillRect(0,0,480,270);
  if(key==='Domi') {
    c.fillStyle='#ffe2d2'; c.fillRect(0,0,480,270);
    words('Domi',185,160,'#642748');
    c.fillStyle='#ee4a63';
    for(const [i,w] of [3,4,4,3,2,1].entries()) {
      c.fillRect(240-w*8,20+i*8,w*16,8);
      if(i<1) { c.fillStyle='#ffe2d2';c.fillRect(232,20+i*8,16,8); c.fillStyle='#ee4a63'; }
    }
  } else if(cards[key]) {
    c.drawImage(cards[key],0,0,480,270);
    if(key==='battery') words('85%',153,76,'#183c3a');
    else words('En mi mundo',49,48,'#fff2c8');
  } else if(['Comer','Jugar','Pasear','Dormir','Curar','Mensajes'].includes(key)) {
    c.drawImage(idle,0,0);
    if(key!=='Comer') {
      c.fillStyle='#ffd065'; c.fillRect(275,205,194,37);
      c.save(); c.translate(132,0);
      words(key,234,31,'#20213b'); c.restore();
    }
    if(time>=0 && time<2.8) c.drawImage(play[Math.floor(time*25)],0,0,480,270);
  } else if(key) words(key,151,46,'#fffef1');
  texture.needsUpdate=true;
}

function sky() {
  const g=frame.createLinearGradient(0,0,0,height);
  g.addColorStop(0,'#9dd9fa'); g.addColorStop(.64,'#c4ecff'); g.addColorStop(1,'#ffefd8');
  frame.fillStyle=g; frame.fillRect(0,0,width,height);
  for(const [x,y,r] of [[65,92,7],[196,53,4],[844,68,6],[1019,182,5],[97,490,4],[996,533,8],[850,603,4]]) {
    frame.fillStyle='#fffce1';
    frame.fillRect(x-r*2,y,r*5,r); frame.fillRect(x,y-r*2,r,r*5);
    frame.fillStyle='#ffffff'; frame.fillRect(x+5*r,y+4*r,r,r);
  }
  frame.save();
  frame.translate(width*.5,546);frame.scale(1,.108);
  const shade=frame.createRadialGradient(0,0,0,0,0,422);
  shade.addColorStop(0,'#49345149');shade.addColorStop(1,'#49345100');
  frame.fillStyle=shade;frame.fillRect(-430,-430,860,860);frame.restore();
}

function project(part,x=0,y=0,z=0) {
  const p=new T.Vector3(x,y,z).applyMatrix4(part.matrixWorld).project(camera);
  return [(1+p.x)*width/2,(1-p.y)*height/2];
}

/** Magnify the same live pixels so the upside-down name reads even on a phone. */
function detail({profile,wrong,approach}) {
  if(approach>.01) return;
  const [x,y]=project(rig,-5.13,0,3.32);
  const tx=560+profile*314,ty=221;
  frame.save();
  frame.strokeStyle='#40283f';frame.lineWidth=6;
  frame.beginPath();frame.moveTo(x+profile*(26*width*camera.zoom/100),y);frame.lineTo(tx-profile*182,y);
  frame.lineTo(tx,ty);frame.stroke();
  frame.translate(tx,ty);
  frame.fillStyle='#40283f';
  frame.beginPath();frame.roundRect(-160,-98,320,196,24);frame.fill();
  frame.rotate(wrong?Math.PI:0);
  frame.drawImage(panel.canvas,-144,-81,288,162);
  frame.rotate(wrong?-Math.PI:0);
  frame.translate(128,87);
  frame.beginPath();frame.arc(0,0,39,0,2*Math.PI);
  frame.fillStyle=wrong?'#bf2844':'#207452';frame.fill();
  frame.strokeStyle='#fff8e8';frame.stroke();frame.lineCap='round';frame.lineWidth=10;
  frame.beginPath();
  if(wrong) {
    frame.moveTo(-13,-13);frame.lineTo(13,13);frame.moveTo(13,-13);frame.lineTo(-13,13);
  } else {
    frame.moveTo(-17,1);frame.lineTo(-4,13);frame.lineTo(18,-13);
  }
  frame.stroke();frame.restore();
}

function label(text,hold) {
  frame.font='850 41px Nunito';
  const w=frame.measureText(text).width+66;
  frame.fillStyle='#40283f'; frame.beginPath();frame.roundRect((width-w)/2,568,w,79,24);frame.fill();
  if(hold!=null) {
    frame.fillStyle='#916579';frame.fillRect((width-w)/2+27,632,w-54,7);
    frame.fillStyle='#ffbf6a';frame.fillRect((width-w)/2+27,632,(w-54)*hold,7);
  }
  frame.fillStyle='#fff8e8'; frame.textAlign='center'; frame.fillText(text,width/2,622);
}

export function render(name,t,still=false) {
  const view=position(model,rig,camera,name,t);
  poseHead(view); poseHand(view);
  screen(view);
  renderer.render(scene,camera);
  sky();
  frame.drawImage(renderer.domElement,0,0);
  if(view.profile) detail(view);
  label(view.cue,view.hold);
  return frame.canvas.toDataURL('image/jpeg',still ? .95 : .975).split(',')[1];
}
export {timings};

/** Print without a video caption or backdrop, keeping the full render resolution. */
export function illustration(step,time) {
  const view=position(model,rig,camera,step,time);
  poseHead(view); poseHand(view);
  screen(view);
  renderer.render(scene,camera);
  return renderer.domElement.toDataURL('image/png');
}
