/** Independent, in-memory playground. It has no device or network operations. */
(() => {
  const {state} = D;
  const photos = new Map();
  let clipPhotos, config;
  const fonts = [
    ['efont','Pixel'],['ipa_sans','Sans'],['ipa_serif','Serif'],['sans_b','Sans negrita'],
    ['sans_i','Sans cursiva'],['serif_b','Serif negrita'],['mono','Mono'],['mono_b','Mono negrita'],
  ].map(([id,label],index)=>({id,label,latin1:index<3}));

  function initial() {
    const message = fields => D.newMessage({font:'efont',...fields});
    return {v:1,brightness:255,rotation:1,cycle:true,order:'seq',sleepMin:0,
      tz:-new Date().getTimezoneOffset(),current:0,messages:[
        message({name:'Un saludo de Rocco',text:'¡Hola, Domi!',bg:'hearts',bgColor:'#562440',color:'#ffe5d6',anim:'pulse'}),
        message({name:'Hora de pasear',text:'¿Paseamos?\n{hora}',bg:'stars',bgColor:'#192e5f',color:'#ffe593',anim:'wave'}),
        message({name:'Para ti',text:'Te quiero',font:'ipa_serif',bg:'confetti',bgColor:'#963956',anim:'typewriter'}),
      ]};
  }

  function enter() {
    if (state.online || state.trial || D.saving || D.updating || D.connecting) return;
    clipPhotos=D.photos;
    D.photos=photos;
    config ??= initial();
    Object.assign(state,{trial:true, config:D.clone(config), status:{images:[]}, fonts});
    D.workspace(true);
  }

  function leave() {
    if (!state.trial || D.saving) return;
    config=D.clone(state.config);
    D.photos=clipPhotos;
    Object.assign(state,{trial:false,config:null,status:{},fonts:[]});
    D.workspace(false);
  }

  function save(next) {
    if (!state.trial || state.online) return false;
    const messages=next.messages;
    if (!Array.isArray(messages) || !messages.length || messages.length>20 ||
        messages.some(m => typeof m?.text!=='string' || D.bytes(m.text)>200)) {
      D.toast('Usa entre 1 y 20 mensajes de hasta 200 bytes cada uno.','err');
      return false;
    }
    config=D.landscapeConfig(D.clone(next));
    state.config=D.clone(config);
    D.emit('state');
    return true;
  }
  D.trial={enter,leave,save};
})();
