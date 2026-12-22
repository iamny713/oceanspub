'use strict';

let memberId=null;
let passwordReset=false;
let memberTab='points';
let activityReport=null;
const memberTabs=[
  ['points','내 포인트','P'],['games','게임 현황','♠'],['bingo','월간 빙고','▦'],
  ['stars','별 미션','★'],['missions','월간 미션','✓'],['ranking','주간랭킹','↗'],['records','내 기록','◆']
];

function memberLedger(id,limit){
  const rows=data.ledger.filter(item=>item.member===id && (limit || !ledgerKind || item.kind===ledgerKind)).slice().reverse();
  if(!rows.length) return '<p class="empty-state">해당하는 포인트 이력이 없습니다.</p>';
  return `<ul class="member-ledger">${rows.slice(0,limit).map(item=>`<li>
    <div class="member-ledger-context">
      <span class="badge" data-kind="${escapeHtml(item.kind)}">${escapeHtml(item.kind)}</span>
      <strong>${escapeHtml(item.reason)}</strong>
      ${transactionTime(item.at)}
    </div>
    <div class="member-ledger-amount">
      <strong class="${item.amount>0?'plus':'minus'}">${item.amount>0?'+':''}${points(item.amount)}</strong>
      <span>잔액 ${points(item.balanceAfter)}</span>
    </div>
  </li>`).join('')}</ul>`;
}

function memberPage(){
  const id=memberId;
  const results=finishedResults(id);
  const wins=results.filter(({player})=>player.rank===1).length;
  const score=results.reduce((sum,{player})=>sum+player.score,0);
  return `
    <section class="panel hero member-wallet"><h1>${escapeHtml(memberName(id))}님의 포인트</h1>
      <p class="balance-label">전 지점 공통 잔액</p><div class="balance">${points(balance(id))}</div>
      ${data.premiumTickets?`<p class="balance-label">${ticketName} <strong>${format(data.members[0].ticketBalance)}장</strong></p>`:''}
      ${memberWalletAchievement()}
    </section>
    ${memberNavigation()}
    <div class="stats">${stat('종료 게임',(data.members[0].matches ?? results.length)+'회')}${stat('우승',(data.members[0].wins ?? wins)+'회')}${stat('순위 점수',(data.members[0].score ?? score)+'점')}</div>
    <section class="panel" id="point-history"><h2>최근 포인트 이력</h2>${memberLedger(id,3)}
      ${data.ledger.filter(item=>item.member===id).length>3?`<details id="full-point-history" ${ledgerKind?'open':''}>
        <summary>전체 포인트 이력 보기</summary>${ledgerFilter()}${memberLedger(id)}
      </details>`:''}</section>
    ${data.premiumTickets?`<details class="panel"><summary>프리미엄 티켓 내역</summary>${ticketHistory(data.tickets ?? [])}</details>`:''}
    <details class="panel" id="game-results"><summary>내 게임 성적</summary>${gameResults(id)}</details>`;
}

function memberNavigation(){
  return `<nav class="member-shortcuts member-activity-menu" aria-label="회원 메뉴">${memberTabs.map(([tab,label,icon])=>
    `<button type="button" data-member-tab="${tab}" aria-current="${tab===memberTab?'page':'false'}"><span class="member-menu-icon" aria-hidden="true">${icon}</span><span>${label}</span></button>`
  ).join('')}</nav>`;
}

