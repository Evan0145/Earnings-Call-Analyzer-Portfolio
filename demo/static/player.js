import { icon, fmt, viewState, remembered, remember, audio, $, links } from './shared.js'

let savePlayback=()=>{},cancelWatch=()=>{}
window.addEventListener('pagehide',()=>savePlayback())

function stopPlayer(){
 savePlayback()
 savePlayback=()=>{}
 cancelWatch()
 cancelWatch=()=>{}
 audio.onloadedmetadata=audio.onerror=audio.onwaiting=null
 audio.onplay=audio.onpause=audio.ontimeupdate=audio.onseeked=null
 audio.pause();audio.playbackRate=1
 audio.onvolumechange=null
}

function volumeControl(){
 const box=$('volumeControl'),button=$('volumeButton'),panel=$('volumePanel'),slider=$('volume')
 function refresh(){
  const n=audio.muted?0:Math.round(audio.volume*100)
  slider.value=n
  slider.setAttribute('aria-valuetext',n+'%')
  $('volumeValue').textContent=n+'%'
  button.innerHTML=icon(n===0?'silent':n<50?'quiet':'volume')
  button.title='播放音量 '+n+'%'
 }
 function toggle(open){
  panel.hidden=!open
  button.setAttribute('aria-expanded',String(open))
  if(open)slider.focus({preventScroll:true})
 }
 button.onclick=()=>toggle(panel.hidden)
 slider.oninput=()=>{
  audio.volume=Number(slider.value)/100
  audio.muted=false
  refresh()
 }
 box.onkeydown=e=>{
  if(e.key==='Escape'&&!panel.hidden){
   e.stopPropagation()
   toggle(false)
   button.focus()
  }
 }
 box.onfocusout=e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget))toggle(false)}
 audio.onvolumechange=refresh
 refresh()
}
document.addEventListener('pointerdown',e=>{
 const box=$('volumeControl')
 if(box&&!box.contains(e.target)&&!$('volumePanel').hidden){
  $('volumePanel').hidden=true
  $('volumeButton').setAttribute('aria-expanded','false')
 }
})

function setupPlayer(c,reader,highlight){
 const storageKey='eca.position.'+c.id
 let savedSecond=-1
 const mediaUrl=c.demoAudio?URL.createObjectURL(c.demoAudio):links.media(c.id)
 const mediaRevision=viewState.revision
 const opus=c.file?.endsWith('.opus')
 let compatible=opus&&!audio.canPlayType('audio/ogg; codecs="opus"')
 let watchdog,wantsPlay=false
 audio.src=mediaUrl+(compatible?'?format=mp3':'')
 audio.playbackRate=1
 const target=new URLSearchParams(location.search).get('sentence')
 const cited=target!==null&&/^\d+$/.test(target)&&c.lines[+target]
 let position=cited?cited.start:remembered(storageKey)
 let ready=false
 savePlayback=()=>{
  if(ready)remember(storageKey,audio.ended?0:audio.currentTime)
 }
 audio.onloadedmetadata=()=>{
  ready=true
  if(position>0&&position<c.duration-.5&&audio.currentTime===0)audio.currentTime=position
  sync()
 }
 function sync(){
  const t=audio.currentTime
  if(ready&&Math.floor(t)!==savedSecond){savedSecond=Math.floor(t);savePlayback()}
  $('now').textContent=fmt(t);$('seek').value=t
  for(const id of ['left','right'])$(id).setAttribute('offset',t/c.duration)
  $('cursor')?.setAttribute('transform','translate('+583*t/c.duration+' 0)')
  let lo=0,hi=c.lines.length
  // Media seeks truncate fractional microseconds (736.2800000000001 -> 736.28).
  const clock=t+0.000001
  while(lo<hi){const mid=(lo+hi)>>1;if(c.lines[mid].start<=clock)lo=mid+1;else hi=mid}
  const n=lo&&clock<c.lines[lo-1].end?lo-1:-1
  if(reader.activate(n))highlight(n)
 }
 audio.ontimeupdate=audio.onseeked=sync
 audio.onplay=audio.onpause=()=>{
  if(audio.paused&&!audio.error&&ready){wantsPlay=false;clearTimeout(watchdog)}
  $('play').innerHTML=icon(audio.paused?'play':'pause')
  $('play').ariaLabel=audio.paused?'播放':'暫停'
  if(audio.paused)savePlayback()
 }
 function recover(){
  if(mediaRevision!==viewState.revision||!wantsPlay)return
  clearTimeout(watchdog)
  if(!opus||compatible){
   wantsPlay=false
   $('now').textContent='無法播放'
   return
  }
  compatible=true
  if(ready)position=audio.currentTime
  ready=false
  $('now').textContent='轉換中'
  audio.src=mediaUrl+'?format=mp3'
  play()
 }
 function watch(){
  clearTimeout(watchdog)
  if(!opus||compatible||!wantsPlay)return
  const at=audio.currentTime
  watchdog=setTimeout(()=>{if(audio.currentTime===at)recover()},4500)
 }
 audio.onerror=recover
 audio.onwaiting=watch
 function play(){
  wantsPlay=true
  if(audio.error&&!compatible&&opus)return recover()
  if(audio.error)audio.load()
  const src=audio.src
  watch()
  audio.play().catch(e=>{
   if(mediaRevision!==viewState.revision||src!==audio.src||e.name==='AbortError')return
   recover()
  })
 }
 $('play').onclick=()=>{
  if(audio.paused)play()
  else{wantsPlay=false;clearTimeout(watchdog);audio.pause()}
 }
 $('seek').oninput=()=>{audio.currentTime=+$('seek').value;sync();reader.resume()}
 volumeControl()
 $('speed').onclick=()=>{audio.playbackRate=audio.playbackRate===2?1:audio.playbackRate+.25;$('speed').textContent=audio.playbackRate+'×'}
 function jump(i,at=c.lines[i].start){
  reader.reveal(i)
  audio.currentTime=at
  sync();reader.resume();play()
 }
 cancelWatch=()=>{
  clearTimeout(watchdog)
  if(c.demoAudio)URL.revokeObjectURL(mediaUrl)
 }
 sync()
 return jump
}

export { stopPlayer, setupPlayer }
