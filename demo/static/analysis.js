import { icon, esc, fmt, signed, title, table, root, viewState, api, errorBox, heading, bindSelect, diffText, outlookBand, outlookScore, toneLabel, brief, audio, $ } from './shared.js'
import { showJobs } from './queue.js'
import { signedFour, breakdown, downloadReport } from './insights.js'
import { openComparison, scorecard } from './comparison.js'
import { setupPlayer } from './player.js'
import { demo } from './shared.js'
import { wordingCutoff, uncertainWording, disputedTone, longAnswer, waitingCoverage, transcriptRows, filterMenu, transcriptTags, setupTranscript } from './transcript.js'

function timeline(c){
 const x=t=>47+583*t/c.duration,y=v=>91-v*68
 const grouped=c.lines.length>60
 const buckets=[]
 c.lines.forEach((l,i)=>{
  if(l.tone==null)return
  const key=grouped?Math.floor(36*l.start/c.duration):i
  let bin=buckets.at(-1)
  if(!bin||key!==bin.key||bin.section!==l.section){
   bin={key,section:l.section,i,start:l.start,sum:0,count:0}
   buckets.push(bin)
  }
  bin.end=i+1;bin.sum+=l.tone;bin.count++
 })
 let out=''
 for(const v of [1,0,-1])out+=`<path d="M47 ${y(v)}H630" stroke="${v?'#dce4eb':'#a6b7c7'}" stroke-dasharray="${v?'5 4':'0'}"/><text x="32" y="${y(v)+6}" text-anchor="end">${v>0?'+':''}${v}</text>`
 const ticks=Math.max(1,Math.min(4,Math.floor(c.duration)))
 for(let i=0;i<=ticks;i++)out+=`<text x="${x(c.duration*i/ticks)}" y="193" text-anchor="middle">${fmt(c.duration*i/ticks)}</text>`
 const qa=buckets.find(p=>p.section==='qa')
 if(qa)out+=`<path d="M${x(qa.start)} 10V166" stroke="#8093aa" stroke-width="2" stroke-dasharray="6 5"/>`
 for(const section of ['talk','qa']){
  const color=section==='qa'?'#597cad':'#0E7C86'
  const pts=buckets.filter(p=>p.section===section)
  if(!pts.length)continue
  const path=pts.map((p,i)=>(i?'L':'M')+x(p.start)+' '+y(p.sum/p.count)).join(' ')
  out+=`<path d="${path}V91H${x(pts[0].start)}Z" fill="${color}" opacity=".09"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.6"/>`
  for(const p of pts){
   const tip=fmt(p.start)+' · '+p.count+' 句 · '+signed(p.sum/p.count)
   out+=`<circle data-n="${p.i}" data-end="${p.end}" role="button" tabindex="0" aria-label="${tip}" cx="${x(p.start)}" cy="${y(p.sum/p.count)}" r="7" fill="${color}"><title>${tip}</title></circle>`
  }
 }
 return '<div class="chart"><svg class="plot" viewBox="0 0 682 202" aria-label="語氣時間軸"><path id="cursor" stroke="#173545" stroke-width="2" d="M47 13V167"/>'+out+'</svg></div>'+(grouped?'<small>各時段逐句平均，點選回聽區間起點。</small>':'')
}

