'use strict';

let session=null;
let tab='points';
let selectedMember=data.members[0]?.id;
const pendingRequests=new Map();
const liveGames=()=>data.games.filter(game=>!game.closed);
const adjustmentReasons={발급:['결제','미션 달성','운영 보상','기타'],회수:['오발급 정정','환불','기타']};
const memberOptions=selected=>options(data.members.map(member=>[
  member.id,`${member.name} · ${points(balance(member.id))}`
]),selected);

function pointPage(){
  if(!data.members.length) return `<h1>포인트 관리</h1><p>계정 발급 메뉴에서 회원을 먼저 등록해 주세요.</p>`;
  const entries=data.ledger.filter(item=>item.member===selectedMember);
  return `<div class="page-title"><h1>포인트 관리</h1><p>회원별 포인트 잔액과 거래 내역을 확인하고, 발급 또는 회수를 처리합니다.</p></div>
    <div class="work-grid">
    <div>
    <section class="panel hero"><div class="heading">
      <div><h2>${escapeHtml(memberName(selectedMember))}</h2><p class="small">현재 사용 가능 잔액</p></div>
      <label>조회 회원<select data-member-filter>${options(data.members.map(member=>[member.id,member.name]),selectedMember)}</select></label>
    </div><div class="balance">${points(balance(selectedMember))}</div></section>
    <div class="stats four">${pointKinds.map(kind=>stat('누적 '+kind,points(Math.abs(
      entries.filter(item=>item.kind===kind).reduce((sum,item)=>sum+item.amount,0)
    )))).join('')}</div>
    <section class="panel"><div class="heading"><h2>포인트 이력</h2>${ledgerFilter()}</div>${ledgerView(selectedMember)}</section>
    </div>
    <section class="panel"><h2>포인트 발급 · 회수</h2>
      <form class="stack" data-form="adjust">
        <label>회원<select name="member">${memberOptions(selectedMember)}</select></label>
        <label>처리 구분<select name="kind"><option>발급</option><option>회수</option></select></label>
        <label>포인트<input name="amount" type="number" min="1" step="1" required placeholder="포인트 입력"></label>
        <label>사유<select name="reason" required>${reasonOptions('발급')}</select></label>
        <button class="primary">포인트 처리</button>
      </form>
    </section>
  </div>`;
}

function reasonOptions(kind){
  return options([['','사유 선택'],...adjustmentReasons[kind].map(reason=>[reason,reason])]);
}

function ruleRow(rank){
  return `<div class="rules"><strong>${rank}위</strong>
    <label>순위 점수<input name="score" type="number" step="1" value="0" required></label>
    <label>기본 프라이즈 P<input name="prize" type="number" min="0" step="1" placeholder="미설정"></label>
  </div>`;
}

function templatePage(){
  return `<h1>게임 종류</h1><div class="grid">
    <section class="panel"><h2>게임 템플릿 등록</h2>
      <form class="stack" data-form="template">
        <label>게임 이름<input name="name" maxlength="30" required></label>
        <label>바이인 P<input name="buyIn" type="number" min="0" step="1" required></label>
        <div id="rules" class="stack">${ruleRow(1)}${ruleRow(2)}</div>
        <p class="small">기본 프라이즈를 비우면 아웃을 기록할 때 입력합니다. 프라이즈가 없으면 0을 입력합니다.</p>
        <div class="row"><button type="button" data-action="add-rank">순위 추가</button>
        <button class="primary">템플릿 저장</button></div>
      </form>
    </section>
    <section class="panel"><h2>등록된 게임 종류</h2>
      ${data.templates.map(template=>`<div class="heading"><h3>${escapeHtml(template.name)} · 바이인 ${points(template.buyIn)}</h3>
        <button type="button" class="danger" data-action="archive-template" data-template="${escapeHtml(template.id)}">종류 삭제</button></div>
        ${table(['순위','점수','프라이즈'],template.rules.map((rule,index)=>[
          `${index+1}위`,format(rule.score),rule.prize===null?'아웃 시 입력':points(rule.prize)
        ]),'등록된 순위가 없습니다.')}`).join('') || '<p class="small">등록된 게임 종류가 없습니다.</p>'}
    </section>
  </div>`;
}

