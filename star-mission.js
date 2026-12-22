'use strict';

const display=new URLSearchParams(location.search).get('display')==='1';
const form=document.querySelector('#star-grant');
const content=document.querySelector('#star-content');
const statusLine=document.querySelector('#star-status');
const ranking=document.querySelector('#star-ranking');
const historyRows=document.querySelector('#star-history-rows');
const prev=document.querySelector('#star-history-previous');
const next=document.querySelector('#star-history-next');
const full=document.querySelector('#star-fullscreen');
const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('star-mission:'+supabaseBackend.branch):null;
const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'});
const format=new Intl.NumberFormat('ko-KR');
const awardRules=[
  ['주간랭킹',[6,5,4,3,2,1,1]],
  ['미니 MTT',[3,2,1]],
  ['데일리 다승왕',[1]],
  ['오션스 대회',[5,4,3,2,1]]
];
const reasons=new Map(awardRules.flatMap(([title,amounts])=>amounts.map((amount,index)=>
  [title==='데일리 다승왕'?title:`${title} ${index+1}위`,amount])));
const pending=new Map();
let members=[];
let rows=[];
let cursors=[null];
let historyNext=null;
let busy=false;

function node(tag,text='',className=''){
  const element=document.createElement(tag);
  element.textContent=text;
  element.className=className;
  return element;
}

function feedback(text,error=false){
  statusLine.textContent=text;
  statusLine.dataset.tone=error?'error':'';
}

function endSession(){
  content.hidden=true;
  feedback('관리자 화면에 로그인한 뒤 별 미션을 다시 열어 주세요.',true);
}

async function run(operation){
  if(busy) return;
  if(!supabaseBackend.hasSession()) return endSession();
  busy=true;
  content.setAttribute('aria-busy','true');
  try{await operation();}
  catch(error){
    if(!supabaseBackend.hasSession() || error.code==='42501') endSession();
    else {
      if(display && !content.hidden) content.closest('[data-tv-board]').dataset.tvDelayed='';
      feedback(error.code==='PGRST202'?'별 미션을 사용하려면 Supabase에 28번 SQL을 적용해 주세요.':error.message,true);
    }
  }finally{
    busy=false;
    content.removeAttribute('aria-busy');
  }
}

async function write(name,params){
  const key=JSON.stringify([name,params]);
  if(!pending.has(key)) pending.set(key,crypto.randomUUID());
  try{
    const result=await supabaseBackend.rpc(name,{...params,p_request_id:pending.get(key)});
    pending.delete(key);
    return result;
  }catch(error){
    if(error.status && error.status<500) pending.delete(key);
    throw error;
  }
}

function makeTable(labels,items){
  const table=node('table');
  const header=table.createTHead().insertRow();
  for(const label of labels){
    const th=node('th',label);
    th.scope='col';
    header.append(th);
  }
  const body=table.createTBody();
  for(const row of items){
    const tr=body.insertRow();
    for(const value of row){
      const cell=tr.insertCell();
      if(value instanceof Node) cell.append(value);
      else cell.textContent=value;
    }
  }
  const wrapper=node('div','','table');
  wrapper.append(table);
  return wrapper;
}

function renderRanking(){
  if(!rows.length){
    ranking.replaceChildren(node('p','아직 지급된 별이 없어요.','empty-state'));
    return;
  }
  if(display){
    const groups=new Map();
    for(const row of rows){
      if(!groups.has(row.rank)) groups.set(row.rank,[]);
      groups.get(row.rank).push(row);
    }
    const list=node('ol');
    for(const [rank,group] of groups){
      const item=node('li','','star-rank-card');
      item.append(node('strong',`${rank}위`),node('span',group.map(row=>row.nickname).join(' · ')),
        node('strong',`★ ${format.format(group[0].total)}`,'star-count'));
      list.append(item);
    }
    ranking.replaceChildren(list);
    return;
  }
  function rewardTable(items){
    return makeTable(['순위','회원','누적 별','보상 가능 별','보상'],items.map(row=>{
      const rounds=Math.floor(row.available/20);
      const button=node('button','20P 지급',rounds?'primary':'');
      button.type='button';
      button.disabled=!rounds;
      button.setAttribute('aria-label',`${row.nickname} 별 보상 20P 지급`);
      button.addEventListener('click',()=>void redeem([row]));
      return [`${row.rank}위`,row.nickname,`${format.format(row.total)}개`,`${format.format(row.available)}개`,
        rounds?button:row.total>row.available?'지급 이력 있음':'달성 전'];
    }));
  }
  const payable=rows.filter(row=>row.available>=20);
  const others=rows.filter(row=>row.available<20);
  ranking.replaceChildren(node('h3',`지급 대기 ${payable.length}명`),
    payable.length?rewardTable(payable):node('p','지급 대기 중인 보상이 없어요.','small'));
  if(payable.length>1){
    const batch=node('button',`${payable.length}명에게 20P씩 지급`);
    batch.type='button';
    batch.addEventListener('click',()=>void redeem(payable));
    ranking.children[0].after(batch);
  }
  const history=others.filter(row=>row.total>row.available);
  const waiting=others.filter(row=>row.total===row.available);
  for(const [label,items] of [['지급 이력 있음',history],['달성 전',waiting]]){
    if(!items.length) continue;
    const detail=node('details');
    detail.append(node('summary',`${label} ${items.length}명`),rewardTable(items));
    ranking.append(detail);
  }
}

