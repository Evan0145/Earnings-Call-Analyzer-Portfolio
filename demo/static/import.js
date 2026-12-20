import { icon, calls, api, apiFile, audio, $ } from './shared.js'
import { showJobs, setupQueue, showChoices } from './queue.js'

function previousQuarter(day){
 const [y,m]=day.split('-').map(Number)
 const q=Math.floor((m-1)/3)
 return (y-(q===0))+'Q'+(q||4)
}

// Keep the full filename on this device. Only the ticker and year go to the index.
function audioHints(source){
 let text=source,stock='',name='',day='',period='',url
 try{url=new URL(source)}catch{}
 if(url){
  text=url.pathname.split('/').pop()
  const prefixes=JSON.parse($('audioSource').dataset.ir)
  const companies=Object.keys(prefixes).filter(k=>prefixes[k].some(prefix=>url.href.startsWith(prefix)))
  if(companies.length===1)stock=companies[0]
  const id=url.searchParams.get('co_id')||url.searchParams.get('stock')
  if(!stock&&/^\d{4,6}$/.test(id))stock=id
  if(/^(www\.|m\.)?youtube\.com$|^youtu\.be$/.test(url.hostname))text=''
 }
 try{text=decodeURIComponent(text)}catch{}
 text=text.normalize('NFKC').replace(/\.(mp3|wav|mp4|opus)$/i,'')
 const date=text.match(/(?:^|\D)(20\d{2})[-_.]?([01]\d)[-_.]?([0-3]\d)(?!\d)/)
 if(date){
  const iso=date.slice(1).join('-'),d=new Date(iso)
  if(Number.isFinite(+d)&&d.toISOString().startsWith(iso))day=iso
 }
 const quarter=text.match(/(20\d{2})[-_ ]?Q([1-4])/i)
 if(quarter)period=quarter[1]+'Q'+quarter[2]
 const parts=text.replace(/20\d{2}[-_.]?[01]\d[-_.]?[0-3]\d|20\d{2}[-_ ]?Q[1-4]/ig,' ').split(/[-_\s().]+/).filter(Boolean)
 if(!stock)stock=parts.find(v=>/^\d{4,6}$/.test(v))||''
 const known=calls.find(c=>stock?c.stock===stock:parts.includes(c.name))
 if(known){stock=known.stock;name=known.name}
 if(!url&&!name&&stock){
  const next=parts[parts.indexOf(stock)+1]
  if(next&&/^[\u3400-\u9fffA-Za-z]+$/.test(next)&&!/法說|會議|錄音|業績|簡報|展望|earnings|call|audio|^ch$|^en$/i.test(next))name=next
 }
 const year=day?day.slice(0,4):period?String(Number(period.slice(0,4))+Number(period.endsWith('Q4'))):''
 return {stock,name,day,year,period:period||(day?previousQuarter(day):''),suggested:!!day&&!period}
}

