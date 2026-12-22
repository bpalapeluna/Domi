/** Hand-built, approximately millimetre-scale model. The screen faces +Z, USB is +X. */
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function group(parent,x=0,y=0,z=0) {
  const object=new T.Group();
  parent.add(object);
  object.position.set(x,y,z);
  return object;
}

function surface(color,metalness=0,roughness=.47) {
  return new T.MeshStandardMaterial({color,metalness,roughness});
}
const steel=surface(0xbabac1,.96,.145), gold=surface(0xf9cf76,.79,.28);
const graphite=surface(0x14151b,.2), ivory=surface(0xfff2d3), rubber=surface(0x22212a);
const amber=surface(0xffbb1c,.52,.26), brass=surface(0xe1a748,.84,.3);

function mesh(parent,geometry,material,x,y,z) {
  const item=new T.Mesh(geometry,material);
  parent.add(item);
  item.position.set(x,y,z);
  return item;
}

function box(parent,m,x,y,z,w,h,d,r=0) {
  const shape=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d);
  return mesh(parent,shape,m,x,y,z);
}

function disk(parent,m,x,y,z,r,d) {
  const body=mesh(parent,new T.CylinderGeometry(r,r,d,32),m,x,y,z);
  body.rotation.x=Math.PI/2;
  return body;
}

function wire(parent,color,points,radius) {
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  mesh(parent,new T.TubeGeometry(curve,48,radius,8,false),surface(color,.08),0,0,0);
}

function label(parent,text,x,y,z,w,h,angle=0) {
  const page=document.createElement('canvas');
  page.width=384; page.height=96;
  const c=page.getContext('2d');
  c.fillStyle='#faf7ee'; c.fillRect(0,0,384,96);
  c.fillStyle='#17161c'; c.font='74px monospace'; c.textAlign='center'; c.fillText(text,192,76);
  const map=new T.CanvasTexture(page);
  map.colorSpace=T.SRGBColorSpace;
  const item=mesh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z);
  item.rotation.z=angle;
  return item;
}

/** Tactile switch, tin bracket, solder joints and moving cream actuator. */
function button(parent,y) {
  const part=group(parent,22.4,y,.65);
  box(part,rubber,0,0,.65,5.4,4,1.3,.32);
  box(part,steel,0,0,1.33,5.25,3.94,.32,.14);
  for(const x of [-2,2]) for(const dy of [-1.55,1.55])
    disk(part,graphite,x,dy,1.53,.23,.09);
  return box(part,surface(0xffdc93),0,0,1.98,3.2,2.55,1.35,.62);
}

function port(parent) {
  box(parent,steel,24.1,0,2.38,7.25,8.85,3.55,1.04);
  box(parent,graphite,27.55,0,2.38,.45,8.05,2.89,.21);
  box(parent,rubber,27.85,0,2.38,.22,6.24,.56,.1);
  for (let j=-4;j<=4;j++) box(parent,brass,27.97,j*.53,2.45,.05,.24,.21);
  for(const y of [-2.1,2.1]) {
    box(parent,graphite,25.16,y,4.17,1.68,.61,.06);
    box(parent,graphite,22.55,y,4.17,.54,1.18,.06);
  }
  const cable=group(parent,28,0,2.38);
  box(cable,steel,3.2,0,0,6.4,7.8,2.7,.85);
  box(cable,ivory,12.4,0,0,12.2,10,5.8,1.55);
  box(cable,ivory,20,0,0,4.4,4.3,4.3,1.94);
  wire(cable,0xfff5e6,[[21,0,0],[29,0,0],[40,-1,0],[60,-9,4]],1.57);
  return cable;
}

function circuits(parent) {
  box(parent,graphite,0,0,0,51.4,25.4,1.36,.58);
  for(const y of [-11.35,11.35]) for(let j=0;j<12;j++) {
    const x=-18.1+2.54*j;
    for(const sign of [-1,1]){
      disk(parent,gold,x,y,sign*.695,.86,.06);
      disk(parent,graphite,x,y,sign*.74,.61,.07);
      box(parent,ivory,x,y*.873,sign*.704,.47,.32,.05);
    }
  }
  for (let i=0;i<32;i++) {
    const x=13.85+i%4*1.64, y=-10.7+Math.floor(i/4)*3;
    const side=i%3?1:-1;
    box(parent,steel,x,y,side*.94,.9,1.6,.57);
    box(parent,i%6?rubber:brass,x,y,side*1,.96,.88,.63);
  }
  box(parent,graphite,15.94,0,1.39,3.8,6.5,1.45,.23);
  box(parent,ivory,14.65,11.8,1.38,4.42,1.8,1.38,.25);
  box(parent,steel,19,0,-1,7.3,7.3,.6,.21);
  box(parent,rubber,19,0,-1.52,6.85,6.85,.58,.28);
  label(parent,'TTGO',-22.87,0,.702,12.45,4.27,Math.PI/2);
  label(parent,'LILYGO',-23.55,0,-.72,21.4,3.62,-Math.PI/2).rotation.x=Math.PI;
}

