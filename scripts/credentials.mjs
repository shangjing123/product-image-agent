import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, chmodSync, existsSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../.secrets/', import.meta.url));
export function getKey() {
 if(process.env.DIFY_API_KEY) return process.env.DIFY_API_KEY.trim();
 const packed=JSON.parse(readFileSync(path.join(root,'dify.enc'),'utf8'));
 const master=process.env.DIFY_MASTER_KEY ? Buffer.from(process.env.DIFY_MASTER_KEY,'base64') : readFileSync(path.join(root,'master.key'));
 const d=createDecipheriv('aes-256-gcm',master,Buffer.from(packed.iv,'base64'));
 d.setAuthTag(Buffer.from(packed.tag,'base64'));
 return Buffer.concat([d.update(Buffer.from(packed.data,'base64')),d.final()]).toString();
}
export function keyStatus() {
 try {return {configured:!!getKey(),managedByEnvironment:!!process.env.DIFY_API_KEY};}
 catch {return {configured:false,managedByEnvironment:!!process.env.DIFY_API_KEY};}
}
export function saveKey(value) {
 const key=String(value||'').trim().replace(/^<|>$/g,'');
 if(!/^app-[A-Za-z0-9_-]{12,200}$/.test(key)) throw new Error('请输入有效的 Dify 应用 API Key（以 app- 开头）。');
 mkdirSync(root,{recursive:true,mode:0o700}); chmodSync(root,0o700);
 const masterPath=path.join(root,'master.key');
 const master=process.env.DIFY_MASTER_KEY ? Buffer.from(process.env.DIFY_MASTER_KEY,'base64') : existsSync(masterPath)?readFileSync(masterPath):randomBytes(32);
 if(master.length!==32)throw new Error('服务端主密钥配置无效。');
 if(!process.env.DIFY_MASTER_KEY&&!existsSync(masterPath))writeFileSync(masterPath,master,{mode:0o600});
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',master,iv);
 const data=Buffer.concat([c.update(key),c.final()]);
 const tmp=path.join(root,'dify.enc.tmp');
 writeFileSync(tmp,JSON.stringify({iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')}),{mode:0o600});
 renameSync(tmp,path.join(root,'dify.enc'));chmodSync(path.join(root,'dify.enc'),0o600);
}
if (process.argv[2]==='setup') {
 if(process.stdin.isTTY) process.stdin.setRawMode(true);
 process.stdout.write('Paste Dify key (input hidden), then Enter: ');
 let input='';
 for await(const chunk of process.stdin) {
  const text=chunk.toString();
  if(text.includes('\u0003')) process.exit(1);
  for(const char of text){if(char==='\u007f'||char==='\b')input=input.slice(0,-1);else input+=char;}
  if(!/[\r\n]/.test(input)) continue;
  try{saveKey(input);process.stdout.write('\nEncrypted credentials saved.\n');process.exit(0);}catch(e){process.stdout.write('\n'+e.message+'\n');process.exit(1);}
 }
}
