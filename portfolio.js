'use strict'
const byId=id=>document.getElementById(id)
const video=byId('tour')
const play=byId('play')
const zoom=byId('expand')
const demo=byId('demo')
const sample=byId('sample')
const listenButton=byId('listenButton')
const seek=byId('seek')
const waveButtons=[...byId('waves').querySelectorAll('button')]
const explanations=[
 ['本季營收','已公布的營收與毛利率只用於核對實績，不納入展望均分。','實績'],
 ['我們預估下季','管理層預期訂單將帶動營收成長。','樂觀'],
 ['仍可能對毛利率造成壓力','主管預期成本可能侵蝕毛利率，因此這句展望偏保守。','保守']
]
const fmt=s=>'0:'+String(Math.floor(s)).padStart(2,'0')
let current=1
function paint(){
 const length=listeningClips[current].seconds
 const t=Math.min(length,sample.currentTime)
 seek.value=t
 seek.style.setProperty('--played',100*t/length+'%')
 byId('elapsed').textContent=fmt(t)
 waveButtons[current].querySelector('.cursor').style.left=(100*t/length)+'%'
}
function status(){
 listenButton.setAttribute('aria-pressed',String(!sample.paused))
 listenButton.setAttribute('aria-label',sample.paused?'播放選取的語音':'暫停試聽')
}
function playSample(){
 video.pause()
 sample.play().catch(e=>{
  if(e.name!=='AbortError')byId('reason').textContent='無法播放語音，請再試一次。'
 })
}
function selectClip(i,playNow){
 sample.pause()
 current=i
 const item=listeningClips[i]
 const [word,reason,label]=explanations[i]
 const quote=byId('quote')
 quote.textContent=''
 const offset=item.text.indexOf(word)
 if(offset<0)quote.textContent=item.text
 else{
  const mark=document.createElement('mark')
  mark.textContent=word
  quote.append(item.text.slice(0,offset),mark,item.text.slice(offset+word.length))
 }
 byId('reason').textContent=reason
 const tone=byId('tone')
 tone.className=['history','positive','negative'][i]
 const score=document.createElement('b')
 score.textContent=item.score==null?'—':(item.score>0?'+':'−')+Math.abs(item.score).toFixed(2)
 tone.replaceChildren(label,score)
 waveButtons.forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
 sample.src=item.audio
 seek.max=item.seconds
 byId('duration').textContent=fmt(item.seconds)
 paint()
 status()
 if(playNow)playSample()
}
function setupListening(){
 if(typeof listeningClips==='undefined'||!Array.isArray(listeningClips)||listeningClips.length!==3||
  !listeningClips.every(clip=>clip?.audio&&typeof clip.text==='string'&&clip.seconds>0&&Array.isArray(clip.levels))){
  document.querySelector('.waveStage').hidden=true
  document.querySelector('.quoteBox').hidden=true
  byId('listenHint').textContent='試聽音檔未載入。請確認 clips.js 與網頁在同一個資料夾，或直接觀看下方影片。'
  return
 }
 waveButtons.forEach((btn,i)=>{
  const clip=listeningClips[i]
  const bars=clip.levels.map((value,j)=>{
   const h=Math.max(3,value*96)
   return '<rect x="'+(j*4)+'" y="'+(50-h/2)+'" width="2.6" height="'+h+'" rx="1.3"/>'
  }).join('')
  btn.querySelector('.wave').innerHTML='<svg viewBox="0 0 456 100" preserveAspectRatio="none" fill="currentColor" aria-hidden="true">'+bars+'</svg><span class="cursor"></span>'
  btn.onclick=()=>selectClip(i,true)
 })
 listenButton.onclick=()=>sample.paused?playSample():sample.pause()
 let frame
 function tick(){
  paint()
  if(!sample.paused)frame=requestAnimationFrame(tick)
 }
 sample.onplay=()=>{
  status()
  cancelAnimationFrame(frame)
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)tick()
 }
 sample.onpause=()=>{cancelAnimationFrame(frame);status()}
 sample.ontimeupdate=paint
 sample.onended=()=>{sample.currentTime=0;paint();status()}
 seek.oninput=()=>{sample.currentTime=+seek.value;paint()}
 selectClip(1,false)
}
setupListening()
const chapters=[...document.querySelectorAll('[data-time]')]
video.ontimeupdate=()=>{
 const active=chapters.filter(button=>+button.dataset.time<=video.currentTime).pop()
 chapters.forEach(button=>button.setAttribute('aria-current',String(active===button)))
}
const videoStatus=byId('videoStatus')
const movie=video.src
let buffering=null, action=0
function unavailable(){
 videoStatus.textContent='影片無法載入，請確認 tour.mp4 與網頁在同一個資料夾，再按重試。'
 setVideoButton('重試播放')
}
function metadata(){
 if(video.error)return Promise.reject(video.error)
 if(video.readyState>=1)return Promise.resolve()
 return new Promise((resolve,reject)=>{
  const stop=new AbortController()
  const finish=()=>{
   clearTimeout(timer)
   stop.abort()
   if(video.readyState>=1&&!video.error)resolve()
   else reject(Error('影片尚未就緒'))
  }
  const timer=setTimeout(finish,10000)
  for(const event of ['loadedmetadata','error'])video.addEventListener(event,finish,{signal:stop.signal})
 })
}
// Servers without byte ranges need a local Blob for native seeking and chapter links.
async function seekable(){
 await metadata()
 if(location.protocol==='file:'||video.seekable.length&&video.seekable.end(0)>0)return
 if(!buffering){
  buffering=(async()=>{
   const controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),10000)
   try{
    const res=await fetch(movie,{signal:controller.signal})
    if(!res.ok)throw Error('無法緩衝')
    const blob=await res.blob()
    const pos=video.currentTime,wasPlaying=!video.paused,originalAction=action
    video.src=URL.createObjectURL(blob)
    await metadata()
    if(pos>0)video.currentTime=pos
    if(wasPlaying&&originalAction===action)await video.play()
   }finally{clearTimeout(timer)}
  })().finally(()=>{buffering=null})
 }
 await buffering
}
video.onerror=unavailable
if(video.error)unavailable()
else seekable().catch(()=>{if(video.error)unavailable()})
async function startVideo(at){
 const ticket=++action
 videoStatus.textContent=''
 if(video.error){
  if(video.src.startsWith('blob:'))URL.revokeObjectURL(video.src)
  video.src=movie
 }
 if(at!=null){
  video.scrollIntoView({block:'center'})
  try{
   await seekable()
   if(ticket!==action)return
   video.currentTime=at
  }catch{
   if(ticket!==action)return
   if(video.error)unavailable()
   else videoStatus.textContent='這個章節暫時無法跳播，請再試一次或從頭播放。'
   return
  }
 }
 try{await video.play()}catch(e){
  if(ticket===action&&e.name!=='AbortError')unavailable()
 }
}
chapters.forEach(button=>button.onclick=()=>startVideo(Number(button.dataset.time)))
play.onclick=()=>{
 if(!video.paused){action++;video.pause();return}
 startVideo()
}
function setVideoButton(label,playing=false){
 const shape=playing?'<rect x="3" y="2" width="4" height="14" rx="0.8"/><rect x="11" y="2" width="4" height="14" rx="0.8"/>':'<path d="M4 2l12 7-12 7z"/>'
 play.innerHTML='<svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">'+shape+'</svg>'
 play.append(label)
}
if(!video.error)setVideoButton('播放影片')
video.onplay=()=>{videoStatus.textContent='';sample.pause();setVideoButton('暫停影片',true)}
video.onpause=()=>{if(!video.error)setVideoButton('播放影片')}
video.onended=()=>setVideoButton('重新播放')
function expand(on){
 demo.classList.toggle('expanded',on)
 zoom.setAttribute('aria-pressed',on)
 zoom.textContent=on?'⛶　還原檢視':'⛶　放大檢視操作畫面'
 video.scrollIntoView({block:'center'})
}
zoom.onclick=async()=>{
 if(matchMedia('(max-width:840px)').matches){
  try{
   if(video.requestFullscreen){await video.requestFullscreen();return}
   if(video.webkitEnterFullscreen){video.webkitEnterFullscreen();return}
  }catch{/* Keep the inline view available if fullscreen is blocked. */}
 }
 expand(!demo.classList.contains('expanded'))
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&demo.classList.contains('expanded'))expand(false)
})
function choices(id,render){
 const buttons=[...byId(id).querySelectorAll('button')]
 buttons.forEach((btn,i)=>btn.onclick=()=>{
  buttons.forEach(b=>b.setAttribute('aria-pressed',b===btn))
  render(i)
 })
 render(0)
}

