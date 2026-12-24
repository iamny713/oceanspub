'use strict';

let snapshot=null;
let pendingOpen=null;
let entryMembers=[];
const entryRequests=new Map();
const entryKinds={buy:'바인',rebuy:'리바인',reentry:'리엔트리'};

let playerFilterGame=null;
let playerQuery='';
let onlyUnranked=false;

function filterDealerPlayers(){
  const search=app.querySelector('[data-dealer-player-search]');
  if(!search) return;
  const query=playerQuery.trim().normalize('NFC').toLowerCase();
  let visible=0;
  for(const row of app.querySelectorAll('.dealer-players li')){
    row.hidden=(onlyUnranked && row.dataset.unranked==='false') ||
      !row.dataset.nickname.normalize('NFC').toLowerCase().includes(query);
    if(!row.hidden) visible++;
  }
  app.querySelector('[data-dealer-empty-filter]').hidden=visible>0;
}

function gameLabel(game){
  return gameTitle({...game,no:game.id});
}

function playerRows(game){
  return game.players.map(player=>`<li data-nickname="${escapeHtml(player.nickname)}" data-unranked="${player.rank===null || player.prize===null}">
    <div><strong>${escapeHtml(player.nickname)}</strong>
      <span class="dealer-result">${player.rank===null?'순위 미입력':`${player.rank}위 · ${resultPrizeLabel(player)}`}</span>
      ${player.entries?`<div class="dealer-entry-counts">${Object.entries(entryKinds).map(([kind,label])=>
        `<span>${label} <strong>${format(player.entries[kind])}회</strong></span>`).join('')}</div>`:''}
    </div>
    <button type="button" data-player="${escapeHtml(player.id)}" aria-label="${escapeHtml(player.nickname)} ${player.rank===null?'순위 입력':'결과 수정'}">${player.rank===null?'순위 입력':'수정'}</button>
  </li>`).join('');
}

function renderDealer(keepDialog=false){
  const previousScroll=window.scrollY;
  header.innerHTML=`<div class="topbar dealer-top"><span class="dealer-brand">OCEANS <b>♦</b> PUB</span>
    ${snapshot?'<div class="dealer-tools"><button type="button" data-dealer="refresh">새로고침</button><button type="button" data-dealer="logout">로그아웃</button></div>':''}</div>`;
  const status=`<p class="status" role="status">${escapeHtml(message)}</p>`;
  if(!snapshot){
    app.innerHTML=status+loginPage({title:'딜러 로그인',subtitle:'진행할 게임을 열고 참가자 결과를 기록하세요.',nameLabel:'딜러 이메일',passwordLabel:'비밀번호'});
    return;
  }
  const game=snapshot.games[0];
  if(playerFilterGame!==game?.id){
    playerFilterGame=game?.id;
    playerQuery='';
    onlyUnranked=false;
  }
  const otherBranch=snapshot.activeBranch && snapshot.activeBranch!==supabaseBackend.branch;
  const ready=Boolean(game?.players.length && game.players.every(player=>player.rank!==null && player.prize!==null));
  const content=status+`<div class="dealer-heading"><div><h1>내 게임</h1><p>${escapeHtml(snapshot.dealerName ?? '딜러')}</p></div>
    ${snapshot.dealerName && !snapshot.activeBranch && snapshot.templates.length?'<button type="button" class="primary" data-dealer="open">게임 등록</button>':''}</div>
    <section class="panel dealer-games">
    ${game?`<h2>${escapeHtml(gameLabel(game))}</h2>
      ${game.buyIn!==undefined?`<div class="dealer-entry-bar">
        <p>기본 바이인 ${gameAmount(game.buyIn,game.buyCurrency)} · 엔트리 ${game.entriesUsed} / ${game.entryLimit ?? '무제한'}</p>
        <div class="row"><button type="button" class="primary" data-dealer="entry">바이인 등록</button>
        <button type="button" class="danger" data-dealer="cancel-game">게임 등록 취소</button></div>
      </div>`:''}
      <div class="dealer-participants"><h2>참가자</h2><span>입력 완료 ${game.players.filter(player=>player.rank!==null).length} / ${game.players.length}명</span></div>
      ${game.players.length?`<div class="row"><label>참가자 검색<input type="search" data-dealer-player-search value="${escapeHtml(playerQuery)}" placeholder="닉네임"></label>
        <label><input type="checkbox" class="compact-checkbox" data-dealer-only-unranked ${onlyUnranked?'checked':''}> 미입력만 보기</label></div>
        <ul class="dealer-players">${playerRows(game)}</ul>
        <p class="small" data-dealer-empty-filter hidden>조건에 맞는 참가자가 없습니다.</p>`:'<p class="empty-state">바이인을 등록하면 참가자가 여기에 표시됩니다.</p>'}
      <div class="dealer-handoff">
        <p>${ready?'결과를 관리자에게 전달합니다.':'모든 참가자의 순위와 프라이즈를 입력하면 완료할 수 있습니다.'}</p>
        <button type="button" class="primary" data-dealer="complete" ${ready?'':'disabled'}>관리자에게 전달</button>
      </div>`:
      otherBranch?`<p>다른 지점에 진행 중인 게임이 남아 있습니다. 관리자에게 확인을 요청해 주세요.</p>`:
      `<p class="empty-state">${!snapshot.dealerName?'관리자에게 딜러 이름 등록을 요청해 주세요.':
        snapshot.templates.length?'담당 게임이 없습니다. 게임을 등록해 주세요.':'관리자가 게임 종류를 등록하면 새 게임을 열 수 있습니다.'}</p>`}</section>`;
  if(keepDialog){
    app.querySelector('[data-dealer-content]').innerHTML=content;
  }else{
    app.innerHTML=`<div data-dealer-content>${content}</div>
      <dialog class="dealer-dialog" aria-labelledby="dealer-dialog-title"></dialog>`;
  }
  filterDealerPlayers();
  if(window.scrollY!==previousScroll) window.scrollTo({top:previousScroll,behavior:'instant'});
}

