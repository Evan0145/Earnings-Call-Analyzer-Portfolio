import { esc, fmt, table, links } from './shared.js'

// Presentation helpers. All numeric results refer to the same archived call IDs.
function signedFour(n){
 return Number.isFinite(n)?(n>0?'+':'')+n.toFixed(4):'—'
}
function evidenceUrl(id,n){
 return links.call(id,n)
}
function reviewMarkup(c,v){
 const pair=v.pair?c.pairs?.[v.pair-1]:null
 if(!pair)return ''
 const r=c.answers?.find(a=>a.pair===v.pair)
 const link=(i,name)=>i==null?'':'<button class="accent" data-jump="'+i+'">'+name+' '+fmt(c.lines[i].start)+'</button>'
 const label=r&&r.label!=='待核'?esc(r.label):''
 const q=v.question?r?.q:pair.questions[0]
 const a=v.question?pair.answers[0]:r?.a
 const current=c.lines.indexOf(v)
 return '<div class="answerEvidence">'+label+(q!==current?link(q,'提問'):'')+(a!==current?link(a,'回答'):'')+'</div>'
}
function voiceReading(info){
 if(!info?.voice.length)return ''
 const tone=info.delta===0?'持平':info.delta>0?'上升':'下降'
 return '管理層展望均分'+tone+'，'+info.voice.map(v=>v.metric+
  (Math.abs(v.delta)<.005?'變化小於 0.01 '+v.unit:(v.delta>0?'增加':'減少')+Math.abs(v.delta).toFixed(2)+' '+v.unit)).join('，')+'。聲音變化僅供回聽參考。'
}
function breakdown(c){
 const info=c.insights
 if(!info?.topics.length)return ''
 const rows=info.topics.map(t=>{
  const now=t.current==null?'—':'<button class="accent" data-cite="'+t.current+'">'+fmt(c.lines[t.current].start)+'</button>'
  const old=t.prior==null?'—':'<a href="'+evidenceUrl(c.previousId,t.prior)+'">'+fmt(t.priorStart)+'</a>'
  return [esc(t.name),signedFour(t.delta),now+' ('+t.counts[0]+')',old+' ('+t.counts[1]+')']
 })
 return '<div class="breakdown"><strong>季差分解</strong> '+signedFour(info.delta)+
  table(['主題','貢獻','本季','上季'],rows)+
  '<small>括號為評分句數，點時間回聽代表句。每句按首個符合的主題歸類，兩季各句分數減去兩季均分的中點後，按各季總句數加權相減。主題貢獻合計等於未四捨五入的季差。這是數值分解，無法推論原因。</small>'+
  '<p>'+esc(voiceReading(info))+'</p></div>'
}
function reportText(c){
 const a=c.ai.result,info=c.insights
 const out=[c.name+' '+c.stock+' ｜ '+c.period+' 法說會分析報告',c.day+' ｜ '+c.ai.version+' ｜ '+c.lines.length+' 段',
  c.demo?'展示版 · 虛構公司與模擬數據':'來源 '+(c.origin?.kind||'待核')+' ｜ '+(c.origin?.captured||'時間未知'),
  '研究資格 '+(c.exclusions?.join('、')||'通過場次配對，報酬另核'),'','一、管理層展望']
 const ref=(id,n)=>location.origin+evidenceUrl(id,n)
 for(const [i,k] of ['all','talk','qa'].entries()){
  const s=a.stats[k]
  out.push(['全場','簡報','問答'][i]+' '+signedFour(s.score)+'（'+s.count+' 句）')
 }
 out.push('','二、摘要與原文')
 a.summary.forEach((s,i)=>{
  out.push(['營收展望','毛利率指引','資本支出','主要風險'][i]+' ｜ '+(s?.text||'缺少可確認的摘要'))
  if(s)out.push(s.ids.map(n=>fmt(c.lines[n].start)+' '+ref(c.id,n)).join('  '))
 })
 out.push('簡報實績核對（不代表未來指引）')
 if(!c.report?.rows.length)out.push('缺少可核對的表格')
 else for(const r of c.report.rows)out.push(r.metric+' '+r.value+' ｜ '+r.status+(r.idx==null?'':' '+ref(c.id,r.idx)))
 out.push('','三、跨季比較')
 if(!info?.topics.length)out.push('無相容的兩季評分')
 else{
  out.push('較 '+info.previousPeriod+' 變化 '+signedFour(info.delta),voiceReading(info))
  for(const t of info.topics)out.push(t.name+' '+signedFour(t.delta)+' ｜ 本季 '+(t.current==null?'—':ref(c.id,t.current))+' ｜ 上季 '+(t.prior==null?'—':ref(c.previousId,t.prior)))
  out.push('主題按兩季均分中點計算貢獻，含發言比重變化，不能推論因果。')
 }
 out.push('','四、問答與聲音','有效語速 '+(c.voice.allActive??'—')+' 字／秒，直接回答前等待中位數 '+(c.voice.latency??'—')+' 秒（'+(c.voice.delayCount??0)+' 組）')
 if(!c.answers?.length)out.push('沒有可用的問答評估')
 for(const r of c.answers||[])out.push('第 '+r.pair+' 組 ｜ '+r.label+(r.q==null?'':' ｜ 提問 '+ref(c.id,r.q)+' ｜ 回答 '+ref(c.id,r.a)))
 out.push('',c.demo?'本報告使用預設範例，僅供操作展示。':'回答分類為本機模型推估，停頓無法判定信心或意圖。引用連結需在此本機服務開啟。')
 return out.join('\n')
}
function downloadReport(c){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff',reportText(c)],{type:'text/plain;charset=utf-8'}))
 a.download=c.stock+'-'+c.period+'-分析報告.txt'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function correlation(points){
 if(points.length<2)return null
 const mean=k=>points.reduce((s,p)=>s+p[k],0)/points.length
 const x=mean('x'),y=mean('y')
 let xx=0,yy=0,xy=0
 for(const p of points){xx+=(p.x-x)**2;yy+=(p.y-y)**2;xy+=(p.x-x)*(p.y-y)}
 return xx>1e-10&&yy>1e-10?xy/Math.sqrt(xx*yy):null
}
function stability(points){
 const baseline=correlation(points)
 if(points.length<4||baseline==null)return '<p>移除一組後至少要有三組且兩變數均有變化，才能檢查穩定性。</p>'
 const removed=points.map((p,i)=>({label:p.label,r:correlation(points.filter((_,j)=>j!==i))}))
 const flip=removed.some(p=>p.r!=null&&p.r*baseline<0)
 return '<div id="sensitivity"><strong>逐組移除檢查</strong><p>'+points.length+' 組，移除後各剩 '+(points.length-1)+' 組。'+
  (flip?'移除單一觀測後相關方向反轉，結果敏感。':'可計算的結果未見正負反轉。')+'同公司跨季資料可能相關，不能推論預測能力。</p>'+
  table(['移除的場次','剩餘相關係數'],removed.map(p=>[esc(p.label),signedFour(p.r)]))+'</div>'
}
function auditMarkup(prices){
 const audit=prices.audit
 if(!audit)return ''
 return '<p id="priceAudit">以已存收盤價獨立驗算 ｜ '+[1,3,5].map(n=>n+' 日 '+esc(audit.windows[n].status)).join(' · ')+
  (audit.assumed?' ｜ 開會時間未知，假設盤後':'')+'</p><small>僅檢查計算與日期，未重新查證外部行情。'+
  (audit.windows[5].actions.length?'前五日除權息標記 '+audit.windows[5].actions.join('、'):'前五日無除權息標記')+'</small>'
}

export { stability, auditMarkup, reviewMarkup, signedFour, breakdown, downloadReport }