function activityGameCard(game,closed){
  const phase=closed?'closed':!game.playerCount?'registration':game.remainingPlayers?'live':'settlement';
  const phaseLabel={closed:'종료',registration:'참가 접수',live:'진행 중',settlement:'진행 중'}[phase];
  return `<article class="panel member-activity-game" data-phase="${phase}"><div class="heading">
    <h3>${escapeHtml(gameTitle(game))}</h3>
    <span class="member-game-phase">${phaseLabel}</span>
    </div>
    ${closed?`<details><summary>경기 결과 보기</summary>
      ${table(['순위','닉네임','점수'],game.results.map(row=>[
        row.rank==null?'—':`${row.rank}위`,escapeHtml(row.nickname),row.score==null?'—':`${format(row.score)}점`
      ]),'기록된 결과가 없어요.')}</details>`:
      `<dl class="member-game-metrics">
        <div><dt>바이인</dt><dd>${gameAmount(game.buyIn,game.buyCurrency)}</dd></div>
        <div><dt>엔트리</dt><dd>${format(game.entriesUsed)}${game.entryLimit==null?'':` / ${format(game.entryLimit)}`}</dd></div>
        <div><dt>남은 인원</dt><dd>${format(game.remainingPlayers)}명</dd></div>
      </dl>
      ${Array.isArray(game.participants)?`<details>
        <summary>참가 회원 ${format(game.participants.length)}명</summary>
        ${table(['닉네임','현재 상태'],game.participants.map(player=>[
          escapeHtml(player.nickname),player.rank==null?'<span class="member-player-status">참가 중</span>':`<span class="member-player-status is-ranked">${player.rank}위</span>`
        ]),'아직 바인한 회원이 없어요.')}
      </details>`:''}`}
  </article>`;
}

function memberRankList(rows,names,value,empty){
  if(!rows.length) return `<p class="empty-state">${empty}</p>`;
  return `<ol class="member-rank-list">${rows.map(row=>`<li data-rank="${row.rank}">
    <span class="member-rank-place">${row.rank}위</span><strong>${escapeHtml(names(row))}</strong><b>${value(row)}</b>
  </li>`).join('')}</ol>`;
}

function memberActivity(){
  if(memberTab==='points') return memberPage();
  if(memberTab==='records') return memberRecordsPage();
  const label=memberTabs.find(([key])=>key===memberTab)[1];
  if(!activityReport) return `<h1>${label}</h1><p class="empty-state">지금은 정보를 불러올 수 없어요.</p><button type="button" data-action="refresh">다시 시도</button>`;
  const view=activityReport;
  if(memberTab==='games'){
    return `<div class="page-title heading"><div><h1>게임 현황</h1>
      <p>한국 시간 당일 19:00부터 다음 날 19:00까지</p></div>
    </div>
    <section class="member-activity-section"><h2>진행 중인 게임</h2>
      ${view.live.map(game=>activityGameCard(game,false)).join('') || '<p class="empty-state">진행 중인 게임이 없어요.</p>'}</section>
    <section class="member-activity-section"><div class="heading member-results-heading"><h2>종료된 게임 결과</h2>
      <form class="row" data-form="member-activity-date"><label>영업일<input type="date" name="period" value="${escapeHtml(view.day)}" required></label><button type="submit">조회</button></form>
    </div>
      ${view.closed.map(game=>activityGameCard(game,true)).join('') || '<p class="empty-state">종료된 게임이 없어요.</p>'}</section>`;
  }
  if(memberTab==='bingo' || memberTab==='missions'){
    const total=view.missions.filter(item=>item.completed).length;
    return `<div class="page-title heading"><h1>${label}</h1>
      <form class="row" data-form="member-activity-date"><label>조회 월<input type="month" name="period" value="${escapeHtml(view.month)}" required></label><button type="submit">조회</button></form>
    </div>
    ${view.highHand?`<section class="panel"><h2>오늘의 하이핸드</h2><p>${escapeHtml(view.highHand)}</p></section>`:''}
    ${view.missions.length?`<div class="panel member-progress">
        <div class="heading"><h2>내 달성 ${total} / ${view.missions.length}</h2><strong>받은 보상 ${points(view.earnedPoints)}</strong></div>
        <progress aria-label="미션 달성률" value="${total}" max="${view.missions.length}"></progress>
      </div>
      <section class="panel member-mission-board" data-program="${memberTab}">
        ${view.missions.map(item=>`<article data-completed="${item.completed}"><h3>${escapeHtml(item.title)}</h3>
          <p><span aria-hidden="true">${item.completed?'✓':'○'}</span> ${item.completed?'달성':'진행 중'}</p></article>`).join('')}
      </section>`:'<p class="empty-state">이 달에 등록된 미션이 없어요.</p>'}`;
  }
  if(memberTab==='stars'){
    return `<h1>별 미션</h1><div class="stats">
      ${stat('내 누적 별',format(view.mine.total)+'개')}${stat('보상에 쓸 수 있는 별',format(view.mine.available)+'개')}
    </div>
    <section class="panel"><h2>누적 별 랭킹</h2>
      ${memberRankList(view.ranking,row=>row.nickname,row=>format(row.total)+'개','아직 지급된 별이 없어요.')}</section>`;
  }
  return `<div class="page-title"><h1>주간랭킹</h1>
    <p>${transactionTime(view.startsAt)} ~ ${transactionTime(view.endsAt)} (KST)</p></div>
    <section class="panel"><h2>주간 TOP 10</h2>
      ${memberRankList(view.ranking,row=>row.nicknames.join(' · '),row=>format(row.score)+'점','집계된 경기 결과가 없어요.')}</section>`;
}