function gameCard(game){
  const open=game.players.filter(player=>player.rank===null);
  const taken=new Set(game.players.filter(player=>player.rank!==null).map(player=>player.rank));
  const ranks=game.players.map((_,index)=>index+1).filter(rank=>!taken.has(rank));
  return `<section class="panel">
    <h2>#${game.no} ${escapeHtml(game.name)}</h2>
    <p><span class="badge">${game.closed?'종료':game.players.length?'진행 중':'참가 접수'}</span>
    바이인 ${points(game.buyIn)} · 참가 ${game.players.length}명</p>
    ${table(['회원','상태','순위','프라이즈'],game.players.map(player=>[
      escapeHtml(memberName(player.member)),player.rank===null?'참가 중':'아웃 기록',
      player.rank===null?'—':`${player.rank}위`,
      player.prize===null?'—':points(player.prize)
    ]),'참가 회원을 등록해 주세요.')}
    ${!game.closed && open.length?`<form class="stack" data-form="out">
      <input type="hidden" name="game" value="${game.no}">
      <label>아웃 회원<select name="member">${options(open.map(player=>[
        player.member,memberName(player.member)
      ]))}</select></label>
      <label>확정 순위<select name="rank">${options(ranks.map(rank=>[rank,`${rank}위`]),ranks.at(-1))}</select></label>
      <label>프라이즈 P<input name="prize" type="number" min="0" step="1" placeholder="템플릿 값 확인"></label>
      <small data-prize-note></small>
      <button class="primary">아웃 기록</button>
    </form>`:''}
    ${!game.closed?`<div class="row game-actions">
      <button type="button" data-action="finish" data-game="${game.no}"
        ${!game.players.length || open.length?'disabled':''}>게임 종료 · 포인트 지급</button>
      <button type="button" class="danger" data-action="cancel-game" data-game="${game.no}">게임 삭제</button>
    </div>`:''}
  </section>`;
}

function gamePage(){
  const running=liveGames();
  const accepting=running.filter(game=>game.players.every(player=>player.rank===null));
  return `<div class="page-title"><h1>게임 진행</h1><p>게임을 열고 바이인과 순위를 기록한 뒤 프라이즈를 지급합니다.</p></div><div class="work-grid">
    <div>
    <section class="panel"><h2>게임 열기</h2>
      ${data.templates.length?`<form class="stack" data-form="open">
        <label>게임 종류<select name="template">${options(data.templates.map(item=>[
          item.id,`${item.name} · ${points(item.buyIn)}`
        ]))}</select></label>
        <button class="primary">새 게임 생성</button>
      </form>`:'<p>등록된 게임 종류가 없습니다.</p><button type="button" data-action="tab" data-tab="templates">게임 종류 등록</button>'}
    </section>
    <h2>진행 중인 게임</h2><div class="games">${running.map(gameCard).join('') || '<p class="small">진행 중인 게임이 없습니다.</p>'}</div>
    </div><section class="panel"><h2>바이인 등록</h2>
      ${accepting.length?`<form class="stack" data-form="buy">
        <label>회원<select name="member">${memberOptions()}</select></label>
        <label>게임 번호<select name="game">${options(accepting.map(game=>[
          game.no,`#${game.no} ${game.name} · ${points(game.buyIn)}`
        ]))}</select></label><button class="primary">등록하고 포인트 차감</button>
      </form>`:'<p class="small">참가 접수 중인 게임이 없습니다.</p>'}
    </section>
  </div>
  <h2>종료된 게임</h2><div class="grid">${data.games.filter(game=>game.closed)
    .slice().reverse().map(gameCard).join('') || '<p class="small">종료된 게임이 없습니다.</p>'}</div>`;
}