async function connectDealer(load){
  const next=await load();
  snapshot=next;
  message='';
  renderDealer();
}

function showDialog(title,body){
  const dialog=app.querySelector('dialog');
  dialog.innerHTML=`<div class="dealer-dialog-head"><h2 id="dealer-dialog-title">${title}</h2>
    <button type="button" data-dealer="close">닫기</button></div>
    <p class="status" role="status" data-result-feedback></p>${body}`;
  selectPicker?.enhanceWithin(dialog);
  dialog.oncancel=event=>{if(remotePending) event.preventDefault();};
  dialog.showModal();
}

function openGameDialog(){
  showDialog('새 게임 등록',`<form class="stack" data-form="new-game">
    <label>게임 종류<select name="template" data-searchable-select="게임 종류">${options(snapshot.templates.map(item=>[item.id,item.name]),'')}</select></label>
    <label>최대 엔트리<input name="limit" type="number" inputmode="numeric" min="1" max="2147483647" placeholder="비워두면 무제한" value="${snapshot.templates[0].entryLimit ?? ''}"></label>
    <button class="primary">게임 열기</button>
  </form>`);
}

function renderEntryMembers(form){
  const game=snapshot.games[0];
  const kind=form.elements.kind.value;
  const players=new Map(game.players.map(player=>[player.id,player]));
  const atLimit=kind!=='rebuy' && game.entryLimit!==null && game.entriesUsed>=game.entryLimit;
  const previous=form.elements.member.value;
  const choices=atLimit?[]:entryMembers.filter(member=>{
    const player=players.get(member.id);
    const eligible=kind==='buy'?!player:kind==='rebuy'?player?.rank===null:Boolean(player);
    return eligible;
  });
  form.elements.member.innerHTML=options([
    ['',atLimit?'남은 엔트리 없음':choices.length?'회원 선택':'등록 가능한 회원 없음'],
    ...choices.map(member=>[member.id,member.nickname])
  ],previous);
  form.elements.member.disabled=!choices.length;
  selectPicker?.sync(form.elements.member);
  form.querySelector('button[type="submit"]').disabled=!choices.length;
  form.querySelector('[data-entry-label]').textContent=entryKinds[kind]+' 등록';
}

async function openEntryDialog(game){
  const active=supabaseBackend.sessionId();
  entryMembers=await supabaseBackend.rpc('oceans_dealer_entry_members',{p_game:game.id});
  if(active!==supabaseBackend.sessionId()) return;
  showDialog('바이인 등록',`<form class="stack" data-form="entry">
    <label>등록 유형<select name="kind">${options(Object.entries(entryKinds),'buy')}</select></label>
    <label><span id="dealer-entry-member-label">회원</span><select name="member" data-searchable-select="회원" data-search-placeholder="닉네임 검색" aria-labelledby="dealer-entry-member-label" required></select></label>
    <p>${game.buyIn===0?'무료 등록':`등록 시 ${gameAmount(game.buyIn,game.buyCurrency)} 차감`}</p>
    <button type="submit" class="primary" data-entry-label>바인 등록</button>
  </form>`);
  const form=app.querySelector('[data-form="entry"]');
  renderEntryMembers(form);
  if(selectPicker) selectPicker.focus(form.elements.member);
  else form.elements.member.focus();
}

