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
const rewardPanel=document.querySelector('#bingo-reward-panel');
const rewardLists=document.querySelector('#bingo-reward-lists');
const rewardTypes=[
  ['three_lines','빙고 3줄 완성',2],
  ['full_board','빙고 전체 완성',6]
];
const nicknameKey=name=>name.normalize('NFC').toLowerCase();
let highlightedName='';
const guide='• 데일리 / 랭크 / 딥랭크 적용\n• 무료 토너먼트와 헤즈업 미적용\n• 메이드 시 핸드 오픈\n• 모든 빙고 투핸드 적용\n• 빙고 성공 시 직원에게 알려주세요.';
const rewards='• 빙고 3줄 완성 · 2P 지급\n• 빙고 전체 완성 · 6P 지급';
const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/;
const currentMonth=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
const requestedMonth=params.get('month') ?? '';
const updates=typeof BroadcastChannel==='function'?new BroadcastChannel('oceans-monthly-bingo:'+supabaseBackend.branch):null;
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
    ?'미션 제목과 달성자는 자동 저장됩니다. 닉네임은 쉼표나 줄바꿈으로 구분해 주세요.'
    :'미션 제목 9개를 입력하면 이번 달 빙고를 만들 수 있어요.';
  saveButton.textContent=created?'지금 저장':'월간 빙고 생성하기';
  fields.replaceChildren(...Array.from({length:9},(_,index)=>{
    const mission=content?.missions[index];
    const cell=makeElement('fieldset','','bingo-cell');
    cell.append(makeElement('legend',`${index+1}번`));
    const title=makeElement('input');
    title.name='title';
    title.maxLength=80;
    title.value=mission?.title ?? '';
    title.required=true;
    title.dataset.progress='title:'+index;
    const titleLabel=makeElement('label','미션 제목');
    titleLabel.append(title);
    cell.append(titleLabel);
    if(created){
      const names=makeElement('textarea');
      names.maxLength=1800;
      names.value=mission.names;
      names.rows=4;
      names.dataset.progress=String(index);
      const label=makeElement('label','달성자');
      label.append(names);
      cell.append(label);
    }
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
    const list=makeElement('div','','bingo-names');
    const unique=new Map(names.map(name=>[nicknameKey(name),name]));
    for(const [key,name] of unique){
      const chip=makeElement('button',name,'bingo-name-chip');
      chip.type='button';
      chip.dataset.nickname=key;
      chip.setAttribute('aria-pressed',String(key===highlightedName));
      list.append(chip);
    }
    if(!unique.size) list.textContent='아직 달성자가 없어요.';
    cell.append(makeElement('span',String(index+1).padStart(2,'0'),'bingo-tile-number'),
      makeElement('h2',mission.title),list);
    return cell;
  }));
}

board.addEventListener('click',event=>{
  const chip=event.target.closest('[data-nickname]');
  if(!chip) return;
  highlightedName=highlightedName===chip.dataset.nickname?'':chip.dataset.nickname;
  for(const item of board.querySelectorAll('[data-nickname]')){
    item.setAttribute('aria-pressed',String(item.dataset.nickname===highlightedName));
  }
});