async function loadMemberActivity(tab,day=null){
  const sessionId=supabaseBackend.sessionId();
  let report=null;
  let records;
  if(tab!=='points'){
    try{
      if(tab==='records') records=await readMemberRecords();
      else report=await supabaseBackend.rpc('oceans_member_activity',{p_view:tab,p_day:day});
    }catch(error){
      if(error.code!=='PGRST202') throw error;
    }
  }
  if(!sessionId || sessionId!==supabaseBackend.sessionId()) throw new Error('다시 로그인해 주세요.');
  memberTab=tab;
  if(tab==='records') memberRecords=records;
  activityReport=report;
  message='';
  render();
}

function passwordResetForm(){
  return `<dialog class="panel member-password-panel" aria-labelledby="new-password-heading">
    <h1 id="new-password-heading">새 비밀번호 설정</h1>
    <p>새 비밀번호를 설정하면 회원 화면을 이용할 수 있습니다.</p>
    <p class="status" data-password-feedback role="status"></p>
    <form class="stack" data-form="member-password">
      <label>새 숫자 비밀번호<input name="password" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label>
      <label>새 비밀번호 확인<input name="confirmation" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="new-password" required></label>
      <button class="primary">비밀번호 변경</button>
      <button type="button" data-action="logout">로그아웃</button>
    </form>
  </dialog>`;
}

function render(){
  document.body.classList.toggle('member-shell',Boolean(memberId));
  header.innerHTML=`<div class="topbar">
    <span class="member-wordmark" aria-label="Oceans Pub">OCEANS<span aria-hidden="true">♦</span>PUB</span>
    <div class="account">
      <button type="button" data-action="install-member-app" ${hideMemberInstallButton()?'hidden':''}>앱 설치</button>
      ${memberId?`<div data-branch-picker></div><span class="member-account-name">${escapeHtml(memberName(memberId))}</span>
      <button data-action="refresh">새로고침</button><button data-action="logout">로그아웃</button>`:''}
    </div></div>`;
  app.innerHTML=`<p class="status" role="status">${escapeHtml(message)}</p>`+
    (passwordReset?passwordResetForm():memberId?(memberTab==='points'?'':memberNavigation())+memberActivity():loginPage({
      subtitle:'내 포인트와 게임 기록',title:'회원 로그인',nameLabel:'닉네임',
      passwordLabel:'숫자 비밀번호',numeric:true
    }));
  if(memberId) renderBranchPicker(header.querySelector('[data-branch-picker]'),data.branches);
  const dialog=app.querySelector('.member-password-panel');
  if(dialog){
    dialog.addEventListener('cancel',event=>event.preventDefault());
    dialog.showModal();
  }
}

