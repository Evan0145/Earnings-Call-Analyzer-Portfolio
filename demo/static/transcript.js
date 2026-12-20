import { esc, fmt, signed, root, api, toneLabel, brief, viewState, $ } from './shared.js'
import { reviewMarkup } from './insights.js'

// Display rules only. Keep the model scores and the VAD threshold unchanged.
const wordingCutoff=50
const disputedReview='兩次 AI 判讀不一致'
function uncertainWording(v){
 const a=v.ai
 return a?.role==='管理層'&&a.kind==='未來展望'&&Number.isFinite(a.score)
  &&!v.question&&!v.relayed&&!v.nonSpeech&&!v.repeat
  &&Number.isFinite(a.certainty)&&a.certainty>=0&&a.certainty<=wordingCutoff
}
function disputedTone(v){
 return v.ai?.review===disputedReview||!!v.ai?.parts?.some(p=>p.review===disputedReview)
}
function longAnswer(v){
 return v.long&&v.section==='qa'&&v.delayKind==='direct'&&!v.delayReason&&Number.isFinite(v.delay)&&v.delay>0
}
function waitingCoverage(c){
 const v=c.voice,total=c.pairs?.length
 if(!total)return ''
 const counts=[v?.delayCount,v?.relayCount,v?.unresolvedCount]
 if(v?.delayVersion!==2||!counts.every(n=>Number.isInteger(n)&&n>=0)||counts.reduce((a,b)=>a+b,0)!==total){
  return '<p id="waitingCoverage">回答等待時間缺少完整量測資料</p>'
 }
 const [direct,relay,unknown]=counts
 return `<p id="waitingCoverage">回答等待可測 ${direct+relay}/${total} 組（直接 ${direct}、代問 ${relay}）${unknown?' · 無法判定 '+unknown+' 組':''}</p>`
}
function partDetails(v,i){
 const parts=v.ai?.parts
 if(!parts?.length)return ''
 // A neutral forecast (0) is scored. An excluded clause (null) is not.
 const mixed=new Set(parts.map(p=>Number.isFinite(p.score)?Math.sign(p.score):null)).size>1
 const rows=parts.map(p=>{
  const quote=p.directionEvidence
  const evidence=quote&&p.text.includes(quote)?'複核依據　<mark>'+esc(quote)+'</mark>':''
  const review=p.review&&p.review!==disputedReview?esc(brief(p.review)):''
  if(!mixed)return evidence||review
  const time=Number.isFinite(p.start)?`<button data-part="${i}" data-at="${p.start}" aria-label="回聽片段 ${fmt(p.start)}">${fmt(p.start)}</button>`:''
  const tone=Number.isFinite(p.score)?' · '+toneLabel(p.score)+' '+signed(p.score):''
  const detail=evidence||review||(!time?esc(p.text):'')
  return `${time}<strong>${esc(p.kind)}${tone}</strong> ${detail}`
 }).filter(Boolean)
 return rows.length?'<div class="parts">'+[...new Set(rows)].map(row=>'<div>'+row+'</div>').join('')+'</div>':''
}

function voiceLine(v){
 const values=[]
 function add(value,title=''){
  values.push('<span'+(title?' title="'+esc(title)+'"':'')+'>'+esc(value)+'</span>')
 }
 const rate=v.legacyVoice?v.articulation:v.rate
 if(Number.isFinite(rate)&&rate>0)add((v.legacyVoice?'有效語速 ':'含停頓語速 ')+rate.toFixed(2)+' 字/秒')
 if(v.pauses>0)add('停頓 '+v.pauses+' 次',Number.isFinite(v.seconds)?'句內停頓共 '+v.seconds+' 秒':'')
 if(Number.isFinite(v.delay)&&!v.delayReason&&v.delayKind){
  if(!longAnswer(v))add((v.delayKind==='relay'?'代問後等待 ':'回答前等待 ')+(v.delayApprox?'約 ':'')+v.delay+' 秒')
 }else if(v.gapBefore>=2&&!v.delayReason)add('句前停頓 '+v.gapBefore+' 秒')
 return values.join('')
}

