import http from 'node:http';
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isIP} from 'node:net';
import {lookup} from 'node:dns/promises';
import {keyStatus,saveKey} from '../scripts/credentials.mjs';
import {dify,events,extractImages,uniqueImageUrls,ratios,scenes} from './dify.mjs';
const root=fileURLToPath(new URL('../.local-data/',import.meta.url));mkdirSync(root,{recursive:true,mode:0o700});
const jobs=new Map();const listeners=new Map();const MAX=3_000_000;let accepting=false;
for(const name of readdirSync(root).filter(x=>/^job-.*\.json$/.test(x))){try{const j=JSON.parse(readFileSync(path.join(root,name)));if(j.status==='running'){j.status='error';j.error='本地服务已重启，此任务中断。请查看 Dify 运行记录后再决定是否重新生成。';j.events.push({kind:'error',message:j.error});writeFileSync(path.join(root,name),JSON.stringify(j),{mode:0o600});}jobs.set(j.id,j);}catch{}}
const persist=j=>writeFileSync(path.join(root,`job-${j.id}.json`),JSON.stringify(j),{mode:0o600});
const emit=(j,kind,data)=>{const event={kind,...data};j.events.push(event);for(const r of listeners.get(j.id)||[])r.write(`data: ${JSON.stringify(event)}\n\n`);persist(j);};
const publicJob=j=>({id:j.id,status:j.status,ratio:j.ratio,scene:j.scene,count:j.count,prompt:j.prompt,created:j.created,images:j.images,error:j.error,events:j.events,answer:j.answer,source:`/api/jobs/${j.id}/source`});
function fail(message,status=400){return Object.assign(new Error(message),{status});}
function mimeOf(b){if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';if(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp';return null;}
function privateAddress(ip){return isIP(ip)===6||/^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|22[4-9]\.|23\d\.|24\d\.|25\d\.)/.test(ip);}
async function safeImage(url){
 for(let hop=0;hop<4;hop++){
  const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||u.hostname==='localhost'||isIP(u.hostname))throw new Error('图片地址不安全');
  const addresses=await lookup(u.hostname,{all:true,family:4});if(!addresses.length||addresses.some(a=>privateAddress(a.address)))throw new Error('图片地址不允许访问');
  const res=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(60000)});
  if(res.status>=300&&res.status<400){url=new URL(res.headers.get('location'),u).href;continue;}
  if(!res.ok)throw new Error(`图片下载失败（${res.status}）`);
  let size=0;const chunks=[];for await(const chunk of res.body){size+=chunk.length;if(size>30_000_000)throw new Error('生成图片过大');chunks.push(chunk);}
  const bytes=Buffer.concat(chunks),type=mimeOf(bytes);if(!type)throw new Error('返回内容不是支持的图片');return {bytes,type};
 }throw new Error('图片重定向次数过多');
}
async function run(j,bytes,type){
 try{
  emit(j,'progress',{stage:'upload',title:'正在上传商品图',detail:'图片已在浏览器中优化，正在传送至创作引擎。'});
  const form=new FormData();form.set('user',j.user);form.set('file',new Blob([bytes],{type}),'product.'+(type==='image/jpeg'?'jpg':type.split('/')[1]));
  const file=await (await dify('/files/upload',{method:'POST',body:form})).json();
  emit(j,'progress',{stage:'analyze',title:'正在理解商品',detail:'识别商品外形、颜色与细节。'});
  const response=await dify('/chat-messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({inputs:{product_image:{type:'image',transfer_method:'local_file',upload_file_id:file.id},ratio:j.ratio,scene:j.scene==='人机交互场景'?'人机交互场':j.scene,count:j.count},query:`请根据上传的商品图生成 ${j.count} 张 ${j.ratio} 的${j.scene}图片。保持商品的结构、色彩和纹理。${j.prompt||'使用自然光和适合商品的场景，制作高质量电商商品图。'}${j.scene==='两种都要'?'请合理分配商品展示与人物使用场景；总数量以请求数量为准。':''}`,response_mode:'streaming',user:j.user,auto_generate_name:false})});
  let finished=false,workflow=false;const urls=new Set();
  for await(const e of events(response.body)){
   if(e.conversation_id)j.conversationId=e.conversation_id;if(e.workflow_run_id)j.workflowRunId=e.workflow_run_id;
   if(e.event==='workflow_started')workflow=true;
   if(e.event==='node_started'){
    const title=String(e.data?.title||'执行创作步骤');const t=e.data?.node_type;
    const stage=/用户输入/.test(title)||t==='start'?'upload':/看图识|识别|分析商品/.test(title)?'analyze':/设计|方案|提示|prompt|编排/i.test(title)?'compose':/出图|回答|结果|整理/.test(title)||t==='answer'?'save':/编辑图|生图|生成|image|render|工具/i.test(title)||t==='tool'?'generate':'analyze';
    emit(j,'progress',{stage,title,detail:'来自创作引擎的实时进度'});
   }
   if(e.event==='message'||e.event==='agent_message')j.answer+=(e.answer||'');
   if(e.event==='message_replace')j.answer=e.answer||'';
   if(e.event==='message_file'&&e.type==='image'&&e.url)urls.add(e.url);
   if(e.event==='workflow_finished'){
    if(e.data?.status==='failed'||e.data?.status==='stopped')throw new Error(e.data.error||'创作引擎执行失败，请重试。');
    if(['succeeded','partial-succeeded'].includes(e.data?.status)){finished=true;extractImages(e.data.outputs).forEach(u=>urls.add(u));}
   }
   if(e.event==='message_end'&&!workflow)finished=true;
   if(e.event==='error')throw new Error(e.message||'创作引擎返回错误。');
  }
  if(!finished)throw new Error('与创作引擎的连接已中断，未收到完成确认。请查看 Dify 运行记录后再重试。');
  extractImages(j.answer).forEach(u=>urls.add(u));
  if(!urls.size)throw new Error(/没有生成|一张图都没有|生图模型繁忙/.test(j.answer)?'Dify 生图模型本次没有返回图片，可能是模型繁忙或生成失败。请稍后重试。':'工作流已结束，但没有返回图片。请检查 Dify 的回答节点是否输出图片链接。');
  emit(j,'progress',{stage:'save',title:'正在整理生成结果',detail:'保存原图，准备图片墙和下载。'});
  const failures=[],seenHashes=new Set();
  for(const url of uniqueImageUrls(urls)){try{const {bytes,type}=await safeImage(url);const hash=createHash('sha256').update(bytes).digest('hex');if(seenHashes.has(hash))continue;seenHashes.add(hash);const id=randomUUID();writeFileSync(path.join(root,id),bytes,{mode:0o600});j.images.push({id,type,url:`/api/jobs/${j.id}/images/${id}`,name:`商品场景-${j.images.length+1}.${type==='image/jpeg'?'jpg':type.split('/')[1]}`});}catch(e){failures.push(e.message);}}
  if(!j.images.length)throw new Error(`图片生成成功，但保存失败：${failures[0]||'无法下载'}`);
  j.status='done';emit(j,'done',{images:j.images,detail:j.images.length===j.count&&!failures.length?'图片已生成，可以下载原图。':`已保存 ${j.images.length} 张，期望 ${j.count} 张。${failures.length?'部分图片下载失败。':'实际数量由 Dify 工作流返回。'}`});
 }catch(e){j.status='error';j.error=e.message==='fetch failed'?'连接创作引擎失败，请检查网络或本机代理后重试。':e.message;emit(j,'error',{message:j.error});}
 finally{for(const r of listeners.get(j.id)||[])r.end();listeners.delete(j.id);persist(j);}
}
export async function handler(req,res){
 const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 try{
  const host=req.headers.host||'';if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))throw fail('不允许的主机',403);
  if(req.headers.origin&&new URL(req.headers.origin).host!==host)throw fail('不允许的来源',403);
  if(req.headers['sec-fetch-site']==='cross-site')throw fail('不允许跨站请求',403);
  const url=new URL(req.url,'http://'+host);const parts=url.pathname.split('/').filter(Boolean);
  let user=req.headers.cookie?.match(/(?:^|; )studio_user=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if(!user){user=randomUUID();res.setHeader('Set-Cookie',`studio_user=${user}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`);}
  if(url.pathname==='/api/settings'&&req.method==='GET'){json(200,keyStatus());return;}
  if(url.pathname==='/api/settings'&&req.method==='POST'){
   if(req.headers['content-type']?.split(';')[0]!=='application/json')throw fail('需要 JSON 请求。',415);
   if(req.headers.origin!==`http://${host}`)throw fail('请从本地设置页面提交。',403);
   if(process.env.DIFY_API_KEY)throw fail('当前密钥来自 .env 或服务端环境变量，请在那里修改。',409);
   if(accepting||[...jobs.values()].some(j=>j.status==='running'))throw fail('请在当前生成任务结束后修改密钥。',409);
   let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>4096)throw fail('请求过大。',413);chunks.push(c);}
   let value;try{value=JSON.parse(Buffer.concat(chunks).toString()).apiKey;}catch{throw fail('请求格式错误。');}
   if(typeof value!=='string'||!/^app-[A-Za-z0-9_-]{12,200}$/.test(value.trim()))throw fail('请输入以 app- 开头的有效密钥。');
   try{saveKey(value);}catch{throw fail('加密保存失败，请检查服务端配置。',500);}
   json(200,keyStatus());return;
  }
  if(url.pathname==='/api/health'){json(200,{ok:true});return;}
  if(url.pathname==='/api/jobs'&&req.method==='GET'){json(200,[...jobs.values()].filter(j=>j.user===user).sort((a,b)=>b.created-a.created).map(publicJob));return;}
  if(url.pathname==='/api/jobs'&&req.method==='POST'){
   if(!keyStatus().configured)throw fail('请先在右上角「API 设置」中填写 Dify API Key。');
   if(accepting||[...jobs.values()].some(j=>j.status==='running'))throw fail('已有图片正在生成，请完成后再试。',429);
   accepting=true;
   try{
   if(Number(req.headers['content-length'])>MAX+65536)throw fail('图片必须小于 3 MB。',413);
   let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>MAX+65536)throw fail('图片必须小于 3 MB。',413);chunks.push(chunk);}
   const data=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':req.headers['content-type']||''},body:Buffer.concat(chunks)}).formData();
   const file=data.get('file'),ratio=data.get('ratio'),scene=data.get('scene'),count=Number(data.get('count')),prompt=String(data.get('prompt')||'').trim();
   if(!file||typeof file==='string'||!file.size||file.size>MAX)throw fail('请上传一张 3 MB 以内的商品图。');
   if(!ratios.includes(ratio)||!scenes.includes(scene)||!Number.isInteger(count)||count<1||count>4||prompt.length>2000)throw fail('请检查尺寸、场景、数量或描述长度。');
   const bytes=Buffer.from(await file.arrayBuffer()),type=mimeOf(bytes);if(!type)throw fail('图片格式不支持，请使用 JPG、PNG 或 WebP。');
   const id=randomUUID();const j={id,user,ratio,scene,count,prompt,status:'running',created:Date.now(),events:[],images:[],answer:'',sourceType:type};jobs.set(id,j);writeFileSync(path.join(root,`source-${id}`),bytes,{mode:0o600});persist(j);json(202,publicJob(j));void run(j,bytes,type);return;
   }finally{accepting=false;}
  }
  if(parts[1]==='jobs'&&parts[2]){
   const j=jobs.get(parts[2]);if(!j||j.user!==user)throw fail('任务不存在。',404);
   if(parts[3]==='events'){
    res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});
    j.events.forEach(e=>res.write(`data: ${JSON.stringify(e)}\n\n`));
    if(j.status!=='running'){res.end();return;}if(!listeners.has(j.id))listeners.set(j.id,new Set());listeners.get(j.id).add(res);
    const timer=setInterval(()=>res.write(': ping\n\n'),10000);res.on('close',()=>{clearInterval(timer);listeners.get(j.id)?.delete(res);});return;
   }
   if(parts[3]==='source'){res.writeHead(200,{'Content-Type':j.sourceType,'Cache-Control':'private, max-age=86400'});res.end(readFileSync(path.join(root,`source-${j.id}`)));return;}
   if(parts[3]==='images'){
    const img=j.images.find(i=>i.id===parts[4]);if(!img)throw fail('图片不存在。',404);
    res.writeHead(200,{'Content-Type':img.type,'Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff',...(url.searchParams.has('download')?{'Content-Disposition':`attachment; filename="product-${img.id.slice(0,8)}.${img.type==='image/jpeg'?'jpg':img.type.split('/')[1]}"; filename*=UTF-8''${encodeURIComponent(img.name)}`}:{})});res.end(readFileSync(path.join(root,img.id)));return;
   }
   json(200,publicJob(j));return;
  }
  if(url.pathname==='/api/acceptance'&&req.method==='GET'){
   const filename=existsSync(path.join(root,'acceptance.json'))?path.join(root,'acceptance.json'):fileURLToPath(new URL('../public/acceptance/gallery.json',import.meta.url));json(200,existsSync(filename)?JSON.parse(readFileSync(filename)):null);return;
  }
  throw fail('接口不存在。',404);
 }catch(e){json(e.status||500,{error:e.status?e.message:'服务暂时无法处理请求，请重试。'});}
}
http.createServer(handler).listen(4311,'127.0.0.1',()=>console.log('Local API ready at http://127.0.0.1:4311'));