/** Woven pads share a contact plane. Only the shorter pad moves with the clamp. */
function pad(parent,x,z,w,sign) {
  box(parent,rubber,x,0,z,w,8.55,1.55,.31);
  const count=Math.floor(w/.65);
  const weave=new T.InstancedMesh(new T.TorusGeometry(.27,.107,5,10),rubber,count*13);
  const pose=new T.Object3D();
  for(let i=0;i<count*13;i++) {
    const row=Math.floor(i/count);
    pose.position.set(x-w/2+.45+(i%count)*.65,row*.63-3.8,z+sign*.73);
    pose.rotation.set(1.25,.22,row%2?.25:-.25);
    pose.updateMatrix();
    weave.setMatrixAt(i,pose.matrix);
  }
  parent.add(weave);
}

function battery(parent) {
  box(parent,surface(0xbba89b),-3.8,0,-1.86,33,10.8,2.34,.64);
  box(parent,amber,-3.8,0,-6.63,37.2,13.34,7.73,1.65);
  box(parent,gold,-4.2,0,-6.46,37.55,10.38,5.12,1.56);
  for(const x of [-20.5,12.96]) box(parent,amber,x,0,-6.57,3.72,13.52,7.89,1.18);
  box(parent,graphite,14.77,0,-7.44,.8,9.16,2.4,.23);
  wire(parent,0xf22c44,[[14,3,-7.65],[16,3,-6.7],[17,-1,-5],[17,3,-3],[17,4.6,-1]],.39);
  wire(parent,0x262026,[[14,-4,-7.9],[16,-4,-6.3],[18,-3,-4],[19,-4.6,-1]],.4);
  pad(parent,-4,-11.22,33,-1);
}

/** Slotted steel jaws. A spring and axle connect the mobile lever to the base. */
function clamp(parent) {
  const clip=group(parent,-4,0,-12.5);
  pad(clip,0,-.85,25,1);
  const rail=group(clip,0,0,-1.88);
  for (const y of [-3.4,3.4]) box(rail,steel,9.6,y,0,47,1.9,.59,.26);
  box(rail,steel,-12.8,0,0,2.4,8.45,.64,.26);
  box(rail,steel,15.8,0,0,6.7,8.45,.62,.25);
  box(rail,steel,32,0,0,2.1,8.45,.62,.23);
  for(const y of [-3.38,3.38]) {
    box(rail,steel,24.4,y,-2,4.35,.74,4.27,.32);
    disk(rail,steel,24.4,y,-2.96,1.9,1.04).rotation.x=0;
    disk(rail,graphite,24.4,Math.sign(y)*3.94,-2.96,.87,.16).rotation.x=0;
  }
  disk(rail,steel,24.4,0,-2.96,.82,8.3).rotation.x=0;
  for(let j=0;j<6;j++)
    mesh(rail,new T.TorusGeometry(1.22,.28,8,32),steel,24.4,-1.6+j*.63,-2.96).rotation.x=Math.PI/2;
  const hinge=group(rail,24.4,0,-2.96);
  for (const y of [-3,3]) {
    box(hinge,steel,-18.8,y,.42,37.8,2.26,.68,.28).rotation.y=.052;
    for(let j=0;j<25;j++) box(hinge,steel,-36.9+j,y,2.68-j*.052,.78,2.1,.75).rotation.y=.73;
    box(hinge,steel,0,y,-.95,4.4,.8,2.7,.3);
  }
  box(hinge,steel,-36.62,0,1.37,2.27,8,1.06,.33);
  box(hinge,steel,2.1,0,-2.14,13.13,8.38,.89,.41).rotation.y=.216;
  return {clip,hinge};
}

/** Separate swept strands fit in the open jaw and flatten as the spring closes. */
function lockOfHair(parent) {
  const hair=group(parent);
  for(let i=0;i<28;i++) {
    const x=i*.345, offset=Math.sin(i*1.46)*.15;
    wire(hair,[0x653729,0x874b34,0x532e26,0x683821,0x9a6241][i%5],[
      [x-7,-120,offset-6],[x+3,-36,offset-2],[x,-7,offset],[x,5,offset],
      [x-4,29,offset-1],[x,119,offset-3]],.218);
  }
  return hair;
}

export function build(parent,display) {
  const board=group(parent);
  circuits(board);
  box(board,rubber,-4.72,0,1.85,31.92,18.75,2.53,.56);
  box(board,surface(0x151929,.52,.22),-5.37,0,3.12,29.23,17.24,.34,.13);
  box(board,surface(0x25847e),-17.45,11.44,2.95,5.72,6.55,.22,.1);
  mesh(board,new T.PlaneGeometry(26.5,14.91),new T.MeshBasicMaterial({map:display}),-5.13,0,3.32);
  battery(board);
  return {board,hair:lockOfHair(board),top:button(board,8.24),bottom:button(board,-8.24),cable:port(board),...clamp(board)};
}
