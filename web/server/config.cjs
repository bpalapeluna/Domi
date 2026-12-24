/** Only fixed configuration errors are safe to print verbatim. */
class ConfigurationError extends Error {}

function normalizeOrigin(value){
  const origin=value.trim().replace(/\/$/,'');
  const url=URL.parse(origin);
  const local=['127.0.0.1','localhost','[::1]'].includes(url?.hostname);
  if(!url || url.origin!==origin || !(url.protocol==='https:' || local && url.protocol==='http:'))
    throw new ConfigurationError('Set PUBLIC_ORIGIN to the exact HTTPS origin without a path.');
  return url.origin;
}

function settings({origin,password,databaseUrl,now=Date.now}){
  const required={PUBLIC_ORIGIN:origin,PANEL_PASSWORD:password,DATABASE_URL:databaseUrl};
  const missing=Object.keys(required).filter(name=>!required[name]?.trim());
  if(missing.length)throw new ConfigurationError('Missing '+missing.join(', ')+'.');
  if(password.length<32 || password.length>256)
    throw new ConfigurationError('Set PANEL_PASSWORD to a private random value of 32 to 256 characters.');
  return {origin:normalizeOrigin(origin),password,databaseUrl:databaseUrl.trim(),now};
}

/** Local defaults never override variables supplied by the hosting service. */
function loadDefaults(){
  try{process.loadEnvFile('.env');}
  catch(error){if(error.code!=='ENOENT')throw error;}
}

module.exports={ConfigurationError,settings,loadDefaults};
