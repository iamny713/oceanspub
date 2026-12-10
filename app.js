'use strict';

const demoAccount={name:'manager',password:'123456'};
let session=null;
let tab='points';
let selectedMember=data.members[0].id;
const buyInValue=value=>`${points(value)} (${won(value)})`;
const liveGames=()=>data.games.filter(game=>!game.closed);
const adjustmentReasons={발급:['결제','미션 달성','운영 보상','기타'],회수:['오발급 정정','환불','기타']};
const memberOptions=selected=>options(data.members.map(member=>[
  member.id,`${member.name} · ${points(balance(member.id))}`
]),selected);

function pointPage(){
  const entries=data.ledger.filter(item=>item.member===selectedMember);
  return `<div class="page-title"><h1>포인트 관리</h1><p>회원별 포인트 잔액과 거래 내역을 확인하고, 발급 또는 회수를 처리합니다.</p></div>
    <div class="work-grid">
    <div>
    <section class="panel hero"><div class="heading">
      <div><h2>${escapeHtml(memberName(selectedMember))}</h2><p class="small">현재 사용 가능 잔액</p></div>
      <label>조회 회원<select data-member-filter>${options(data.members.map(member=>[member.id,member.name]),selectedMember)}</select></label>
    </div><div class="balance">${points(balance(selectedMember))}</div><p class="small">${won(balance(selectedMember))} 상당 · ${pointRate()}</p></section>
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
      ${data.templates.map(template=>`<h3>${escapeHtml(template.name)} · 바이인 ${buyInValue(template.buyIn)}</h3>
        ${table(['순위','점수','프라이즈'],template.rules.map((rule,index)=>[
          `${index+1}위`,format(rule.score),rule.prize===null?'아웃 시 입력':points(rule.prize)
        ]),'등록된 순위가 없습니다.')}`).join('')}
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
    바이인 ${buyInValue(game.buyIn)} · 참가 ${game.players.length}명</p>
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
    ${!game.closed?`<button type="button" data-action="finish" data-game="${game.no}"
      ${!game.players.length || open.length?'disabled':''}>게임 종료 · 포인트 지급</button>`:''}
  </section>`;
}

function gamePage(){
  const running=liveGames();
  const accepting=running.filter(game=>game.players.every(player=>player.rank===null));
  return `<div class="page-title"><h1>게임 진행</h1><p>게임을 열고 바이인과 순위를 기록한 뒤 프라이즈를 지급합니다.</p></div><div class="work-grid">
    <div>
    <section class="panel"><h2>게임 열기</h2>
      <form class="stack" data-form="open">
        <label>게임 종류<select name="template">${options(data.templates.map(item=>[
          item.id,`${item.name} · ${buyInValue(item.buyIn)}`
        ]))}</select></label>
        <button class="primary">새 게임 생성</button>
      </form>
    </section>
    <h2>진행 중인 게임</h2><div class="games">${running.map(gameCard).join('') || '<p class="small">진행 중인 게임이 없습니다.</p>'}</div>
    </div><section class="panel"><h2>바이인 등록</h2>
      ${accepting.length?`<form class="stack" data-form="buy">
        <label>회원<select name="member">${memberOptions()}</select></label>
        <label>게임 번호<select name="game">${options(accepting.map(game=>[
          game.no,`#${game.no} ${game.name} · ${buyInValue(game.buyIn)}`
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
      ['points','포인트 관리'],['games','게임 진행'],['templates','게임 종류'],['members','회원 관리']
    ].map(([id,label])=>`<button data-action="tab" data-tab="${id}" aria-current="${tab===id}">${label}</button>`).join('')}</nav>
      <div class="account"><span>관리자</span><button data-action="logout">로그아웃</button></div>`:''}</div>`;
  app.innerHTML=`<p class="status" role="status">${escapeHtml(message)}</p>`+
    (!session?loginPage({subtitle:'회원 · 포인트 · 게임 운영',title:'관리자 로그인',nameLabel:'직원 계정',passwordLabel:'비밀번호',demo:`${demoAccount.name} / ${demoAccount.password}`}):
      ({games:gamePage,templates:templatePage,points:pointPage,members:memberAdmin})[tab]());
  app.querySelectorAll('[data-form="out"]').forEach(showPrizeFields);
}

function positiveInteger(value,allowZero=false){
  return value!==null && String(value).trim()!=='' &&
    Number.isSafeInteger(Number(value)) && Number(value)>=(allowZero?0:1);
}
function record(member,kind,amount,reason,game=null){
  data.ledger.push({member,kind,amount,reason,game,at:new Date().toISOString()});
}
function save(text){
  localStorage.setItem(storageKey,JSON.stringify(data));
  message=text;
  render();
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]');
  if(!button) return;
  const {action}=button.dataset;
  if(action==='logout'){session=null;ledgerKind='';message='';render();return;}
  if(session?.role!=='admin') return;
  if(action==='tab'){tab=button.dataset.tab;ledgerKind='';message='';render();}
  if(action==='member-detail'){selectedMember=button.dataset.id;render();}
  if(action==='add-rank'){
    const rules=document.querySelector('#rules');
    rules.insertAdjacentHTML('beforeend',ruleRow(rules.children.length+1));
  }
  if(action==='finish') updateData(()=>{
    data=load();
    const game=liveGames().find(item=>item.no===Number(button.dataset.game));
    if(!game || !game.players.length || game.players.some(player=>player.rank===null)){
      return fail('모든 참가자의 순위와 프라이즈를 확정한 뒤 종료하세요.');
    }
    for(const player of game.players){
      if(player.prize>0) record(player.member,'지급',player.prize,
        `#${game.no} ${game.name} ${player.rank}위`,game.no);
    }
    game.closed=true;
    game.closedAt=new Date().toISOString();
    save(`#${game.no} 게임을 종료하고 프라이즈를 지급했습니다.`);
  });
});