const metrics=[
 ['有內容的摘要欄位',28,[20,24],'七場各四欄，涵蓋營收展望、毛利率、資本支出及風險。','覆蓋率由 71.4% 提升至 85.7%。新增四格都來自營收展望。'],
 ['有營收展望的場次',7,[2,6],'只計可追到原句的摘要，缺乏證據時留空。','新增的四場包含產品營收占比及事業部門的季度比較。'],
 ['角色未知的句數',2938,[100,43],'橫條放大至 120 句，數值越低代表未能分類的句子越少。','57 句補上角色，其中 56 句由開場或交棒線索辨識為主持人。'],
 ['有可測等待時間的問答',70,[46,46],'直接回答由 31 組變為 30 組，代問由 15 組變為 16 組。','一組問答改歸代問。另有 24 組仍無法可靠計時，沒有以零秒代替。']
]
choices('metrics',i=>{
 const [title,total,values,note,reading]=metrics[i]
 const scale=i===2?120:total
 byId('bars').innerHTML='<h3>'+title+'</h3>'+values.map((n,j)=>
  '<div class="bar '+(j?'current':'')+'"><span>'+(j?'複核後':'原版')+'</span><b>'+n+' / '+total.toLocaleString('en')+'</b><i aria-hidden="true" style="--width:'+100*n/scale+'%"></i></div>'
 ).join('')+'<p class="hint">'+note+'</p><p>'+reading+'</p>'
})

