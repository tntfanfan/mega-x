import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronLeft } from 'lucide-react';
import { api } from '../console/src/lib/api';
import type { Book } from './main';
import { errorMessage } from './errors';

type Published = Book & { tenant: string; world: string; source: string };
type Source = {id: string; title: string; completed: number; chapter_count: number};
type Preview = {title: string; sourceRevision: string; chapters: {number: number; title: string; text: string}[]};
export function Creator({onError, onPublished}: {onError: (s:string)=>void; onPublished:()=>void}) {
  const [companies,setCompanies] = useState<{id:string;name:string}[]>([]);
  const [publications,setPublications] = useState<Published[]>([]);
  const [editing,setEditing] = useState<Published|null>(null);
  const [displayTitle,setDisplayTitle] = useState('');
  const [cover,setCover] = useState('');
  async function savePresentation(){if(!editing)return;setBusy(true);try{await api.post(`/v1/novels/creator/${editing.id}/presentation`,{revision:editing.revision,title:displayTitle,cover});setEditing(null);setReload(x=>x+1);onPublished();setNotice('作品标题与封面已更新。');}catch(e){onError(errorMessage(e));}finally{setBusy(false);}}
  const [ready,setReady] = useState(false);
  const [tenant,setTenant] = useState('');
  const [world,setWorld] = useState('');
  const [worlds,setWorlds] = useState<string[]>([]);
  const [sources,setSources] = useState<Source[]>([]);
  const [offset,setOffset] = useState(0);
  const [total,setTotal] = useState(0);
  const [source,setSource] = useState('');
  const [preview,setPreview] = useState<Preview|null>(null);
  const [author,setAuthor] = useState('');
  const [synopsis,setSynopsis] = useState('');
  const [genre,setGenre] = useState('奇幻');
  const [prices,setPrices] = useState<Record<string,string>>({});
  const [confirmed,setConfirmed] = useState(false);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [remove,setRemove] = useState<Published|null>(null);
  const [reload,setReload] = useState(0);
  const current = publications.find(p=>p.tenant===tenant && p.world===world && p.source===source);
  useEffect(()=>{let live=true;api.get<{companies:typeof companies;publications:Published[];paymentsReady:boolean}>('/v1/novels/creator').then(d=>{if(live){setCompanies(d.companies);setPublications(d.publications);setReady(d.paymentsReady);}}).catch(e=>live&&onError(errorMessage(e)));return()=>{live=false;};},[reload]);
  useEffect(()=>{let live=true;setWorlds([]);setWorld('');setSources([]);setPreview(null);setSource('');if(!tenant)return;api.get<{items:{world_id:string}[]}>(`/v1/novels/creator/worlds?tenant=${encodeURIComponent(tenant)}`).then(d=>{if(live)setWorlds(d.items.map(x=>x.world_id));}).catch(e=>live&&onError(errorMessage(e)));return()=>{live=false;};},[tenant]);
  function clearSelection(){setSources([]);setPreview(null);setSource('');setConfirmed(false);setTotal(0);setOffset(0);}
  async function loadBooks(next=0){setBusy(true);setPreview(null);setSource('');setConfirmed(false);setNotice('');try{const d=await api.get<{items:Source[];total:number}>(`/v1/novels/creator/books?${new URLSearchParams({tenant,world,offset:String(next)})}`);setSources(d.items);setTotal(d.total);setOffset(next);}catch(e){onError(errorMessage(e));}finally{setBusy(false);}}
  async function loadPreview(id:string){setBusy(true);setPreview(null);setSource(id);setConfirmed(false);setNotice('');try{const d=await api.get<Preview>(`/v1/novels/creator/preview/${id}?${new URLSearchParams({tenant,world})}`);setPreview(d);const existing=publications.find(p=>p.tenant===tenant&&p.world===world&&p.source===id);setAuthor(existing?.author||'');setSynopsis(existing?.synopsis||'');setGenre(existing?.genre||'奇幻');const costs:Record<string,string>={};if(existing?.published){const old=await api.get<{contents:{number:number;priceFen:number}[]}>(`/v1/novels/books/${existing.id}`);old.contents.forEach(c=>costs[c.number]=(c.priceFen/100).toFixed(2));}d.chapters.forEach(c=>costs[c.number]??=(c.number===1?'0.00':'0.10'));setPrices(costs);}catch(e){onError(errorMessage(e));}finally{setBusy(false);}}
  const validPrices = !!preview?.chapters.length && preview.chapters.every(c=>/^(?:0|[1-9]\d{0,3})(?:\.\d{1,2})?$/.test(prices[c.number]||'') && Number(prices[c.number])<=1000);
  async function publish(){if(!preview)return;setBusy(true);onError('');try{const result=await api.post<Book>('/v1/novels/creator/publish',{tenant,world,source,sourceRevision:preview.sourceRevision,revision:current?.revision||0,author,synopsis,genre,prices:Object.fromEntries(Object.entries(prices).map(([k,v])=>[k,Math.round(Number(v)*100)]))});setNotice(`《${result.title}》已发布，共 ${result.chapters} 章。`);setConfirmed(false);setReload(x=>x+1);onPublished();}catch(e){onError(errorMessage(e));}finally{setBusy(false);}}
  async function unpublish(){if(!remove)return;setBusy(true);try{await api.post(`/v1/novels/creator/${remove.id}/unpublish`,{revision:remove.revision});setRemove(null);setReload(x=>x+1);onPublished();setNotice('作品已下架，原有购买记录保留。');}catch(e){onError(errorMessage(e));}finally{setBusy(false);}}
  return <main className="studio-page"><a href="#" className="back"><ChevronLeft size={16}/>返回书库</a><div className="section-heading"><div><p className="eyebrow">CREATOR STUDIO</p><h1>把故事，交给读者。</h1><p>从小说创作部选取已定稿章节，审核、定价并发布。</p></div><BookOpen size={42}/></div>{notice&&<div role="status" className="success">{notice}</div>}{!ready&&<p className="payment-note">章节定价与购买流程已开放配置；支付通道接入期间，付费章节保持锁定，免费章节可正常阅读。</p>}
    <section className="studio-box"><h2>01 / 选择作品</h2><div className="form-row"><label>所属公司 / 产线<select aria-label="所属公司" value={tenant} disabled={busy} onChange={e=>{setTenant(e.target.value);clearSelection();}}><option value="">请选择</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>作品世界<input aria-label="作品世界" list="novel-worlds" value={world} disabled={busy||!tenant} onChange={e=>{setWorld(e.target.value);clearSelection();}} placeholder="选择或输入世界编号"/><datalist id="novel-worlds">{worlds.map(w=><option key={w} value={w}/>)}</datalist></label><button className="secondary" disabled={busy||!tenant||!world.trim()} onClick={()=>loadBooks()}>读取作品</button></div>{!companies.length&&<p>还没有安装小说创作部的公司。<a href="/console/#/business/">前往工作台 →</a></p>}<div className="source-list">{sources.map(s=><button key={s.id} aria-pressed={source===s.id} disabled={busy||!s.completed} onClick={()=>loadPreview(s.id)}><span>{s.title}</span><small>{s.completed} / {s.chapter_count} 章已定稿</small></button>)}</div>{total>20&&<div className="chapter-pager"><button disabled={busy||offset===0} onClick={()=>loadBooks(offset-20)}>上一页</button><span>共 {total} 本</span><button disabled={busy||offset+20>=total} onClick={()=>loadBooks(offset+20)}>下一页</button></div>}</section>
    {preview&&<section className="studio-box"><h2>02 / 发布设置 · {preview.title}</h2><div className="form-row"><label>作者署名<input aria-label="作者署名" value={author} maxLength={100} onChange={e=>{setAuthor(e.target.value);setConfirmed(false);}}/></label><label>作品分类<input aria-label="作品分类" value={genre} maxLength={40} onChange={e=>{setGenre(e.target.value);setConfirmed(false);}}/></label></div><label>作品简介<textarea aria-label="作品简介" maxLength={2000} value={synopsis} onChange={e=>{setSynopsis(e.target.value);setConfirmed(false);}} rows={3}/></label><h3>章节预览与定价 <small>单位：元，0 表示免费试读</small></h3>{preview.chapters.map(c=><div key={c.number} className="chapter-price"><details><summary>第 {c.number} 章 · {c.title}</summary><p>{c.text}</p></details><label>¥<input aria-label={`第 ${c.number} 章价格`} inputMode="decimal" value={prices[c.number]||''} onChange={e=>{setPrices({...prices,[c.number]:e.target.value});setConfirmed(false);}}/></label></div>)}<label className="confirm-publish"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>我已核对以上正文和价格，确认有权向所有 Mega X 用户公开这些章节。</label><button className="primary" disabled={busy||!confirmed||!author.trim()||!synopsis.trim()||!genre.trim()||!validPrices} onClick={publish}>{busy?'正在发布…':current?'更新发布':'确认发布'}</button><p className="muted">仅发布上方定稿正文。后续新章节需要再次确认发布；已发布正文保留版本，避免改变读者已购内容。</p></section>}
    {editing&&<section className="studio-box" aria-label="作品展示设置"><h2>作品展示设置</h2><label>正式书名<input aria-label="正式书名" value={displayTitle} maxLength={200} onChange={e=>setDisplayTitle(e.target.value)}/></label><label>封面路径<input aria-label="封面路径" value={cover} onChange={e=>setCover(e.target.value)} placeholder="/novel-covers/cover.png"/></label>{cover&&<img className="studio-cover" src={cover} alt="封面预览"/>}<button className="primary" disabled={busy||!displayTitle.trim()||!cover} onClick={savePresentation}>保存展示</button><button className="secondary" onClick={()=>setEditing(null)}>取消</button></section>}
    <section className="studio-box"><h2>我的发布</h2>{!publications.length&&<p className="muted">暂无发布作品。</p>}{publications.map(p=><div className="publication-row" key={p.id}><div><strong>{p.title}</strong><p>{p.published?'已发布':'已下架'} · {p.chapters} 章 · {p.author}</p></div><div><button className="secondary" onClick={()=>{setEditing(p);setDisplayTitle(p.title);setCover(p.cover||'');}}>编辑展示</button>{p.published&&<><a href={`#book=${p.id}&chapter=1`}>阅读页 <ArrowUpRight size={14}/></a><button className="secondary" disabled={busy} onClick={()=>setRemove(p)}>下架</button></>}</div></div>)}</section>{remove&&<section role="dialog" aria-modal="true" aria-label="确认下架" className="inline-confirm"><h3>下架《{remove.title}》？</h3><p>下架后读者无法继续打开正文，已有购买记录保留。</p><button disabled={busy} onClick={()=>setRemove(null)}>取消</button><button className="primary" disabled={busy} onClick={unpublish}>确认下架</button></section>}
  </main>;
}