function renderHistory(report){
  historyNext=report.next;
  prev.disabled=cursors.length<2;
  next.disabled=!historyNext;
  historyRows.replaceChildren(report.rows.length?makeTable(['일시 (KST)','회원','별 변동','사유'],
    report.rows.map(row=>[clock.format(new Date(row.at)),row.nickname,`${row.amount>0?'+':''}${row.amount}개`,row.reason])):
    node('p','별 이력이 없어요.','empty-state'));
}

function updateMemberOptions(){
  const select=form.elements.member;
  const previous=select.value;
  select.replaceChildren(new Option(members.length?'회원 선택':'등록된 회원 없음',''),
    ...members.map(member=>new Option(member.name,member.id)));
  if(members.some(member=>member.id===previous)) select.value=previous;
}

async function refresh(reset=false){
  const sessionId=supabaseBackend.sessionId();
  const target=reset?[null]:cursors;
  const [latest,snapshot,history]=await Promise.all([
    supabaseBackend.rpc('oceans_star_ranking'),
    display?null:supabaseBackend.rpc('oceans_snapshot'),
    display?null:supabaseBackend.rpc('oceans_star_history',{p_before_id:target.at(-1)})
  ]);
  if(sessionId!==supabaseBackend.sessionId()) return endSession();
  rows=latest;
  renderRanking();
  if(snapshot){
    members=snapshot.members;
    updateMemberOptions();
    cursors=target;
    renderHistory(history);
  }
  content.hidden=false;
  if(display){
    const tvBoard=content.closest('[data-tv-board]');
    delete tvBoard.dataset.tvDelayed;
    tvBoard.dataset.tvUpdatedAt=new Date().toISOString();
  }
  feedback('');
}

async function changeHistory(target){
  await run(async()=>{
    const sessionId=supabaseBackend.sessionId();
    const report=await supabaseBackend.rpc('oceans_star_history',{p_before_id:target.at(-1)});
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    cursors=target;
    renderHistory(report);
  });
}

async function redeem(items){
  if(busy || !window.confirm(`${items.length}명에게 총 ${items.length*20}P를 지급할까요?\n${items.map(item=>item.nickname).join(', ')}`)) return;
  await run(async()=>{
    const sessionId=supabaseBackend.sessionId();
    let completed=0;
    let errorMessage='';
    try{
      for(const row of items){
        if(sessionId!==supabaseBackend.sessionId()) return endSession();
        await write('oceans_redeem_stars',{p_member:row.memberId,p_used:row.total-row.available});
        completed++;
      }
    }catch(error){
      errorMessage=error.message;
    }
    if(completed) changes?.postMessage('updated');
    if(sessionId!==supabaseBackend.sessionId()) return endSession();
    try{await refresh(true);}
    catch{errorMessage+=' 목록을 새로고침해 주세요.';}
    feedback(`${completed}/${items.length}명에게 별 보상을 지급했어요.${errorMessage?' '+errorMessage:''}`,Boolean(errorMessage));
  });
}

for(const [title,amounts] of awardRules){
  const detail=title==='데일리 다승왕'?'별 1개':amounts.map((amount,index)=>`${index+1}위 +${amount}`).join(' · ');
  document.querySelector('#star-methods').append(node('dt',title),node('dd',detail));
}
document.querySelector('#star-back').href=branchUrl(display?'star-mission.html':'admin.html');
document.querySelector('#star-display').href=branchUrl('star-mission.html?display=1');
supabaseBackend.onSessionEnded(endSession);
void loadDisplayBranches();

if(display){
  document.body.classList.add('star-display');
  document.querySelector('#star-back').textContent='별 미션 관리';
  document.querySelector('#star-display').hidden=true;
  document.querySelector('#star-grant-panel').hidden=true;
  document.querySelector('#star-history').hidden=true;
  full.hidden=false;
  full.addEventListener('click',async()=>{
    try{
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{feedback('이 브라우저에서 전체화면을 열 수 없습니다.',true);}
  });
  document.addEventListener('fullscreenchange',()=>{
    full.textContent=document.fullscreenElement?'전체화면 종료':'전체화면';
  });
  changes?.addEventListener('message',()=>void run(refresh));
  setInterval(()=>{if(!document.hidden && supabaseBackend.hasSession()) void run(refresh);},5000);
}else{
  form.elements.reason.replaceChildren(...Array.from(reasons.keys(),label=>new Option(label,label)));
  form.elements.amount.value=reasons.get(form.elements.reason.value);
  form.elements.reason.addEventListener('change',()=>{form.elements.amount.value=reasons.get(form.elements.reason.value);});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    void run(async()=>{
      const member=members.find(item=>item.id===form.elements.member.value);
      const amount=Number(form.elements.amount.value);
      if(!member || !Number.isInteger(amount) || amount<1) return;
      form.inert=true;
      try{
        await write('oceans_grant_stars',{p_member:member.id,p_amount:amount,p_reason:form.elements.reason.value});
        changes?.postMessage('updated');
        form.elements.member.value='';
        try{await refresh(true);}
        catch(error){feedback(`${member.name} 님에게 별 ${amount}개를 지급했어요. 목록을 새로고침해 주세요.`,true);return;}
        if(supabaseBackend.hasSession()) feedback(`${member.name} 님에게 별 ${amount}개를 지급했어요.`);
      }finally{form.inert=false;}
    });
  });
  prev.addEventListener('click',()=>void changeHistory(cursors.slice(0,-1)));
  next.addEventListener('click',()=>void changeHistory([...cursors,historyNext]));
}
void run(refresh);