// Only de-identified quarterly deltas and market-adjusted returns, in percent.
const samples=[
 {id:'A',x:.0311,car:[.414559,.116357,.611682]},
 {id:'B',x:-.0004,car:[-2.0507,.954008,-8.552564]},
 {id:'C',x:.0178,car:[-1.330651,-2.102452,-.313737]},
 {id:'D',x:-.0212,car:[3.18996,1.333316,6.256184]}
]
let windowIndex=0,excluded=-1
const plot=byId('plot')
const restore=byId('restore')
const days=[1,3,5]
const signed=(n,digits)=>(n<0?'−':n>0?'+':'')+Math.abs(n).toFixed(digits)
function correlation(rows){
 const mean=k=>rows.reduce((s,r)=>s+k(r),0)/rows.length
 const x=mean(r=>r.x),y=mean(r=>r.car[windowIndex])
 let xy=0,xx=0,yy=0
 for(const r of rows){
  const dx=r.x-x,dy=r.car[windowIndex]-y
  xy+=dx*dy;xx+=dx*dx;yy+=dy*dy
 }
 return xy/Math.sqrt(xx*yy)
}
function selectPoint(i){
 excluded=i
 plot.querySelectorAll('.point').forEach((button,j)=>button.setAttribute('aria-pressed',j===i))
 const all=correlation(samples)
 const subset=correlation(samples.filter((_,j)=>j!==i))
 byId('corr').innerHTML='<span>全體 4 組<b>'+signed(all,3)+'</b></span>'+(i<0?'':'<span>移除 '+samples[i].id+' 後<b>'+signed(subset,3)+'</b></span>')
 restore.disabled=i<0
 byId('point').textContent=i<0?'這是四組實測季差的相關係數。點選任一個圓點，看看結果對這筆資料有多敏感。':
  '案例 '+samples[i].id+'　語氣季差 '+signed(samples[i].x,4)+'，'+days[windowIndex]+' 日異常報酬 '+signed(samples[i].car[windowIndex],2)+'%。'+
  (all*subset<0?'移除這筆後，相關方向反轉。':'移除這筆後，相關方向不變。')
}
function draw(i){
 windowIndex=i
 const limit=[4,3,12][i]
 byId('chartTitle').textContent=days[i]+' 日累積異常報酬（%）'
 plot.replaceChildren()
 function node(tag,cls,x,y){
  const el=document.createElement(tag)
  el.className=cls
  if(x!=null)el.style.left=x+'%'
  if(y!=null)el.style.top=y+'%'
  plot.append(el)
  return el
 }
 for(const n of [-2,-1,0,1,2]){
  const line=node('div','grid',null,50-25*n)
  const text=document.createElement('em')
  text.textContent=(limit*n/2)+'%'
  line.append(text)
 }
 node('div','zero',50,null)
 for(const n of [-.03,0,.03])node('em','tick',50+1250*n,null).textContent=signed(n,2)
 samples.forEach((s,j)=>{
  const button=node('button','point',50+1250*s.x,50-50*s.car[i]/limit)
  button.textContent=s.id
  button.title='案例 '+s.id+'　語氣季差 '+signed(s.x,4)+'，異常報酬 '+signed(s.car[i],2)+'%'
  button.setAttribute('aria-label',button.title+'，切換是否排除')
  button.onclick=()=>selectPoint(excluded===j?-1:j)
 })
 selectPoint(excluded)
}
restore.onclick=()=>selectPoint(-1)
choices('windows',draw)
