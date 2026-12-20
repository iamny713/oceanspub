'use strict';

const params=new URLSearchParams(location.search);
const display=params.get('display')==='1';
const monthInput=document.querySelector('#bingo-month');
const editor=document.querySelector('#bingo-editor');
const fields=document.querySelector('#bingo-fields');
const board=document.querySelector('#bingo-board');
const statusLine=document.querySelector('#bingo-status');
const displayLink=document.querySelector('#bingo-display');
const fullscreen=document.querySelector('#bingo-fullscreen');
const saveButton=document.querySelector('#bingo-save');
const guide='• 데일리 / 랭크 / 딥랭크 적용\n• 무료 토너먼트와 헤즈업 미적용\n• 메이드 시 핸드 오픈\n• 모든 빙고 투핸드 적용\n• 빙고 성공 시 직원에게 알려주세요.';
const rewards='• 빙고 3줄 완성 · 매장 이용권 1장\n• 빙고 전체 완성 · 매장 이용권 3장';
const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/;
const currentMonth=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
const requestedMonth=params.get('month') ?? '';
const updates=typeof BroadcastChannel==='function'?new BroadcastChannel('oceans-monthly-bingo'):null;
let month=monthPattern.test(requestedMonth)?requestedMonth:currentMonth;
let busy=false;
let created=false;
let dirtyTitles=false;
let pending={};
let saveTimer;
let displayedVersion;

function makeElement(tag,text='',className=''){
  const element=document.createElement(tag);
  element.textContent=text;
  element.className=className;
  return element;
}

function setStatus(text,error=false){
  statusLine.textContent=text;
  statusLine.dataset.tone=error?'error':'';
}

function note(heading,text,panel=false){
  const item=makeElement('section','',panel?'panel bingo-note':'bingo-note');
  item.append(makeElement('h2',heading),makeElement('p',text));
  return item;
}

function renderEditor(content){
  editor.elements.highHand.value=content?.highHand ?? '';
  document.querySelector('#bingo-high-hand').hidden=!created;
  document.querySelector('#bingo-editor-hint').textContent=created
    ?'달성자 닉네임을 쉼표나 줄바꿈으로 구분해 주세요. 입력은 자동 저장됩니다.'
    :'미션 제목 9개를 입력하면 이번 달 빙고를 만들 수 있어요.';
  saveButton.textContent=created?'지금 저장':'월간 빙고 생성하기';
  fields.replaceChildren(...Array.from({length:9},(_,index)=>{
    const mission=content?.missions[index];
    const cell=makeElement('fieldset','','bingo-cell');
    cell.append(makeElement('legend',created?mission.title:`${index+1}번`));
    const input=makeElement(created?'textarea':'input');
    input.name=created?'names':'title';
    input.maxLength=created?1800:80;
    input.value=(created?mission.names:mission?.title) ?? '';
    if(created){
      input.rows=4;
      input.dataset.progress=String(index);
    }else input.required=true;
    const label=makeElement('label',created?'달성자':'미션 제목');
    label.append(input);
    cell.append(label);
    return cell;
  }));
  editor.hidden=false;
  dirtyTitles=false;
}

function renderBoard(content){
  board.hidden=!content;
  if(!content) return;
  document.querySelector('#bingo-notices').replaceChildren(
    ...(content.highHand?[note('오늘의 하이핸드',content.highHand,true)]:[]),
    note('안내사항',guide,true),note('보상 안내',rewards,true)
  );
  document.querySelector('#bingo-missions').replaceChildren(...content.missions.map((mission,index)=>{
    const cell=makeElement('article','','bingo-display-cell');
    const names=mission.names.split(/[,\n]+/).map(name=>name.trim()).filter(Boolean);
    cell.append(makeElement('span',String(index+1).padStart(2,'0'),'bingo-tile-number'),
      makeElement('h2',mission.title),makeElement('p',names.length?names.join(' · '):'아직 달성자가 없어요.','bingo-names'));
    return cell;
  }));
}

function endSession(){
  board.hidden=editor.hidden=true;
  setStatus('관리자 화면에 로그인한 뒤 월간 빙고를 다시 열어 주세요.',true);
}

