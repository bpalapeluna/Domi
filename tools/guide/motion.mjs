/** Seconds and degrees. Only the clamp moves relative to the battery during a flip. */
export const timings = {
  wake:[5,1.56], care:[6,.9], messages:[10,4.24], velcro:[17,15.7],
  charge:[7,1.78], bluetooth:[5,1.28],
};
function ease(value) {
  const n=Math.max(0,Math.min(1,value));
  return n*n*(3-2*n);
}
const between=(t,a,b)=>ease((t-a)/(b-a));
const envelope=(t,a,b,c,d)=>between(t,a,b)-between(t,c,d);
const tap=(key,at,length=.18)=>({key,at,length});

function wake(t) {
  const angle=1-between(t,0,1.1);
  return {
    rx:3+angle*26,ry:-6-angle*20, width:68+angle*12, taps:[tap('top',1,1)],
    screen:t<1.4?'':t<2?'Encendiendo...':'Comer',
    cue:t<2?'Arriba · Mantén 1 s':'Suelta al ver a Rocco',
  };
}

function care(t) {
  return {
    rx:5,ry:-8+10*between(t,0,5),width:67,
    taps:[tap('bottom',.8),tap('top',2.35)],
    screen:t<1?'Comer':'Jugar',play:t-2.55,
    cue:t<1.55?'Abajo · Elige Jugar':t<2.85?'Arriba · Confirma':'¡A jugar con Rocco!',
  };
}

function messages(t) {
  const menu=['Comer','Jugar','Pasear','Dormir','Curar','Mensajes'];
  const taps=[...Array.from({length:5},(_,i)=>tap('bottom',.6+i*.61)),
    tap('top',4.15),tap('bottom',6.1),tap('top',8.35)];
  const i=taps.filter(({at,length})=>t>=at+length).length;
  const cue=t<3.55?'Abajo · Busca Mensajes':t<4.75?'Arriba · Confirma':
    t<6.7?'Abajo · Siguiente':t<8.95?'Arriba · Vuelve a Rocco':'¡Aquí estoy!';
  return {rx:4,ry:3-7*between(t,2,7), width:66, taps, cue,
    screen:menu[i]||['battery','reading','Comer'][i-6]};
}

/** Two profile views frame a close-up of the same assembly. Never mirror the display. */
function profile(t) {
  const first=t<2.3, wrong=!first && t<5;
  const side=first?1:-1;
  const push=first?between(t,.45,2.2):wrong?between(t,2.4,4.2):1-between(t,14.5,16.4);
  return {profile:side,wrong,rx:0,ry:0,rz:wrong?180:0,turn:t>=14?180:0,
    approach:t>=14?1-between(t,14,14.85):0,
    width:416-116*push,screen:'Domi',cue:first?'¿Quieres cambiar de lado?':
      wrong?'Si giras todo, queda al revés':'Así se lee bien en ambos lados'};
}

function velcro(t) {
  if(t<5 || t>=14) return profile(t);
  const time=t-5;
  const side=envelope(time,.25,1.72,7.17,8.8);
  const lift=envelope(time,1.75,2.98,5.91,7.16);
  const turn=between(time,3.36,5.64);
  const cue=time<1.6?'Deja la pantalla derecha':time<3.2?'Separa el velcro negro':
    time<5.75?'Gira solo la pinza · 180°':time<7.44?'Vuelve a unir el velcro':'¡Lista para cambiar de lado!';
  return {rx:7+114*side,ry:-9+side*11,width:79+side*17+lift*14,cy:side*8.5+lift*3.4,
    cx:-3+side*2-turn*7,lift:lift*14,turn:180*turn,screen:'Domi',cue};
}

function charge(t) {
  const tilt=between(t,3.15,4.94);
  return {rx:6+tilt*19,ry:-6-tilt*40,cy:tilt*3,cx:tilt*10,width:70+tilt*8,
    taps:[tap('top',.68,2)],screen:t<1.18?'Comer':t<2.68?'Apagando...':'',
    cable:1-between(t,4.25,6.12),
    cue:t<2.7?'Arriba · Mantén 2 s':t<4?'Pantalla apagada':'Carga por USB-C'};
}

function bluetooth(t) {
  return {rx:6-4*between(t,1,4),ry:-7,width:67,taps:[tap('bottom',.74,1)],
    screen:t<1.74||t>=3.24?'Comer':'Domi-Clip',
    cue:t<1.74?'Abajo · Mantén 1 s':'Elige Domi-Clip en la web'};
}

const stories={wake,care,messages,velcro,charge,bluetooth};

/** Leave the finger just above the switch between rapid taps. */
function gesture(model,view,t) {
  const taps=view.taps||[];
  for(const key of ['top','bottom']) model[key].position.z=1.98;
  const gap=(a,b)=>a && b && a.key===b.key ? b.at-a.at-a.length : Infinity;
  for(const [i,tap] of taps.entries()) {
    const {key,at,length}=tap;
    const elapsed=t-at;
    const distance=Math.max(-elapsed,elapsed-length,0);
    const interval=elapsed<0?gap(taps[i-1],tap):gap(tap,taps[i+1]);
    const repeat=interval<.5;
    const transit=repeat ? .155 : .39;
    if(distance>(repeat ? interval/2+1e-6 : transit)) continue;
    const press=envelope(elapsed,-.03,.04,length-.03,length+.04);
    const rise=between(distance,.03,transit);
    model[key].position.z-=.46*press;
    view.finger={key,press,lift:rise*(repeat?4:11),reach:rise*(repeat?8.4:27)};
    if(length>=1 && elapsed<=length) view.hold=Math.min(1,Math.max(0,elapsed/length));
    return;
  }
}

/** Pose the board, fastener and fingertip in millimetres. */
export function position(model,rig,camera,name,t) {
  const view=stories[name](t);
  const {rx,ry,rz=0,width,cx=0,cy=0,lift=0,turn=0,cable,profile,approach=0}=view;
  const radians=Math.PI/180;
  rig.rotation.set(rx*radians,ry*radians,rz*radians,'YXZ');
  rig.position.set(-cx,2.2-cy,0);
  if(profile) rig.position.set(-profile*(31+65*approach),18+approach*32,40*approach);
  model.clip.position.z=-12.5-lift;
  model.clip.rotation.z=turn*radians;
  model.cable.visible=cable!==undefined;
  model.cable.position.x=22.2+72*(cable||0);
  camera.zoom=100/width;
  camera.updateProjectionMatrix();
  gesture(model,view,t);
  return view;
}
