import { useEffect, useState } from 'react';
import type { SeriesApi, ProjectStatus, KnowledgeState, KnowledgeSource, KnowledgeItem, KnowledgeReceipt } from '../api';

const kinds = {scene: '世界设定', character: '角色', memory: '剧情与角色记忆'};
const field = 'w-full rounded-lg border border-border-solid bg-bg p-2 text-sm text-heading';
const button = 'rounded-lg border border-primary/50 px-3 py-2 text-sm text-primary disabled:opacity-40';

export function KnowledgePanel({api, status, busy, onClose}: {api: SeriesApi; status: ProjectStatus; busy: boolean; onClose: () => void}) {
  const [state, setState] = useState<KnowledgeState | null>(null);
  const [world, setWorld] = useState('');
  const [worlds, setWorlds] = useState<string[]>([]);
  const [kind, setKind] = useState('scene');
  const [query, setQuery] = useState('');
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [selected, setSelected] = useState<KnowledgeSource[]>([]);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [ref, setRef] = useState('');
  const [receipt, setReceipt] = useState<KnowledgeReceipt | null>(null);
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const locked = pending || busy;
  const readonly = !!receipt && receipt.state !== 'pending';
  const canonical = status.items.filter(i => i.canonical && ['bible','outline','arc','profile','script','novel','game-design'].includes(i.kind));
  useEffect(() => {
    let active = true;
    Promise.all([api.knowledge(status.project_id), api.knowledgeWorlds()]).then(([s,w]) => {
      if (active) {setState(s); setWorld(s.world_id); setWorlds(w.items.map(v=>v.world_id).filter(Boolean));}
    }).catch(e=>{if(active)setError(String(e.message || e));});
    return () => {active=false;};
  }, [api, status.project_id]);
  const run = async (task: () => Promise<void>) => {
    setPending(true);setError('');setNotice('');
    try {await task();} catch(e) {setError(e instanceof Error ? e.message : String(e));}
    finally {setPending(false);}
  };
  const show = (value: KnowledgeReceipt | null) => {setReceipt(value);setItems(value?.items || []);};
  const search = (at=0) => run(async()=>{
    const page=await api.knowledgeSources(world,kind,query,at);setSources(page.items);setTotal(page.total);setOffset(at);
  });
  const save = () => run(async()=>{
    const value=await api.selectKnowledge(status.project_id,world,state!.revision,selected.map(s=>({archive_id:s.archive_id,revision:s.revision,memory_source:s.memory_source})));
    setState(value);setSelected([]);setNotice('素材快照已保存，后续创作对话将自动使用。');
  });
  const change = (index: number, patch: Partial<KnowledgeItem>) => setItems(items.map((item,i)=>i===index?{...item,...patch}:item));
  return <section aria-label="项目知识与记忆" className="absolute inset-0 z-30 flex flex-col bg-bg text-body">
    <header className="flex items-center justify-between border-b border-border-solid p-4"><h2 className="text-lg text-heading">知识与记忆 · {status.title}</h2><button className={button} disabled={pending} onClick={onClose}>关闭知识面板</button></header>
    <div className="flex-1 space-y-5 overflow-y-auto p-4">
      <p className="text-sm text-muted">选用记忆与知识部的世界设定、角色和记忆。素材按公司与世界隔离，保存快照后用于创作；新内容须单独审核后回写。</p>
      {error && <p role="alert" className="rounded-lg border border-red-500/40 p-3 text-red-300">{error}</p>}
      {notice && <p role="status" className="text-primary">{notice}</p>}
      {pending && <p role="status">正在处理，请稍候…</p>}
      <label className="block text-sm">项目世界<input aria-label="项目世界" list="series-knowledge-worlds" className={field} value={world} disabled={locked || !!state?.world_id} onChange={e=>{setWorld(e.target.value);setSources([]);setSelected([]);}}/></label>
      <datalist id="series-knowledge-worlds">{worlds.map(w=><option key={w} value={w}/>)}</datalist>
      <p className="text-xs text-muted">绑定后世界不再变更；使用其他世界请创建新项目。可先输入新世界编号，再从定稿作品回写知识。</p>
      <div className="flex flex-wrap gap-2">
        <select aria-label="知识类型" className={field+' max-w-48'} disabled={locked} value={kind} onChange={e=>{setKind(e.target.value);setSources([]);setOffset(0);}}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <input aria-label="搜索知识" className={field+' max-w-60'} value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索名称或内容"/>
        <button className={button} disabled={locked || !world.trim()} onClick={()=>search()}>查找已有资料</button>
      </div>
      {sources.map(s=><label key={s.archive_id} className="flex gap-3 rounded-lg border border-border-solid p-3"><input type="checkbox" aria-label={'选用 '+s.name} disabled={locked || state?.snapshots.some(v=>v.archive_id===s.archive_id)} checked={selected.some(v=>v.archive_id===s.archive_id) || !!state?.snapshots.some(v=>v.archive_id===s.archive_id)} onChange={e=>setSelected(e.target.checked?[...selected,s]:selected.filter(v=>v.archive_id!==s.archive_id))}/><span><strong className="text-heading">{s.name}</strong><small className="ms-2">v{s.revision}</small><p className="whitespace-pre-wrap text-sm">{s.description}</p></span></label>)}
      {!!sources.length && <div className="flex gap-3 text-sm"><button disabled={locked||offset===0} onClick={()=>search(Math.max(0,offset-30))}>上一页</button><span>共 {total} 项</span><button disabled={locked||offset+30>=total} onClick={()=>search(offset+30)}>下一页</button></div>}
      <button className={button} disabled={locked || !state || !world.trim() || (!!state.world_id && !selected.length)} onClick={save}>保存世界与选材（{selected.length} 项）</button>
      <details open><summary>已保存素材快照 · {state?.snapshots.length || 0} 项</summary>{state?.snapshots.map(s=><article key={s.archive_id} className="my-2 rounded-lg border border-border-solid p-3"><strong className="text-heading">{s.name}</strong><p className="text-xs text-muted">{kinds[s.kind as keyof typeof kinds] || s.kind} · v{s.revision} · {s.memory_source.world_id}</p><p className="whitespace-pre-wrap text-sm">{s.description}</p></article>)}</details>
      <hr className="border-border-solid"/>
      <h3 className="text-lg text-heading">定稿内容审核回写</h3>
      <p className="text-sm text-muted">提取不会直接入库。逐项核对内容和原文证据，再勾选批准。相同资料复用，同名冲突不覆盖。</p>
      <select aria-label="回写定稿版本" className={field} disabled={locked || !state?.world_id} value={ref} onChange={e=>{setRef(e.target.value);show(null);setError('');}}><option value="">选择已定稿版本</option>{canonical.map(i=><option key={i.canonical!} value={i.canonical!}>{i.label} · {i.canonical}</option>)}</select>
      <div className="flex gap-2"><button className={button} disabled={locked||!ref} onClick={()=>run(async()=>{show(await api.prepareKnowledge(status.project_id,world,ref));})}>提取待审内容</button><button className={button} disabled={locked||!ref} onClick={()=>run(async()=>{const value=await api.knowledgeReturn(status.project_id,world,ref);show(value);if(!value)setNotice('此版本尚无审核回执。');})}>读取审核回执</button></div>
      {receipt && <>
        <p role="status">审核状态：{receipt.state==='applied'?'回写完成':receipt.state==='applying'?'已批准，待恢复写入':'待审核'}</p>
        {items.map((item,i)=><fieldset key={i} disabled={locked||readonly} className="space-y-2 rounded-lg border border-border-solid p-3"><legend>{i+1}. {kinds[item.kind]}</legend>
          <label className="block">名称<input aria-label={`条目 ${i+1} 名称`} className={field} value={item.name} maxLength={100} onChange={e=>change(i,{name:e.target.value})}/></label>
          <label className="block">内容<textarea aria-label={`条目 ${i+1} 内容`} className={field} rows={3} maxLength={2000} value={item.description} onChange={e=>change(i,{description:e.target.value})}/></label>
          <label className="block">原文证据<textarea aria-label={`条目 ${i+1} 原文证据`} className={field} rows={2} maxLength={1000} value={item.evidence} onChange={e=>change(i,{evidence:e.target.value})}/></label>
          {!receipt.source.text.includes(item.evidence) && <p className="text-amber-300">证据不是定稿原文的连续文字，请修正后批准。</p>}
          <label><input type="checkbox" aria-label={`审核通过条目 ${i+1}`} checked={item.selected} onChange={e=>change(i,{selected:e.target.checked})}/> 审核通过</label>
          {receipt.results[i] && <p>{({created:'已写入',reused:'复用已有资料',rejected:'未批准 · 未写入'} as Record<string,string>)[receipt.results[i].status]} {receipt.results[i].archive_id}</p>}
        </fieldset>)}
        {receipt.state!=='applied' && <button className={button} disabled={locked || (!readonly && !items.some(i=>i.selected)) || items.some(i=>i.selected&&!receipt.source.text.includes(i.evidence))} onClick={()=>run(async()=>{show(await api.reviewKnowledge(status.project_id,world,ref,receipt.revision,items));})}>{receipt.state==='applying'?'重试已批准写入':`确认审核并回写 ${items.filter(i=>i.selected).length} 项`}</button>}
        <details><summary>定稿原文与来源</summary><p>{receipt.source.artifact_ref}</p><pre className="whitespace-pre-wrap text-sm">{receipt.source.text}</pre></details>
      </>}
    </div>
  </section>;
}