async function loadBoard(next=month){
  if(busy) return;
  if(!supabaseBackend.hasSession()) return endSession();
  busy=true;
  monthInput.disabled=true;
  editor.inert=true;
  const sessionId=supabaseBackend.sessionId();
  try{
    let report=await supabaseBackend.rpc('oceans_monthly_bingo',{p_month:next+'-01',p_display:display});
    if(!display && report.publishedAt && report.hasUnpublishedChanges){
      report=await supabaseBackend.rpc('oceans_monthly_bingo',{p_month:next+'-01',p_display:true});
    }
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    const version=next+':'+report.publishedAt;
    month=next;
    monthInput.value=month;
    displayLink.href='monthly-bingo.html?display=1&month='+month;
    const [year,number]=month.split('-');
    document.querySelector('#bingo-period').textContent=`${year}년 ${Number(number)}월`;
    if(display){
      document.querySelector('#bingo-back').href='monthly-bingo.html?month='+month;
      if(version!==displayedVersion) renderBoard(report.content);
      displayedVersion=version;
      setStatus(report.content?'':'아직 생성된 월간 빙고가 없습니다.');
    }else{
      created=Boolean(report.publishedAt);
      displayLink.hidden=!created;
      renderEditor(report.content);
      setStatus('');
    }
  }catch(error){
    if(!supabaseBackend.hasSession() || error.code==='42501') return endSession();
    setStatus(error.message,true);
    monthInput.value=month;
  }finally{
    monthInput.disabled=false;
    editor.inert=false;
    busy=false;
  }
}

async function saveProgress(){
  if(busy || !Object.keys(pending).length) return;
  clearTimeout(saveTimer);
  busy=true;
  monthInput.disabled=true;
  const changes=pending;
  pending={};
  const sessionId=supabaseBackend.sessionId();
  let saved=false;
  try{
    await supabaseBackend.rpc('oceans_update_bingo_progress',{p_month:month+'-01',p_changes:changes});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    updates?.postMessage(month);
    saved=true;
    setStatus('달성자와 하이핸드가 저장됐어요.');
  }catch(error){
    pending={...changes,...pending};
    setStatus(error.code==='PGRST202'?'자동 저장을 사용하려면 Supabase에 23번 SQL을 적용해 주세요.':error.message,true);
  }finally{
    monthInput.disabled=false;
    busy=false;
    if(saved && Object.keys(pending).length) saveTimer=setTimeout(saveProgress,200);
  }
}

monthInput.value=month;
monthInput.addEventListener('change',async()=>{
  const next=monthInput.value;
  if(Object.keys(pending).length) await saveProgress();
  if(busy || Object.keys(pending).length || !monthPattern.test(next) ||
    (dirtyTitles && !window.confirm('입력한 미션을 두고 다른 월을 조회할까요?'))){
    monthInput.value=month;
    return;
  }
  void loadBoard(next);
});
editor.addEventListener('input',event=>{
  if(!created){dirtyTitles=true;return;}
  const key=event.target.dataset.progress ?? 'highHand';
  pending[key]=event.target.value;
  setStatus('저장 중…');
  clearTimeout(saveTimer);
  saveTimer=setTimeout(saveProgress,450);
});
editor.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  if(created) return saveProgress();
  const titles=new FormData(editor).getAll('title').map(value=>value.trim());
  if(titles.some(title=>!title)){
    setStatus('미션 제목 9개를 모두 입력해 주세요.',true);
    return;
  }
  const content={highHand:'',guide,rewards,missions:titles.map(title=>({title,names:''}))};
  busy=true;
  monthInput.disabled=true;
  editor.inert=true;
  const sessionId=supabaseBackend.sessionId();
  try{
    await supabaseBackend.rpc('oceans_create_monthly_bingo',{p_month:month+'-01',p_content:content});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    created=true;
    displayLink.hidden=false;
    renderEditor(content);
    updates?.postMessage(month);
    setStatus('월간 빙고를 생성했어요.');
  }catch(error){setStatus(error.message,true);}
  finally{
    busy=false;
    monthInput.disabled=false;
    editor.inert=false;
  }
});

displayLink.hidden=true;
fullscreen.hidden=!display;
if(display){
  document.body.classList.add('bingo-display');
  document.querySelector('#bingo-back').href='monthly-bingo.html?month='+month;
  document.querySelector('#bingo-back').textContent='빙고 관리';
  fullscreen.addEventListener('click',async()=>{
    try{
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{setStatus('이 브라우저에서 전체화면을 열 수 없습니다.',true);}
  });
  document.addEventListener('fullscreenchange',()=>{
    fullscreen.textContent=document.fullscreenElement?'전체화면 종료':'전체화면';
  });
  updates?.addEventListener('message',event=>{if(event.data===month) void loadBoard();});
  setInterval(()=>{if(!document.hidden && supabaseBackend.hasSession()) void loadBoard();},5000);
}
document.addEventListener('focusout',event=>{
  if(created && editor.contains(event.target) && Object.keys(pending).length) void saveProgress();
});
supabaseBackend.onSessionEnded(endSession);
void loadBoard();