function quality(c,jump){
 const button=$('qualityOpen')
 if(!button)return
 const dlg=$('quality')
 const issues=[]
 const report=c.report
 const count=report?report.warnings.length+report.rows.filter(r=>['待核','不符','無對應句'].includes(r.status)).length:1
 if(count)issues.push([report?'財務核對 · '+count+' 項差異或缺值':'附上簡報',null])
 c.ai.result.summary.forEach((s,i)=>{
  if(!s)issues.push([['營收展望','毛利率指引','資本支出','主要風險'][i]+' · 無摘要'])
  else if(s.text.startsWith('僅回顧')&&i<2){
   const proof=summaryProof(c.report,s,i)
   if(!['相符','約符'].includes(proof))issues.push([['營收','毛利率'][i]+'回顧 · '+brief(proof),s.ids[0]])
  }
 })
 c.lines.forEach((l,i)=>{
  const reason=disputedTone(l)?'AI 判讀存在分歧':l.ai.parts?.find(p=>p.review)?.review||(l.reviewOutlook?'展望分類待核':null)
  if(reason)issues.push([fmt(l.start)+' · '+brief(reason),i])
 })
 button.textContent='分析依據'
 const reportButton=$('reportOpen')
 dlg.innerHTML='<div class="row"><h2>分析依據</h2><button aria-label="關閉分析依據">×</button></div>'+
  '<p>Qwen3-8B · '+esc(c.ai.version)+' · '+c.stats.all.count+' 句管理層展望</p>'+
  waitingCoverage(c)+
  (c.lines.some(uncertainWording)?'<p>措辭確定度 ≤ '+wordingCutoff+' 時提示「措辭較不確定」。分數描述用語的肯定程度。</p>':'')+
  (c.speakerNote||c.voiceNote?'<p>'+esc([c.speakerNote,c.voiceNote].filter(Boolean).join(' · '))+'</p>':'')+
  issues.map(([label,n])=>n===undefined?'<p>'+esc(label)+'</p>':'<button class="checkIssue" data-issue="'+(n??'report')+'">'+esc(label)+' ↗</button>').join('')
 dlg.querySelector('button').onclick=()=>dlg.close()
 reportButton.hidden=!!count
 dlg.append(reportButton)
 c.lines.forEach((line,i)=>{
  if(!longAnswer(line))return
  const b=document.createElement('button')
  b.className='checkIssue';b.dataset.issue=i;b.textContent='回聽 · '+fmt(line.start)+' 回答前等待 '+line.delay+' 秒 ↗'
  dlg.append(b)
 })
 const labels=document.createElement('label')
 labels.className='showLabels'
 labels.innerHTML='<input type="checkbox" id="showLabels"> 顯示逐句人工標註'
 dlg.append(labels)
 const checkbox=labels.querySelector('input')
 checkbox.checked=$('lines').classList.contains('labelMode')
 checkbox.onchange=()=>$('lines').classList.toggle('labelMode',checkbox.checked)
 button.onclick=()=>dlg.showModal()
 dlg.querySelectorAll('[data-issue]').forEach(b=>b.onclick=()=>{
  dlg.close()
  if(b.dataset.issue==='report')return $('reportOpen').click()
  const i=+b.dataset.issue
  jump(i)
  if($('info'+i).hidden)document.querySelector('[aria-controls="info'+i+'"]').click()
 })
}

function financePanel(c,jump,updateFacts){
 const dlg=$('finance')
 const button=$('reportOpen')
 if(demo){
  button.hidden=true
  const guide=$('quality')
  const open=$('qualityOpen')
  open.textContent='展示說明'
  guide.innerHTML=`<div class="row"><h2>唯讀展示</h2><button aria-label="關閉展示說明">×</button></div>
   <p>兩家虛構公司，各四季。語氣、摘要與發聲區間為預設範例，跨季變化及異常報酬由正式計算模組產生。</p>
   <p>點摘要跳至原句，切換 Q&A 查看等待時間，再開啟「跨季比較」。</p>
   <p>${demo==='voice'?'音訊為本機合成語音。':'本機未使用中文語音，以靜音時間軸展示跳播與逐句高亮。'}此模式不連接正式資料庫。</p>`
  guide.querySelector('button').onclick=()=>guide.close()
  open.onclick=()=>guide.showModal()
  return
 }
 function render(){
  quality(c,jump)
  const r=c.report
  button.textContent=r?'財務核對':'附簡報'
  dlg.innerHTML=`<div class="row"><h2>${c.period} 財務核對</h2><button aria-label="關閉核對" id="reportClose">×</button></div>
  ${r?`<p>${esc(c.name)} · ${esc(brief(r.method))} · <a target="_blank" rel="noopener" href="/api/calls/${c.id}/report?sha=${r.sha}#page=${r.page}">簡報第 ${r.page} 頁 ↗</a></p>
  ${r.warnings.map(w=>'<p class="flag">'+esc(brief(w))+'</p>').join('')}
  ${table(['項目','簡報','逐字稿','核對'],r.rows.map(x=>[esc(x.metric),esc(x.value),x.idx==null?'—':'<button class="accent" data-listen="'+x.idx+'">'+esc(x.spoken||'回聽')+'<br>'+fmt(c.lines[x.idx].start)+'</button>', '<span class="'+(['不符','待核'].includes(x.status)?'neg':'')+'">'+esc(brief(x.status))+'</span>']))}
  <p>僅比對本季實績。約符含四捨五入差異。</p>`:'<p>選取本場財報簡報，在本機比對營收、毛利率、營業費用、基本 EPS 和資本支出。</p>'}
  <label>附加簡報 PDF（25 MB 以內）<input id="attachReport" type="file" accept=".pdf,application/pdf"></label>
  <p role="status"></p>`
  $('reportClose').onclick=()=>dlg.close()
  dlg.querySelectorAll('[data-listen]').forEach(b=>b.onclick=()=>{dlg.close();jump(+b.dataset.listen)})
  $('attachReport').onchange=async e=>{
   const f=e.target.files[0]
   if(!f)return
   const form=new FormData()
   form.append('report',f)
   e.target.disabled=true
   dlg.querySelector('[role=status]').textContent='正在核對…'
   try{
    c.report=await api('/api/calls/'+c.id+'/report',{method:'POST',body:form})
    updateFacts()
    render()
   }catch(err){e.target.disabled=false;e.target.value='';dlg.querySelector('[role=status]').textContent=err.message}
  }
 }
 render()
 button.onclick=()=>{$('quality').close();audio.pause();dlg.showModal()}
}

