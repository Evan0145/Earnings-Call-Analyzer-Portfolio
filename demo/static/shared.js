const $=id=>document.getElementById(id)
const icons={chart:'M3 3v18h18M7 15l5-6 4 3 5-7',up:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',text:'M5 3h10l4 4v14H5zM9 11h6m-6 5h6',wave:'M2 12h3l3-8 4 16 4-13 3 5h3',trend:'M3 3v18h18M7 15l5-6 4 3 5-7',bars:'M4 5h16M4 12h12M4 19h7',play:'M7 4v16l13-8z',pause:'M8 5v14M16 5v14'}
icons.volume='M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14'
icons.quiet='M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8'
icons.silent='M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6'
const icon=k=>`<svg viewBox="0 0 24 24" fill="${k==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const signed=n=>n==null?'—':(n>0?'+':'')+n.toFixed(2)
const title=(k,t,r='')=>`<div class="row"><h2>${icon(k)}${t}</h2>${r}</div>`

const table=(labels,rows)=>'<div class="scroll"><table><thead><tr>'+labels.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'

const root=document.querySelector('main'),audio=$('sound')||new Audio()
const num=signed
export const demo=document.documentElement.dataset.demo
// Pages hosts every view under the same index, often inside a repository folder.
export const audioFormat=demo&&document.documentElement.dataset.staticAudio
const query=new URLSearchParams(location.search)
const base=audioFormat?new URL('../',import.meta.url).pathname:'/'
export const links={
 home:base,
 market:audioFormat?base+'?view=research':'/research',
 isMarket:audioFormat?query.get('view')==='research':location.pathname==='/research',
 call:(id,sentence)=>base+(audioFormat?'?call=':'calls/')+Number(id)+
   (sentence==null?'':(audioFormat?'&':'?')+'sentence='+Number(sentence)),
 media:id=>audioFormat?base+'audio/'+Number(id)+'.'+audioFormat:'/api/calls/'+Number(id)+'/audio'
}
export const demoBadge=demo?'<span class="demoBadge">展示版 · 模擬資料</span>':''
const uploadButton=demoBadge||'<button type="button" class="primary" data-upload>'+icon('up')+'匯入法說會</button>'

const selected=Number(audioFormat?query.get('call'):location.pathname.split('/')[2])

const calls=[]
const viewState={timer:null,revision:0,events:null}

async function request(url,options){
 if(audioFormat){
  if((options?.method||'GET')!=='GET'||!/^\/api\/(?:research|calls(?:\/\d+(?:\/local)?)?)$/.test(url)){
   throw Error('展示版僅供瀏覽')
  }
  url=base+'samples/'+url.slice(5)+'.json'
 }
 let response
 try{response=await fetch(url,options)}
 catch(error){
  if(error.name==='AbortError')throw error
  throw Object.assign(Error(audioFormat?'無法載入展示資料，請檢查連線。':'無法連線至本機平台，請確認服務已啟動。'),{code:'offline',status:0})
 }
 if(!response.ok){
  const body=await response.json().catch(()=>null)
  const fallback=response.status===413?'檔案超過 512 MB':'無法讀取資料，請重新整理。'
  throw Object.assign(Error(body?.error||fallback),{code:body?.code||'request_failed',status:response.status})
 }
 return response
}
async function api(url,options){
 const response=await request(url,options)
 const data=await response.json().catch(()=>null)
 if(data===null)throw Object.assign(Error('無法讀取回應，請重新整理。'),{code:'invalid_json',status:response.status})
 return data
}
async function apiFile(url){
 return (await request(url)).blob()
}
export { apiFile }
function errorBox(e){
 document.body.classList.remove('reader')
 root.innerHTML='<section class="panel state"><p role="alert">'+esc(e.message)+'</p><a class="accent" href="'+links.home+'">回到首頁</a></section>'
}

const lastCallKey='eca.last'
const storagePrefix=audioFormat?'demo:'+base+':':''
function remembered(key){
 try{return Number(localStorage.getItem(storagePrefix+key))||0}catch{return 0}
}
function remember(key,value){
 try{localStorage.setItem(storagePrefix+key,String(value))}catch{}
}

const label=c=>esc(c.name)+' '+c.stock+(c.sample===2?' · 完整錄音':c.sample?' · 選段':'')
function heading(c){
 const peers=calls.filter(a=>a.stock===c.stock&&a.sample===c.sample)
 peers.sort((a,b)=>b.period.localeCompare(a.period)||b.day.localeCompare(a.day))
 const quarters=peers.map(a=>{
  const duplicate=peers.some(p=>p.id!==a.id&&p.period===a.period)
  return '<option value="'+a.id+'" '+(a.id===c.id?'selected':'')+'>'+a.period+(duplicate?' · '+a.day:'')+'</option>'
 }).join('')
 return `<div class="heading"><div class="company"><h1><span class="companyName">${esc(c.name)}</span> <span class="code">${esc(c.stock)}</span></h1>
 <select id="quarter" aria-label="切換同公司季別">${quarters}</select><small>${c.day}${c.sample===2?' · 完整錄音':c.sample?' · 選段':''}</small></div>
 ${uploadButton}</div>`
}
function bindSelect(){
 $('quarter').onchange=e=>location.assign(links.call(e.target.value))
}

function previousCall(c){return calls.find(a=>a.id===c.previousId)}
const missing=why=>'<span class="na" title="'+why+'" aria-label="'+why+'">—</span>'
const diffText=(v,reason='缺少可比較的上季資料')=>v==null?missing(reason):v===0?'持平':(v>0?'↑ ':'↓ ')+Math.abs(v).toFixed(Math.abs(v)<.005?4:2)
function outlookBand(v){
 if(!Number.isFinite(v))return ['未評分','neutral']
 if(v>=.5)return ['高度樂觀','positive']
 if(v>=.1)return ['偏樂觀','positive']
 if(v<=-.5)return ['高度保守','negative']
 if(v<=-.1)return ['偏保守','cautious']
 return ['中性','neutral']
}
function outlookScore(v){
 // Retain precision when rounding would suggest a different band or zero.
 const rounded=Number(v.toFixed(2))
 return (v!==0&&!rounded)||outlookBand(rounded)[0]!==outlookBand(v)[0]
  ?(v>0?'+':'')+v.toFixed(4):signed(v)
}

const toneLabel=v=>v==null?'不計分':['保守','中性','樂觀'][Math.sign(v)+1]

function brief(value){
 return String(value).replaceAll('待確認 · ','').replaceAll('待確認','未驗證').replaceAll('待核','未驗證')
}

export { icon, calls, api, audio, $, esc, fmt, table, toneLabel, root, uploadButton, label, previousCall, diffText, outlookBand, outlookScore, missing, brief, signed, title, num, selected, viewState, errorBox, lastCallKey, remembered, remember, heading, bindSelect }
