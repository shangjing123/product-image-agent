'use client';
import {useEffect,useRef,useState} from 'react';
import {KeyRound, X, Check, LoaderCircle} from 'lucide-react';
type Status={configured:boolean;managedByEnvironment:boolean};
export default function ApiSettings({onStatus}:{onStatus:(configured:boolean)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [status,setStatus]=useState<Status|null>(null),[value,setValue]=useState(''),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{fetch('/api/settings').then(r=>{if(!r.ok)throw Error();return r.json() as Promise<Status>}).then(s=>{setStatus(s);onStatus(s.configured)}).catch(()=>setMessage('设置服务未连接，请启动本地后端。'));},[onStatus]);
 async function save(e:React.FormEvent){e.preventDefault();setSaving(true);setMessage('');try{const r=await fetch('/api/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey:value.trim()})});const data=await r.json() as Status&{error?:string};if(!r.ok)throw Error(data.error||'保存失败');setStatus(data);onStatus(data.configured);setValue('');setMessage('已加密保存。可以开始生成商品图了。');}catch(e){setMessage((e as Error).message)}finally{setSaving(false)}}
 return <><button className="settings-button" onClick={()=>dialog.current?.showModal()}><KeyRound size={15}/>API 设置{status?.configured&&<Check size={13}/>}</button>
 <dialog ref={dialog} className="settings-dialog" onClose={()=>{setValue('');setMessage('')}}>
  <div className="settings-title"><span><KeyRound size={20}/>连接你的 Dify 应用</span><button className="icon-button" aria-label="关闭 API 设置" disabled={saving} onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
  <p>填写应用的 API Key，让造景连接你的商品图 Chatflow。</p>
  <div className="settings-status">{status?.configured?'当前状态：已配置':'当前状态：尚未配置'} · https://api.dify.ai/v1</div>
  {status?.managedByEnvironment?<p className="settings-help">当前密钥来自服务端环境变量。请在本地 .env 文件或服务器环境中修改，然后重启服务。</p>:<form onSubmit={save}>
   <label htmlFor="dify-key">Dify API Key</label>
   <input id="dify-key" type="password" autoComplete="off" spellCheck={false} placeholder={status?.configured?'填写新密钥以替换现有配置':'app-…'} value={value} onChange={e=>setValue(e.target.value)} maxLength={204} required disabled={saving}/>
   <p className="settings-help">密钥仅发送给本机后端，并加密保存在 .secrets 中。页面不会回显密钥，公开仓库不包含此文件。</p>
   <button className="settings-save" type="submit" disabled={saving||!value.trim()}>{saving?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}保存配置</button>
  </form>}
  {message&&<p className="settings-message" role="status">{message}</p>}
 </dialog></>;
}