function localControls(c,route){
 if(c.ai?.result)return
 const button=$('localStatus'),url='/api/calls/'+c.id+'/local'
 async function refresh(status){
  if(!button.isConnected)return
  if(status==='完成'){
   showJobs().catch(()=>{})
   button.disabled=false
   button.textContent='查看本機 AI'
   button.onclick=()=>route()
   if(audio.paused&&!$('query').value&&!$('comparison').open&&!$('lines').scrollTop)route()
   return
  }
  if(['尚未分析','未安裝模型','失敗'].includes(status)){
   button.disabled=false
   button.textContent=status==='尚未分析'?'轉錄完成 · 補跑 AI':status+' · 重試'
   button.onclick=async()=>{
    button.disabled=true
    try{refresh((await api(url,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status)}
    catch(e){button.disabled=false;button.textContent=e.message+' · 重試'}
   }
   return
  }
  button.disabled=true
  button.textContent=status
  viewState.timer=setTimeout(async()=>{try{refresh((await api(url)).status)}catch{refresh('失敗')}},3000)
 }
 refresh(c.ai?.status||'尚未分析')
}

function interpretation(c){
 const ai=c.ai?.result
 if(!ai)return ''
 const {all,talk,qa}=ai.stats
 const delta=c.ai.changes?.all_score,lex=c.changes?.all_score
 const {allActive,latency,delayCount}=c.voice||{}
 const clip=c.sample===1||c.coverage==='clip'
 const sentences=[]
 let status=''
 if(all.count&&Number.isFinite(all.score)){
  const [name,color]=outlookBand(all.score)
  const change=!clip&&Number.isFinite(delta)?'<span>較上季 '+diffText(delta)+'</span>':''
  status=`<div class="outlook"><span>${clip?'選段':''}展望語氣</span><b class="${color}">${name} ${outlookScore(all.score)}</b>${change}</div>`
  if(talk.count&&qa.count&&Number.isFinite(talk.score)&&Number.isFinite(qa.score)){
   const gap=qa.score-talk.score
   sentences.push(gap===0?'問答與簡報均分相同':Math.abs(gap)<0.005?'問答與簡報均分接近':'問答語氣比簡報'+(gap>0?'更樂觀':'更保守'))
  }
 }else sentences.push('缺少可評分的管理層展望，無法判斷整體語氣')
 const voice=[]
 if(Number.isFinite(allActive)&&allActive>0)voice.push('有效語速 '+allActive.toFixed(2)+' 字／秒')
 if(delayCount>0&&Number.isFinite(latency))voice.push('直接回答前等待中位數 '+latency.toFixed(2)+' 秒')

 const risk=ai.summary?.[3]
 if(risk?.text&&risk.ids?.length){
  const text=risk.text.trim().replace(/[。！？]+$/, '')
  const themes=[...new Set(text.match(/關稅|地緣政治|匯率|通膨|原物料|地震|生產中斷|維修費用|需求下滑|需求不振|價格競爭|產能過剩|降價壓力|經濟情勢波動|庫存|政策變動|缺料/g)||[])]
  if(themes.length&&!/不|並未|沒有|無|減輕|緩解|消退/.test(text.replaceAll('需求不振','')))sentences.push('需留意'+themes.slice(0,2).join('及')+'的影響')
  else if(text)sentences.push(text.length<=40?'主要風險為「'+text+'」':'風險詳見下方摘要')
 }
 const lead=sentences.slice(0,1)
 const more=[...sentences.slice(1),...voice]
 if(!clip&&delta*lex<0)more.push('與全場詞典趨勢相反')
 const topics=c.insights?.topics||[]
 const driver=topics.find(t=>t.delta*c.insights.delta>0&&t.name!=='其他展望')
 if(driver&&Math.abs(c.insights.delta)>=.00005)more.unshift(driver.name+'對本季變化的貢獻為 '+signedFour(driver.delta))
 const summary=[...lead,...more].join('。')
 return '<div class="interpretation">'+status+(summary?esc(summary)+'。':'')+'</div>'
}

// Keep structured transcript ranges separate from the model's original summary.
function guidanceRanges(lines){
 const ranges=[[],[],[]]
 lines.forEach((line,n)=>{
  if(line.section!=='talk'||line.ai?.role!=='管理層'||line.ai.kind!=='未來展望'||
     line.question||line.relayed||line.repeat)return
  const t=line.text
  if(/\b(not|never|unlikely|unless|if|previously)\b/i.test(t))return
  const suffix=/U\.S\.$/i.test(t)&&/^dollars\b/i.test(lines[n+1]?.text||'')?' dollars':''
  const money=(t+suffix).match(/\b(revenue|capital budget|capital expenditures?|capex)\s+(?:is expected |to |will )*(?:be )?between\s+(\d+(?:\.\d+)?)\s*(?:billion\s+)?and\s+(\d+(?:\.\d+)?)\s+billion\s+(?:U\.?S\.?\s+dollars?\b|USD\b)/i)
  if(money&&+money[2]<+money[3]&&[money[2],money[3]].every(v=>Number.isSafeInteger(Number(v)*10))){
   const slot=/revenue/i.test(money[1])?0:2
   const period=t.match(/\b(20\d\d|(?:first|second|third|fourth) quarter)\b/i)?.[1]
   const quarter=['first','second','third','fourth'].indexOf(period?.toLowerCase().split(' ')[0])+1
   const when=quarter?'第'+quarter+'季 ':period?period+' 年 ':''
   ranges[slot].push([when+Number(money[2])*10+'–'+Number(money[3])*10+' 億美元',n])
  }
  const margin=t.match(/\b(gross|growth) margin (?:is expected to be|to be|will be) between (\d+(?:\.\d+)?)%? and (\d+(?:\.\d+)?)\s*(?:percent|%)/i)
  if(margin&&+margin[2]<+margin[3]&&+margin[3]<=100){
   const uncertain=margin[1].toLowerCase()==='growth'
   if(uncertain&&!/operating margin/i.test(lines[n+1]?.text||''))return
   ranges[1].push([margin[2]+'%–'+margin[3]+'%'+(uncertain?' · 疑似毛利率，請回聽':''),n])
  }
 })
 return ranges.map(values=>values.length===1?values[0]:null)
}

function summaryProof(report,f,i){
 const row=report?.rows.find(r=>r.metric===['營收','毛利率'][i]&&f.ids.includes(r.idx))
 if(!row)return '缺少同句實績依據'
 if(row.status==='不符')return '不符'
 const spoken=row.spoken?.replaceAll(',','')
 const text=f.text.replaceAll(',','').replace(/\s/g,'')
 const numbers=text.match(/[+−-]?\d+(?:\.\d+)?(?:%|億|萬|百萬)?/g)||[]
 if(!spoken||numbers.length!==1||numbers[0]!==spoken||/美元|日圓|歐元|人民幣/.test(text))return '待核'
 return row.status
}

function analysis(c,route){
 const overviewText=interpretation(c)
 const ai=c.ai?.result
 if(ai){
  c.local=true
  c.stats=ai.stats
  c.changes={...c.changes,...c.ai.changes}
  c.lines.forEach((l,i)=>{
   l.ai=ai.rows[i]
   l.reviewOutlook=l.ai.role==='管理層'&&l.ai.score==null&&l.ai.kind==='其他'
     &&/明年|下季|下一季|未來|next (?:year|quarter)/i.test(l.text)
     &&/預期|預計|預估|計畫|計劃|打算|expect|forecast|plan to/i.test(l.text)
   l.tone=l.ai.score
  })
 }
 if(!ai){
  c.stats={all:{count:0,counts:[0,0,0]},talk:{},qa:{}}
  c.changes={...c.changes,all_score:null,talk_score:null,qa_score:null}
  c.lines.forEach(l=>{l.tone=null})
 }
 const total=c.stats.all.count||0
 function factHtml(){
 if(!c.local)return '<button class="accent" id="localStatus" role="status">等待 AI 分析</button>'
 const ranges=['tw-10','tw-11'].includes(c.ai.version)?[]:guidanceRanges(c.lines)
 const facts=['營收展望','毛利率指引','資本支出','主要風險'].map((t,i)=>{
  if(c.local){
   const f=ai.summary[i]
   if(f?.method==='原文區間')return [t,esc(f.text),f.ids[0]]
   if(ranges[i]&&(!f||!/[0-9].*(?:至|到|–|~|－|-).*\d/.test(f.text))){
    const [range,n]=ranges[i]
    return [t,esc(range),n]
   }
   const metric=['營收','毛利率','資本支出'][i]
   const actual=c.report?.rows.find(x=>x.metric===metric&&x.idx!=null&&['相符','約符'].includes(x.status))
   const historical=i<2&&f?.text.startsWith('僅回顧')
   if(historical){
    const proof=summaryProof(c.report,f,i)
    const prefix=proof==='不符'?'與簡報不符 · ':''
    return [metric+'回顧',esc(prefix+f.text.replace(/^僅回顧[｜：]?/,'')),f.ids[0]]
   }
   if(f){
    return [t,esc(f.text.replace(/毛利率[%％](?!\d)/g,'毛利率')),f.ids[0]]
   }
   if(actual)return [metric+'回顧',esc(c.period+' 實績 '+actual.value+' · 簡報第 '+c.report.page+' 頁'),actual.idx]
   // A missing summary does not mean the subject is absent. Point to a
   // management excerpt and keep it distinct from a model-generated claim.
   const topic=[/營收|revenue/i,/毛利率|gross margin/i,/資本支出|資本開支|capex|capital expenditure|capital budget/i,/風險|逆風|risk|headwind/i][i]
   const candidates=c.lines.map((l,n)=>({l,n})).filter(({l})=>l.ai.role==='管理層'&&l.ai.kind!=='提問'&&!l.question&&!l.relayed&&!l.repeat&&topic.test(l.text))
   const hit=candidates.find(({l})=>l.ai.kind==='未來展望')||candidates.find(({l})=>/\d/.test(l.text))||candidates[0]
   if(hit){
    const name=['營收','毛利率','資本支出','風險'][i]
    return [name+'原文',esc(hit.l.text),hit.n]
   }
   return [t,'',null]
  }
 })
 return facts.filter(f=>f[2]!=null).map(([t,v,n])=>
  '<button class="fact highlight" data-n="'+n+'"><strong>'+t+'</strong><span>'+v+'</span><time>'+fmt(c.lines[n].start)+'</time></button>'
 ).join('')||'<p class="absent">無摘要</p>'
 }
 const keywords=transcriptTags(c)
 root.innerHTML=heading(c)+`
 <div class="mobileSwitch"><button id="read" aria-pressed="true">逐字稿</button><button id="overview" aria-pressed="false">摘要與圖表</button></div>
 <div class="workspace">
 <aside class="panel" id="insights">
 ${title('text','AI 摘要','<button class="accent" id="reportOpen"></button>'+(c.local?'<button id="qualityOpen" aria-haspopup="dialog"></button>':''))}
 <dialog id="quality" aria-label="分析依據"></dialog>
 ${overviewText}
 <dialog id="finance" aria-label="財務核對"></dialog><section class="notes">${factHtml()}</section>
 <section class="scores">${title('wave','關鍵指標','<button id="compareOpen">跨季比較 ↗</button>')}${scorecard(c)}<dialog id="comparison" aria-label="跨季比較"></dialog></section>
 <section id="chartView">
 <div ${!total?'hidden':''} class="distribution" aria-label="全場語氣分布">
  <div class="stack" aria-hidden="true">${c.stats.all.counts.map(n=>`<i style="width:${100*n/Math.max(1,total)}%"></i>`).join('')}</div>
  <div class="toneCounts">${c.stats.all.counts.map((n,i)=>`<button data-tone="${i}" title="${n} 句" aria-pressed="false" ${n?'':'disabled'}>${toneLabel(1-i)} <b title="${n} 句">${Math.round(100*n/Math.max(1,total))}%</b></button>`).join('')}</div>
 </div>
 ${total?`<details id="trendDetail"><summary>展望語氣走勢 · ${total} 句</summary><div class="legend"><span>簡報</span><span>Q&A</span></div>${timeline(c)}</details>`:''}
 </section>
 ${overviewText?breakdown(c):''}
 ${c.origin?`<details class="provenance"><summary>來源與工具</summary><p>${esc(c.origin.kind)}${c.origin.captured?' · '+new Date(c.origin.captured).toLocaleString('zh-TW'):''}</p><p>${esc(c.origin.url||'缺少來源網址')} · ${esc(brief(c.origin.reason||'已對帳'))}</p><small>SHA-256 ${esc(c.origin.digest||'未知')}</small>${['白名單抓取','指定網址','歷史核對'].includes(c.origin.kind)?'':'<button id="editSource">補登來源網址</button>'}`:''}
 ${c.sample||demo?'':'<label class="correction">Q&A 起點<select id="boundary"></select></label>'}
 ${c.origin?'</details>':''}
 </aside>
 <section class="panel" id="transcript">${title('wave','逐字稿','<div class="tools"><button hidden id="resume">返回播放位置</button><input id="query" type="search" placeholder="搜尋逐字稿" aria-label="搜尋逐字稿"></div>')} <div class="player"><button class="primary" id="play" aria-label="播放">${icon('play')}</button><time id="now">00:00</time><div id="wave"><svg viewBox="0 0 1020 100" preserveAspectRatio="none"><defs><linearGradient id="progress"><stop id="left" stop-color="#0E7C86"/><stop id="right" stop-color="#89bec3"/></linearGradient></defs><g fill="url(#progress)">${c.peaks.map((v,i)=>'<rect x="'+i*3+'" y="'+(49-v*49)+'" width="2" height="'+(2+98*v)+'"/>').join('')}</g></svg><input id="seek" type="range" min="0" max="${c.duration}" step=".01" value="0" aria-label="播放位置"></div><time>${fmt(c.duration)}</time><div id="volumeControl">
 <button id="volumeButton" aria-label="播放音量" aria-controls="volumePanel" aria-expanded="false"></button>
 <div id="volumePanel" hidden><input type="range" id="volume" aria-label="音量" min="0" max="100" step="1"><output id="volumeValue" for="volume"></output></div>
 </div><button id="speed">1×</button></div>
 ${filterMenu()}
 <div id="lines" role="region" aria-label="逐字稿內容" tabindex="0">${transcriptRows(c,keywords)}
 <p id="empty" hidden>沒有符合條件的句子。</p></div></section></div>
`
 let nodes=[...root.querySelectorAll('#insights [data-n]')]
 if(demo==='silent'){
  $('volumeControl').hidden=true
  $('now').insertAdjacentHTML('beforebegin','<small class="silentDemo">靜音示範</small>')
 }
 const reader=setupTranscript(c,keywords,overview,(...args)=>jump(...args))
 const jump=setupPlayer(c,reader,n=>{
  nodes.forEach(el=>el.classList.toggle('playing',n>=+el.dataset.n&&n<+(el.dataset.end||Number(el.dataset.n)+1)))
 })
 financePanel(c,jump,()=>{
  root.querySelector('.notes').innerHTML=factHtml()
  nodes=[...root.querySelectorAll('#insights [data-n]')]
  root.querySelectorAll('.fact').forEach(b=>b.onclick=()=>jump(+b.dataset.n))
 })
 localControls(c,route)
 for(const b of root.querySelectorAll('[data-cite]'))b.onclick=()=>jump(+b.dataset.cite)
 if(c.local){
  const exportButton=document.createElement('button')
  exportButton.id='singleReport'
  exportButton.textContent='下載分析報告'
  exportButton.onclick=()=>downloadReport(c)
  const host=root.querySelector('.provenance')||$('quality')
  host.append(exportButton)
 }
 if(root.querySelector('.provenance')){
  const rerun=document.createElement('button')
  rerun.textContent='重新轉錄'
  rerun.id='retranscribe'
  rerun.onclick=async()=>{
   if(!confirm('用保留音檔重新轉錄？新稿分析成功後才會取代原稿。'))return
   rerun.disabled=true
   try{
    await api('/api/calls/'+c.id+'/retranscribe',{method:'POST'})
    $('jobPanel').open=true
    await showJobs()
   }catch(e){rerun.disabled=false;alert(e.message)}
  }
  root.querySelector('.provenance').append(rerun)
  if(c.local){
   for(const [scope,label] of [['summary','重算摘要'],['analysis','重算語氣與摘要']]){
    const btn=document.createElement('button')
    btn.textContent=label;btn.dataset.recompute=scope
    btn.onclick=async()=>{
     btn.disabled=true
     try{
      const state=await api('/api/calls/'+c.id+'/local',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope})})
      if(!btn.isConnected)return
      if(state.status==='排隊中')route()
      else btn.textContent=state.status
     }catch(e){btn.textContent=e.message}
     finally{btn.disabled=false}
    }
    root.querySelector('.provenance').append(btn)
   }
  }
 }
 if(c.timing&&root.querySelector('.provenance')){
  const line=document.createElement('p')
  line.textContent='large-v3 · CUDA '+c.timing.precision+' · 轉錄 '+c.timing.seconds+' 秒'
  root.querySelector('.provenance').append(line)
 }
 if($('editSource'))$('editSource').onclick=async()=>{
  const url=prompt('官方影音來源網址',c.origin.url||'')
  if(!url)return
  try{
   await api('/api/calls/'+c.id+'/source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url})})
   await route()
  }catch(e){alert(e.message)}
 }
 const player=root.querySelector('.player'),mobile=matchMedia('(max-width:960px)')
 function positionPlayer(){
  if(!player.isConnected)return mobile.removeEventListener('change',positionPlayer)
  if(mobile.matches)root.querySelector('.mobileSwitch').after(player)
  else $('transcript').firstElementChild.after(player)
 }
 positionPlayer()
 mobile.addEventListener('change',positionPlayer,{signal:viewState.events.signal})
 function overview(show){
  root.classList.toggle('showOverview',show)
  $('overview').setAttribute('aria-pressed',show)
  $('read').setAttribute('aria-pressed',!show)
 }
 $('overview').onclick=()=>overview(true)
 $('read').onclick=()=>{overview(false);reader.followLine()}
 bindSelect()
 $('compareOpen').onclick=()=>openComparison(c)
 if(location.hash==='#compare'){
  history.replaceState(null,'',location.pathname+location.search+'#analysis')
  openComparison(c)
 }
 if($('boundary')){
  const menu=$('boundary')
  menu.add(new Option('自動辨識',''))
  c.lines.forEach((x,i)=>menu.add(new Option(fmt(x.start)+' · '+x.text.slice(0,16),i)))
  menu.add(new Option('僅簡報',c.lines.length))
  menu.value=c.qa_index??''
  menu.onchange=async()=>{
   menu.disabled=true
   try{
    await api('/api/calls/'+c.id+'/qa',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({index:menu.value===''?null:+menu.value})})
    if(menu.isConnected)await route()
   }catch(e){errorBox(e)}
  }
 }
 nodes.forEach(b=>{
  b.onclick=()=>jump(+b.dataset.n)
  if(b.tagName==='circle')b.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();jump(+b.dataset.n)}}
 })
}

export { analysis, guidanceRanges }
