'use client';
import {useState,useEffect,useRef} from 'react';
import {Plus,Sparkles,ImagePlus,Image as ImageIcon,PanelLeftClose,PanelLeftOpen,ChevronDown,Check,Download,X,Maximize2,LoaderCircle,Leaf,ArrowUpRight,SlidersHorizontal,Clock3,Camera,Layers,RefreshCw,MessageCircle,Info} from 'lucide-react';
import {compressPhoto} from '@/lib/compress';
import ApiSettings from '@/components/api-settings';
type Picture={id:string;url:string;name:string};
type Progress={kind:string;stage?:string;title?:string;detail?:string;message?:string;images?:Picture[]};
type Job={id:string;status:string;ratio:string;scene:string;count:number;prompt:string;created:number;source:string;images:Picture[];events:Progress[];error?:string};
const ratios=['1:1','3:4','4:3','2:3','3:2','16:9','9:16'];
const scenes=['两种都要','纯商品展示场景','人机交互场景'];
const steps=['上传商品','理解商品','构思场景','生成图片','整理结果'];
const stageIndex:Record<string,number>={upload:0,analyze:1,compose:2,generate:3,save:4};
const formatSize=(n:number)=>n<1_000_000?`${Math.round(n/1000)} KB`:`${(n/1_000_000).toFixed(2)} MB`;
export default function Studio(){
 const [keyConfigured,setKeyConfigured]=useState<boolean|null>(null);
 const [jobs,setJobs]=useState<Job[]>([]),[active,setActive]=useState<string|null>(null),[sample,setSample]=useState<Job|null>(null);
 const [photo,setPhoto]=useState<File|null>(null),[preview,setPreview]=useState(''),[sizeInfo,setSizeInfo]=useState('');
 const [prompt,setPrompt]=useState(''),[ratio,setRatio]=useState('1:1'),[scene,setScene]=useState('两种都要'),[count,setCount]=useState(2);
 const [compressing,setCompressing]=useState(false),[submitting,setSubmitting]=useState(false),[error,setError]=useState(''),[drag,setDrag]=useState(false);
 const [sidebar,setSidebar]=useState(false),[lightbox,setLightbox]=useState<Picture|null>(null),[now,setNow]=useState(Date.now()),[online,setOnline]=useState(false),[reconnecting,setReconnecting]=useState(false);
 const fileRef=useRef<HTMLInputElement>(null),bottomRef=useRef<HTMLDivElement>(null),pickSeq=useRef(0);
 const current=active===sample?.id?sample:jobs.find(j=>j.id===active);
 const running=jobs.some(j=>j.status==='running'),busy=compressing||submitting||running;
 useEffect(()=>{Promise.all([fetch('/api/jobs').then(r=>{if(!r.ok)throw Error();return r.json() as Promise<Job[]>}),fetch('/api/acceptance').then(r=>r.json() as Promise<Job|null>)]).then(([list,example])=>{setJobs(list);setSample(example);setOnline(true);const pending=list.find((j:Job)=>j.status==='running');if(pending){setActive(pending.id);setRatio(pending.ratio);setScene(pending.scene);setCount(pending.count);fetch(pending.source).then(r=>r.blob()).then(blob=>{setPhoto(new File([blob],'product.jpg',{type:blob.type}));setPreview(URL.createObjectURL(blob));setSizeInfo(formatSize(blob.size));}).catch(()=>{});}}).catch(()=>setError('本地服务未连接，请先启动项目。'));},[]);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview]);
 const runningId=jobs.find(j=>j.status==='running')?.id;
 useEffect(()=>{if(!runningId)return;const stream=new EventSource(`/api/jobs/${runningId}/events`);let terminal=false;let replay:Progress[]=[];
  stream.onopen=()=>{replay=[];setReconnecting(false)};
  stream.onmessage=event=>{const e:Progress=JSON.parse(event.data);replay.push(e);setJobs(list=>list.map(j=>j.id!==runningId?j:{...j,events:[...replay],...(e.kind==='done'?{status:'done',images:e.images||[]}:e.kind==='error'?{status:'error',error:e.message}:{})}));if(e.kind==='done'||e.kind==='error'){terminal=true;stream.close();setReconnecting(false);}};
  stream.onerror=()=>{if(!terminal)setReconnecting(true)};
  return()=>stream.close();
 },[runningId]);
 useEffect(()=>{if(!lightbox)return;const listener=(e:KeyboardEvent)=>{if(e.key==='Escape')setLightbox(null)};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener)},[lightbox]);
 async function pick(file:File){const seq=++pickSeq.current;setError('');setCompressing(true);try{const result=await compressPhoto(file);if(seq!==pickSeq.current)return;setPhoto(result.file);setPreview(URL.createObjectURL(result.file));setSizeInfo(`${formatSize(result.original)} → ${formatSize(result.file.size)}`);}catch(e){if(seq===pickSeq.current)setError((e as Error).message);}finally{if(seq===pickSeq.current)setCompressing(false)}}
 async function useSample(){try{const blob=await fetch('/assets/sample-product.png').then(r=>r.blob());await pick(new File([blob],'竹纹茶碗.png',{type:'image/png'}));}catch{setError('示例图片读取失败。')}}
 async function generate(){if(!photo||busy)return;if(!keyConfigured){setError('请先在右上角「API 设置」中填写 Dify API Key。');return;}setError('');setSubmitting(true);try{const form=new FormData();form.set('file',photo);form.set('ratio',ratio);form.set('scene',scene);form.set('count',String(count));form.set('prompt',prompt);
  const res=await fetch('/api/jobs',{method:'POST',body:form});const data=await res.json() as Job & {error?:string};if(!res.ok)throw new Error(data.error||'提交失败，请重试。');setJobs(list=>[data,...list]);setActive(data.id);setPrompt('');setTimeout(()=>bottomRef.current?.scrollIntoView({behavior:'smooth',block:'end'}),100);
 }catch(e){setError((e as Error).message)}finally{setSubmitting(false)}}
 function newChat(){setActive(null);setSidebar(false);setError('');setPrompt('')}
 const last=current?.events.filter(e=>e.kind==='progress').at(-1);
 const stage=current?.status==='done'?5:Math.max(0,...(current?.events.map(e=>stageIndex[e.stage||'']||0)||[]));
 const seconds=current?Math.max(0,Math.floor((now-current.created)/1000)):0;
 return <div className="studio-shell">
  {sidebar&&<button className="sidebar-backdrop" aria-label="关闭侧栏" onClick={()=>setSidebar(false)}/>}
  <aside className={`sidebar ${sidebar?'is-open':''}`}>
   <a className="brand" href="/" aria-label="造景首页"><span className="brand-symbol"><Sparkles size={23}/></span><span>造景<span className="brand-en">STUDIO</span></span></a>
   <button className="new-chat" onClick={newChat}><Plus size={18}/>开启新创作</button>
   <div className="nav-label">工作空间</div>
   <button className="nav-item selected" onClick={newChat}><Layers size={18}/>商品图 Agent<span className="beta">BETA</span></button>
   <div className="nav-label history-label">最近创作 <span>{jobs.length.toString().padStart(2,'0')}</span></div>
   <div className="history-list">{jobs.length===0?<p className="history-empty">灵感值得被留下。<br/>你的创作会出现在这里。</p>:jobs.map(j=><button key={j.id} className={`history-item ${active===j.id?'active':''}`} onClick={()=>{setActive(j.id);setSidebar(false)}}><MessageCircle size={16}/><span>{j.prompt||`${j.scene} · ${j.count} 张`}</span>{j.status==='running'&&<LoaderCircle size={14} className="spin"/>}</button>)}</div>
   {sample&&<button className="verified-example" onClick={()=>{setActive(sample.id);setSidebar(false)}}><img src="/assets/sample-product.png" alt="竹纹茶碗"/><span>一只茶碗的场景实验<small>查看真实生成作品</small></span><ArrowUpRight size={16}/></button>}
   <div className="sidebar-note"><span className="note-icon"><Leaf size={20}/></span><strong>少一点拍摄成本，<br/>多一点创作可能。</strong><p>让每一个商品，都有自己的故事。</p></div>
   <div className="profile"><div className="avatar">S</div><div>我的工作室<small>本地创作空间</small></div><span className="profile-badge">LOCAL</span></div>
  </aside>
  <main>
   <header className="topbar"><div className="breadcrumbs"><button className="icon-button mobile-menu" aria-label="打开侧栏" onClick={()=>setSidebar(true)}><PanelLeftOpen size={20}/></button><span>工作台</span><i>/</i><strong>商品图 Agent</strong><span className="version">V 1.0</span></div><div className="header-actions"><ApiSettings onStatus={setKeyConfigured}/><div className="connection"><span className={online?'online':''}/>{online?(keyConfigured?'创作引擎已就绪':'请配置 API Key'):'连接创作引擎中'}</div></div></header>
   <div className={`workspace ${current?'has-conversation':''}`}>
    {!current?<section className="welcome">
     <div className="eyebrow"><span/>YOUR PRODUCT, REIMAGINED</div>
     <h1>让好商品，<br className="mobile-break"/><span>自带好场景。</span><Sparkles className="hero-spark" size={28}/></h1>
     <p className="intro">上传一张商品照，剩下的交给造景。<br className="mobile-break"/>从纯净展示到真实使用，灵感即刻成像。</p>
     <div className="inspiration-row">
      <button className="inspiration" onClick={()=>setPrompt('自然窗光，浅色背景，干净的构图，让商品成为画面的主角。')}><span className="mini-scene scene-light"><i/><i/><i/></span><span><strong>自然光影</strong><small>让质感自然流露</small></span><Plus size={15}/></button>
      <button className="inspiration" onClick={()=>setPrompt('有温度的日常生活场景，真实的人物使用互动，自然抓拍的感觉。')}><span className="mini-scene scene-life"><i/><i/><i/></span><span><strong>生活叙事</strong><small>把商品放进日常</small></span><Plus size={15}/></button>
      <button className="inspiration" onClick={()=>setPrompt('简约高级的商业摄影，柔和棚拍光线，低饱和配色，突出商品材质与细节。')}><span className="mini-scene scene-studio"><i/><i/><i/></span><span><strong>极简棚拍</strong><small>聚焦每一处细节</small></span><Plus size={15}/></button>
     </div>
    </section>:<section className="conversation" aria-label="创作对话">
     <div className="conversation-date">{new Date(current.created).toLocaleDateString('zh-CN',{month:'long',day:'numeric'})} · 一次新的灵感</div>
     <div className="user-message"><div className="user-bubble"><img src={current.source} alt="上传的商品原图"/><div><p>{current.prompt||'帮我为这件商品创造新的场景。'}</p><div className="message-tags"><span>{current.ratio}</span><span>{current.scene}</span><span>{current.count} 张</span></div></div></div><div className="avatar">S</div></div>
     <div className="agent-message"><span className="agent-avatar"><Sparkles size={18}/></span><div className="agent-content"><div className="agent-name">造景 <span>你的商品视觉搭档</span></div>
      {current.status==='running'?<><p>收到，让我们为这件商品找到更好的出场方式。</p><div className="progress-card" role="status" aria-live="polite"><div className="progress-heading"><span className="processing-orb"><Sparkles size={21}/></span><div><strong>{reconnecting?'正在恢复进度连接…':last?.title||'正在准备创作'}</strong><small>{last?.detail||'即将开始上传商品图'}</small></div><span className="elapsed">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span></div><div className="steps">{steps.map((s,i)=><div key={s} className={i<stage?'complete':i===stage?'current':''}><span>{i<stage?<Check size={12}/>:i===stage?<LoaderCircle size={12} className="spin"/>:<span className="step-dot"/>}</span><small>{s}</small></div>)}</div><p className="progress-note">{seconds>120?'精细的画面还在打磨中，请再等一会儿。':'通常需要 1–2 分钟，好场景值得等一会儿。'}刷新页面后可继续查看。</p></div><div className="pending-wall" style={{gridTemplateColumns:`repeat(${Math.min(current.count,2)},1fr)`}}>{Array.from({length:current.count},(_,i)=><div key={i} style={{aspectRatio:current.ratio.replace(':','/')}}><ImageIcon size={26}/><span>正在创造新的可能</span></div>)}</div></>:current.status==='error'?<div className="error-card" role="alert"><strong>这次创作没能完成</strong><p>{current.error}</p><button className="text-button" onClick={async()=>{setRatio(current.ratio);setScene(current.scene);setCount(current.count);setPrompt(current.prompt);try{const blob=await fetch(current.source).then(r=>r.blob());await pick(new File([blob],'product.jpg',{type:blob.type}));setError('已恢复本次参数，点击「生成」重新提交。')}catch{setError('请重新上传商品图后重试。')}}}><RefreshCw size={14}/>恢复参数，重新创作</button></div>:<><p>场景已就位。看看商品在新画面里的样子。</p><div className="result-meta"><span><Check size={14}/>已完成 {current.images.length} 张作品</span><span>{current.ratio} · 原图可下载</span></div><div className="image-wall">{current.images.map((img,i)=><article className="image-card" key={img.id}><button className="image-preview" onClick={()=>setLightbox(img)} aria-label={`查看第 ${i+1} 张大图`}><img src={img.url} alt={`生成的商品场景图 ${i+1}`} style={{aspectRatio:current.ratio.replace(':','/')}}/><span className="expand-icon"><Maximize2 size={17}/></span></button><div className="image-caption"><span>场景 {String(i+1).padStart(2,'0')}</span><a href={`${img.url}?download=1`} download={img.name}><Download size={15}/>下载原图</a></div></article>)}</div><p className="result-note">{current.events.find(e=>e.kind==='done')?.detail||'所有图片均由你的商品原图真实生成。'}</p></>}
     </div></div>
    </section>}
    <section className="composer-area" aria-label="商品图创作输入区">
     {!current&&<div className="composer-heading"><span><Sparkles size={16}/>从一张商品图开始</span><small>你负责灵感，我负责成像</small></div>}
     <div className={`composer ${drag?'dragging':''}`} onDragOver={e=>{e.preventDefault();if(!busy)setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(!busy&&e.dataTransfer.files[0])void pick(e.dataTransfer.files[0])}}>
      <div className="composer-content">
       <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" className="visually-hidden" onChange={e=>{if(e.target.files?.[0])void pick(e.target.files[0]);e.target.value=''}} disabled={busy} aria-label="上传商品照片"/>
       <div className={`upload-tile ${preview?'has-photo':''}`}>{preview?<><img src={preview} alt="待生成的商品图"/><button className="remove-photo" aria-label="移除商品图" disabled={busy} onClick={()=>{setPhoto(null);setPreview('');setSizeInfo('')}}><X size={12}/></button><span className="photo-ready"><Check size={10}/>已优化</span></>:<button type="button" onClick={()=>fileRef.current?.click()} disabled={busy}><span className="upload-icon">{compressing?<LoaderCircle className="spin" size={21}/>:<ImagePlus size={22}/>}</span><strong>{compressing?'处理照片中':'上传商品图'}</strong><small>点击或拖放图片</small></button>}</div>
       <div className="prompt-area"><textarea value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={2000} disabled={running||submitting} placeholder="想把商品放进什么场景？试试「晨光下的木质茶桌，有一只手轻轻拿起茶碗」" aria-label="描述你想要的商品场景" onKeyDown={e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();void generate()}}}/><div className="input-note">{compressing?<><LoaderCircle size={12} className="spin"/>正在浏览器中优化照片…</>:photo?<><Check size={12}/>{sizeInfo} · 已满足 3 MB 上传限制</>:<><Info size={13}/>手机照片也可以，上传前自动压缩</>}</div></div>
      </div>
      <div className="composer-toolbar"><div className="options"><label className="option-control"><span className="ratio-icon"/> <span className="option-label">尺寸</span><select value={ratio} disabled={busy} onChange={e=>setRatio(e.target.value)} aria-label="图片尺寸">{ratios.map(r=><option key={r}>{r}</option>)}</select><ChevronDown size={13}/></label><label className="option-control scene-option"><Layers size={15}/><select value={scene} disabled={busy} onChange={e=>setScene(e.target.value)} aria-label="场景类型">{scenes.map(s=><option key={s}>{s}</option>)}</select><ChevronDown size={13}/></label><label className="option-control"><ImageIcon size={15}/><select value={count} disabled={busy} onChange={e=>setCount(Number(e.target.value))} aria-label="生成数量">{[1,2,3,4].map(n=><option key={n} value={n}>{n} 张</option>)}</select><ChevronDown size={13}/></label></div><button className="generate-button" disabled={!photo||busy||!online||keyConfigured!==true} onClick={()=>void generate()}>{submitting||running?<LoaderCircle size={17} className="spin"/>:<Sparkles size={17}/>}<span>{submitting?'提交中':running?'生成中':'生成'}</span>{!running&&<kbd>⌘ ↵</kbd>}</button></div>
     </div>
     {error&&<div className="inline-error" role="alert">{error}<button aria-label="关闭提示" onClick={()=>setError('')}><X size={15}/></button></div>}
     <div className="composer-footer"><span>JPG / PNG / WebP / HEIC<span className="footer-dot">·</span>保留商品细节，自由变换场景</span>{!photo&&!current&&<button disabled={busy} onClick={()=>void useSample()}>没有灵感？试试这只茶碗 <img src="/assets/sample-product.png" alt=""/></button>}</div>
    </section><div ref={bottomRef}/>
    {!current&&<div className="bottom-note"><span/><p>让创意回归简单</p><span/></div>}
   </div>
   <footer className="page-footer"><span>造景 STUDIO</span>用 AI，为商品创造更多可能<span>AI 生成内容，请以实际商品为准</span></footer>
  </main>
  {lightbox&&<div className="lightbox" role="dialog" aria-modal="true" aria-label="生成图片大图" onClick={()=>setLightbox(null)}><button className="lightbox-close" autoFocus onClick={()=>setLightbox(null)} aria-label="关闭大图"><X size={24}/></button><img src={lightbox.url} alt={lightbox.name} onClick={e=>e.stopPropagation()}/><a className="lightbox-download" href={`${lightbox.url}?download=1`} download={lightbox.name} onClick={e=>e.stopPropagation()}><Download size={18}/>下载原图</a></div>}
 </div>;
}
