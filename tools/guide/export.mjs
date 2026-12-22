/** Run with pnpm render [step ...] from this directory. Only MP4 and JPEG files go to the site. */
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {studio,html} from './browser.mjs';
import {timings} from './motion.mjs';

const fps=24;
const output='../../web/guide/';
async function frame(page,name,t,still=false) {
  const jpg=await page.evaluate(args=>window.film.render(...args),[name,t,still]);
  return Buffer.from(jpg,'base64');
}

async function exportFilm(page,name) {
  const [seconds,poster]=timings[name];
  writeFileSync(output+name+'.jpg',await frame(page,name,poster,true));
  const movie=output+name+'.mp4';
  const encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-preset','medium','-crf','17',
    '-pix_fmt','yuv420p','-movflags','+faststart','-f','mp4',movie+'.tmp'],{stdio:['pipe','ignore','inherit']});
  const exit=once(encoder,'close');
  try {
    for(let i=0;i<seconds*fps;i++) {
      const bytes=await frame(page,name,i/fps);
      if(!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain');
    }
  } finally { encoder.stdin.end(); }
  const [code]=await exit;
  if(code!==0) throw Error('FFmpeg failed on '+name);
  renameSync(movie+'.tmp',movie);
  console.log(name,seconds*fps,'frames');
}

const selected=process.argv.slice(2);
if(selected.some(name=>!Object.hasOwn(timings,name))) throw Error('Unknown step');
await studio(html,async page=>{
  await page.evaluate(async()=>{window.film=await import('/tools/guide/studio.mjs');});
  mkdirSync(output,{recursive:true});
  for(const name of selected.length?selected:Object.keys(timings)) {
    if(!process.env.STILLS) await exportFilm(page,name);
    else for(const time of [0,timings[name][1],timings[name][0]-.1,...(name==='velcro'?[.5,2.9,4.2,6.8,8.2,9.5,10.7,12.1,14.2]:name==='messages'?[.68,.98,1.3,6.19]:[])])
      writeFileSync(process.env.STILLS+'/'+name+time+'.jpg',await frame(page,name,time,true));
  }
});
