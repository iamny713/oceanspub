'use strict';

const controls={
  previous:document.querySelector('#previous-week'),
  current:document.querySelector('#current-week'),
  next:document.querySelector('#next-week'),
  fullscreen:document.querySelector('#fullscreen')
};
const statusLine=document.querySelector('#ranking-status');
const content=document.querySelector('#board-content');
const period=document.querySelector('#ranking-period');
const leaders=document.querySelector('#ranking-list');
const scoreGrid=document.querySelector('#score-grid');
const dateTime=new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
const scoreNumber=new Intl.NumberFormat('ko-KR');
let report=null;
let selectedWeek=null;
let loading=false;

function element(tag,text,className){
  const item=document.createElement(tag);
  if(text) item.textContent=text;
  if(className) item.className=className;
  return item;
}

function renderRanking(){
  period.textContent=`${dateTime.format(new Date(report.startsAt))} ~ ${dateTime.format(new Date(report.endsAt))} KST`;
  const ranked = report.ranking.filter(row=>row.score!==0);
  leaders.replaceChildren(...ranked.map((row,index)=>{
    const item=element('li');
    const rank=index+1;
    item.dataset.place=rank;
    item.append(element('strong',`${rank}위`,'place'),
      element('span',row.nicknames.join(', '),'nicknames'),
      element('b',`${scoreNumber.format(row.score)}점`,'score'));
    return item;
  }));
  if(!ranked.length) leaders.append(element('li','집계된 경기 결과가 없습니다.','ranking-empty'));
  scoreGrid.replaceChildren(...report.templates.map(template=>{
    const card=element('div',null,'score-card');
    const rules=element('ul');
    rules.append(...template.rules.map(rule=>element('li',
      `${rule.rank}위 ${rule.score>0?'+':''}${scoreNumber.format(rule.score)}점`)));
    card.append(element('h3',template.name),rules);
    return card;
  }));
  if(!report.templates.length) scoreGrid.append(element('p','등록된 랭크 포인트가 없습니다.','ranking-empty'));
  content.hidden=false;
}

function endRanking(){
  report=null;
  period.textContent='';
  content.hidden=true;
  controls.previous.disabled=controls.current.disabled=controls.next.disabled=true;
  statusLine.textContent='관리자 화면에 로그인한 뒤 주간랭킹을 다시 열어 주세요.';
}

async function loadRanking(week=selectedWeek){
  if(loading) return;
  if(!supabaseBackend.hasSession()) return endRanking();
  loading=true;
  controls.previous.disabled=controls.current.disabled=controls.next.disabled=true;
  const sessionId=supabaseBackend.sessionId();
  try{
    const next=await supabaseBackend.rpc('oceans_weekly_ranking',{p_week_start:week});
    if(supabaseBackend.sessionId()!==sessionId) return endRanking();
    report=next;
    selectedWeek=week;
    renderRanking();
    const tvBoard=content.closest('[data-tv-board]');
    delete tvBoard.dataset.tvDelayed;
    tvBoard.dataset.tvUpdatedAt=new Date().toISOString();
    statusLine.textContent='';
  }catch(error){
    if(!supabaseBackend.hasSession() || error.code==='42501') return endRanking();
    if(report) content.closest('[data-tv-board]').dataset.tvDelayed='';
    statusLine.textContent=error.code==='PGRST202'
      ?'주간랭킹을 보려면 Supabase에 20차 DB 업데이트를 적용해 주세요.'
      :report?'갱신에 실패했습니다. 마지막으로 불러온 순위를 표시합니다.':'주간랭킹을 불러오지 못했습니다.';
  }finally{
    loading=false;
    controls.previous.disabled=controls.current.disabled=!report;
    controls.next.disabled=!report || report.weekStart===report.currentWeekStart;
  }
}

function moveWeek(days){
  const day=new Date(report.weekStart+'T00:00:00Z');
  day.setUTCDate(day.getUTCDate()+days);
  return loadRanking(day.toISOString().slice(0,10));
}

controls.previous.addEventListener('click',()=>moveWeek(-7));
controls.current.addEventListener('click',()=>loadRanking(null));
controls.next.addEventListener('click',()=>moveWeek(7));
controls.fullscreen.addEventListener('click',async()=>{
  try{
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{
    statusLine.textContent='이 브라우저에서 전체화면을 열 수 없습니다.';
  }
});
document.addEventListener('fullscreenchange',()=>{
  controls.fullscreen.textContent=document.fullscreenElement?'전체화면 종료':'전체화면';
});
supabaseBackend.onSessionEnded(endRanking);
void loadRanking();
setInterval(()=>{if(!document.hidden && selectedWeek===null && supabaseBackend.hasSession()) void loadRanking();},60000);

document.querySelector('.controls a').href=branchUrl('admin.html');
void loadDisplayBranches();