async function loadRewards(){
  rewardPanel.hidden=!created;
  if(!created) return;
  try{
    const sessionId=supabaseBackend.sessionId();
    const rows=await supabaseBackend.rpc('oceans_bingo_rewards',{p_month:month+'-01'});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    rewardLists.replaceChildren(...rewardTypes.map(([key,label,count])=>{
      const group=makeElement('section','','bingo-reward-group');
      group.append(makeElement('h3',`${label} · ${count}P`));
      const eligible=rows.filter(item=>item.reward===key);
      if(!eligible.length) group.append(makeElement('p','아직 달성자가 없어요.','small'));
      for(const row of eligible){
        const line=makeElement('div','','bingo-reward-row');
        line.append(makeElement('strong',row.nickname));
        if(row.issuedAt){
          line.append(makeElement('span',row.pointAmount?`${row.pointAmount}P 지급 완료`:'이전 지급 기록','bingo-issued'));
        }else if(row.canPay===false){
          line.append(makeElement('span','회원 닉네임 확인','small'));
        }
        else{
          const button=makeElement('button',`${count}P 지급`);
          button.type='button';
          button.setAttribute('aria-label',`${row.nickname} ${label} ${count}P 지급`);
          button.addEventListener('click',()=>void recordReward(row,key,count));
          line.append(button);
        }
        group.append(line);
      }
      return group;
    }));
  }catch(error){
    rewardLists.textContent=error.code==='PGRST202'?'보상 목록을 사용하려면 Supabase에 26번 SQL을 적용해 주세요.':error.message;
  }
}

async function recordReward(row,key,count){
  if(busy || Object.keys(pending).length) return;
  if(!window.confirm(`${row.nickname} 님에게 ${count}P를 지급할까요?`)) return;
  busy=true;
  monthInput.disabled=true;
  rewardPanel.inert=true;
  try{
    const paid=await supabaseBackend.rpc('oceans_pay_bingo_reward',{p_month:month+'-01',p_key:row.key,p_reward:key});
    await loadRewards();
    if(supabaseBackend.hasSession()) setStatus(`${row.nickname} 님에게 ${paid}P를 지급했어요.`);
  }catch(error){setStatus(error.code==='PGRST202'?'포인트 보상을 지급하려면 Supabase에 26번 SQL을 적용해 주세요.':error.message,true);}
  finally{
    rewardPanel.inert=false;
    monthInput.disabled=false;
    busy=false;
    if(Object.keys(pending).length) saveTimer=setTimeout(saveProgress,200);
  }
}

function endSession(){
  board.hidden=editor.hidden=rewardPanel.hidden=true;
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
    displayLink.href=branchUrl('monthly-bingo.html?display=1&month='+month);
    const [year,number]=month.split('-');
    document.querySelector('#bingo-period').textContent=`${year}년 ${Number(number)}월`;
    if(display){
      document.querySelector('#bingo-back').href=branchUrl('monthly-bingo.html?month='+month);
      if(version!==displayedVersion) renderBoard(report.content);
      displayedVersion=version;
      setStatus(report.content?'':'아직 생성된 월간 빙고가 없습니다.');
    }else{
      created=Boolean(report.publishedAt);
      displayLink.hidden=!created;
      renderEditor(report.content);
      setStatus('');
      await loadRewards();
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
  if(Object.entries(pending).some(([key,value])=>key.startsWith('title:') && !value.trim())){
    setStatus('미션 제목을 입력해 주세요.',true);
    return;
  }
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
    await loadRewards();
    saved=true;
    if(supabaseBackend.hasSession()) setStatus('빙고 변경사항을 저장했어요.');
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
    await loadRewards();
  }catch(error){setStatus(error.message,true);}
  finally{
    busy=false;
    monthInput.disabled=false;
    editor.inert=false;
  }
});

displayLink.hidden=true;
fullscreen.hidden=!display;
if(!display) document.querySelector('#bingo-fixed-notices').replaceChildren(
  note('안내사항',guide),note('보상 안내',rewards)
);
if(display){
  document.body.classList.add('bingo-display');
  document.querySelector('#bingo-back').href=branchUrl('monthly-bingo.html?month='+month);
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

if(!display) document.querySelector('#bingo-back').href=branchUrl('admin.html');
void loadDisplayBranches(async next=>{
  if(next===supabaseBackend.branch || busy) return;
  if(Object.keys(pending).length) await saveProgress();
  if(Object.keys(pending).length || busy) return;
  if(dirtyTitles && !window.confirm('입력한 미션을 두고 다른 지점으로 이동할까요?')) return;
  switchBranch(next);
});
