/** Original, stylized bust. All lengths use the same millimetres as the clip. */
import * as T from 'three';
import {group} from './model.mjs';

const skin=0xffb487, hair=0x452433, dark=0x281622;
function shape(parent,geom,color,x=0,y=0,z=0) {
  const obj=new T.Mesh(geom,new T.MeshStandardMaterial({color,roughness:.64}));
  obj.position.set(x,y,z);
  parent.add(obj);
  return obj;
}
function oval(parent,color,x,y,z,a,b,c) {
  const obj=shape(parent,new T.SphereGeometry(1,48,36),color,x,y,z);
  obj.scale.set(a,b,c);
  return obj;
}

/** Curved, tapered locks, brows and facial details. */
function sweep(parent,color,radius,points,end=.05) {
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const geometry=new T.TubeGeometry(curve,44,radius,16);
  const v=geometry.attributes.position;
  const point=new T.Vector3();
  for(let i=0;i<=44;i++) {
    const t=i/44, center=curve.getPointAt(t);
    const factor=end+(1-end)*Math.sin(Math.PI*t)**.45;
    for(let j=i*17;j<(i+1)*17;j++) {
      point.fromBufferAttribute(v,j).sub(center).multiplyScalar(factor).add(center);
      v.setXYZ(j,point.x,point.y,point.z);
    }
  }
  geometry.computeVertexNormals();
  return shape(parent,geometry,color);
}

function face(head) {
  oval(head,skin,0,-6,9,75,84,75);
  oval(head,skin,0,-25,82,9,7,7);
  sweep(head,0x942f45,1.55,[[-15,-44,74.7],[-8,-48,73.7],[0,-49,73.65],[8,-48,73.7],[15,-44,74.7]]);
  for(const s of [1,-1]) {
    const side=group(head);
    side.scale.x=s;
    const eye=group(side,35,-15,74);
    eye.name=s===1?'leftEye':'rightEye';
    eye.rotation.y=.5;
    oval(eye,dark,0,0,0,5.6,10.6,3.6);
    oval(eye,0xfff5dc,-1,4,3.4,1.9,2,.7);
    sweep(eye,dark,1.5,[[-4,6,2],[2,9,2],[6,9,2],[10,12,1]]);
    sweep(side,hair,2.6,[[22,4,81],[35,9,74],[48,6,66]]);
    const cheek=oval(side,0xf7847a,44,-32,65.3,11,5,1.3);
    cheek.rotation.set(.32,.62,0,'YXZ');
    oval(side,skin,74,-26,11,10,19,14);
    oval(side,0xce6c5f,81.5,-25,11,3,12,9);
    oval(side,skin,82,-30,17,3,7,7);
    oval(side,0xffcc48,82,-40,11,4.6,4.6,4.6);
    oval(side,0xfff3c0,83,-50,11,4.3,6.4,4.3);
  }
}

function hairstyle(head) {
  oval(head,hair,0,21,-14,90,94,89);
  oval(head,hair,0,-76,-56,95,169,64);
  for(const s of [1,-1]) {
    const side=group(head);
    side.scale.x=s;
    const colors=[0x502938,0x603140,0x482334,0x542a33];
    for(let i=0;i<6;i++) {
      const k=i/5;
      const x=82*Math.cos(k*1.36),z=-19-82*Math.sin(k*1.36);
      sweep(side,colors[i%4],16,[[2,111,-12],[x*.76,83,z*.78],[x,29,z],
        [x,-48,z-9],[x+6,-118,z-12],[x,-184,z-6],[x+10,-233,z-15]]);
    }
    sweep(side,0x4e2833,24,[[-5,99,18],[40,82,42],[65,55,31],[74,19,19],[71,-3,13]]);
    sweep(side,0x64343b,13,[[0,101,12],[42,92,33],[76,60,26],[89,22,1],[85,-19,-20]]);
    sweep(side,0x542939,14,[[3,90,37],[42,63,63],[65,27,49],[68,-5,37],[67,-49,36],[60,-76,40]]);
    sweep(side,0x753e43,3,[[6,96,36],[49,63,63],[70,23,52],[77,-3,42],[64,-68,44]]);
    sweep(side,0x693445,6,[[9,110,9],[49,93,17],[86,59,11],[95,13,0],[89,-53,-13]]);
    sweep(side,0x532738,21,[[0,100,30],[19,72,61],[41,51,69],[59,19,55],[71,-3,32]]);
    sweep(side,0x64303c,18,[[-9,95,29],[2,67,76],[17,43,82],[39,27,77],[56,23,59]]);
    sweep(side,0x854448,3,[[0,81,58],[10,62,89],[28,41,92],[52,26,65]]);
  }
}

export function portrait(parent) {
  const bust=group(parent);
  const head=group(bust);
  face(head);
  hairstyle(head);
  oval(head,skin,0,-95,0,37,58,37);
  oval(head,0xe64863,0,-186,0,125,74,67);
  oval(head,0xff717c,0,-119,0,54,23,52);
  return ({profile,approach=0})=>{
    bust.visible=!!profile;
    if(!profile) return;
    bust.position.set(-profile*65,-16,-112);
    head.getObjectByName('leftEye').visible=profile===1;
    head.getObjectByName('rightEye').visible=profile===-1;
    head.rotation.y=-profile*1.19;
    head.rotation.x=.018*approach;
  };
}