function setupIndex(form,notice){
 const f=form.elements,year=$('indexYear'),picker=$('meetings'),hint=$('detection')
 const submit=form.querySelector('button.primary'),status=$('pdfStatus'),initial=hint.textContent
 const fields=[f.stock,f.name,f.day,f.period,f.clock,f.url,year,f.coverage,f.source_url,f.lang]
 const auto=new Map()
 let video=null
 let rows=[],serial=0,timer,autoPDF=false,manualMeeting=false
 form.addEventListener('submit',()=>{clearTimeout(timer);serial++})
 $('importDialog').addEventListener('close',()=>{clearTimeout(timer)})
 year.value=new Date().getFullYear()
 function fill(field,value,replace=false){
  if(!replace&&field.value&&!auto.has(field))return
  field.value=value||''
  auto.set(field,field.value)
 }
 function forget(keys){
  for(const field of keys){
   if(auto.has(field)&&auto.get(field)===field.value)field.value=''
   auto.delete(field)
  }
 }
 function clearPDF(){
  if(autoPDF)f.report.value=''
  autoPDF=false
  $('pdfName').textContent=f.report.files[0]?.name||'＋ 附簡報 PDF'
  status.textContent=''
 }
 function cancel(){
  clearTimeout(timer)
  serial++
  submit.disabled=false
  notice.textContent=''
 }
 function reset(){
  cancel()
  manualMeeting=false
  form.keepMeeting=false
  clearPDF()
  rows=[]
  $('choices').open=false
  $('choices').hidden=picker.hidden=true
  picker.replaceChildren()
 }
 for(const field of fields)field.addEventListener('input',()=>auto.delete(field))
 f.report.onchange=()=>{autoPDF=false;cancel();clearPDF()}
 function validStock(){return /^\d{4,6}$/.test(f.stock.value)}
 function suggest(){
  if(f.day.value)fill(f.period,previousQuarter(f.day.value))
 }
 function queueLookup(){
  if(validStock()&&year.value>=2000&&year.value<=new Date().getFullYear()){
   timer=setTimeout(()=>lookup(true),650)
  }
 }
 form.detectSource=(source,many=false)=>{
  video=null
  f.url.setCustomValidity('')
  if(!f.audio.files.length&&/^https:\/\/(?:(?:www\.|m\.)?youtube\.com|youtu\.be)\//i.test(source)){
   reset()
   forget([...auto.keys()])
   hint.textContent='辨識影片中…'
   const token=serial
   timer=setTimeout(async()=>{
    try{
     const data=await api('/api/youtube/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:source})})
     if(token!==serial)return
     video=data
     if(data.stock&&f.stock.value&&data.stock!==f.stock.value){
      hint.textContent='影片代號 '+data.stock+' 與已填代號不同，請核對'
      return
     }
     if(data.stock)fill(f.stock,data.stock)
     if(data.day){
      fill(f.day,data.day)
      fill(year,f.day.value.slice(0,4),true)
     }else if(!year.value)year.value=new Date().getFullYear()
     if(validStock())await lookup(true)
     else hint.textContent=data.message||'請輸入股票代號以核對影片日期'
    }catch(e){if(token===serial)hint.textContent=e.message}
   },450)
   return
  }
  const info=audioHints(source)
  if(!many&&source&&!f.audio.files.length&&manualMeeting&&picker.value&&!info.stock&&!info.day&&!info.period){
   hint.textContent='沿用已選場次'
   return
  }
  if(!many&&source&&f.audio.files.length&&(form.keepMeeting||picker.value)&&
     (!info.stock||info.stock===f.stock.value)&&(!info.day||info.day===f.day.value)&&
     (info.suggested||!info.period||info.period===f.period.value)){
   cancel()
   auto.delete(f.url)
   form.keepMeeting=false
   form.manualURL=false
   hint.textContent='沿用已選場次'
   return
  }
  reset()
  forget([...auto.keys()])
  if(!year.value)year.value=new Date().getFullYear()
  if(many){hint.textContent='已依檔名填入';return}
  if(!source){hint.textContent=initial;return}
  if(info.stock&&f.stock.value&&f.stock.value!==info.stock){
   hint.textContent='來源代號 '+info.stock+' 與已填代號不同，請核對'
   return
  }
  for(const key of ['stock','name','day','period'])if(info[key])fill(f[key],info[key])
  if(info.year)fill(year,info.year,true)
  hint.textContent=info.suggested?'季別依日期推估':validStock()?'':'請輸入股票代號'
  queueLookup()
 }
 f.url.oninput=()=>{
  form.manualURL=!!f.url.value
  $('clearSource').hidden=!f.url.value
  form.detectSource(f.url.value.trim())
 }
 f.stock.oninput=()=>{
  reset()
  forget([f.name,f.day,f.period,f.clock,f.url])
  if(!f.day.value&&!f.period.value){
   const info=audioHints(f.audio.files[0]?.name||f.url.value)
   if(!info.stock||info.stock===f.stock.value){
    if(info.day)fill(f.day,info.day)
    if(info.period)fill(f.period,info.period)
   }
  }
  const known=calls.find(c=>c.stock===f.stock.value)
  if(known)fill(f.name,known.name)
  hint.textContent=initial
  queueLookup()
 }
 year.oninput=()=>{
  reset()
  forget([f.day,f.period,f.clock,f.url])
  queueLookup()
 }
 f.day.oninput=()=>{
  reset()
  forget([f.period,f.clock,f.url])
  if(f.day.value){
   fill(year,f.day.value.slice(0,4),true)
   suggest()
   hint.textContent='季別依日期推估'
   queueLookup()
  }
 }
 f.period.oninput=()=>{cancel();clearPDF()}
 for(const field of [f.stock,year])field.onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();$('lookup').click()}
 }
 $('lookup').onclick=()=>lookup(false)
 async function lookup(automatic){
  if(form.querySelector('.importBody').inert)return
  if(!f.stock.reportValidity()||!year.reportValidity()||!year.value)return
  reset()
  const token=serial
  hint.textContent='查詢場次中…'
  try{
   const list=await api('/api/meetings/'+f.stock.value+'/'+year.value)
   if(token!==serial||form.querySelector('.importBody').inert)return
   rows=list
   if(!rows.length){hint.textContent='查無場次，可手動填寫';return}
   fill(f.name,rows[0].name)
   picker.add(new Option('選擇場次（'+rows.length+' 場）',''))
   rows.forEach((r,i)=>picker.add(new Option(r.day+' · '+r.period+(r.suggested?'（推估）':'')+(r.pdf?' · PDF':''),i)))
   picker.hidden=false
   showChoices(rows)
   const url=f.url.value.trim()
   const links=rows.filter(r=>url&&r.url===url)
   const hits=links.length?links:rows.filter(r=>f.day.value?r.day===f.day.value:
    f.period.value&&!r.suggested&&r.period===f.period.value)
   if(hits.length===1){
    const row=hits[0]
    if((f.day.value&&f.day.value!==row.day)||(f.period.value&&!auto.has(f.period)&&f.period.value!==row.period)){
     hint.textContent='已填資料與公告不同，請自行選擇場次'
     return
    }
    picker.value=String(rows.indexOf(row))
    await selectMeeting(true)
   }else hint.textContent='請選擇場次'
  }catch(e){if(token===serial)hint.textContent=e.message+'，可手動填寫'}
  finally{if(token===serial&&video?.message)hint.textContent=video.channel+' · '+video.message}
 }
 picker.onchange=()=>selectMeeting(false)
 async function selectMeeting(automatic){
  manualMeeting=!automatic
  form.keepMeeting=false
  cancel()
  clearPDF()
  forget([f.day,f.period,f.clock,f.url])
  const r=rows[picker.value]
  if(!r)return
  for(const key of ['name','day','period','clock'])fill(f[key],r[key],!automatic)
  if(!f.audio.files.length&&r.url&&!f.url.value){
   fill(f.url,r.url)
   form.manualURL=false
  }
  $('clearSource').hidden=!f.url.value&&!f.audio.files.length
  hint.textContent=r.suggested?'季別依日期推估':''
  if(video)hint.textContent=[video.channel,video.message].filter(Boolean).join(' · ')
  const token=serial
  if(r.url&&r.url===f.url.value&&!video&&!f.audio.files.length){
   hint.textContent='檢查獨立音軌…'
   const stillCurrent=()=>serial===token&&f.url.value===r.url&&!f.audio.files.length
   api('/api/audio/check',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({stock:r.stock,url:r.url})}).then(()=>{
     if(stillCurrent())hint.textContent=r.suggested?'季別依日期推估':'可匯入音訊'
    }).catch(e=>{
     if(stillCurrent()){form.keepMeeting=true;hint.textContent=e.message}
    })
  }
  if(f.report.files.length)return
  if(!r.pdf){status.textContent='本場未提供簡報';return}
  status.textContent='下載觀測站簡報…'
  submit.disabled=true
  try{
   const blob=await apiFile('/api/meetings/'+r.stock+'/'+year.value+'/'+encodeURIComponent(r.pdf))
   if(serial!==token)return
   const dt=new DataTransfer()
   dt.items.add(new File([blob],r.pdf,{type:'application/pdf'}))
   f.report.files=dt.files
   $('pdfName').textContent=r.pdf
   autoPDF=true
   status.textContent='已附觀測站簡報，可自行更換'
  }catch{if(serial===token)status.textContent='簡報取回失敗，可手動選檔'}
  finally{if(serial===token)submit.disabled=false}
 }
}

