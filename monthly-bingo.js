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
const notices=['highHand','guide','rewards'];
const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/;
const currentMonth=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
const requestedMonth=params.get('month') ?? '';
let month=monthPattern.test(requestedMonth)?requestedMonth:currentMonth;
let busy=false;
let dirty=false;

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

function renderEditor(content){
  for(const name of notices) editor.elements[name].value=content?.[name] ?? '';
  fields.replaceChildren(...Array.from({length:9},(_,index)=>{
    const mission=content?.missions[index];
    const cell=makeElement('fieldset','','bingo-cell');
    const title=makeElement('input');
    title.name='title';
    title.maxLength=80;
    title.value=mission?.title ?? '';
    const titleLabel=makeElement('label','미션 제목');
    titleLabel.append(title);
    const names=makeElement('textarea');
    names.name='names';
    names.maxLength=1800;
    names.rows=4;
    names.value=mission?.names ?? '';
    const namesLabel=makeElement('label','달성자');
    namesLabel.append(names);
    cell.append(makeElement('legend',`${index+1}번`),titleLabel,namesLabel);
    return cell;
  }));
  editor.hidden=false;
  dirty=false;
}

function renderBoard(content){
  board.hidden=!content;
  if(!content) return;
  document.querySelector('#bingo-notices').replaceChildren(...notices.flatMap((key,index)=>{
    if(!content[key]) return [];
    const panel=makeElement('section','','panel bingo-note');
    panel.append(makeElement('h2',['오늘의 하이핸드','안내사항','보상 안내'][index]),
      makeElement('p',content[key]));
    return [panel];
  }));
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
    const report=await supabaseBackend.rpc('oceans_monthly_bingo',{p_month:next+'-01',p_display:display});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    month=next;
    monthInput.value=month;
    displayLink.href='monthly-bingo.html?display=1&month='+month;
    const [year,number]=month.split('-');
    document.querySelector('#bingo-period').textContent=`${year}년 ${Number(number)}월`;
    if(display){
      document.querySelector('#bingo-back').href='monthly-bingo.html?month='+month;
      renderBoard(report.content);
    }
    else renderEditor(report.content);
    setStatus(display?(report.content?'':'아직 게시된 월간 빙고가 없습니다.'):
      !report.publishedAt?'게시 전':report.hasUnpublishedChanges?'게시 후 수정된 초안이 있어요.':'게시 중');
  }catch(error){
    if(!supabaseBackend.hasSession() || error.code==='42501') return endSession();
    setStatus(error.code==='PGRST202'?'월간 빙고를 사용하려면 Supabase에 22번 SQL을 적용해 주세요.':error.message,true);
    monthInput.value=month;
  }finally{
    monthInput.disabled=false;
    editor.inert=false;
    busy=false;
  }
}

monthInput.value=month;
monthInput.addEventListener('change',()=>{
  const next=monthInput.value;
  if(!monthPattern.test(next) || (dirty && !window.confirm('저장하지 않은 변경을 두고 다른 월을 조회할까요?'))){
    monthInput.value=month;
    return;
  }
  void loadBoard(next);
});
editor.addEventListener('input',()=>{dirty=true;});
editor.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy) return;
  const publish=event.submitter?.value==='publish';
  const values=new FormData(editor);
  const titles=values.getAll('title');
  const names=values.getAll('names');
  const content=Object.fromEntries(notices.map(name=>[name,values.get(name).trim()]));
  content.missions=titles.map((title,index)=>({title:title.trim(),names:names[index].trim()}));
  if(publish && content.missions.some(item=>!item.title)){
    setStatus('게시하려면 미션 제목 9개를 모두 입력해 주세요.',true);
    return;
  }
  busy=true;
  monthInput.disabled=true;
  editor.inert=true;
  const sessionId=supabaseBackend.sessionId();
  try{
    await supabaseBackend.rpc('oceans_save_monthly_bingo',{p_month:month+'-01',p_content:content,p_publish:publish});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    dirty=false;
    setStatus(publish?'게시 화면을 업데이트했어요.':'초안을 저장했어요.');
  }catch(error){setStatus(error.message,true);}
  finally{
    busy=false;
    monthInput.disabled=false;
    editor.inert=false;
  }
});

displayLink.hidden=display;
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
  setInterval(()=>{if(!document.hidden && supabaseBackend.hasSession()) void loadBoard();},30000);
}
supabaseBackend.onSessionEnded(endSession);
void loadBoard();