function sentenceDetails(c,v,i){
 const role=v.relayed?'代問':v.ai?.role||v.role
 const kind=v.ai?.kind
 const context=[role==='未知'?'':role,kind==='其他'||v.relayed?'':kind].filter(Boolean).join(' · ')
 const tone=v.ai&&Number.isFinite(v.tone)
  ?'<b class="toneDetails '+(v.tone<0?'neg':v.tone>0?'accent':'')+'">'+toneLabel(v.tone)+' '+signed(v.tone)+'</b>'
  :''
 const edit='<button type="button" data-review="'+i+'">'+(c.labels?.[i]?'編輯標註':'人工標註')+'</button>'
 const flags=[v.ai?.risk?'提及風險':'',v.roleEvidence].filter(Boolean).map(t=>'<span>'+esc(t)+'</span>').join('')
 const notices=[
  uncertainWording(v)&&'措辭較不確定',
  longAnswer(v)&&'回答前等待偏長 '+v.delay+' 秒',
  disputedTone(v)&&'AI 判讀存在分歧'
 ].filter(Boolean).map(t=>'<span class="sentenceNotice">'+esc(t)+'</span>').join('')
 const summary=(context?'<span>'+esc(context)+'</span>':'')+tone+voiceLine(v)+flags+notices
 return '<div class="sentenceStats">'+(summary||'無可用指標')+edit+'</div>'+partDetails(v,i)
}

