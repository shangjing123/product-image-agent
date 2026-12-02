import {getKey} from '../scripts/credentials.mjs';
export const BASE='https://api.dify.ai/v1';
export const ratios=['1:1','3:4','4:3','2:3','3:2','16:9','9:16'];
export const scenes=['两种都要','纯商品展示场景','人机交互场景'];
export async function dify(endpoint, options={}) {
 const res=await fetch(BASE+endpoint,{...options,headers:{Authorization:`Bearer ${getKey()}`,...options.headers},signal:options.signal||AbortSignal.timeout(600000)});
 if(!res.ok){const body=await res.json().catch(()=>({}));const error=new Error(res.status===401?'Dify 密钥无效，请重新配置服务端凭据。':res.status===429?'Dify 请求额度已用完或请求过于频繁，请稍后重试。':`Dify 请求失败（${res.status}）：${body.message||'请检查应用配置。'}`);throw error;}
 return res;
}
export async function* events(body) {
 const decoder=new TextDecoder();let buffer='';
 for await(const chunk of body){buffer+=decoder.decode(chunk,{stream:true});let index;while((index=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,index).trim();buffer=buffer.slice(index+1);if(line.startsWith('data:')){const raw=line.slice(5).trim();if(raw&&raw!=='[DONE]')yield JSON.parse(raw);}}}
 buffer+=decoder.decode();if(buffer.trim().startsWith('data:'))yield JSON.parse(buffer.trim().slice(5));
}
export function extractImages(value) {
 const urls=new Set();
 const visit=(v,key='')=>{if(!v)return;
  if(typeof v==='string'){
   for(const m of v.matchAll(/!\[[^\]]*\]\(\s*(https?:\/\/[^\s)]+)(?:\s+[^)]*)?\)/g)) urls.add(m[1]);
   for(const m of v.matchAll(/https?:\/\/[^\s<>"\\)]+/g)){const u=m[0].replace(/[。,;]+$/,'');if(/\.(png|jpe?g|webp)(\?|$)|\/image-preview|\/file-preview|\/files\/tools\//i.test(u)||/^(url|image_url|image|download_url)$/.test(key))urls.add(u);}
   if(v.trim().startsWith('{')||v.trim().startsWith('[')){try{visit(JSON.parse(v));}catch{}}
  }else if(Array.isArray(v))v.forEach(x=>visit(x,key));else if(typeof v==='object')Object.entries(v).forEach(([k,x])=>visit(x,k));
 };visit(value);return [...urls];
}

// Dify emits the same file in message_file, outputs and Markdown with different signed queries.
export function uniqueImageUrls(urls) {
 const unique=new Map();
 for(const url of urls){try{const u=new URL(url);const key=u.hostname==='upload.dify.ai'&&/^\/files\//.test(u.pathname)?u.origin+u.pathname:u.href;unique.set(key,url);}catch{}}
 return [...unique.values()];
}
