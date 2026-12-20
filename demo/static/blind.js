import { icon, esc, fmt, table, api, toneLabel, audio, $ } from './shared.js'

function openBlind(){
 const d=document.createElement('dialog')
 d.className='blind'
 d.setAttribute('aria-label','盲測標註')
 d.innerHTML='<div class="row"><h2>盲測標註</h2><button aria-label="關閉盲測">×</button></div><section></section><div role="alert"></div>'
 const body=d.querySelector('section'),error=d.querySelector('[role=alert]')
 const player=new Audio()
 const history=[]
 audio.pause()
 document.body.append(d)
 d.querySelector('button').onclick=()=>d.close()
 d.onclose=()=>{player.pause();d.remove()}
 d.showModal()
 async function load(url='',options,previous){
  player.pause()
  error.textContent=''
  body.inert=true
  try{
   const state=await api('/api/blind'+url,options)
   if(!d.open)return
   if(previous)history.push(previous)
   if(state.error)throw Error(state.error)
   draw(state)
   d.scrollTop=0
  }catch(e){error.textContent=e.message}
  finally{body.inert=false}
 }
 function report(s){
  const pct=n=>n==null?'—':(100*n).toFixed(1)+'%'
  const labels={role:'說話角色',kind:'內容類別',tone:'展望語氣'}
  body.innerHTML='<p>已完成 '+s.total+' 句 · 盲測結果已封存</p>'+Object.entries(s.report).map(([k,r])=>
   '<details><summary>'+labels[k]+' · '+r.n+' 句　Macro F1 '+pct(r.macro)+'</summary>'+
   table(['類別','句數','精確率','召回率','F1'],r.classes.map(c=>[k==='tone'?toneLabel(c.label):esc(c.label),c.support,pct(c.precision),pct(c.recall),pct(c.f1)]))+
   '</details>').join('')+'<p class="sub">語氣只評人工確認的管理層展望。模型漏評 '+s.report.tone.missing+' 句。— 表示分母為零。</p><a href="/api/blind" download="blind-results.json">下載評估結果</a>'
 }
 function draw(s){
  if(!s.total){body.textContent='尚未建立盲測樣本。';return}
  if(s.report){report(s);return}
  const item=s.item,a=item.answer||{}
  const options=(key,label,values)=>'<label>'+label+'<select required name="'+key+'"><option value="">請選擇</option>'+
    values.map(v=>'<option value="'+v+'" '+(a[key]===v?'selected':'')+'>'+(key==='tone'?toneLabel(v):v)+'</option>').join('')+'</select></label>'
  body.innerHTML=`<div class="row"><span>${esc(item.name)} · ${esc(item.period)}</span><small aria-live="polite">已標 ${s.done} / ${s.total}</small></div>
   <progress max="${s.total}" value="${s.done}" aria-label="標註進度"></progress>
   <div class="blindText"><button id="listenBlind">${icon('play')} 回聽 ${fmt(item.start)}</button><p>${esc(item.transcript)}</p></div>
   <details><summary>前後文與判斷原則</summary>
   <p>前句　${esc(item.context[0]||'—')}</p><p>後句　${esc(item.context[1]||'—')}</p>
   <p>依這句的功能判斷。主持人代讀問題選「分析師」與「提問」，只安排發言選「主持人」。已公布數字選「歷史業績」，當前狀況選「現況」。管理層對未來的預測或計畫才評語氣，單純金額無明顯立場選中性。</p></details>
   <form>${options('role','角色',['管理層','分析師','主持人','未知'])}
   ${options('kind','內容',['歷史業績','現況','未來展望','提問','其他'])}
   ${options('tone','語氣',[-1,0,1])}
   <div class="row"><button type="button" id="blindPrev" ${history.length?'':'disabled'}>上一句</button>
   <button type="button" id="blindSkip">稍後標</button><button class="primary">${s.done===s.total-1&&!item.revision?'儲存並封存':'儲存下一句'}</button></div></form>
   <small>每句儲存後可關閉，全部完成後顯示評估。</small>`
  const f=body.querySelector('form'),fields=f.elements
  function update(){
   const need=fields.role.value==='管理層'&&fields.kind.value==='未來展望'
   fields.tone.disabled=!need
   fields.tone.parentElement.hidden=!need
  }
  f.onchange=update
  update()
  const listen=$('listenBlind')
  const stopped=()=>{listen.innerHTML=icon('play')+' 回聽 '+fmt(item.start)}
  player.onpause=stopped
  player.ontimeupdate=()=>{if(player.currentTime>=item.end+.15)player.pause()}
  listen.onclick=async()=>{
   if(!player.paused){player.pause();return}
   player.src='/api/calls/'+item.cid+'/audio'
   player.currentTime=Math.max(0,item.start-.15)
   try{await player.play();listen.innerHTML=icon('pause')+' 暫停'}
   catch{if(d.open&&listen.isConnected)error.textContent='無法播放這段錄音'}
  }
  $('blindPrev').onclick=()=>load('?pos='+history.pop())
  $('blindSkip').onclick=()=>load('?after='+item.pos,null,item.pos)
  f.onsubmit=e=>{
   e.preventDefault()
   const data={pos:item.pos,revision:item.revision,role:fields.role.value,kind:fields.kind.value,
    tone:fields.tone.disabled?null:Number(fields.tone.value)}
   load('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)},item.pos)
  }
 }
 load()
}

export { openBlind }