function reviewLine(c,i){
 const l=c.lines[i],current=c.labels?.[i]
 const d=document.createElement('dialog')
 d.className='reviewDialog'
 d.innerHTML=`<form><h2>人工標註 · ${fmt(l.start)}</h2>
 <p>${esc(l.text)}</p>
 <label>角色<select name="role" required><option value="">請選擇</option><option>管理層</option><option>分析師</option><option>主持人</option><option>未知</option></select></label>
 <label>內容<select name="kind" required><option value="">請選擇</option><option>歷史業績</option><option>現況</option><option>未來展望</option><option>提問</option><option>其他</option></select></label>
 <label hidden>語氣<select name="tone"><option value="">請選擇</option><option value="-1">保守</option><option value="0">中性</option><option value="1">樂觀</option></select></label>
 <p class="sub">獨立儲存為驗證資料，保留原始模型分數。</p>
 <div class="row"><a href="/api/calls/${c.id}/labels" download="labels-${c.id}.json">匯出標註</a><button type="button">取消</button><button class="primary">儲存</button></div>
 <span role="status"></span></form>`
 document.body.appendChild(d)
 const f=d.querySelector('form'),fields=f.elements
 if(current)for(const key of ['role','kind','tone'])fields[key].value=current[key]??''
 f.onchange=()=>{
  const enabled=fields.role.value==='管理層'&&fields.kind.value==='未來展望'
  fields.tone.parentElement.hidden=!enabled
  fields.tone.required=enabled
 }
 f.onchange()
 f.querySelector('button').onclick=()=>d.close()
 d.onclose=()=>d.remove()
 f.onsubmit=async e=>{
  e.preventDefault()
  const data={idx:i,start:l.start,transcript:l.text,role:fields.role.value,kind:fields.kind.value,tone:fields.tone.required?+fields.tone.value:null}
  try{
   f.querySelector('.primary').disabled=true
   await api('/api/calls/'+c.id+'/labels',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
   c.labels[i]=data
   const b=document.querySelector('[data-review="'+i+'"]')
   if(b)b.textContent='編輯標註'
   d.close()
  }catch{f.querySelector('.primary').disabled=false;f.querySelector('[role=status]').textContent='標註未儲存，請確認場次並重試。'}
 }
 d.showModal()
}


function transcriptRows(c,tags){
 return c.lines.map((v,i)=>{
  const start=i===0||v.section!==c.lines[i-1].section
  const heading=start?`<div class="sectionLabel" data-section="${v.section}">${v.section==='qa'?'Q&A 問答':'簡報'}</div>`:''
   if(v.nonSpeech)return heading+`<div class="sentence"><button class="line" data-n="${i}"><time>${fmt(v.start)}</time><span class="words sub">${esc(v.text)}</span></button>
   <button class="more" aria-expanded="false" aria-controls="info${i}" aria-label="第 ${i+1} 句詳細資訊">•••</button>
  <div hidden id="info${i}" class="features">背景聲音，不計分</div></div>`
   const badge=longAnswer(v)?`<span class="warning">等待 ${v.delay} 秒</span>`:v.tone&&(c.local||(!v.question&&!tags[i][0]))?`<span class="${v.tone>0?'accent':'neg'}">● ${toneLabel(v.tone)}</span>`:''
  return heading+`<div class="sentence"><button class="line" data-n="${i}"><time>${fmt(v.start)}</time><span class="words">${v.section==='qa'&&v.role&&(start||c.lines[i-1].role!==v.role||c.lines[i-1].pair!==v.pair)?'<small class="turnTag">'+(v.relayed?'代問':v.role==='分析師'?'提問':v.role==='管理層'&&v.pair?'回答':v.role)+(v.pair?' '+v.pair:'')+'</small>':''}${esc(v.reading||v.text)}</span>${badge}</button>
  <button class="more" aria-expanded="false" aria-controls="info${i}" aria-label="第 ${i+1} 句詳細資訊">•••</button>
  <div hidden id="info${i}" class="features" title="${fmt(v.start)} – ${fmt(v.end)}">${sentenceDetails(c,v,i)}</div></div>`
 }).join('')
}
const categories=['歷史業績','未來展望','分析師提問','管理層回答','長停頓','含數字']
function filterMenu(){
 return `<div class="filters">${['全部','簡報','Q&A'].map((v,i)=>'<button aria-pressed="'+(!i)+'" class="'+(i?'':'on')+'">'+v+'</button>').join('')}
 <button id="filterToggle" aria-expanded="false" aria-controls="filterPanel">篩選 ⌄</button></div>
 <div id="filterPanel" hidden><strong>內容類型</strong>
 ${categories.map((t,i)=>(i===4?'<strong>特殊條件</strong>':'')+'<label><input type="checkbox" value="'+i+'"> '+t+'</label>').join('')}
 <button id="clearAll">清除篩選</button><button class="primary" id="done">完成</button></div>
 <div id="chips" hidden></div>`
}

let cancelTranslation=()=>{}
function stopTranslation(){
 cancelTranslation()
 cancelTranslation=()=>{}
}

function translatedReader(c,lines,rows,searchable,normalize){
 const english=l=>!l.nonSpeech&&/[a-z]{2,}\s+[a-z]/i.test(l.text)
 if(c.lines.filter(english).length<c.lines.length/2)return
 const toggle=document.createElement('button')
 toggle.id='translation'
 root.querySelector('.filters').append(toggle)
 const visible=new Set(),done=new Set(),translated=new Map()
 let enabled=true,busy=false,stopped=false,error=false
 function label(){
  toggle.textContent=!enabled?'中文':error?'重試':busy?'翻譯中':'原文'
  toggle.setAttribute('aria-label',error?'重試本機翻譯':enabled?'查看原文':'查看繁中翻譯')
  toggle.title=error?'本機翻譯失敗，按此重試':enabled?'查看原文，未通過核對的句子保留英文':'顯示本機繁中翻譯'
 }
 function display(i){
  const words=rows[i].querySelector('.words')
  const node=words.lastChild
  if(node?.nodeType===Node.TEXT_NODE)node.textContent=enabled&&translated.has(i)?translated.get(i):c.lines[i].reading||c.lines[i].text
 }
 async function next(){
  if(stopped||busy||!enabled||error)return
  const ids=[...visible].filter(i=>!done.has(i)).sort((a,b)=>a-b).slice(0,6)
  if(!ids.length)return
  busy=true;label()
  try{
   const data=await api('/api/calls/'+c.id+'/translate',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({ids,texts:ids.map(i=>c.lines[i].text)})})
   if(stopped)return
   for(const i of ids){
    done.add(i)
    const text=data.translations[i]
    if(text){translated.set(i,text);searchable[i].push(normalize(text));display(i)}
   }
  }catch{error=true}
  finally{busy=false;label();if(!stopped&&!error)next()}
 }
 toggle.onclick=()=>{
  if(error)error=false
  else enabled=!enabled
  translated.forEach((_,i)=>display(i))
  label();next()
 }
 const observer=new IntersectionObserver(entries=>{
  for(const e of entries){
   const i=Number(e.target.dataset.n)
   if(e.isIntersecting)visible.add(i)
   else visible.delete(i)
  }
  next()
 },{root:lines})
 cancelTranslation=()=>{stopped=true;observer.disconnect()}
 label()
 rows.forEach((r,i)=>{if(english(c.lines[i]))observer.observe(r)})
}

