/** Serve only public application files. Keep video byte ranges for guide seeking. */
const {join,extname}=require('node:path');
const {statSync,readFileSync,createReadStream}=require('node:fs');
const root=join(__dirname,'..');
const mime={'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png',
  '.jpg':'image/jpeg','.mp4':'video/mp4','.json':'application/json','.bin':'application/octet-stream','.txt':'text/plain','.md':'text/plain','.h':'text/plain'};
function serve(req,res,path,enabled){
  const fail=status=>{res.writeHead(status);res.end();};
  if(!['HEAD','GET'].includes(req.method))return fail(405);
  if(!enabled && ['/soporte','/soporte/','/panel.js','/panel.css'].includes(path))return fail(404);
  if(path==='/soporte/'){
    res.writeHead(302,{Location:'/soporte'});
    return res.end();
  }
  if(['/', '/index.html', '/soporte'].includes(path)){
    const panel=path==='/soporte';
    const source=readFileSync(join(root,panel?'soporte.html':'index.html'),'utf8');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
    return res.end((panel || !enabled)?source:source.replace('<html lang="es">','<html lang="es" data-support="1">'));
  }
  if(!/^\/(?:(?:fonts|guide|firmware|firmware\/fonts)\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(path))return fail(404);
  if(!path.slice(1).includes('/') && !/\.(js|css|png)$/.test(path))return fail(404);
  const type=mime[extname(path)];
  if(!type)return fail(404);
  const file=join(root,path);
  const stat=statSync(file,{throwIfNoEntry:false});
  if(!stat?.isFile())return fail(404);
  const size=stat.size;
  const headers={'Content-Type':type,'Accept-Ranges':'bytes'};
  let start=0,end=size-1;
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(range){
    start=Number(range[1]);
    if(range[2])end=Math.min(end,Number(range[2]));
    if(start>end){
      res.setHeader('Content-Range','bytes */'+size);
      return fail(416);
    }
    headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  res.writeHead(range?206:200,{...headers,'Content-Length':end-start+1});
  if(req.method==='HEAD')return res.end();
  const stream=createReadStream(file,{start,end});
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  stream.pipe(res);
}
module.exports={serve};
