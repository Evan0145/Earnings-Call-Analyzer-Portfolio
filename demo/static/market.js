import { esc, signed, title, table, num, api, label, brief, $ } from './shared.js'
import { stability, auditMarkup } from './insights.js'
import { demo, demoBadge, links } from './shared.js'

function windowCar(p,k){
 return p?.windows?.[k+1]?.value??null
}
const extraMetrics={
 gap:'簡報減問答（AI）',allActive:'全場有效語速（字/秒）',qaActive:'回答有效語速（字/秒）',
 latency:'直接問答等待中位數（秒）',relayLatency:'代問等待中位數（秒）',ratio:'長停頓句占比（百分點）',allSilence:'句內非語音占比（百分點）',
 uncertainty:'展望措辭不確定度（AI）',question:'提問語氣（詞典）'
}
function csvCell(raw){
 let v=String(raw??'')
 if(typeof raw==='string'&&/^[\s]*[=+@-]/.test(v))v="'"+v
 return '"'+v.replaceAll('"','""')+'"'
}
function downloadStudy(rows,key,k,legacy,reasons){
 const ns=[1,3,5,10,20],count=w=>legacy?w+1:w
 const metrics=Object.keys(rows[0].values)
 const headers=['場次','代號','公司','來源','季別','會議日期','開始時間','事件日','時段','行情更新','完整度','上季場次','上季季別','上季會議日期','秒數','逐字句數','展望句數','提問句數','可測直接問答','可測代問','間隔待核','未知角色句數','本季提示','上季提示','選取變數','選取天數','窗口定義','納入散布圖','排除原因',
 ...metrics.flatMap(m=>[m+'_prior',m+'_now',m+'_delta']),
 ...ns.flatMap(w=>['CAR_'+count(w)+'d_pct','end_'+count(w)+'d','reason_'+count(w)+'d','audit_'+count(w)+'d'])]
 const values=rows.map(c=>[c.id,c.stock,c.name,demo?'模擬資料':['上傳','示範片段','完整參考'][c.sample],c.period,c.day,c.clock,c.prices?.event,c.prices?.timing,c.prices?.updated,c.coverage,c.previousId,c.previousPeriod,c.previousDay,c.duration,c.lineCount,c.outlook,c.questionCount,c.delayCount,c.relayCount,c.unresolvedCount,c.unknown,c.flags.join('、'),c.priorFlags.join('、'),key,count(k),legacy?'[0,+k]':'[0,k-1]',reasons(c).length?'否':'是',reasons(c).join('、'),
 ...metrics.flatMap(m=>[c.previousValues[m],c.values[m],c.delta[m]]),
 ...ns.flatMap(w=>{
  const x=c.prices?.windows[count(w)],audit=c.prices?.audit?.windows[count(w)]
  return [x?.value,x?.end,audit?.reason||x?.reason||(x?'':'無行情'),audit?.status||'無行情']
 })])
 const csv=[headers,...values].map(row=>row.map(csvCell).join(',')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
 a.download=(demo?'demo-':'')+'events-'+key+'-'+count(k)+'d.csv'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function research(){
 const root=$('research')
 const data=await api('/api/research')
 root.innerHTML=`<div class="heading"><h1>市場反應</h1><div class="tools">${demoBadge}<button id="exportStudy">匯出 CSV</button><button id="refresh" class="primary" ${demo?'hidden':''}>更新股價</button></div></div>
 <section class="panel"><div id="overviewStats"></div><p id="msg" role="status"></p>
 <div class="title">${title('trend','跨季變化與異常報酬')}
 <div class="tools"><select id="method" aria-label="語氣方法"><option value="changes">詞典基準</option><option value="localChanges" selected>本機 AI 展望</option><option value="both">兩者比較</option></select><select id="scope" aria-label="研究變數"><option value="all">全場語氣</option><option value="talk">簡報語氣</option><option value="qa">問答語氣</option>${Object.entries(extraMetrics).map(([key,v])=>`<option value="${key}">${v}</option>`).join('')}</select>
 <select id="window" aria-label="事件窗口"><option value="1">1 個交易日</option><option value="3" selected>3 個交易日</option><option value="5">5 個交易日</option><option value="10">10 個交易日</option><option value="20">20 個交易日</option></select></div></div>
 <div id="plot"></div>
 <details id="studyNotes"><summary>研究方法與統計</summary>
 <label>窗口定義　<select id="convention"><option value="days">含事件日，共 1、3、5、10、20 日</option><option value="legacy">舊版 [0,+k]（共 k+1 日）</option></select></label>
 <div id="results"></div>
 ${demo?'<p>展示版使用模擬收盤價、指數與發聲區間。日曆僅排除週末，不代表真實交易日或投資績效。</p>':''}
 <p>同公司相鄰季的語氣差為本季減上季。本機 AI 採管理層展望均分，缺少任一季展望時不納入。詞典分數採（樂觀句數 − 保守句數）÷（樂觀句數 + 保守句數 + 1），包含歷史業績與提問。若未指定會議時間，視為盤後。</p>
 <p>13:30 前以當日或之後首個交易日為事件日，其餘以次一交易日為事件日。CAR [0,k] 加總事件日至第 k 個交易日的個股日報酬減證交所發行量加權股價報酬指數日報酬。除權息日改用證交所核實的除權息參考價為基準，非含息再投資的精確報酬。缺價或無法核實時整個受影響窗口留空。盤中事件含當日開會前的價格變動。更新股價會向證交所查詢代號及月份。</p>
 <p>有效樣本須有同公司、同來源的相鄰季，排除同季重複、未確認完整、變數缺值與缺行情。CSV 保留排除原因與提示。</p>
 <p>落差為簡報減問答。措辭不確定度為 100 減管理層展望平均確定度。提問只計推估分析師的非代問句詞典平均。長停頓句占比採至少一次 1 秒停頓的可測句比例。聲音指標僅採 VAD。直接問答和代問分開計算，無法分辨的間隔不補零。</p>
 </details></section>
 <section class="panel" id="eventsDetail"><h2>個股異常報酬</h2><div id="events"></div></section>`

 const percent=v=>v==null?'—':num(v)+'%'
 const current=()=>data.filter(c=>c.sample!==1)
 let dailyId=null
 function daily(c){
  $('daily')?.remove()
  const previous=$('events').querySelector('[aria-expanded="true"]')
  if(previous){
   previous.setAttribute('aria-expanded','false')
   previous.textContent='日收盤價'
  }
  dailyId=c?.id??null
  if(!c)return
  const button=$('events').querySelector('button[data-id="'+c.id+'"]')
  button.setAttribute('aria-expanded','true')
  button.textContent='收起股價'
  button.closest('article').insertAdjacentHTML('afterend','<div id="daily"></div>')
  if(!c?.prices?.rows.length){$('daily').innerHTML='<p>尚無行情，請更新股價。</p>';return}
  const rows=c.prices.rows,base=rows.find(r=>r[1])
  let chart=''
  if(base&&rows.length>1){
   const series=['stockReturn','marketReturn'].map(key=>{
    let index=1
    return c.prices.daily.map((r,i)=>{
     if(i===0)return 0
     if(r[key]==null)index=null
     if(index==null)return null
     index*=1+r[key]/100
     return 100*(index-1)
    })
   })
   const limit=Math.max(1,...series.flat().map(Math.abs))
   const x=i=>65+670*i/(rows.length-1)
   chart='<div class="legend"><span>個股</span><span>大盤</span>起始日以 0% 為基準</div><svg class="plot" viewBox="0 0 800 215"><path d="M65 100H735" stroke="#b0c2cc"/><text x="20" y="104">0%</text>'
   const idx=rows.findIndex(r=>r[0]===c.prices.event)
   if(idx>=0)chart+='<path stroke="#78899c" stroke-dasharray="4 4" d="M'+x(idx)+' 10V185"/>'
   series.forEach((a,k)=>chart+='<path fill="none" stroke="'+(k?'#597cad':'#0E7C86')+'" stroke-width="3" d="'+a.map((v,i)=>v==null?'':(a[i-1]==null?'M':'L')+x(i)+' '+(100-85*v/limit)).join(' ')+'"/>')
   chart+='<text x="65" y="207">'+rows[0][0]+'</text><text x="735" y="207" text-anchor="end">'+rows.at(-1)[0]+'</text></svg>'
  }
  $('daily').innerHTML=auditMarkup(c.prices)+chart+table(['交易日','原收盤價','計算基準','大盤報酬指數','當日異常報酬'],rows.map(([d,v,m,flag],i)=>{
   const r=c.prices.daily[i]
   return [d+(d===c.prices.event?' ★':''),(v??'—')+(flag?' 除權息':''),r.base??'—',m??'—',r.reason||percent(r.abnormal)]
  }))
 }
 function draw(){
  const rows=current(),k=+$('window').value,scope=$('scope').value

  $('method').hidden=!!extraMetrics[scope]
  const both=!extraMetrics[scope]&&$('method').value==='both'
  const key=extraMetrics[scope]?scope:$('method').value==='changes'?scope+'_score':'ai_'+scope
  const lex=scope+'_score'
  const variable=$('scope').selectedOptions[0].textContent
  const reason=c=>[...c.exclusions,...(both&&c.delta[lex]==null?['詞典季差缺值']:[]),...(c.delta[key]==null&&!c.exclusions.length?[key==='latency'?'本季或上季無可測直接問答':key==='relayLatency'?'本季或上季無可測代問':'變數缺值']:[]),...(c.prices?.audit?.windows[end+1]?.status==='不符'?['報酬驗算不符']:[]),...(!c.prices?['無行情']:c.prices.windows[end+1].reason?[c.prices.windows[end+1].reason]:[])]
  const legacy=$('convention').value==='legacy'
  const stop=w=>legacy?w:w-1,end=stop(k)
  for(const option of $('window').options)option.textContent=legacy?'[0,+'+option.value+']':option.value+' 個交易日'
  $('exportStudy').disabled=!rows.length
  $('exportStudy').onclick=()=>downloadStudy(rows,both?key+'+'+lex:key,k,legacy,reason)
  const points=rows.filter(c=>!reason(c).length).map(c=>({x:c.delta[key],lex:c.delta[lex],y:windowCar(c.prices,end),label:c.name+' '+c.period}))
  const companies=new Set(rows.filter(c=>!reason(c).length).map(c=>c.stock)).size
  const n=points.length, limit=Math.max(1,...points.map(p=>Math.ceil(Math.abs(p.y))))
  const xlim=Math.max(.02,...points.map(p=>Math.max(Math.abs(p.x),both?Math.abs(p.lex):0)))*1.1
  const X=x=>420+x*348/xlim,Y=y=>150-y*115/limit
  let grid='',dots=''
  for(let i=-2;i<=2;i++){
   grid+=`<path d="M72 ${Y(i*limit/2)}H768 M${X(i*xlim/2)} 35V265" stroke="${i?'#DFE6ED':'#A4B4C4'}"/><text x="40" y="${Y(i*limit/2)+5}">${i*limit/2}%</text><text x="${X(i*xlim/2)}" y="288">${(i*xlim/2).toFixed(3)}</text>`
  }
  for(let p of points)dots+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="7" fill="var(--teal)" fill-opacity=".8"><title>${esc(p.label)} · ${num(p.x)} / ${percent(p.y)}</title></circle>`
  if(both)for(const p of points)dots+=`<rect x="${X(p.lex)-5}" y="${Y(p.y)-5}" width="10" height="10" fill="#c46c1e"><title>${esc(p.label)} · 詞典 ${num(p.lex)} / ${percent(p.y)}</title></rect>`
  const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null
  const mx=avg(points.map(p=>p.x)),my=avg(points.map(p=>p.y))
  const xx=points.reduce((s,p)=>s+(p.x-mx)**2,0)
  let a=null,b=null,r2=null
  if(!both&&n>=3&&xx>1e-10){
   b=points.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/xx
   a=my-b*mx
   let yy=points.reduce((s,p)=>s+(p.y-my)**2,0)
   r2=yy?b*b*xx/yy:null
   let xs=points.map(p=>p.x),lo=Math.min(...xs),hi=Math.max(...xs)
   grid+=`<path class="fit" d="M${X(lo)} ${Y(a+b*lo)}L${X(hi)} ${Y(a+b*hi)}" stroke="#dc8539" stroke-width="2"/>`
  }
  $('plot').innerHTML=`<p>${rows.length} 場法說會 · ${n} 組可比樣本</p><svg viewBox="0 0 820 330" role="img" aria-label="跨季變化與累積異常報酬散布圖"><text x="100" y="20">CAR [0, +${end}]</text>${grid+dots}<text x="420" y="320">${variable}變化（本季 − 上季）</text></svg>`
  const groups=[-1,0,1].map(i=>percent(avg(points.filter(p=>Math.sign(p.x)===i).map(p=>p.y))))
  $('results').innerHTML=n<3||xx<=1e-10?'<p>迴歸需至少 3 組有效樣本，且變數變化不能全相同。</p>':`<div class="scroll"><table><thead><tr><th>平均 CAR</th><th>降低</th><th>持平</th><th>升高</th></tr></thead><tbody><tr><th>依變數變化分組</th>${groups.map(x=>'<td>'+x+'</td>').join('')}</tr><tr><th>線性迴歸</th><td>截距 ${num(a)}</td><td>斜率 ${num(b)}</td><td>R² ${r2==null?'—':r2.toFixed(3)}</td></tr></tbody></table></div><small>${b==null?'至少需要三組有效樣本及不同的變數變化，才能顯示迴歸。':'單變量最小平方法，僅供探索，無法推論因果。'}</small>`

  const corr=r2==null?'—':signed(Math.sign(b)*Math.sqrt(r2))
  $('overviewStats').innerHTML=`<span>有效公司 <b>${companies}</b> 家</span><span>法說會 <b>${rows.length}</b> 場</span><span>可比季差 <b>${n}</b> 組</span>`
  const stats=$('results').parentElement
  if(!both&&n>=3)$('results').insertAdjacentHTML('beforeend',stability(points))
  if(!both)$('results').insertAdjacentHTML('afterbegin','<p>相關係數 '+corr+' · 僅供探索</p>')
  stats.ontoggle=()=>{for(const path of $('plot').querySelectorAll('.fit'))path.style.display=stats.open?'':'none'}
  stats.ontoggle()
  $('plot').querySelector('p').textContent=n<3?'樣本不足':n<10?'樣本少，僅供探索。':companies===1?'僅涵蓋一家公司。':'相關不代表因果。'
  if(!n)$('plot').querySelector('svg').setAttribute('hidden','')

  $('results').hidden=both||n<3||xx<=1e-10
  if(both){
   // Keep company and pair counts for matched cohorts.
   $('plot').querySelector('p').innerHTML='<b class="accent">● 本機 AI</b>　<b style="color:#a75818">■ 詞典</b>　'+(n?'相同事件的兩種語氣季差，僅供比較。':'尚無兩種方法都能計算的事件。')
  }
  const windows=[1,3,5,10,20]
  const labels=windows.map(w=>legacy?'CAR [0,+'+w+']':w+' 日 CAR')
  $('events').innerHTML=rows.map(c=>`<article class="eventRow"><div><a href="${links.call(c.id)}">${label(c)} · ${c.period}</a><small>法說會 ${c.day}　事件日 ${c.prices?.event||'—'} · ${c.prices?.timing||''}<br>${c.prices?.windows?.[end+1]?.end?'截止 '+c.prices.windows[end+1].end:''}</small>
   <small class="${reason(c).length?'neg':'accent'}">${esc(brief(reason(c).join('、')||'已納入'))}</small>
   ${c.sample||demo?'':'<select aria-label="錄音完整度" data-coverage="'+c.id+'">'+[['unknown','未指定'],['full','完整錄音'],['clip','片段']].map(([id,t])=>'<option value="'+id+'" '+(c.coverage===id?'selected':'')+'>'+t+'</option>').join('')+'</select>'}</div>
   <span>${both?'本機 AI':variable+'季差'}<b>${num(c.delta[key])}</b>${both?'詞典 '+num(c.delta[lex]):''}</span>${windows.map((w,i)=>'<span>'+labels[i]+'<b>'+percent(windowCar(c.prices,stop(w)))+'</b></span>').join('')}
   <button data-id="${c.id}" aria-expanded="false">${c.prices?'日收盤價':'抓取股價'}</button></article>`).join('')||'尚無已完成場次'
  daily(rows.find(c=>c.id===dailyId))
  $('msg').textContent=!rows.length?'請先上傳法說會音檔。':rows.some(c=>!c.prices)?'部分場次尚無行情，請更新股價。':''
  $('refresh').disabled=!rows.length
 }
 let busy=false
 async function update(rows){
  busy=true;$('refresh').disabled=true
  let failed=0
  for(const c of rows){
   $('msg').textContent='正在查詢 '+c.stock+' · '+c.day
   try{c.prices=await api('/api/calls/'+c.id+'/price',{method:'POST'})}catch{failed++}
  }
  busy=false
  draw()
  if(failed)$('msg').textContent=failed+' 場查詢失敗，請確認代號或稍後重試。'
 }
 $('events').onchange=async e=>{
  const id=e.target.dataset.coverage
  if(!id)return
  try{
   await api('/api/calls/'+id+'/coverage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({value:e.target.value})})
   data.splice(0,data.length,...await api('/api/research'))
   draw()
  }catch{draw();$('msg').textContent='無法更新完整度。'}
 }
 $('events').onclick=async e=>{
  const c=current().find(x=>x.id==e.target.dataset.id)
  if(!c||busy)return
  if(!c.prices)await update([c])
  if(c.prices)daily(c.id===dailyId?null:c)
 }
 $('refresh').onclick=()=>{if(!busy)update(current())}
 for(const id of ['method','window','scope','convention'])$(id).onchange=draw
 draw()
}

export { research }
