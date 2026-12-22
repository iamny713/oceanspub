'use strict';

const params=new URLSearchParams(location.search);
const display=params.get('display')==='1';
const missionsMode=document.body.dataset.program==='mission';
const programLabel=missionsMode?'월간 미션':'월간 빙고';
const programPage=missionsMode?'monthly-missions.html':'monthly-bingo.html';
const defaultMissions=['하루 4게임 참여','올빙고 달성','대회 12위 이상 진출','별 10개 달성','첫게임 우승','막게임 우승'];
const tileCount=missionsMode?defaultMissions.length:9;
const programApi=missionsMode?{
  read:'oceans_monthly_missions',create:'oceans_create_monthly_missions',update:'oceans_update_mission_progress',
  rewards:'oceans_mission_rewards',pay:'oceans_pay_mission_reward',migration:27
}:{
  read:'oceans_monthly_bingo',create:'oceans_create_monthly_bingo',update:'oceans_update_bingo_progress',
  rewards:'oceans_bingo_rewards',pay:'oceans_pay_bingo_reward',migration:26
};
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
const bingoRewardTypes=[
  ['three_lines','빙고 3줄 완성',2],
  ['full_board','빙고 전체 완성',6]
];
const nicknameKey=name=>name.normalize('NFC').toLowerCase();
let highlightedName='';
const guide=missionsMode?'미션을 달성하면 직원에게 닉네임을 알려주세요.\n같은 미션의 보상은 한 달에 한 번 받을 수 있어요.':
  '대상 게임 · 데일리 / 랭크 / 딥랭크\n제외 · 무료 토너먼트 / 헤즈업\n홀카드 2장 사용 · 달성한 핸드 공개\n빙고를 완성하면 직원에게 알려주세요.';
const rewardRows=missionsMode?[['미션 1개마다','2P'],['5개 달성','+20P'],['6개 달성','+40P']]:
  [['빙고 3줄 완성','2P'],['빙고 전체 완성','6P']];
const rewards=rewardRows.map(([condition,points])=>condition+' · '+points).join('\n');
const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/;
const currentMonth=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date());
const requestedMonth=params.get('month') ?? '';
const updates=typeof BroadcastChannel==='function'?new BroadcastChannel(programPage+':'+supabaseBackend.branch):null;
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

function displayRewards(){
  const panel=makeElement('section','','panel bingo-note');
  const list=makeElement('dl','','bingo-tv-rewards');
  for(const [condition,points] of rewardRows){
    const row=makeElement('div');
    row.append(makeElement('dt',condition),makeElement('dd',points));
    list.append(row);
  }
  panel.append(makeElement('h2','달성 보상'),list);
  if(missionsMode) panel.append(makeElement('p','5개·6개 보상은 항목별 2P에 추가돼요.','small'));
  return panel;
}

let missionMembers=[];

