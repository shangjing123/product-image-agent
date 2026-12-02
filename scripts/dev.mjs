import {spawn,execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
if(existsSync('.env'))process.loadEnvFile('.env');
const env={...process.env};
// Node does not automatically read macOS system proxy settings.
if(!env.HTTPS_PROXY&&process.platform==='darwin'){
 try{const p=execFileSync('scutil',['--proxy'],{encoding:'utf8'});const host=p.match(/HTTPSProxy\s*:\s*(\S+)/)?.[1],port=p.match(/HTTPSPort\s*:\s*(\d+)/)?.[1];if(/HTTPSEnable\s*:\s*1/.test(p)&&host&&port){env.HTTPS_PROXY=`http://${host}:${port}`;env.HTTP_PROXY=env.HTTPS_PROXY;}}catch{}
}
env.NO_PROXY='127.0.0.1,localhost';
const children=[spawn(process.execPath,['--use-env-proxy','server/index.mjs'],{stdio:'inherit',env}),spawn(process.execPath,['node_modules/vite/bin/vite.js'],{stdio:'inherit',env})];
let closing=false;function stop(code=0){if(closing)return;closing=true;children.forEach(c=>c.kill('SIGTERM'));process.exitCode=code;}
children.forEach(c=>{c.on('error',()=>stop(1));c.on('exit',code=>stop(code||0))});process.on('SIGINT',()=>stop());process.on('SIGTERM',()=>stop());
