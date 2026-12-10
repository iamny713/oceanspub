'use strict';

let memberId=null;

function memberPage(){
  const id=memberId;
  const results=finishedResults(id);
  const wins=results.filter(({player})=>player.rank===1).length;
  const score=results.reduce((sum,{player})=>sum+player.score,0);
  const awards=data.achievements.filter(item=>item.member===id);
  return `
    <section class="panel hero"><h1>${escapeHtml(memberName(id))}님의 포인트</h1>
      <p class="balance-label">사용 가능 잔액</p><div class="balance">${points(balance(id))}</div>
    </section>
    <nav class="member-shortcuts" aria-label="내 기록">
      <a href="#point-history">포인트 이력</a><a href="#game-results">게임 성적</a><a href="#achievements">빙고 · 미션</a>
    </nav>
    <div class="stats">${stat('종료 게임',results.length+'회')}${stat('우승',wins+'회')}${stat('순위 점수',score+'점')}</div>
    <section class="panel" id="point-history"><div class="heading"><h2>포인트 이력</h2>${ledgerFilter()}</div>${ledgerView(id)}</section>
    <section class="panel" id="game-results"><h2>게임 성적</h2>${gameResults(id)}</section>
    <section class="panel" id="achievements"><h2>빙고 · 미션</h2>
      ${table(['유형','이름','달성 상태'],awards.map(item=>[
        escapeHtml(item.type),escapeHtml(item.name),item.completed?'달성':'진행 중'
      ]),'등록된 빙고·미션이 없습니다.')}</section>`;
}

function render(){
  document.body.classList.toggle('member-shell',Boolean(memberId));
  header.innerHTML=`<div class="topbar">${brand()}
    ${memberId?`<div class="account"><span>${escapeHtml(memberName(memberId))}</span>
      <button data-action="refresh">새로고침</button><button data-action="logout">로그아웃</button></div>`:''}</div>`;
  app.innerHTML=`<p class="status" role="status">${escapeHtml(message)}</p>`+
    (memberId?memberPage():loginPage({
      subtitle:'내 포인트와 게임 기록',title:'회원 로그인',nameLabel:'닉네임',
      passwordLabel:'숫자 비밀번호',numeric:true
    }));
}

async function showMember(snapshot){
  const activeSession=supabaseBackend.sessionId();
  const id=snapshot.members[0]?.id;
  if(!id) throw new Error('등록된 회원을 찾을 수 없습니다.');
  snapshot.ledger=await supabaseBackend.rpc('oceans_ledger',{p_member:id});
  if(!activeSession || activeSession!==supabaseBackend.sessionId()) throw new Error('다시 로그인해 주세요.');
  data=snapshot;
  memberId=id;
  message='';
  render();
}

function resetMember(){
  memberId=null;
  ledgerKind='';
  message='';
  render();
}

app.addEventListener('submit',event=>{
  event.preventDefault();
  const values=new FormData(event.target);
  return runRemote(async()=>{
    try{
      await showMember(await supabaseBackend.login(values.get('name'),values.get('password')));
    }catch(error){
      supabaseBackend.logout();
      throw error;
    }
  },'로그인하는 중…');
});

header.addEventListener('click',event=>{
  if(remotePending) return;
  if(memberId && event.target.closest('[data-action="refresh"]')){
    return runRemote(async()=>showMember(await supabaseBackend.rpc('oceans_snapshot')));
  }
  if(!event.target.closest('[data-action="logout"]')) return;
  supabaseBackend.logout();
  resetMember();
});

app.addEventListener('change',event=>{
  if(!event.target.matches('[data-ledger-filter]')) return;
  ledgerKind=event.target.value;
  render();
  app.querySelector('[data-ledger-filter]')?.focus();
});

supabaseBackend.onSessionEnded(resetMember);
render();
if(supabaseBackend.hasSession()){
  void runRemote(async()=>showMember(await supabaseBackend.restore()),'로그인 상태를 확인하는 중…');
}
