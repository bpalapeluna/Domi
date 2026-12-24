/** Isolated test cluster only. Never read the operator's connection string or touch a shared database. */
const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const image='postgres:18.4-alpine3.24';
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function available(){
  if(process.env.DOMI_REQUIRE_DB_TESTS==='1')return true;
  try{docker('image','inspect',image,'--format','{{.Id}}');return true;}
  catch{return false;}
}
async function cluster(){
  const password=randomBytes(32).toString('hex');
  const id=execFileSync('docker',['run','--rm','--detach','--tmpfs','/var/lib/postgresql',
    '-e','POSTGRES_PASSWORD','-p','127.0.0.1::5432',image],
    {encoding:'utf8',env:{...process.env,POSTGRES_PASSWORD:password}}).trim();
  const close=()=>docker('rm','--force',id);
  try{
    const port=docker('port',id,'5432/tcp').split(':').pop();
    for(let i=0;i<80;i++){
      try{
        docker('exec',id,'pg_isready','-h','127.0.0.1','-U','postgres');
        const create=name=>{
          docker('exec',id,'createdb','-U','postgres',name);
          return 'postgres://postgres:'+password+'@127.0.0.1:'+port+'/'+name;
        };
        return {id,create,close};
      }catch{await sleep(200);}
    }
    throw Error('Test PostgreSQL did not become ready.');
  }catch(error){close();throw error;}
}
module.exports={cluster,available};
