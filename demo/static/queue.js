import { api, audio, $ } from './shared.js'

let jobTimer,refreshPage
async function showJobs(){
 clearTimeout(jobTimer)
 const panel=$('jobPanel')
 const jobs=await api('/api/jobs')
 panel.hidden=!jobs.length
 const active=jobs.filter(j=>!['完成','失敗','待補 AI'].includes(j.status)).length
 const partial=jobs.filter(j=>j.status==='待補 AI').length
 const failed=jobs.filter(j=>j.status==='失敗').length
 panel.querySelector('summary').textContent='匯入進度 · '+(active?active+' 場處理中':failed?failed+' 場失敗':partial?partial+' 場待補 AI':jobs.length+' 場完成')
 $('jobRows').replaceChildren(...jobs.map(j=>{
  const row=document.createElement('p')
  row.textContent=j.label+'　'+(j.rerun?'重新轉錄 · ':'')+(j.status==='待補 AI'?'轉錄完成 · 待補 AI':j.status)+' '+j.error
  if(j.cid){
   const a=document.createElement('a')
   a.href='/calls/'+j.cid;a.textContent='查看';row.append(a)
  }
  if(['失敗','待補 AI'].includes(j.status)){
   const retry=document.createElement('button')
   retry.textContent=j.status==='待補 AI'?'補跑 AI':'重試'
   retry.onclick=async()=>{
    retry.disabled=true
    try{await api('/api/jobs/'+j.id+'/retry',{method:'POST'});await showJobs()}
    catch(e){retry.disabled=false;alert(e.message)}
   }
   row.append(retry)
  }
  return row
 }))
 const rerun=$('retranscribe')
 if(rerun){
  const job=jobs.find(j=>j.rerun&&j.cid===Number($('quarter')?.value))
  rerun.disabled=!!job&&!['完成','失敗','待補 AI'].includes(job.status)
  if(rerun.disabled)rerun.dataset.pending=job.id
  if(job&&job.status==='完成'&&rerun.dataset.pending===String(job.id)){
   delete rerun.dataset.pending
   if(audio.paused)refreshPage()
  }
 }
 if(active)jobTimer=setTimeout(()=>showJobs().catch(()=>{panel.querySelector('summary').textContent='進度讀取失敗，請重新整理'}),2500)
}

function setupQueue(form,modal,notice,onRefresh){
 refreshPage=onRefresh
 const choices=document.createElement('details')
 choices.id='choices';choices.hidden=true
 $('meetings').after(choices)
 const submit=form.querySelector('button.primary')
 function sync(){
  submit.formNoValidate=choices.open
  const count=choices.querySelectorAll('input:checked:not(:disabled)').length
  submit.textContent=choices.open?'加入佇列（'+count+' 場）':form.classList.contains('many')?'加入分析佇列':'開始分析'
 }
 choices.ontoggle=choices.onchange=sync
 showJobs().catch(()=>{})
}

function showChoices(rows){
 const box=$('choices')
 box.hidden=!rows.length
 const summary=document.createElement('summary')
 summary.textContent='批次勾選法說會'
 box.replaceChildren(summary)
 const checks=rows.map(r=>{
  const label=document.createElement('label'),check=document.createElement('input')
  check.type='checkbox';check.disabled=!r.url
  label.append(check,r.day+' · '+r.period+(r.suggested?'（推估）':'')+(r.url?'':' · 無影音連結'))
  box.append(label)
  return check
 })
 const status=$('importNotice')
 box.submitSelection=async()=>{
  if(!checks.some(check=>check.checked&&!check.disabled)){
   status.textContent='請勾選至少一場有影音連結的法說會'
   return
  }
  const errors=[]
  let n=0
  for(const [i,check] of checks.entries()){
   if(!check.checked||check.disabled)continue
   const r=rows[i],data=new FormData()
   for(const k of ['name','stock','url','clock','period','day','pdf'])data.set(k,r[k]||'')
   data.set('lang',$('upload').elements.lang.value)
   data.set('coverage','unknown')
   status.textContent='檢查音軌 · '+r.day
   try{
    await api('/api/calls',{method:'POST',body:data})
    check.disabled=true;n++
   }catch(e){errors.push(r.day+' '+e.message)}
  }
  box.onchange()
  status.textContent='已加入 '+n+' 場。'+errors.join('、')
  if(n){
   $('jobPanel').open=true;await showJobs()
   if(!errors.length){box.open=false;$('upload').closest('dialog').close()}
  }
 }
}

export { showJobs, setupQueue, showChoices }