app.addEventListener('change',event=>{
  if(event.target.matches('[data-member-filter]')){
    selectedMember=event.target.value;
    render();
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

function updateData(change){
  if(navigator.locks){
    navigator.locks.request(storageKey,change).catch(()=>fail('기록을 저장하지 못했습니다. 다시 시도해 주세요.'));
  }else{
    try { change(); }
    catch { fail('기록을 저장하지 못했습니다. 다시 시도해 주세요.'); }
  }
}

app.addEventListener('submit',event=>{
  event.preventDefault();
  const mode=event.target.dataset.form;
  const values=new FormData(event.target);
  if(mode==='login') submitForm(mode,values);
  else if(session?.role==='admin') updateData(()=>submitForm(mode,values));
});

function submitForm(mode,values){
  const get=name=>values.get(name);
  data=load();

  if(mode==='login'){
    const name=get('name').trim();
    const password=get('password');
    if(name!==demoAccount.name || password!==demoAccount.password) return fail('계정 또는 비밀번호를 확인해 주세요.');
    session={role:'admin'};
    tab='points';
    message='';
    render();
    return;
  }
  if(session?.role!=='admin') return;

  if(mode==='adjust'){
    const id=get('member');
    const amount=Number(get('amount'));
    const kind=get('kind');
    if(!memberName(id) || !positiveInteger(get('amount')) || !adjustmentReasons[kind]?.includes(get('reason'))){
      return fail('회원, 사유, 양의 포인트를 입력해 주세요.');
    }
    if(kind==='회수' && balance(id)<amount) return fail('회원 잔액을 초과해 회수할 수 없습니다.');
    record(id,kind,kind==='회수'?-amount:amount,get('reason'));
    selectedMember=id;
    ledgerKind='';
    save(`${memberName(id)} 회원의 포인트를 ${kind}했습니다.`);
  }

  if(mode==='template'){
    const name=get('name').trim();
    if(!name || data.templates.some(item=>item.name===name)){
      return fail('기존과 다른 게임 이름을 입력해 주세요.');
    }
    const scores=values.getAll('score');
    const prizes=values.getAll('prize');
    if(!positiveInteger(get('buyIn'),true) || scores.some(value=>value.trim()==='' || !Number.isSafeInteger(Number(value))) ||
        prizes.some(value=>value!=='' && !positiveInteger(value,true))){
      return fail('점수는 정수, 바이인과 프라이즈는 0 이상의 정수를 입력해 주세요.');
    }
    data.templates.push({
      id:`template-${Date.now()}`,name,buyIn:Number(get('buyIn')),
      rules:scores.map((score,index)=>({score:Number(score),prize:prizes[index]===''?null:Number(prizes[index])}))
    });
    save('게임 종류를 등록했습니다.');
  }

  if(mode==='open'){
    const template=data.templates.find(item=>item.id===get('template'));
    if(!template) return fail('게임 종류를 선택해 주세요.');
    const game={...structuredClone(template),no:data.nextGame++,closed:false,players:[]};
    data.games.push(game);
    save(`#${game.no} ${game.name} 게임을 생성했습니다.`);
  }

  if(mode==='buy'){
    const game=liveGames().find(item=>item.no===Number(get('game')));
    const id=get('member');
    if(!game || !memberName(id)) return fail('진행 중인 게임과 회원을 선택해 주세요.');
    if(game.players.some(player=>player.member===id)) return fail('이미 참가한 회원입니다.');
    if(game.players.some(player=>player.rank!==null)) return fail('아웃 기록이 시작되어 참가를 마감했습니다.');
    if(balance(id)<game.buyIn) return fail('바이인에 필요한 포인트가 부족합니다.');
    game.players.push({member:id,rank:null,score:null,prize:null});
    if(game.buyIn>0) record(id,'차감',-game.buyIn,`#${game.no} ${game.name} 바이인`,game.no);
    save(`${memberName(id)} 회원의 참가를 등록했습니다.`);
  }

  if(mode==='out'){
    const game=liveGames().find(item=>item.no===Number(get('game')));
    const player=game?.players.find(item=>item.member===get('member') && item.rank===null);
    const rank=Number(get('rank'));
    if(!player || !positiveInteger(get('rank')) || rank>game.players.length ||
        game.players.some(item=>item.rank===rank)) return fail('참가 회원과 사용 가능한 순위를 골라 주세요.');
    const rule=game.rules[rank-1];
    const prize=rule?.prize ?? (positiveInteger(get('prize'),true)?Number(get('prize')):null);
    if(prize===null) return fail('프라이즈를 입력해 주세요. 지급이 없으면 0을 입력합니다.');
    Object.assign(player,{rank,score:rule?.score ?? 0,prize});
    save(`${memberName(player.member)} 회원의 ${rank}위를 확정했습니다. 프라이즈는 종료 시 지급됩니다.`);
  }
}

window.addEventListener('storage',event=>{
  if(event.key===storageKey && session){data=load();render();}
});

render();
