import { root, uploadButton, selected, calls, viewState, api, errorBox, lastCallKey, remembered, remember, heading, bindSelect, audio, $, links } from './shared.js'
import { setupUpload } from './import.js'
import { historyPage } from './history.js'
import { research } from './market.js'
import { stopPlayer } from './player.js'
import { stopTranslation } from './transcript.js'
import { analysis } from './analysis.js'
import { audioFormat } from './shared.js'

const nav=document.querySelector('nav')

async function loadCall(id,rev){
 const c=await api('/api/calls/'+id)
 if(rev!==viewState.revision)return
 if(c.status==='完成'){
  // Static hosts may ignore Range. Buffer just this short fictional clip for seeking.
  if(audioFormat){
   const response=await fetch(links.media(c.id),{signal:viewState.events.signal})
   if(!response.ok)throw Error('無法讀取展示音訊，請重新整理。')
   c.demoAudio=await response.blob()
   if(rev!==viewState.revision)return
  }
  remember(lastCallKey,c.id)
  document.body.classList.add('reader')
  analysis(c,route)
  return
 }
 if(!$('job')){
  root.innerHTML=heading(c)+'<section class="panel state"><h2 id="job" role="status"></h2><p id="hint"></p><a class="accent" href="#history">查看法說會列表</a></section>'
  bindSelect()
 }
 $('job').textContent=c.status
 $('hint').textContent=c.error||'音檔正在本機處理，完成後會自動顯示分析結果。'
 if(c.status!=='失敗')viewState.timer=setTimeout(()=>loadCall(id,rev).catch(e=>{if(rev===viewState.revision)errorBox(e)}),2500)
}

async function route(){
 viewState.events?.abort()
 viewState.events=new AbortController()
 stopTranslation()
 const rev=++viewState.revision
 stopPlayer()
 clearTimeout(viewState.timer)
 document.body.classList.remove('reader')
 root.classList.remove('showOverview')
 const page=links.isMarket?'research':['#history','#compare'].includes(location.hash)?location.hash.slice(1):'analysis'
 document.querySelectorAll('#links a').forEach(a=>a.classList.toggle('on',a.dataset.page===(page==='compare'?'analysis':page)))
 root.innerHTML='<p role="status">正在讀取…</p>'
 try{
  if(page==='research'){root.innerHTML='<section id="research"></section>';await research();return}
  const list=await api('/api/calls')
  if(rev!==viewState.revision)return
  list.sort((a,b)=>[0,2,1].indexOf(a.sample)-[0,2,1].indexOf(b.sample)||b.id-a.id)
  calls.splice(0,calls.length,...list)
  if(page==='history')return historyPage()

  const visible=calls.filter(c=>c.sample!==1)
  if(!selected&&!visible.length){root.innerHTML='<section class="panel state"><h2>上傳第一場法說會</h2><p>選擇 MP3 或 WAV 音檔開始分析。</p>'+uploadButton+'</section>';return}
  await loadCall(selected||visible.find(c=>c.id===remembered(lastCallKey))?.id||visible[0].id,rev)
 }catch(err){if(rev===viewState.revision)errorBox(err)}
}
function init(){
 nav.querySelector('.brand span').textContent='Earnings Call Analyzer'
 nav.querySelectorAll('.tab').forEach(a=>a.remove())
 const base=links.isMarket?links.home:''
 nav.insertAdjacentHTML('beforeend',`<div id="links"><a data-page="analysis" href="${base}#analysis">法說會分析</a><a data-page="history" href="${base}#history">法說會列表</a><a data-page="research" href="${links.market}">市場反應</a></div>`)
 if(audio.isConnected)document.body.append(audio)
 setupUpload(route)
 root.id='root'
 window.addEventListener('hashchange',route)
 window.addEventListener('pageshow',e=>{if(e.persisted)route()})
 route()
}

init()