function renderEditor(content){
  editor.elements.highHand.value=content?.highHand ?? '';
  document.querySelector('#bingo-high-hand').hidden=missionsMode || !created;
  document.querySelector('#bingo-editor-hint').textContent=created
    ?'달성 회원을 검색해 추가할 수 있어요. 직접 입력한 닉네임은 쉼표나 줄바꿈으로 구분해 주세요.'
    :`미션 제목 ${tileCount}개를 확인하고 이번 달 ${programLabel}을 생성하세요.`;
  saveButton.textContent=created?'지금 저장':`${programLabel} 생성하기`;
  fields.replaceChildren(...Array.from({length:tileCount},(_,index)=>{
    const mission=content?.missions[index];
    const cell=makeElement('fieldset','','bingo-cell');
    cell.append(makeElement('legend',`${index+1}번`));
    const title=makeElement('input');
    title.name='title';
    title.maxLength=80;
    title.value=mission?.title ?? (missionsMode?defaultMissions[index]:'');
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
      if(missionMembers.length){
        const picker=makeElement('select');
        picker.dataset.searchableSelect='달성 회원 추가';
        picker.dataset.searchPlaceholder='닉네임 검색';
        picker.setAttribute('aria-label',`${index+1}번 달성 회원 추가`);
        picker.append(new Option('달성 회원 검색 및 추가',''),...missionMembers.map(member=>new Option(member.name,member.id)));
        picker.addEventListener('change',()=>{
          const member=missionMembers.find(item=>item.id===picker.value);
          picker.value='';
          if(!member) return;
          const current=names.value.split(/[,\n]+/).map(name=>name.trim()).filter(Boolean);
          if(current.some(name=>nicknameKey(name)===nicknameKey(member.name))) return;
          const next=[...current,member.name].join(', ');
          if(next.length>names.maxLength){
            setStatus('달성자 입력 한도를 초과했습니다.',true);
            return;
          }
          names.value=next;
          names.dispatchEvent(new Event('input',{bubbles:true}));
        });
        cell.append(picker);
      }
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
    displayRewards(),note(missionsMode?'달성하면':'참여 방법',guide,true)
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
    const rows=await supabaseBackend.rpc(programApi.rewards,{p_month:month+'-01'});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    const rewardTypes=missionsMode?[
      ['five','미션 5개 달성',20],['six','미션 6개 달성',40],
      ...Array.from(editor.querySelectorAll('[name="title"]'),(input,index)=>[String(index),input.value,2])
        .filter(([key])=>rows.some(row=>row.reward===key))
    ]:bingoRewardTypes;
    rewardLists.replaceChildren(...rewardTypes.map(([key,label,count])=>{
      const group=makeElement('section','','bingo-reward-group');
      group.append(makeElement('h3',`${label} · ${count}P`));
      const eligible=rows.filter(item=>item.reward===key);
      const groups=[
        ['지급 대기',eligible.filter(row=>!row.issuedAt && row.canPay!==false)],
        ['닉네임 확인 필요',eligible.filter(row=>!row.issuedAt && row.canPay===false)],
        ['지급 완료',eligible.filter(row=>row.issuedAt)]
      ];
      for(const [status,items] of groups){
        if(!items.length) continue;
        const heading=makeElement('div','','heading');
        heading.append(makeElement('strong',`${status} ${items.length}명`));
        group.append(heading);
        if(status==='지급 대기' && items.length>1){
          const batch=makeElement('button',`전체 ${items.length}명 지급`);
          batch.type='button';
          batch.addEventListener('click',()=>void recordRewards(items,key,count));
          heading.append(batch);
        }
        for(const row of items){
          const line=makeElement('div','','bingo-reward-row');
          line.append(makeElement('strong',row.nickname));
          if(row.issuedAt){
            line.append(makeElement('span',row.pointAmount?`${row.pointAmount}P 지급 완료`:'이전 지급 기록','bingo-issued'));
          }else if(status==='지급 대기'){
            const button=makeElement('button',`${count}P 지급`);
            button.type='button';
            button.setAttribute('aria-label',`${row.nickname} ${label} ${count}P 지급`);
            button.addEventListener('click',()=>void recordRewards([row],key,count));
            line.append(button);
          }
          group.append(line);
        }
      }
      if(!eligible.length) group.append(makeElement('p','아직 달성자가 없어요.','small'));
      return group;
    }));
  }catch(error){
    rewardLists.textContent=error.code==='PGRST202'?`보상 목록을 사용하려면 Supabase에 ${programApi.migration}번 SQL을 적용해 주세요.`:error.message;
  }
}

async function recordRewards(rows,key,count){
  if(busy || Object.keys(pending).length) return;
  if(!window.confirm(`${rows.length}명 · 총 ${rows.length*count}P를 지급할까요?\n${rows.map(row=>row.nickname).join(', ')}`)) return;
  busy=true;
  monthInput.disabled=true;
  rewardPanel.inert=true;
  const sessionId=supabaseBackend.sessionId();
  let completed=0;
  try{
    for(const row of rows){
      if(sessionId!==supabaseBackend.sessionId()) return endSession();
      await supabaseBackend.rpc(programApi.pay,{p_month:month+'-01',p_key:row.key,p_reward:key});
      completed++;
    }
    await loadRewards();
    if(supabaseBackend.hasSession()) setStatus(`${completed}명에게 보상을 지급했어요.`);
  }catch(error){
    await loadRewards();
    setStatus(`지급 처리 ${completed}/${rows.length}명 · ${error.message} · 지급 대기 목록을 확인해 주세요.`,true);
  }finally{
    rewardPanel.inert=false;
    monthInput.disabled=false;
    busy=false;
    if(Object.keys(pending).length) saveTimer=setTimeout(saveProgress,200);
  }
}

function endSession(){
  missionMembers=[];
  board.hidden=editor.hidden=rewardPanel.hidden=true;
  setStatus(`관리자 화면에 로그인한 뒤 ${programLabel} 메뉴를 다시 열어 주세요.`,true);
}

async function loadBoard(next=month){
  if(busy) return;
  if(!supabaseBackend.hasSession()) return endSession();
  busy=true;
  monthInput.disabled=true;
  editor.inert=true;
  const sessionId=supabaseBackend.sessionId();
  try{
    let report=await supabaseBackend.rpc(programApi.read,{p_month:next+'-01',p_display:display});
    if(!display && report.publishedAt && report.hasUnpublishedChanges){
      report=await supabaseBackend.rpc(programApi.read,{p_month:next+'-01',p_display:true});
    }
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    const version=next+':'+report.publishedAt;
    month=next;
    monthInput.value=month;
    displayLink.href=branchUrl(programPage+'?display=1&month='+month);
    const [year,number]=month.split('-');
    document.querySelector('#bingo-period').textContent=`${year}년 ${Number(number)}월`;
    if(display){
      document.querySelector('#bingo-back').href=branchUrl(programPage+'?month='+month);
      if(version!==displayedVersion) renderBoard(report.content);
      displayedVersion=version;
      const tvBoard=document.querySelector('[data-tv-board]');
      delete tvBoard.dataset.tvDelayed;
      tvBoard.dataset.tvUpdatedAt=new Date().toISOString();
      setStatus(report.content?'':`아직 생성된 ${programLabel}이 없습니다.`);
    }else{
      if(!missionMembers.length){
        const snapshot=await supabaseBackend.rpc('oceans_snapshot').catch(()=>null);
        if(sessionId!==supabaseBackend.sessionId()) return endSession();
        missionMembers=snapshot?.members ?? [];
      }
      created=Boolean(report.publishedAt);
      displayLink.hidden=!created;
      renderEditor(report.content);
      setStatus('');
      await loadRewards();
    }
  }catch(error){
    if(!supabaseBackend.hasSession() || error.code==='42501') return endSession();
    setStatus(error.code==='PGRST202' && missionsMode?'월간 미션을 사용하려면 Supabase에 27번 SQL을 적용해 주세요.':error.message,true);
    if(display) document.querySelector('[data-tv-board]').dataset.tvDelayed='';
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
    await supabaseBackend.rpc(programApi.update,{p_month:month+'-01',p_changes:changes});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    updates?.postMessage(month);
    await loadRewards();
    saved=true;
    if(supabaseBackend.hasSession()) setStatus('변경사항을 저장했어요.');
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
  if(!event.target.matches('[data-progress], [name="highHand"]')) return;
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
    setStatus(`미션 제목 ${tileCount}개를 모두 입력해 주세요.`,true);
    return;
  }
  const content={highHand:'',guide,rewards,missions:titles.map(title=>({title,names:''}))};
  busy=true;
  monthInput.disabled=true;
  editor.inert=true;
  const sessionId=supabaseBackend.sessionId();
  try{
    await supabaseBackend.rpc(programApi.create,{p_month:month+'-01',p_content:content});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    created=true;
    displayLink.hidden=false;
    renderEditor(content);
    updates?.postMessage(month);
    setStatus(`${programLabel}을 생성했어요.`);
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
  document.querySelector('#bingo-back').href=branchUrl(programPage+'?month='+month);
  document.querySelector('#bingo-back').textContent=`${programLabel} 관리`;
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
