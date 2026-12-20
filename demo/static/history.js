import { esc, table, root, uploadButton, calls, api, label, previousCall, diffText, outlookBand, outlookScore, $, links } from './shared.js'
import { openBlind } from './blind.js'

function historyPage(){
  root.innerHTML=`<div class="heading historyHeading"><h1>法說會列表</h1><div class="tools"><button id="blindOpen" hidden>盲測標註</button>${uploadButton}</div></div>
 <section class="panel history"><div class="row"><input id="companySearch" type="search" placeholder="搜尋公司或股票代號" aria-label="搜尋公司或股票代號">
 <div class="tools">
 <select id="sort" aria-label="排序"><option value="day">日期由新到舊</option><option value="period">季別由新到舊</option><option value="old">日期由舊到新</option></select></div></div>
 <div id="records"></div><div class="row" id="paging"></div></section>`
  $('blindOpen').onclick=openBlind

 let page=0,run=0
 const panel=$('records')
 // Fetch AI results only for visible calls and eligible prior quarters.
 const pending=new Map()
 async function score(c){
  if(!c||c.status!=='完成')return null
  if(!pending.has(c.id))pending.set(c.id,api('/api/calls/'+c.id+'/local').then(r=>{
   c.aiStatus=r.status
   c.aiVersion=r.version
   return r.score
  }).catch(()=>null))
  return pending.get(c.id)
 }
 async function draw(){
  const seq=++run
  const query=$('companySearch').value.trim().toLowerCase()
  const order=$('sort').value
  const list=calls.filter(c=>c.sample!==1&&(c.name+c.stock).toLowerCase().includes(query))
   .sort((a,b)=>order==='old'?a.day.localeCompare(b.day):(order==='period'?b.period.localeCompare(a.period):0)||b.day.localeCompare(a.day))
  const visible=list.slice(page*15,page*15+15)
  panel.innerHTML=visible.length?table(['公司','財報季別','法說會日期','AI 展望','較上季'],visible.map(c=>[
   '<a href="'+links.call(c.id)+'">'+label(c)+'</a>',c.period,c.day,esc(c.status==='完成'?'…':c.status),''
  ])):'<p class="space">沒有符合條件的場次。</p>'
  const rows=[...panel.querySelectorAll('tbody tr')]
  rows.forEach(row=>row.onclick=e=>{if(!e.target.closest('a'))row.querySelector('a').click()})
  $('paging').innerHTML=list.length>15?`<button id="older" ${page?'':'disabled'}>上一頁</button><small>第 ${page+1} / ${Math.ceil(list.length/15)} 頁</small><button id="newer" ${(page+1)*15>=list.length?'disabled':''}>下一頁</button>`:''
  if($('older')){
   $('older').onclick=()=>{page--;draw()}
   $('newer').onclick=()=>{page++;draw()}
  }
  for(const [i,c] of visible.entries()){
   if(!panel.isConnected||seq!==run)return
   if(c.status!=='完成')continue
   const [now,prior]=await Promise.all([score(c),score(previousCall(c))])
   rows[i].cells[3].textContent='AI '+(now==null?(c.aiStatus==='完成'?'無展望分數':c.aiStatus||'缺值'):outlookBand(now)[0]+' '+outlookScore(now))
   const mismatch=prior!=null&&c.aiVersion!==previousCall(c)?.aiVersion
   rows[i].cells[4].innerHTML=diffText(now==null||prior==null||mismatch?null:now-prior,mismatch?'AI 版本不同':c.exclusions?.join('、')||'缺少 AI 分數')
  }
 }
 $('companySearch').oninput=$('sort').onchange=()=>{page=0;draw()}
 if(matchMedia('(pointer:fine)').matches)$('companySearch').focus()
 draw()
}

export { historyPage }
