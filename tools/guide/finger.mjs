/** A rounded index fingertip with a curved nail. The pad rests on the local z=0 plane. */
import * as T from 'three';
import {group} from './model.mjs';

/** Join cross sections along the finger, keeping normals smooth across the seam. */
function surface(parent,rows,columns,point,color,closed=false) {
  const vertices=[], faces=[];
  for(let i=0;i<=rows;i++) {
    for(let j=0;j<columns;j++) {
      vertices.push(...point(i/rows,j/(closed?columns:columns-1)));
      if(i===rows || (!closed && j===columns-1)) continue;
      const a=i*columns+j,b=i*columns+(j+1)%columns;
      faces.push(a,b,a+columns,b,b+columns,a+columns);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color,roughness:closed ? .66 : .33,side:T.DoubleSide});
  parent.add(new T.Mesh(geometry,material));
}

function nail(u,v) {
  const side=2*v-1;
  const x=-3.5+10.8*u+(1.0-2.35*u)*side**4;
  const y=(3.76-.74*(2*u-1)**2)*side;
  const z=10.78+.14*x-.06*y*y-.075*Math.max(0,1-x)**2;
  return [x,y,z];
}

export function finger(parent) {
  const hand=group(parent);
  const sections=[
    [-5.3,.03,.03,5],[-5,1.9,1.8,5],[-4,3.65,3.25,4.9],[-2,5,4.68,4.98],
    [0,5.6,5.19,5.19],[3,5.98,5.4,5.58],[7,6.15,5.57,6],[13,6.3,5.86,7.6],
    [18,6.56,6.06,9.9],[24,6.6,6.27,13.9],[45,7,6.9,28]];
  const path=new T.CatmullRomCurve3(sections.map(([x,y,z])=>new T.Vector3(x,y,z)) ,false,'catmullrom');
  const centers=new T.CatmullRomCurve3(sections.map(([x,,,z])=>new T.Vector3(x,0,z)),false,'catmullrom');
  surface(hand,90,64,(u,v)=>{
    const {x,y,z}=path.getPoint(u);
    const angle=v*Math.PI*2;
    return [x,y*Math.cos(angle),centers.getPoint(u).z+z*Math.sin(angle)];
  },0xffb081,true);
  surface(hand,42,41,nail,0xffabb1);
  surface(hand,6,41,(u,v)=>{
    const [x,y,z]=nail(.11*u,v);
    return [x,y,z+.025];
  },0xffe4d8);
  return view=>{
    hand.visible=!!view.finger;
    if(!hand.visible) return;
    const {key,reach,lift,press}=view.finger;
    const side=key==='top'?1:-1;
    hand.position.set(22.4+reach,side*(8.24+reach*.22),3.305+lift-.46*press);
    hand.rotation.z=side*.22;
    hand.scale.set(1,1+.022*press,1-.09*press);
  };
}