function memberAdmin(){
  return `<h1>회원 관리</h1><section class="panel"><h2>회원별 잔액과 성적</h2>
    ${table(['닉네임','포인트','종료 경기','우승','순위 점수','상세'],data.members.map(member=>{
      const results=finishedResults(member.id);
      return [escapeHtml(member.name),points(balance(member.id)),results.length,
        results.filter(({player})=>player.rank===1).length,
        results.reduce((sum,{player})=>sum+player.score,0),
        `<button type="button" data-action="member-detail" data-id="${member.id}">보기</button>`];
    }),'등록된 회원이 없습니다.')}
  </section><div class="grid">
    <section class="panel"><h2>${escapeHtml(memberName(selectedMember))} · 경기 결과</h2>${gameResults(selectedMember)}</section>
    <section class="panel"><div class="heading"><h2>포인트 이력</h2>${ledgerFilter()}</div>${ledgerView(selectedMember)}</section>
  </div>`;
}

function accountPage(){
  return `<h1>계정 발급</h1><section class="panel">
    <form class="stack" data-form="issue-account">
      <label>계정 유형<select name="role"><option value="member">회원</option><option value="admin">관리자</option></select></label>
      <label><span data-account-name>닉네임</span><input name="name" maxlength="40" autocomplete="off" required></label>
      <label><span data-account-password>6자리 숫자 비밀번호</span>
        <input name="password" type="password" inputmode="numeric" pattern="[0-9]{6}" autocomplete="new-password" required></label>
      <button class="primary">계정 발급</button>
    </form>
  </section>`;
}

function setAccountFields(form){
  const isMember=form.elements.role.value==='member';
  form.querySelector('[data-account-name]').textContent=isMember?'닉네임':'관리자 이메일';
  form.querySelector('[data-account-password]').textContent=isMember?'6자리 숫자 비밀번호':'비밀번호 (12자 이상)';
  const name=form.elements.name;
  const password=form.elements.password;
  name.type=isMember?'text':'email';
  name.maxLength=isMember?40:254;
  password.minLength=isMember?6:12;
  password.maxLength=isMember?6:72;
  password.inputMode=isMember?'numeric':'text';
  if(isMember) password.pattern='[0-9]{6}';
  else password.removeAttribute('pattern');
  name.value='';
  password.value='';
}

async function applySnapshot(next,member=selectedMember){
  const activeSession=supabaseBackend.sessionId();
  const id=next.members.some(item=>item.id===member)?member:next.members[0]?.id;
  if(id) next.ledger=await supabaseBackend.rpc('oceans_ledger',{p_member:id});
  if(!activeSession || activeSession!==supabaseBackend.sessionId()) throw new Error('다시 로그인해 주세요.');
  data=next;
  selectedMember=id;
}

async function refreshRemote(member=selectedMember){
  await applySnapshot(await supabaseBackend.rpc('oceans_snapshot'),member);
}

function resetAdmin(){
  session=null;
  pendingRequests.clear();
  selectedMember=undefined;
  ledgerKind='';
  message='';
  render();
}

async function signInAdmin(snapshot){
  await applySnapshot(snapshot);
  session={role:'admin'};
  tab='points';
  message='';
  render();
}

async function deleteGameItem(rpc,payload,collection,field,id,status){
  try{
    await supabaseBackend.rpc(rpc,payload);
  }catch(error){
    if(error.code==='PGRST202') throw new Error('Supabase에 게임 삭제 DB 업데이트를 먼저 적용해 주세요.');
    throw error;
  }
  message=status;
  // Remove stale actions even if the next fetch fails after a successful write.
  data[collection]=data[collection].filter(item=>item[field]!==id);
  try { await refreshRemote(); }
  catch { message+=' 최신 내역은 새로고침 후 확인해 주세요.'; }
  render();
}

