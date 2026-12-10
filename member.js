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
      <p class="small">현재 사용 가능 잔액</p><div class="balance">${points(balance(id))}</div>
    </section>
    <div class="stats">${stat('종료 게임',results.length+'회')}${stat('우승',wins+'회')}${stat('순위 점수',score+'점')}</div>
    <section class="panel"><div class="heading"><h2>포인트 이력</h2>${ledgerFilter()}</div>${ledgerView(id)}</section>
    <section class="panel"><h2>게임 성적</h2>${gameResults(id)}</section>
    <section class="panel"><h2>빙고 · 미션</h2>
      ${table(['유형','이름','달성 상태'],awards.map(item=>[
        escapeHtml(item.type),escapeHtml(item.name),item.completed?'달성':'진행 중'
      ]),'등록된 빙고·미션이 없습니다.')}</section>`;
}

function render(){
  header.innerHTML=`<div class="topbar"><span class="brand">OCEANS <span>PUB</span></span>
    ${memberId?`<div class="account"><span>${escapeHtml(memberName(memberId))}</span>
      <button data-action="refresh">새로고침</button><button data-action="logout">로그아웃</button></div>`:''}</div>`;
  app.innerHTML=`<p class="status" role="status">${escapeHtml(message)}</p>`+
    (memberId?memberPage():loginPage({
      subtitle:'내 포인트와 게임 기록',title:'회원 로그인',nameLabel:'닉네임',
      passwordLabel:'숫자 비밀번호',numeric:true
    }));
}

app.addEventListener('submit',event=>{
  event.preventDefault();
  const values=new FormData(event.target);
  return runRemote(async()=>{
    try{
      const snapshot=await supabaseBackend.login(values.get('name'),values.get('password'),'member');
      const id=snapshot.members[0]?.id;
      if(!id) throw new Error('등록된 회원을 찾을 수 없습니다.');
      snapshot.ledger=await supabaseBackend.rpc('oceans_ledger',{p_member:id});
      data=snapshot;
      memberId=id;
      message='';
      render();
    }catch(error){
      supabaseBackend.logout();
      throw error;
    }
  },'로그인하는 중…');
});

header.addEventListener('click',event=>{
  if(remotePending) return;
  if(memberId && event.target.closest('[data-action="refresh"]')){
    return runRemote(async()=>{
      const snapshot=await supabaseBackend.rpc('oceans_snapshot');
      snapshot.ledger=await supabaseBackend.rpc('oceans_ledger',{p_member:memberId});
      data=snapshot;
      message='';
      render();
    });
  }
  if(!event.target.closest('[data-action="logout"]')) return;
  supabaseBackend.logout();
  memberId=null;
  ledgerKind='';
  message='';
  render();
});

app.addEventListener('change',event=>{
  if(!event.target.matches('[data-ledger-filter]')) return;
  ledgerKind=event.target.value;
  render();
  app.querySelector('[data-ledger-filter]')?.focus();
});

render();