async function showMember(snapshot){
  if(snapshot.passwordReset){
    passwordReset=true;
    memberId=null;
    message='';
    render();
    return;
  }
  const activeSession=supabaseBackend.sessionId();
  const id=snapshot.members[0]?.id;
  if(!id) throw new Error('등록된 회원을 찾을 수 없습니다.');
  const [ledger,records,tickets]=await Promise.all([
    supabaseBackend.rpc('oceans_ledger',{p_member:id}),
    readMemberRecords().catch(()=>null),
    snapshot.premiumTickets?supabaseBackend.rpc('oceans_ticket_history',{p_member:id}):[]
  ]);
  snapshot.ledger=ledger;
  snapshot.tickets=tickets;
  if(!activeSession || activeSession!==supabaseBackend.sessionId()) throw new Error('다시 로그인해 주세요.');
  data=snapshot;
  memberRecords=records;
  memberId=id;
  message='';
  render();
}

function resetMember(){
  memberId=null;
  passwordReset=false;
  ledgerKind='';
  memberTab='points';
  activityReport=null;
  memberRecords=null;
  recordsView='grade';
  recordsPeriod='month';
  recordsFilter='all';
  message='';
  render();
}

app.addEventListener('submit',event=>{
  event.preventDefault();
  const values=new FormData(event.target);
  if(event.target.dataset.form==='member-activity-date'){
    const period=values.get('period');
    return runRemote(()=>loadMemberActivity(memberTab,memberTab==='games'?period:period+'-01'));
  }
  if(event.target.dataset.form==='member-password'){
    return runRemote(async()=>{
      const password=values.get('password');
      if(password!==values.get('confirmation')) throw new Error('새 비밀번호가 서로 일치하지 않습니다.');
      if(password==='000000') throw new Error('000000과 다른 새 비밀번호를 입력해 주세요.');
      await supabaseBackend.memberPassword({action:'change',password});
      supabaseBackend.logout();
      resetMember();
      message='비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.';
      render();
    },'비밀번호를 변경하는 중…');
  }
  return runRemote(async()=>{
    try{
      await showMember(await supabaseBackend.login(values.get('name'),values.get('password')));
    }catch(error){
      supabaseBackend.logout();
      throw error;
    }
  },'로그인하는 중…');
});

app.addEventListener('click',event=>{
  if(remotePending) return;
  const recordControl=event.target.closest('[data-record-view],[data-record-filter],[data-record-period]');
  if(memberId && recordControl){
    const {recordView,recordFilter,recordPeriod}=recordControl.dataset;
    if(recordView) recordsView=recordView;
    if(recordFilter) recordsFilter=recordFilter;
    if(recordPeriod) recordsPeriod=recordPeriod;
    memberTab='records';
    message='';
    render();
    const selector=recordView?`[data-record-view="${recordView}"]`:
      recordFilter?`[data-record-filter="${recordFilter}"]`:`[data-record-period="${recordPeriod}"]`;
    app.querySelector(selector)?.focus({preventScroll:true});
    return;
  }
  const menu=event.target.closest('[data-member-tab]');
  if(memberId && menu){
    const tab=menu.dataset.memberTab;
    if(tab===memberTab) return;
    return runRemote(async()=>{
      await loadMemberActivity(tab);
      app.querySelector(`[data-member-tab="${tab}"]`)?.focus({preventScroll:true});
    });
  }
  if(memberId && event.target.closest('[data-action="refresh"]')){
    return runRemote(()=>loadMemberActivity(memberTab));
  }
  if(!event.target.closest('[data-action="logout"]')) return;
  supabaseBackend.logout();
  resetMember();
});

header.addEventListener('click',event=>{
  if(event.target.closest('[data-action="install-member-app"]')) return void installMemberApp();
  if(remotePending) return;
  if(memberId && event.target.closest('[data-action="refresh"]')){
    if(memberTab!=='points'){
      const day=memberTab==='games'?activityReport?.day:activityReport?.month?activityReport.month+'-01':null;
      return runRemote(()=>loadMemberActivity(memberTab,day));
    }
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
  const history=app.querySelector('#full-point-history');
  if(history) history.open=true;
  app.querySelector('[data-ledger-filter]')?.focus();
});

supabaseBackend.onSessionEnded(resetMember);
render();
if(supabaseBackend.hasSession()){
  void runRemote(async()=>showMember(await supabaseBackend.restore()),'로그인 상태를 확인하는 중…');
}
