import { esc, table, api, previousCall, missing, diffText, outlookScore, brief, $, links } from './shared.js'

const indicators=[
 ['簡報語氣','talk_score',c=>c.stats.talk.score,''],
 ['問答語氣','qa_score',c=>c.stats.qa.score,''],
 ['有效語速','allActive',c=>c.voice.allActive,' 字/秒'],
 ['直接問答等待','latency',c=>c.voice.delayVersion===2?c.voice.latency:null,' 秒'],
 ['全場語氣','all_score',c=>c.stats.all.score,''],
 ['含停頓語速','all',c=>c.voice.all,' 字/秒'],
 ['簡報有效語速','talkActive',c=>c.voice.talkActive,' 字/秒'],
 ['回答有效語速','qaActive',c=>c.voice.qaActive,' 字/秒'],
 ['句內非語音占比','allSilence',c=>c.voice.allSilence,'%'],
 ['停頓次數','allPauses',c=>c.voice.allPauses,' 次'],
 ['停頓總長','allSeconds',c=>c.voice.allSeconds,' 秒'],
 ['簡報停頓','talkPauses',c=>c.voice.talkPauses,' 次'],
 ['簡報停頓總長','talkSeconds',c=>c.voice.talkSeconds,' 秒'],
 ['回答停頓','qaPauses',c=>c.voice.qaPauses,' 次'],
 ['回答停頓總長','qaSeconds',c=>c.voice.qaSeconds,' 秒'],
 ['可測直接問答','delayCount',c=>c.voice.delayVersion===2?c.voice.delayCount:null,' 組'],
 ['代問等待','relayLatency',c=>c.voice.relayLatency,' 秒'],
 ['可測代問','relayCount',c=>c.voice.relayCount,' 組'],
 ['未計時','unresolvedCount',c=>c.voice.unresolvedCount,' 組'],
 ['直接問答長等待','longCount',c=>c.voice.delayVersion===2?c.voice.longCount:null,' 組'],
 ['舊版逐句均速','legacyRate',c=>c.voice.legacyRate??c.voice.all,' 字/秒'],
 ['舊版回答延遲','legacyDelay',c=>c.voice.legacyDelay,' 秒']
]
function measureValue(n,key,unit){
 if(n==null)return missing(key==='latency'?'沒有可測的直接問答間隔':key==='relayLatency'?'沒有可測的代問間隔':'缺少可評分句子')
 return (key.endsWith('_score')?outlookScore(n):/Pauses|Count/.test(key)?n:n.toFixed(2))+unit
}
async function openComparison(c){
 const drawer=$('comparison'),prior=previousCall(c)
 drawer.innerHTML='<p role="status">讀取上季資料…</p>'
 drawer.showModal()
 let before
 if(prior){
  try{before=await api('/api/calls/'+prior.id)}
  catch{drawer.innerHTML='<p>無法讀取上季場次。</p><button>關閉</button>';drawer.querySelector('button').onclick=()=>drawer.close();return}
 }
 if(before)before.stats=before.ai?.result?.stats||{talk:{},qa:{},all:{}}
 if(!drawer.isConnected||!drawer.open)return
 drawer.innerHTML=`<div class="row"><h2>${esc(c.name)} · 跨季比較</h2><button id="closeComparison" aria-label="關閉比較">×</button></div>
 ${prior?'':'<p class="sub">'+esc(brief(c.exclusions?.join('、')||'無上季資料'))+'</p>'}
 ${table(['指標',prior?.period||'上季',c.period,'季差'],indicators.map(([name,key,read,unit])=>{
  const now=read(c),delta=c.changes?.[key]
  return [name,before?measureValue(read(before),key,unit):missing('沒有相鄰上季資料'),measureValue(now,key,unit),diffText(delta)+(key==='allSilence'&&delta?' pp':'')]
 }))}
 <p class="sub">${c.local?'僅計入管理層展望，取逐句分數平均（−1 至 +1）。':'本機 AI 尚無結果，展望語氣暫缺。'}非語音占比差以百分點表示。</p>
 <p class="sub">${c.voiceMethod?'Silero VAD 以 32 毫秒為單位。有效語速只計發聲時間，含停頓語速以句長計。中文每字、英文單字及數字串各算一單位。簡報與回答以管理層為主。連續停頓達 0.5 秒才計次，包含同講者句間空白。':'此場使用逐字時間估算，無 VAD 資料。'}</p>
 <p class="sub">${c.voice.delayVersion===2&&c.voice.delayCutoff?'本季直接問答等待中位數採 '+c.voice.delayCount+' 組。長等待門檻 '+c.voice.delayCutoff.toFixed(2)+' 秒。'+(c.voice.delayCount<3?'不足 3 組，使用 2 秒固定提醒。':'採中位數加上 2 倍絕對中位差（至少加 1 秒），下限 2 秒。'):''}</p>
 <p class="sub">直接問答與代問分開取中位數。未計時的問答不納入中位數。</p>
 ${prior?'<a class="primary space" href="'+links.call(prior.id)+'">查看上一季錄音</a>':''}`
 const body=drawer.querySelector('tbody')
 const extra=[...body.rows].slice(5)
 const expand=document.createElement('button')
 expand.id='expandMetrics'
 function toggle(open){
  extra.forEach(row=>row.hidden=!open)
  expand.textContent=open?'收合詳細指標 ↑':'展開其餘 '+extra.length+' 項指標 ↓'
  expand.setAttribute('aria-expanded',open)
 }
 expand.onclick=()=>toggle(extra[0].hidden)
 body.closest('table').after(expand)
 toggle(false)
 $('closeComparison').onclick=()=>drawer.close()
}

function scorecard(c){
 return '<div class="metric labels"><span>指標</span><span>本季</span><span>較上季</span></div>'+indicators.slice(0,4).map(([label,key,read,unit])=>{
  const diff=c.changes?.[key]
  const color=key.endsWith('_score')&&diff?(diff>0?'accent':'neg'):''
  return `<div class="metric"><span>${label}</span><b>${measureValue(read(c),key,unit)}</b><small class="${color}">${diffText(diff,c.changes?'本季或上季缺少對應資料':'沒有相鄰上季資料')}</small></div>`
 }).join('')
}

export { openComparison, scorecard }
