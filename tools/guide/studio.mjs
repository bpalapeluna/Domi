/** Offline studio. Render the rigid 3D assembly, then project button cues onto the frame. */
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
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
const scene=new T.Scene(), camera=new T.OrthographicCamera(-50,50,30,-30,1,480);
camera.position.z=190;
const rig=group(scene), model=build(rig,texture);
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
  if(cards[key]) {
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

function ring({target,progress}) {
  const [x,y]=project(target);
  const arc=(r,size,color,part=1)=>{
    frame.lineWidth=size;frame.strokeStyle=color;
    frame.beginPath();frame.arc(x,y,r,-Math.PI/2,(part*2-.5)*Math.PI);frame.stroke();
  };
  arc(51,15,'#412844');arc(51,8,'#fff9e4');arc(51,9,'#ff4871',progress);
  arc(42,4,'#ff4871');
}

function pinch() {
  for(const [part,x,z,sign] of [[model.hinge,6,-3.4,1],[model.clip,30,-1.5,-1]]) {
    const [a,b]=project(part,x,0,z);
    frame.save();frame.translate(a,b-sign*14);frame.scale(1,sign);
    frame.beginPath();
    for(const [u,v] of [[0,0],[26,-26],[10,-26],[10,-52],[-10,-52],[-10,-26],[-26,-26]]) frame.lineTo(u,v);
    frame.closePath();frame.lineWidth=7;frame.strokeStyle='#452d44';frame.stroke();
    frame.fillStyle='#ff8098';frame.fill();frame.restore();
  }
}

function label(text) {
  frame.font='850 41px Nunito';
  const w=frame.measureText(text).width+66;
  frame.fillStyle='#40283f'; frame.beginPath();frame.roundRect((width-w)/2,568,w,79,24);frame.fill();
  frame.fillStyle='#fff8e8'; frame.textAlign='center'; frame.fillText(text,width/2,622);
}

export function render(name,t,still=false) {
  const view=position(model,rig,camera,name,t);
  screen(view);
  renderer.render(scene,camera);
  sky();
  frame.drawImage(renderer.domElement,0,0);
  if(view.target) ring(view);
  if(view.press) pinch();
  label(view.cue);
  return frame.canvas.toDataURL('image/jpeg',still ? .95 : .975).split(',')[1];
}
export {timings};

/** Print without a video caption or backdrop, keeping the full render resolution. */
export function illustration(step,time) {
  const view=position(model,rig,camera,step,time);
  screen(view);
  renderer.render(scene,camera);
  return renderer.domElement.toDataURL('image/png');
}
