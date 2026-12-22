/** Supply only local files to an isolated Chrome page, without a listening server. */
import {chromium} from 'playwright-core';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const contentTypes={'.js':'text/javascript','.mjs':'text/javascript','.woff2':'font/woff2',
  '.png':'image/png','.gif':'image/gif','.jpg':'image/jpeg'};

export async function studio(content,work) {
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error));
    await page.route('**/*',route=>{
      const {host,pathname}=new URL(route.request().url());
      if(host!=='studio.test') return route.abort();
      if(pathname==='/') return route.fulfill({contentType:'text/html',body:content});
      if(!/^\/(assets\/rocco_christmas|tools\/guide|web)\//.test(pathname)) return route.abort();
      return route.fulfill({path:resolve(root,'.'+pathname),contentType:contentTypes[extname(pathname)]});
    });
    await page.goto('https://studio.test/');
    await work(page);
    if(errors.length) throw errors[0];
  } finally {
    await browser.close();
  }
}

const head=`<!doctype html><html lang="es"><meta charset="utf-8">
<style>
@font-face{font-family:Pixel;src:url(/web/fonts/pixelify-sans.woff2);font-weight:400 700}
@font-face{font-family:Nunito;src:url(/web/fonts/nunito.woff2);font-weight:200 1000}
</style>
<script>const D={};</script>
<script src="/web/postcard-art.js"></script>
<script src="/web/postcard-scenes.js"></script>`;

export const html=head+`<script type="importmap">
{"imports":{"three":"/tools/guide/node_modules/three/build/three.module.js",
"three/addons/":"/tools/guide/node_modules/three/examples/jsm/"}}
</script>`;