async function retryableRpc(name,payload){
  const draft=JSON.stringify([name,payload]);
  if(!pendingRequests.has(draft)) pendingRequests.set(draft,crypto.randomUUID());
  try{
    const result=await supabaseBackend.rpc(name,{...payload,p_request_id:pendingRequests.get(draft)});
    pendingRequests.delete(draft);
    return result;
  }catch(error){
    // An HTTP error confirms rejection. A lost response can hide a committed write.
    if(error.status && error.status < 500) pendingRequests.delete(draft);
    throw error;
  }
}

async function remoteSubmit(mode,values){
  const get=name=>values.get(name);
  if(mode==='login'){
    try{
      await signInAdmin(await supabaseBackend.login(get('name'),get('password')));
    }catch(error){
      supabaseBackend.logout();
      throw error;
    }
    return;
  }
  if(!session) return;
  let nextMember=selectedMember;
  let status='게임 변경 사항을 저장했습니다.';
  if(mode==='issue-account'){
    const issued=await supabaseBackend.issueAccount({role:get('role'),name:get('name'),password:get('password')});
    status=`${issued.name} ${issued.role==='admin'?'관리자':'회원'} 계정을 발급했습니다.`;
  }else if(mode==='adjust'){
    const kind=get('kind');
    if(!positiveInteger(get('amount')) || !adjustmentReasons[kind]?.includes(get('reason'))){
      throw new Error('회원, 사유, 양의 포인트를 입력해 주세요.');
    }
    const payload={p_member_id:get('member'),p_kind:kind==='회수'?'revoke':'issue',
      p_points:Number(get('amount')),p_reason:get('reason')};
    await retryableRpc('adjust_member_points',payload);
    nextMember=payload.p_member_id;
    status='포인트를 처리했습니다.';
  }else{
    const payload={p_action:mode};
    if(mode==='template'){
      const prizes=values.getAll('prize');
      Object.assign(payload,{p_name:get('name'),p_buy_in:Number(get('buyIn')),
        p_rules:values.getAll('score').map((score,index)=>({score:Number(score),prize:prizes[index]===''?null:Number(prizes[index])}))});
    }
    if(mode==='open') payload.p_template=get('template');
    if(get('game')) payload.p_game=get('game');
    if(get('member')) payload.p_member=get('member');
    if(mode==='out'){
      payload.p_rank=Number(get('rank'));
      payload.p_prize=get('prize')===''?null:Number(get('prize'));
    }
    if(mode==='open') await retryableRpc('oceans_game_command',payload);
    else await supabaseBackend.rpc('oceans_game_command',payload);
  }
  // The write has completed. Clear the form even if the follow-up read fails.
  message=status;
  try { await refreshRemote(nextMember); }
  catch { message+= ' 목록을 갱신하려면 새로고침 버튼을 눌러 주세요.'; }
  ledgerKind='';
  render();
}

function showPrizeFields(form){
  const game=data.games.find(item=>item.no===Number(form.elements.game.value));
  const prize=game.rules[Number(form.elements.rank.value)-1]?.prize ?? null;
  form.elements.prize.readOnly=prize!==null;
  form.elements.prize.required=prize===null;
  form.elements.prize.value=prize ?? '';
  form.querySelector('[data-prize-note]').textContent=prize===null
    ?'기본 프라이즈가 없습니다. 지급할 포인트를 입력해 주세요.'
    :'템플릿 기본 프라이즈입니다. 실제 지급은 게임 종료 시 처리됩니다.';
}

function render(){
  header.innerHTML=`<div class="topbar"><span class="brand">OCEANS <span>PUB</span></span>
    ${session?`<nav aria-label="주 메뉴">${[
      ['points','포인트 관리'],['games','게임 진행'],['templates','게임 종류'],['members','회원 관리'],['accounts','계정 발급']
    ].map(([id,label])=>`<button data-action="tab" data-tab="${id}" aria-current="${tab===id}">${label}</button>`).join('')}</nav>
      <div class="account"><span>관리자</span><button data-action="refresh">새로고침</button><button data-action="logout">로그아웃</button></div>`:''}</div>`;
  app.innerHTML=`<p class="status" role="status">${escapeHtml(message)}</p>`+
    (!session?loginPage({subtitle:'회원 · 포인트 · 게임 운영',title:'관리자 로그인',nameLabel:'관리자 이메일',passwordLabel:'비밀번호'}):
      ({games:gamePage,templates:templatePage,points:pointPage,members:memberAdmin,accounts:accountPage})[tab]());
  app.querySelectorAll('[data-form="out"]').forEach(showPrizeFields);
}