async function saveEntry(values){
  const game=snapshot.games[0];
  const kind=values.get('kind');
  const member=values.get('member');
  const key=JSON.stringify([game.id,kind,member]);
  if(!entryRequests.has(key)) entryRequests.set(key,crypto.randomUUID());
  await supabaseBackend.rpc('oceans_register_game_entry',{
    p_game:game.id,p_member:member,p_kind:kind,p_request_id:entryRequests.get(key)
  });
  entryRequests.delete(key);
  if(!snapshot) return;
  const player=game.players.find(item=>item.id===member);
  if(kind==='buy') game.players.push({id:member,nickname:entryMembers.find(item=>item.id===member).nickname,rank:null,prize:null});
  if(kind==='reentry' && player) Object.assign(player,{rank:null,prize:null,prizeTickets:0});
  if(kind!=='rebuy') game.entriesUsed+=1;
  message=entryKinds[kind]+'을 등록했습니다.';
  try { await refreshDealer(); }
  catch { message+=' 최신 목록은 새로고침해 주세요.'; }
  if(!snapshot) return;
  const dialog=app.querySelector('dialog[open]');
  const form=dialog?.querySelector('[data-form="entry"]');
  if(!form || snapshot.games[0]?.id!==game.id){
    renderDealer();
    return;
  }
  renderDealer(true);
  const feedback=dialog.querySelector('[data-result-feedback]');
  feedback.textContent=message;
  feedback.dataset.tone='success';
  form.elements.member.value='';
  renderEntryMembers(form);
  if(selectPicker) selectPicker.focus(form.elements.member);
  else form.elements.member.focus();
}

function editPlayer(game,player){
  const used=new Set(game.players.filter(item=>item.id!==player.id).map(item=>item.rank));
  const available=Array.from({length:game.players.length},(_,i)=>game.players.length-i).filter(rank=>!used.has(rank));
  const rank=player.rank ?? available[0];
  showDialog(escapeHtml(player.nickname)+' · 결과 입력',`<form class="stack" data-form="result" data-player-id="${escapeHtml(player.id)}">
    <label>순위<select name="rank" data-searchable-select="순위" required>${options(available.map(item=>[item,item+'위']),rank)}</select></label>
    ${prizeFields(snapshot.combinedPrizes,player.rank===null?game.rules[rank-1]:player)}
    <button class="primary">결과 저장</button>
    ${player.rank===null?'':'<button type="button" data-dealer="undo">순위 입력 취소</button>'}
  </form>`);
}

async function refreshDealer(){
  const active=supabaseBackend.sessionId();
  const next=await supabaseBackend.rpc('oceans_dealer_snapshot');
  if(active===supabaseBackend.sessionId()) snapshot=next;
}

async function saveResult(form,undo=false){
  const game=snapshot.games[0];
  const player=game.players.find(item=>item.id===form.dataset.playerId);
  const rank=undo?null:Number(form.elements.rank.value);
  const prize=undo?null:Number(form.elements.prize.value);
  const prizeTickets=undo?0:Number(form.elements.prizeTickets?.value ?? 0);
  const combined=!undo && Boolean(form.elements.prizeTickets);
  await supabaseBackend.rpc(combined?'oceans_game_command_with_prizes':'oceans_game_command',{
    ...(combined?{p_prize_tickets:prizeTickets}:{}),
    p_action:undo?'undo_out':'out',p_game:game.id,p_member:player.id,p_rank:rank,p_prize:prize,
    p_request_id:game.settlementEditId
  });
  if(!snapshot) return;
  Object.assign(player,{rank,prize,prizeTickets,prizeCurrency:'points'});
  await updateAfterWrite(undo?'순위 입력을 취소했습니다.':'결과를 저장했습니다.');
  Array.from(app.querySelectorAll('[data-player]')).find(button=>button.dataset.player===player.id)?.focus();
}

async function updateAfterWrite(status){
  message=status;
  try { await refreshDealer(); }
  catch { message+=' 최신 목록은 새로고침해 주세요.'; }
  if(snapshot) renderDealer();
}

