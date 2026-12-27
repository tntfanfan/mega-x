import { ui as __ui } from "../../../../../i18n/runtime";
import { useEffect, useState } from 'react';
import type { SeriesApi, ProjectStatus, KnowledgeState, KnowledgeSource, KnowledgeItem, KnowledgeReceipt } from '../api';

const kinds = {scene: __ui("世界设定"), character: __ui("角色"), memory: __ui("剧情与角色记忆")};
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
    setState(value);setSelected([]);setNotice(__ui("素材快照已保存，后续创作对话将自动使用。"));
  });
  const change = (index: number, patch: Partial<KnowledgeItem>) => setItems(items.map((item,i)=>i===index?{...item,...patch}:item));
  return <section aria-label={__ui("项目知识与记忆")} className="absolute inset-0 z-30 flex flex-col bg-bg text-body">
    <header className="flex items-center justify-between border-b border-border-solid p-4"><h2 className="text-lg text-heading">{__ui("知识与记忆 · {{v0}}", { v0: (status.title) })}</h2><button className={button} disabled={pending} onClick={onClose}>{__ui("关闭知识面板")}</button></header>
    <div className="flex-1 space-y-5 overflow-y-auto p-4">
      <p className="text-sm text-muted">{__ui("选用记忆与知识部的世界设定、角色和记忆。素材按公司与世界隔离，保存快照后用于创作；新内容须单独审核后回写。")}</p>
      {error && <p role="alert" className="rounded-lg border border-red-500/40 p-3 text-red-300">{error}</p>}
      {notice && <p role="status" className="text-primary">{notice}</p>}
      {pending && <p role="status">{__ui("正在处理，请稍候…")}</p>}
      <label className="block text-sm">{__ui("项目世界")}<input aria-label={__ui("项目世界")} list="series-knowledge-worlds" className={field} value={world} disabled={locked || !!state?.world_id} onChange={e=>{setWorld(e.target.value);setSources([]);setSelected([]);}}/></label>
      <datalist id="series-knowledge-worlds">{worlds.map(w=><option key={w} value={w}/>)}</datalist>
      <p className="text-xs text-muted">{__ui("绑定后世界不再变更；使用其他世界请创建新项目。可先输入新世界编号，再从定稿作品回写知识。")}</p>
      <div className="flex flex-wrap gap-2">
        <select aria-label={__ui("知识类型")} className={field+' max-w-48'} disabled={locked} value={kind} onChange={e=>{setKind(e.target.value);setSources([]);setOffset(0);}}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        <input aria-label={__ui("搜索知识")} className={field+' max-w-60'} value={query} onChange={e=>setQuery(e.target.value)} placeholder={__ui("搜索名称或内容")}/>
        <button className={button} disabled={locked || !world.trim()} onClick={()=>search()}>{__ui("查找已有资料")}</button>
      </div>
      {sources.map(s=><label key={s.archive_id} className="flex gap-3 rounded-lg border border-border-solid p-3"><input type="checkbox" aria-label={__ui("选用 ")+s.name} disabled={locked || state?.snapshots.some(v=>v.archive_id===s.archive_id)} checked={selected.some(v=>v.archive_id===s.archive_id) || !!state?.snapshots.some(v=>v.archive_id===s.archive_id)} onChange={e=>setSelected(e.target.checked?[...selected,s]:selected.filter(v=>v.archive_id!==s.archive_id))}/><span><strong className="text-heading">{s.name}</strong><small className="ms-2">v{s.revision}</small><p className="whitespace-pre-wrap text-sm">{s.description}</p></span></label>)}
      {!!sources.length && <div className="flex gap-3 text-sm"><button disabled={locked||offset===0} onClick={()=>search(Math.max(0,offset-30))}>{__ui("上一页")}</button><span>{__ui("共 {{v0}} 项", { v0: (total) })}</span><button disabled={locked||offset+30>=total} onClick={()=>search(offset+30)}>{__ui("下一页")}</button></div>}
      <button className={button} disabled={locked || !state || !world.trim() || (!!state.world_id && !selected.length)} onClick={save}>{__ui("保存世界与选材（{{v0}} 项）", { v0: (selected.length) })}</button>
      <details open><summary>{__ui("已保存素材快照 · ")}{state?.snapshots.length || 0}{__ui(" 项")}</summary>{state?.snapshots.map(s=><article key={s.archive_id} className="my-2 rounded-lg border border-border-solid p-3"><strong className="text-heading">{s.name}</strong><p className="text-xs text-muted">{kinds[s.kind as keyof typeof kinds] || s.kind} · v{s.revision} · {s.memory_source.world_id}</p><p className="whitespace-pre-wrap text-sm">{s.description}</p></article>)}</details>
      <hr className="border-border-solid"/>
      <h3 className="text-lg text-heading">{__ui("定稿内容审核回写")}</h3>
      <p className="text-sm text-muted">{__ui("提取不会直接入库。逐项核对内容和原文证据，再勾选批准。相同资料复用，同名冲突不覆盖。")}</p>
      <select aria-label={__ui("回写定稿版本")} className={field} disabled={locked || !state?.world_id} value={ref} onChange={e=>{setRef(e.target.value);show(null);setError('');}}><option value="">{__ui("选择已定稿版本")}</option>{canonical.map(i=><option key={i.canonical!} value={i.canonical!}>{i.label} · {i.canonical}</option>)}</select>
      <div className="flex gap-2"><button className={button} disabled={locked||!ref} onClick={()=>run(async()=>{show(await api.prepareKnowledge(status.project_id,world,ref));})}>{__ui("提取待审内容")}</button><button className={button} disabled={locked||!ref} onClick={()=>run(async()=>{const value=await api.knowledgeReturn(status.project_id,world,ref);show(value);if(!value)setNotice(__ui("此版本尚无审核回执。"));})}>{__ui("读取审核回执")}</button></div>
      {receipt && <>
        <p role="status">{__ui("审核状态：")}{receipt.state==='applied'?__ui("回写完成"):receipt.state==='applying'?__ui("已批准，待恢复写入"):__ui("待审核")}</p>
        {items.map((item,i)=><fieldset key={i} disabled={locked||readonly} className="space-y-2 rounded-lg border border-border-solid p-3"><legend>{i+1}. {kinds[item.kind]}</legend>
          <label className="block">{__ui("名称")}<input aria-label={__ui("条目 {{v0}} 名称", { v0: (i+1) })} className={field} value={item.name} maxLength={100} onChange={e=>change(i,{name:e.target.value})}/></label>
          <label className="block">{__ui("内容")}<textarea aria-label={__ui("条目 {{v0}} 内容", { v0: (i+1) })} className={field} rows={3} maxLength={2000} value={item.description} onChange={e=>change(i,{description:e.target.value})}/></label>
          <label className="block">{__ui("原文证据")}<textarea aria-label={__ui("条目 {{v0}} 原文证据", { v0: (i+1) })} className={field} rows={2} maxLength={1000} value={item.evidence} onChange={e=>change(i,{evidence:e.target.value})}/></label>
          {!receipt.source.text.includes(item.evidence) && <p className="text-amber-300">{__ui("证据不是定稿原文的连续文字，请修正后批准。")}</p>}
          <label><input type="checkbox" aria-label={__ui("审核通过条目 {{v0}}", { v0: (i+1) })} checked={item.selected} onChange={e=>change(i,{selected:e.target.checked})}/>{__ui(" 审核通过")}</label>
          {receipt.results[i] && <p>{({created:'已写入',reused:'复用已有资料',rejected:'未批准 · 未写入'} as Record<string,string>)[receipt.results[i].status]} {receipt.results[i].archive_id}</p>}
        </fieldset>)}
        {receipt.state!=='applied' && <button className={button} disabled={locked || (!readonly && !items.some(i=>i.selected)) || items.some(i=>i.selected&&!receipt.source.text.includes(i.evidence))} onClick={()=>run(async()=>{show(await api.reviewKnowledge(status.project_id,world,ref,receipt.revision,items));})}>{receipt.state==='applying'?__ui("重试已批准写入"):__ui("确认审核并回写 {{v0}} 项", { v0: (items.filter(i=>i.selected).length) })}</button>}
        <details><summary>{__ui("定稿原文与来源")}</summary><p>{receipt.source.artifact_ref}</p><pre className="whitespace-pre-wrap text-sm">{receipt.source.text}</pre></details>
      </>}
    </div>
  </section>;
}
