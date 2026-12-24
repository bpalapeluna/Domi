/** Browser-owned backgrounds. Only an explicit message save can send one to the clip. */
(() => {
  const store='backgrounds';
  const duplicate=()=>Error('Ya tienes un fondo con ese nombre. Elige otro para conservar los dos.');
  const unavailable='No se pudo abrir la galería local. Los fondos nuevos solo durarán en esta pestaña.';
  const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,24);
  let warning='', database;

  /** Never delay pairing indefinitely if an older tab blocks a database upgrade. */
  function open() {
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('domi-gallery',1);
      let closed=false;
      const failed=()=>{
        closed=true;
        clearTimeout(timeout);
        reject(Error(unavailable));
      };
      const timeout=setTimeout(failed,5000);
      request.onblocked=request.onerror=failed;
      request.onupgradeneeded=()=>{
        const table=request.result.createObjectStore(store,{keyPath:'id'});
        table.createIndex('slug','slug',{unique:true});
      };
      request.onsuccess=()=>{
        clearTimeout(timeout);
        const db=request.result;
        if(closed) return db.close();
        db.onversionchange=()=>db.close();
        resolve(db);
      };
    });
  }

  /** The request can succeed before a quota failure aborts the transaction. */
  function transact(mode,operation) {
    return new Promise((resolve,reject)=>{
      const tx=database.transaction(store,mode);
      const request=operation(tx.objectStore(store));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error || request.error || Error(unavailable));
    });
  }

  /** Keep IDs distinct when two phones independently choose the same label. */
  function identifier(key) {
    const random=crypto.getRandomValues(new Uint8Array(5));
    const suffix=Array.from(random,n=>n.toString(16).padStart(2,'0')).join('');
    return key.slice(0,12)+'--'+suffix;
  }

  async function restorePhoto(record) {
    const {id,label,slug:key,buffer,thumb}=record;
    if(typeof id!=='string' || !/^[a-z0-9_-]{1,24}$/.test(id) || typeof label!=='string' || label.length>24 ||
       !key || slug(label)!==key || D.postcards.lookup(id) || !(buffer instanceof ArrayBuffer)) {
      throw Error('Fondo local inválido.');
    }
    const header=new DataView(buffer);
    if(D.animation.level(buffer)) {
      const frames=await D.animation.unpack(buffer);
      return {label,slug:key,buffer,frames};
    }
    if(buffer.byteLength!==64804 || header.getUint16(0,true)!==240 || header.getUint16(2,true)!==135 ||
       typeof thumb!=='string' || !/^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(thumb)) {
      throw Error('Imagen local inválida.');
    }
    return {label,slug:key,buffer,thumb};
  }

  async function restore() {
    try {
      database=await open();
      const records=await transact('readonly',table=>table.getAll());
      records.sort((a,b)=>a.created-b.created);
      for(const row of records) {
        try { D.photos.set(row.id,await restorePhoto(row)); }
        catch { warning='No se pudieron leer algunos fondos guardados en este navegador.'; }
      }
    } catch {
      database?.close();
      database=null;
      warning=unavailable;
    }
    D.emit('gallery');
  }

  async function add(text,photo) {
    await ready;
    const input=text.trim().slice(0,24);
    const label=slug(input)?input:(photo.frames?'GIF ':'Fondo ')+Date.now();
    const key=slug(label);
    if([...D.photos.values()].some(item=>item.slug===key)) throw duplicate();
    const id=identifier(key);
    if(D.images().includes(id)) throw duplicate();
    const record={id,label,slug:key,created:Date.now(),buffer:photo.buffer,thumb:photo.thumb};
    let temporary=!database;
    if(database) {
      try { await transact('readwrite',table=>table.add(record)); }
      catch(error) {
        if(error.name==='ConstraintError') throw duplicate();
        temporary=true;
      }
    }
    D.photos.set(id,{...photo,label,slug:key,temporary});
    D.emit('gallery');
    return id;
  }

  async function remove(id) {
    const item=D.photos.get(id);
    if(!item) return;
    const confirm=await D.support?.backup(item.frames?'gif-deleted':'background-deleted',{id,photo:item});
    if(!confirm || D.photos.get(id)!==item)return false;
    if(!item.temporary) {
      try { await transact('readwrite',table=>table.delete(id)); }
      catch { throw Error('No se pudo borrar el fondo de este navegador. Vuelve a intentarlo.'); }
    }
    if(!D.photos.delete(id))return;
    D.emit('gallery');
    await confirm();
    return true;
  }

  const ready=restore();
  D.gallery={ready,add,remove,get warning(){return warning;}};
})();
