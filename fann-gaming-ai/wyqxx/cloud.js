 // This bridge runs inside the provided portrait client's UI closure.
 const badge=el('sync'), rootURL='/store-test/store-api/wyqxx/'
 let cloud,writing=null,stopped=false,queued=false,hideBadge,unconfirmed
 function message(text,error=false){
   clearTimeout(hideBadge)
   badge.textContent=text;badge.hidden=false;badge.toggleAttribute('data-error',error)
   if(!error)hideBadge=setTimeout(()=>{badge.hidden=true},1900)
 }
 function suspend(text){
   stopped=true
   if(parent!==window)parent.postMessage("wyqxx:stopped", location.origin)
   el('world').querySelector('#controls').inert=true
   const wait=el('wait')
   const reload=document.createElement('button')
   reload.textContent='重新载入';reload.onclick=()=>location.reload()
   wait.replaceChildren(text,reload);wait.hidden=false
   el('sideHelp').disabled=true
 }
 async function request(body){
   const result=await fetch(rootURL+(body?'save':'state'),body?{
      method:'POST',headers:{'Content-Type':'application/json','X-Fann':'1'},
      body:JSON.stringify(body),keepalive:true
   }:{cache:'no-store'})
   if(result.status===401){suspend('请重新登录 Mega X');throw Error('登录已失效')}
   const data=await result.json()
   if(result.status===409||result.status===422)suspend(typeof data.detail==='string'?data.detail:'存档已变化')
   if(!result.ok)throw Error('未同步，点击重试')
   if(cloud&&cloud.account!==data.account){suspend('账号已切换');throw Error('账号已变化')}
   return data
 }
 function credit(info){
   if(info.credits<=cloud.credits)return
   const extra=info.credits-cloud.credits
   if(inGame)sim.state.gems+=extra
   cloud.credits=info.credits
   refresh()
   if(inGame&&panelId==='tower')tower()
   message('仙玉 +'+extra+' · 已到账')
 }
 async function drain(){
   while(!stopped&&inGame&&queued){
     queued=false
     const state=JSON.parse(sim.save())
     if(cloud.profile && state.actions.length===cloud.count && state.seconds===cloud.seconds)break
     const actions=state.actions.slice(cloud.count,cloud.count+40)
     if(cloud.count+actions.length<state.actions.length)queued=true
     if(unconfirmed)queued=true
     else unconfirmed={account:cloud.account,revision:cloud.revision,profile:state.profile,
       actions,seconds:queued?actions[actions.length-1][0]:state.seconds}
     const result=await request(unconfirmed)
     unconfirmed=null
     credit(result)
     cloud={...cloud,...result,credits:Math.max(cloud.credits,result.credits)}
   }
   if(!stopped)message('已保存至 Mega X')
 }
 function syncSoon(){
   if(!inGame||stopped)return
   queued=true
   if(!writing){
     writing=drain().catch(()=>{if(!stopped)message('尚未保存 · 点此重试',true)})
       .finally(()=>{writing=null})
   }
   return writing
 }
 badge.onclick=syncSoon
 async function checkCloud(){
   if(stopped||document.hidden)return
   if(writing)await writing
   if(stopped||unconfirmed)return
   const seen=cloud.revision
   try {
     const latest=await request()
     if(writing||cloud.revision!==seen)return
     if(latest.revision!==seen){suspend('另一窗口已更新宗门进度，请重新载入');return}
     credit(latest)
   }catch{if(!stopped)message('暂时无法连接，请稍后重试',true)}
 }
 function openWallet(){
   if(parent!==window)parent.postMessage('wyqxx:jade',location.origin)
   else window.open('/store-test/zh/fann-gaming-ai/#jade','_blank','noopener')
 }
 async function leave(){
   await syncSoon()
   if(stopped||badge.hasAttribute('data-error'))return
   if(parent!==window)parent.postMessage('wyqxx:exit',location.origin)
   else location.assign('/store-test/zh/fann-gaming-ai/#game/wyqxx')
 }
 async function boot(){
   cloud=await request()
   if(cloud.profile){
     sim.restore(JSON.stringify({version:'home-1689-v1',...cloud}),cloud.credits)
     enter(null,true)
     if(sim.state.offer)offer()
     else if(sim.state.pending!==null)resumeEvent()
     message('已读取 '+cloud.profile.sect+' · 云存档')
   }else{
     controls.inert=true;el('sideHelp').hidden=true
     intro=openingView(data,img,profile=>{
       enter(profile);sim.state.gems=cloud.credits;refresh();syncSoon()
     })
   }
   addEventListener('message',e=>{
     if(e.origin!==location.origin||e.source!==parent)return
     if(e.data==='wyqxx:refresh')checkCloud()
     if(e.data==='wyqxx:leave')leave()
   })
   document.addEventListener('visibilitychange',()=>document.hidden?syncSoon():checkCloud())
   addEventListener('pagehide',syncSoon)
   addEventListener('online',syncSoon)
   setInterval(()=>{if(!document.hidden&&!stopped)inGame?syncSoon():checkCloud()},30000)
   if(parent!==window)parent.postMessage('wyqxx:ready',location.origin)
 }