async function confirmReuse({current,proposed,id,reused,conflict}){
 if(!reused)return
 const notice=$('importNotice'),buttons=$('reuseDecision')
 const labels={full:'完整錄音',clip:'片段',unknown:'未指定'}
 const describe=v=>(v.clock||'時間未知，視為盤後')+' · '+labels[v.coverage]
 notice.textContent=proposed?'沿用場次 #'+id+'，是否更正資料？\n'+describe(current)+' → '+describe(proposed)+'\n更正後會重新判定事件日及比較資格。':
  (conflict?'檔案相同，保留場次 #'+id+' 的原公司、日期及季別。':'已有相同音檔，沿用場次 #'+id+'，無須重新轉錄。')
 const keep=$('keepOriginal'),apply=$('applyMetadata')
 keep.textContent=proposed?'保留原資料':'查看既有場次'
 apply.hidden=!proposed
 buttons.hidden=false
 const choice=await new Promise(resolve=>{
  keep.onclick=()=>resolve(false)
  apply.onclick=()=>resolve(true)
  keep.focus()
 })
 buttons.hidden=true
 if(!choice)return
 await api('/api/calls/'+id+'/metadata',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({current,...proposed})})
}
function setupUpload(refreshPage){
 const form=$('upload')
 if(!form)return
 const modal=$('importDialog')
 form.querySelector('[data-i=upload]').innerHTML=icon('up')
 const submit=form.querySelector('button.primary')
 const notice=$('importNotice')
 const f=form.elements
 setupIndex(form,notice)
 setupQueue(form,modal,notice,refreshPage)
 async function checkEnvironment(){
  const health=$('importHealth')
  try{
   const {transcription,analysis}=await api('/api/readiness')
   health.textContent=transcription||(analysis?'可先轉錄，稍後補跑 AI。'+analysis:'')
  }catch{health.textContent='無法讀取環境狀態，送出時會再檢查。'}
  health.hidden=!health.textContent
 }
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-upload]'))return
  audio.pause()
  notice.textContent=''
  modal.showModal()
  checkEnvironment()
 })
 $('close').onclick=()=>modal.close()
 modal.oncancel=e=>{if(submit.disabled)e.preventDefault()}
 const batch=$('batch')
 const source=$('audioSource')
 const singles=['report','stock','name','day','period','clock','coverage'].map(k=>f[k])
 f.audio.onchange=()=>{
  const files=[...f.audio.files],many=files.length>1
  const selected=files.length>0
  f.url.disabled=f.url.hidden=selected
  if(selected)f.url.value=''
  $('filename').hidden=!selected
  $('clearSource').hidden=!selected&&!f.url.value
  submit.textContent=many?'加入分析佇列':'開始分析'
  notice.textContent=''
  batch.hidden=!many
  $('indexTools').hidden=many
  $('meetings').hidden=many||!$('meetings').options.length
  $('choices').open=false
  $('choices').hidden=$('meetings').hidden
  $('meetingFields').hidden=many
  $('options').open=false
  f.source_url.disabled=many||!selected
  f.source_url.closest('label').hidden=f.source_url.disabled
  form.classList.toggle('many',many)
  modal.classList.toggle('multi',many)
  for(const field of singles){
   field.disabled=many
   field.closest('label').hidden=many
  }
  $('filename').textContent=many?'已選 '+files.length+' 個音檔':files[0]?.name||''
  batch.replaceChildren()
  form.detectSource(files[0]?.name||'',many)
  if(!many)return
  batch.innerHTML='<small>檔名可用「6269_台郡科技_2024-11-07_2024Q3」。時間可留空，預設盤後。各場完成後可另附 PDF。</small>'
  for(const file of files){
   const hints=audioHints(file.name)
   const card=document.createElement('fieldset')
   card.innerHTML='<legend></legend><output></output>'
   card.querySelector('legend').textContent=file.name
   for(const [i,key] of ['stock','name','day','period','clock','coverage'].entries()){
    const label=f[key].closest('label').cloneNode(true)
    label.hidden=false
    const input=label.querySelector('input,select')
    input.disabled=false
    input.removeAttribute('name')
    input.dataset.field=key
    input.value=hints[key]||(key==='coverage'?'unknown':'')
    if(key==='period')input.value=input.value.toUpperCase()
    card.insertBefore(label,card.lastElementChild)
   }
   batch.append(card)
  }
 }
 async function queueBatch(){
  const files=[...f.audio.files],cards=[...batch.querySelectorAll('fieldset')]
  f.audio.disabled=true
  f.lang.disabled=true
  try{
   for(const [i,card] of cards.entries()){
    if(card.dataset.saved)continue
    const state=card.querySelector('output'),data=new FormData()
    data.set('audio',files[i])
    data.set('lang',f.lang.value)
    card.querySelectorAll('[data-field]').forEach(el=>data.set(el.dataset.field,el.value))
    card.disabled=true
    notice.textContent='上傳 '+(i+1)+' / '+cards.length
    try{
     const result=await api('/api/calls',{method:'POST',body:data})
     if(result.proposed)await confirmReuse(result)
     card.dataset.saved=result.id
     state.innerHTML='<a class="accent" href="/calls/'+Number(result.id)+'">'+(result.reused?'沿用既有場次':'已排隊')+' · 查看進度</a>'
    }catch(err){state.textContent=err.message;card.disabled=false}
   }
   const failed=cards.filter(x=>!x.dataset.saved).length
   notice.textContent=(cards.length-failed)+' 場已受理，'+failed+' 場失敗。'+(failed?'修正後可只重試失敗項目。':'可關閉視窗，背景會依序分析。')
   submit.textContent=failed?'重試失敗項目':'查看法說會列表'
  }finally{f.audio.disabled=f.lang.disabled=false}
 }
 f.source_url.disabled=true
 f.source_url.closest('label').hidden=true
 $('clearSource').onclick=()=>{
  f.audio.value='';f.url.value=''
  f.audio.onchange()
  f.url.focus()
 }
 source.ondragover=e=>{e.preventDefault();source.classList.add('dragging')}
 source.ondragleave=()=>source.classList.remove('dragging')
 source.ondrop=e=>{
  source.classList.remove('dragging')
  if(!e.dataTransfer.files.length)return
  e.preventDefault()
  f.audio.files=e.dataTransfer.files
  f.audio.onchange()
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(submit.disabled)return
  if(!batch.hidden&&submit.textContent==='查看法說會列表'){modal.close();location.assign('/#history');return}
  submit.disabled=$('close').disabled=true
  form.querySelector('.importBody').inert=true
  notice.textContent=f.url.value?'檢查獨立音軌…':'正在上傳…'
  try{
   if($('choices').open){await $('choices').submitSelection();return}
   if(!batch.hidden){await queueBatch();return}
   const data=new FormData(form)
   if(form.manualURL&&data.get('url'))data.set('source_mode','manual')
   const c=await api('/api/calls',{method:'POST',body:data})
   if(c.job){modal.close();$('jobPanel').open=true;await showJobs();return}
   await confirmReuse(c)
   modal.close()
   location.assign('/calls/'+c.id)
  }catch(err){
   if(err.code==='audio')form.keepMeeting=true
   notice.textContent=err.message
  }
  finally{submit.disabled=$('close').disabled=false;form.querySelector('.importBody').inert=false}
 }
}

export { setupUpload }