document.addEventListener('click',event=>{
  if(remotePending) return;
  const playerButton=event.target.closest('[data-player]');
  const game=snapshot?.games[0];
  if(playerButton && game) return editPlayer(game,game.players.find(item=>item.id===playerButton.dataset.player));
  switch(event.target.closest('[data-dealer]')?.dataset.dealer){
    case 'entry': return runRemote(()=>openEntryDialog(game),'회원 목록을 불러오는 중…');
    case 'open': return openGameDialog();
    case 'cancel-game': return game && showDialog('게임 등록 취소',`<form class="stack" data-form="cancel-game">
      <input type="hidden" name="game" value="${escapeHtml(game.id)}">
      <p><strong>${escapeHtml(gameLabel(game))}</strong> 등록을 취소할까요?</p>
      <p>참가자에게 실제 차감된 포인트나 티켓은 반환됩니다.</p>
      <button type="submit" class="danger">등록 취소 확정</button>
    </form>`);
    case 'complete': return showDialog('입력 완료',`<form class="stack" data-form="complete">
      <p>저장한 결과를 관리자에게 전달합니다. 이후 정산과 수정은 관리자 화면에서 진행합니다.</p>
      <button class="primary">관리자에게 전달</button>
    </form>`);
    case 'close': return app.querySelector('dialog').close();
    case 'logout': supabaseBackend.logout(); return resetDealer();
    case 'refresh': return runRemote(async()=>{await refreshDealer();message='';renderDealer();});
    case 'undo': return runRemote(()=>saveResult(app.querySelector('dialog form'),true),'순위 입력을 취소하는 중…');
  }
});

app.addEventListener('input',event=>{
  if(!event.target.matches('[data-dealer-player-search]')) return;
  playerQuery=event.target.value;
  filterDealerPlayers();
});

app.addEventListener('change',event=>{
  const field=event.target;
  if(field.matches('[data-dealer-only-unranked]')){
    onlyUnranked=field.checked;
    filterDealerPlayers();
  }else if(field.name==='kind' && field.form?.dataset.form==='entry'){
    renderEntryMembers(field.form);
  }else if(field.name==='template' && field.form?.dataset.form==='new-game'){
    field.form.elements.limit.value=snapshot.templates.find(item=>item.id===field.value).entryLimit ?? '';
  }else if(field.name==='rank' && field.form?.dataset.form==='result'){
    const game=snapshot.games[0];
    const player=game.players.find(item=>item.id===field.form.dataset.playerId);
    const rank=Number(field.value);
    const rule=game.rules[rank-1];
    const defaults=prizeAmounts(player.rank===rank?player:rule);
    field.form.elements.prize.value=defaults.points;
    if(field.form.elements.prizeTickets) field.form.elements.prizeTickets.value=defaults.tickets;
  }
});

app.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target;
  const values=new FormData(form);
  if(form.dataset.form==='login'){
    return runRemote(()=>connectDealer(()=>supabaseBackend.login(values.get('name'),values.get('password'))),'로그인하는 중…');
  }
  if(form.dataset.form==='entry') return runRemote(()=>saveEntry(values),'바이인을 등록하는 중…');
  if(form.dataset.form==='cancel-game'){
    return runRemote(async()=>{
      await supabaseBackend.rpc('oceans_cancel_game',{p_game:values.get('game')});
      if(!snapshot) return;
      snapshot.games=[];
      snapshot.activeBranch=null;
      await updateAfterWrite('게임 등록을 취소했습니다.');
    },'게임 등록을 취소하는 중…');
  }
  if(form.dataset.form==='complete'){
    return runRemote(async()=>{
      const game=snapshot.games[0];
      await supabaseBackend.rpc('oceans_game_command',{
        p_action:'dealer_complete',p_game:game.id,p_request_id:game.settlementEditId
      });
      if(!snapshot) return;
      snapshot.games=[];
      snapshot.activeBranch=null;
      await updateAfterWrite('결과를 관리자에게 전달했습니다.');
    },'결과를 전달하는 중…');
  }
  if(form.dataset.form==='result') return runRemote(()=>saveResult(form),'결과를 저장하는 중…');
  if(form.dataset.form==='new-game'){
    return runRemote(async()=>{
      const template=values.get('template');
      const limit=values.get('limit')===''?null:Number(values.get('limit'));
      const key=JSON.stringify([template,limit]);
      if(pendingOpen?.key!==key) pendingOpen={key,id:crypto.randomUUID()};
      await supabaseBackend.rpc('oceans_open_game',{p_template:template,p_entry_limit:limit,p_request_id:pendingOpen.id});
      pendingOpen=null;
      if(!snapshot) return;
      await updateAfterWrite('게임을 등록했습니다.');
    },'게임을 등록하는 중…');
  }
});

function resetDealer(){
  snapshot=null;
  pendingOpen=null;
  entryMembers=[];
  entryRequests.clear();
  message='';
  renderDealer();
}

supabaseBackend.onSessionEnded(resetDealer);
renderDealer();
if(supabaseBackend.hasSession()) void runRemote(()=>connectDealer(supabaseBackend.restore));