function transcriptTags(c){
 // Text tags filter the reader only. They never alter stored sentiment.
 return c.lines.map((l,i)=>{
  if(l.ai)return [l.ai.parts?.some(p=>p.kind==='歷史業績')||l.ai.kind==='歷史業績',l.ai.score!=null,l.ai.kind==='提問',l.section==='qa'&&l.ai.role==='管理層'&&l.ai.kind!=='提問',l.long,/\d/.test(l.text)]
  const future=c.summary.slice(0,2).includes(i)||/預期|預估|預計|明年|下季|未來|展望|guidance|forecast|next quarter/i.test(l.text)
  const past=/去年|上季|同期|年增|年減|比起|去年同期|20\d\d年|last (year|quarter)/i.test(l.text)
  return [past,future,l.question,l.section==='qa'&&(l.role?l.role==='管理層':!l.question),l.long,/\d/.test(l.text)]
 })
}

function setupTranscript(c,keywords,overview,jump){
 const lines=$('lines'),rows=[...lines.querySelectorAll('.line')]
 const sections=[...lines.querySelectorAll('.sectionLabel')]
 const buttons=[...root.querySelectorAll('.filters button:not(#filterToggle)')]
 const tones=[...root.querySelectorAll('[data-tone]')]
 const checks=[...root.querySelectorAll('#filterPanel input')]
 let scope=0,tone=null,last=-1,following=true,exception=-1
 function followLine(){
  const row=rows[last]?.parentElement
  if(row&&!row.hidden&&following)lines.scrollTop=row.offsetTop-Math.max(0,(lines.clientHeight-row.offsetHeight)*.35)
 }
 function stopFollowing(){
  if(lines.scrollHeight<=lines.clientHeight)return
  following=false;$('resume').hidden=false
 }
 lines.addEventListener('wheel',stopFollowing,{passive:true})
 lines.addEventListener('touchmove',stopFollowing,{passive:true})
 lines.onpointerdown=e=>{if(e.target===lines)stopFollowing()}
 lines.onkeydown=e=>{if(['ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key))stopFollowing()}
 function resume(){
  following=true;$('resume').hidden=true
  if(last>=0&&rows[last].parentElement.hidden)search(last)
  followLine()
 }
 $('resume').onclick=resume
 function filterPanel(open){
  $('filterPanel').hidden=!open
  $('filterToggle').setAttribute('aria-expanded',open)
 }
 $('filterToggle').onclick=()=>filterPanel($('filterPanel').hidden)
 $('done').onclick=()=>filterPanel(false)
 const {signal}=viewState.events
 root.addEventListener('keydown',e=>{if(e.key==='Escape')filterPanel(false)},{signal})
 root.addEventListener('click',e=>{if(!e.target.closest('#filterToggle,#filterPanel'))filterPanel(false)},{signal})
 function reset(){
  scope=0;tone=null;$('query').value=''
  checks.forEach(el=>el.checked=false)
  search()
 }
 $('clearAll').onclick=()=>{reset();filterPanel(false)}
 const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/−/g,'-')
  .replace(/(?<!\d)\.|\.(?!\d)|[\s，。！？、；：「」『』（）,!?;:()“”"']/gu,'')
 const searchable=c.lines.map(l=>[normalize(l.text),normalize(l.reading||'')])
 translatedReader(c,lines,rows,searchable,normalize)
 const opening=c.lines.findIndex(l=>!l.nonSpeech&&l.text.trim())
 if(opening>=0&&c.lines[opening].start>=15){
  const skip=document.createElement('button')
  skip.id='skipOpening'
  skip.textContent='跳至發言 '+fmt(c.lines[opening].start)
  skip.onclick=()=>jump(opening)
  lines.prepend(skip)
 }
 function search(reveal=-1){
  const q=normalize($('query').value)
  const on=checks.flatMap((el,i)=>el.checked?[i]:[])
  const types=on.filter(i=>i<4),special=on.filter(i=>i>=4)
  const found=new Set()
  let count=0
  exception=-1
  rows.forEach((b,i)=>{
   const l=c.lines[i],flags=keywords[i]
   const match=(!scope||l.section===(scope===1?'talk':'qa'))&&(tone===null||(l.tone!=null&&tone===Math.sign(l.tone)))
      &&(!types.length||types.some(k=>flags[k]))&&special.every(k=>flags[k])&&searchable[i].some(t=>t.includes(q))
   if(match)count++
   else if(i===reveal)exception=i
   b.parentElement.hidden=!match&&exception!==i
   if(!b.parentElement.hidden)found.add(l.section)
  })
  sections.forEach(el=>el.hidden=!found.has(el.dataset.section))
  $('empty').hidden=found.size>0
  const active=scope||q||tone!==null||on.length
  buttons.forEach((b,i)=>{
   const selected=i===0?!active:scope===i
   b.classList.toggle('on',selected);b.setAttribute('aria-pressed',selected)
  })
  tones.forEach((b,i)=>b.setAttribute('aria-pressed',tone===1-i))
  $('filterToggle').textContent='篩選'+(on.length?' ('+on.length+')':'')+' ⌄'
  const chips=$('chips')
  chips.hidden=!active
  chips.replaceChildren()
  function chip(name,remove){
   const b=document.createElement('button')
   b.textContent=name+' ×'
   b.onclick=()=>{remove();search()}
   chips.append(b)
  }
  if(tone!==null)chip(toneLabel(tone),()=>tone=null)
  for(const i of on)chip(categories[i],()=>checks[i].checked=false)
  if(exception!==-1)chip('另顯示回聽原句',()=>{})
  const summary=document.createElement('small')
  summary.textContent=count+' / '+rows.length+' 句'
  chips.append(summary)
  if(reveal<0)lines.scrollTop=0
  $('resume').hidden=following&&!(last>=0&&rows[last].parentElement.hidden)
 }
 buttons.forEach((b,i)=>b.onclick=()=>{if(i===0)reset();else{scope=i;search()}})
 checks.forEach(el=>el.onchange=()=>search())
 $('query').oninput=()=>search()
 tones.forEach((b,i)=>b.onclick=()=>{
  tone=tone===1-i?null:1-i
  overview(false);search()
 })
 lines.querySelectorAll('.more').forEach(b=>b.onclick=()=>{
  const info=$(b.getAttribute('aria-controls'))
  info.hidden=!info.hidden
  if(!info.hidden&&!info.dataset.reviewLoaded){
   const i=Number(b.parentElement.querySelector('.line').dataset.n)
   info.insertAdjacentHTML('beforeend',reviewMarkup(c,c.lines[i]))
   info.dataset.reviewLoaded='1'
  }
  b.setAttribute('aria-expanded',!info.hidden)
  if(!info.hidden&&info.offsetTop+info.offsetHeight>lines.scrollTop+lines.clientHeight)
   lines.scrollTop=info.offsetTop+info.offsetHeight-lines.clientHeight
 })
 lines.addEventListener('click',e=>{
  const segment=e.target.closest('[data-part]')
  if(segment)return jump(+segment.dataset.part,+segment.dataset.at)
  const action=e.target.closest('[data-jump],[data-review]')
  if(action)return action.hasAttribute('data-jump')?jump(+action.dataset.jump):reviewLine(c,+action.dataset.review)
  const b=e.target.closest('.line')
  if(b)jump(+b.dataset.n)
 })
 function activate(n){
  if(last===n)return false
  rows[last]?.classList.remove('active')
  last=n
  if(n>=0){
   rows[n].classList.add('active')
   if(rows[n].parentElement.hidden)$('resume').hidden=false
   else if(following){$('resume').hidden=true;followLine()}
  }
  return true
 }
 function reveal(i){
  overview(false)
  if(rows[i].parentElement.hidden||exception!==-1)search(i)
 }
 return {activate,reveal,resume,followLine}
}

export { stopTranslation, wordingCutoff, uncertainWording, disputedTone, longAnswer, waitingCoverage, transcriptRows, filterMenu, transcriptTags, setupTranscript, partDetails, voiceLine, sentenceDetails }