function positiveInteger(value,allowZero=false){
  return value!==null && String(value).trim()!=='' &&
    Number.isSafeInteger(Number(value)) && Number(value)>=(allowZero?0:1);
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]');
  if(!button) return;
  const {action}=button.dataset;
  if(remotePending) return;
  if(action==='logout'){supabaseBackend.logout();resetAdmin();return;}
  if(session?.role!=='admin') return;
  if(action==='tab'){tab=button.dataset.tab;ledgerKind='';message='';render();}
  if(action==='refresh'){
    return runRemote(async()=>{await refreshRemote();message='';render();});
  }
  if(action==='member-detail'){
    return runRemote(async()=>{await refreshRemote(button.dataset.id);render();});
  }
  if(action==='cancel-game'){
    const game=liveGames().find(item=>item.no===Number(button.dataset.game));
    if(!game) return;
    const refund=game.buyIn>0 && game.players.length?' 참가자의 바이인은 반환됩니다.':'';
    if(!window.confirm(`#${game.no} ${game.name} 게임을 삭제할까요?${refund}`)) return;
    return runRemote(()=>deleteGameItem('oceans_cancel_game',{p_game:game.no},'games','no',
      game.no,`#${game.no} 게임을 삭제했습니다.`),'게임을 삭제하는 중…');
  }
  if(action==='archive-template'){
    const template=data.templates.find(item=>item.id===button.dataset.template);
    if(!template || !window.confirm(`${template.name} 종류를 삭제할까요? 기존 게임 기록은 보존됩니다.`)) return;
    return runRemote(()=>deleteGameItem('oceans_archive_template',{p_template:template.id},'templates','id',
      template.id,`${template.name} 종류를 삭제했습니다.`),'게임 종류를 삭제하는 중…');
  }
  if(action==='finish'){
    const values=new FormData();
    values.set('game',button.dataset.game);
    return runRemote(()=>remoteSubmit('finish',values),'게임을 정산하는 중…');
  }
  if(action==='add-rank'){
    const rules=document.querySelector('#rules');
    rules.insertAdjacentHTML('beforeend',ruleRow(rules.children.length+1));
  }

});

app.addEventListener('change',event=>{
  if(event.target.form?.dataset.form==='issue-account' && event.target.name==='role'){
    setAccountFields(event.target.form);
  }
  if(event.target.matches('[data-member-filter]')){
    const id=event.target.value;
    event.target.value=selectedMember;
    return runRemote(async()=>{await refreshRemote(id);render();});
  }
  if(event.target.matches('[data-ledger-filter]')){
    ledgerKind=event.target.value;
    render();
    app.querySelector('[data-ledger-filter]')?.focus();
  }
  if(event.target.name==='kind'){
    event.target.form.elements.reason.innerHTML=reasonOptions(event.target.value);
  }
  if(event.target.name==='rank') showPrizeFields(event.target.form);
});

app.addEventListener('submit',event=>{
  event.preventDefault();
  const mode=event.target.dataset.form;
  const values=new FormData(event.target);
  return runRemote(()=>remoteSubmit(mode,values),mode==='login'?'로그인하는 중…':'변경 내용을 저장하는 중…');
});

supabaseBackend.onSessionEnded(resetAdmin);
render();
if(supabaseBackend.hasSession()){
  void runRemote(async()=>signInAdmin(await supabaseBackend.restore()),'로그인 상태를 확인하는 중…');
}
