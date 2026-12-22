/** Seconds and degrees. Only the clamp moves relative to the battery during a flip. */
export const timings = {
  wake:[5,1.1], care:[6,2.4], messages:[8,3], velcro:[9,2.8],
  wear:[5,2.1], charge:[7,5.35], bluetooth:[5,1.28],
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
  const taps=[...Array.from({length:5},(_,i)=>tap('bottom',.35+i*.49)),
    tap('top',3.16),tap('bottom',4.87),tap('top',6.56)];
  const i=taps.filter(({at,length})=>t>=at+length).length;
  const cue=i<5?'Abajo · Busca Mensajes':i===5?'Arriba · Confirma':
    i===6?'Abajo · Siguiente':i===7?'Arriba · Vuelve a Rocco':'¡Aquí estoy!';
  return {rx:4,ry:3-7*between(t,2,7), width:66, taps, cue,
    screen:menu[i]||['battery','reading','Comer'][i-6]};
}

function velcro(t) {
  const side=envelope(t,.25,1.72,7.17,8.8);
  const lift=envelope(t,1.75,2.98,5.91,7.16);
  const turn=between(t,3.36,5.64);
  const cue=t<1.6?'Mira la parte de atrás':t<3.2?'Separa el velcro':
    t<5.75?'Gira solo la pinza · 180°':t<7.44?'Junta las tiras negras':'La pantalla sigue derecha';
  return {rx:7+114*side,ry:-9+side*11,width:79+side*17+lift*14,cy:side*8.5+lift*3.4,
    cx:-3+side*2-turn*7,lift:lift*14,turn:180*turn,screen:'Comer',cue};
}

function wear(t) {
  const jaw=envelope(t,.75,1.63,3.23,4.1);
  return {rx:89+35*between(t,.3,3.4),ry:-9, width:90,cy:10+2*jaw,
    jaw:jaw*20+between(t,3.8,4.2)*2.6,press:t<2.2,lock:between(t,1.25,2.68),screen:'Comer',
    cue:t<1.62?'Aprieta el extremo corto':t<3.2?'Coloca un mechón':'Suelta la pinza'};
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

const stories={wake,care,messages,velcro,wear,charge,bluetooth};

/** Animate real button travel and the lever around its hinge. */
export function position(model,rig,camera,name,t) {
  const view=stories[name](t);
  const {rx,ry,width,cx=0,cy=0,lift=0,turn=0,jaw=0,cable,taps=[]}=view;
  const radians=Math.PI/180;
  rig.rotation.set(rx*radians,ry*radians,0,'YXZ');
  rig.position.set(-cx,2.2-cy,0);
  model.clip.position.z=-12.5-lift;
  model.clip.rotation.z=turn*radians;
  model.hinge.rotation.y=-jaw*radians;
  model.hair.visible=name==='wear';
  model.hair.position.set(-9-(1-(view.lock||0))*64,0,-15.65-jaw*.158);
  model.hair.scale.z=.56+jaw*.082;
  model.cable.visible=cable!==undefined;
  model.cable.position.x=22.2+72*(cable||0);
  camera.zoom=100/width;
  camera.updateProjectionMatrix();
  for(const key of ['top','bottom']) model[key].position.z=1.98;
  for(const {key,at,length} of taps) {
    const elapsed=t-at;
    if(elapsed<-.29 || elapsed>length+.22) continue;
    model[key].position.z-=.46*envelope(elapsed,-.07,.03,length-.04,length+.06);
    view.target=model[key];
    view.progress=Math.min(1,Math.max(0,elapsed/length));
  }
  return view;
}
