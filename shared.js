'use strict';

let data={members:[],ledger:[],templates:[],games:[],achievements:[]};
let ledgerKind='';
let message='';
const app=document.querySelector('#app');
const header=document.querySelector('#header');

const escapeHtml=value=>String(value ?? '').replace(/[&<>"']/g,
  char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const format=value=>value.toLocaleString('ko-KR');
const points=value=>`${format(value)} P`;
const ticketName='오션스 프리미엄 티켓';
const currencyOptions=[['points','포인트'],['ticket',ticketName]];
const gameAmount=(value,currency)=>currency==='ticket'?`티켓 ${format(value)}장`:points(value);
function prizeAmounts(result){
  return {
    points:result?.prizeCurrency==='ticket'?0:(result?.prize ?? 0),
    tickets:result?.prizeTickets ?? (result?.prizeCurrency==='ticket'?result.prize ?? 0:0)
  };
}
function prizeLabel(pointAmount,ticketAmount){
  return [pointAmount?points(pointAmount):'',ticketAmount?gameAmount(ticketAmount,'ticket'):''].filter(Boolean).join(' + ') || '0 P';
}
function resultPrizeLabel(result){
  const amounts=prizeAmounts(result);
  return prizeLabel(amounts.points,amounts.tickets);
}
function prizeFields(combined,defaults={},required=true){
  const amounts=prizeAmounts(defaults);
  const field=(name,label,value)=>`<label>${label}<input name="${name}" type="number" min="0" max="2147483647"
    step="1" inputmode="numeric" value="${value}" ${required?'required':'placeholder="0"'}></label>`;
  if(!combined) return field('prize','프라이즈 (P)',required?amounts.points:'');
  return `<fieldset class="prize-fields"><legend>프라이즈</legend>
    ${field('prize','포인트 (P)',required?amounts.points:'')}
    ${field('prizeTickets','프리미엄 티켓 (장)',required?amounts.tickets:'')}
  </fieldset>`;
}
function ticketHistory(rows){
  const kinds={issue:'발급',revoke:'회수',buy_in:'바이인',refund:'반환',award:'프라이즈'};
  return table(['구분','사유','수량','잔액','시각'],rows.map(row=>[
    kinds[row.kind],escapeHtml(row.reason),`${row.amount>0?'+':''}${format(row.amount)}장`,
    `${format(row.balanceAfter)}장`,transactionTime(row.at)
  ]),'티켓 이용 내역이 없어요.',true);
}
const time=value=>new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
}).format(new Date(value));
const transactionClock=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
const gameDateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'});
function gameTitle(game){
  const date=new Date(game.openedAt ?? game.closedAt ?? NaN);
  const prefix=Number.isNaN(date.getTime())?'':gameDateFormat.format(date)+' · ';
  return `${prefix}#${game.no} ${game.name}`;
}
function transactionTime(value){
  const date=new Date(value ?? NaN);
  if(Number.isNaN(date.getTime())) return '—';
  return `<time class="small" datetime="${date.toISOString()}">${transactionClock.format(date)}</time>`;
}
const memberName=id=>data.members.find(member=>member.id===id)?.name ?? '';
const balance=id=>data.members.find(member=>member.id===id)?.balance ?? 0;
const options=(items,selected)=>items.map(([id,label])=>
  `<option value="${escapeHtml(id)}"${String(id)===String(selected)?' selected':''}>${escapeHtml(label)}</option>`).join('');
function table(head,rows,empty,stackOnMobile=false){
  if(!rows.length) return `<p class="empty-state">${escapeHtml(empty)}</p>`;
  return `<div class="table${stackOnMobile?' table--stack':''}"><table role="table"><thead role="rowgroup"><tr role="row">${head.map(label=>
    `<th scope="col" role="columnheader">${escapeHtml(label)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${rows.map(row=>
    `<tr role="row">${row.map((value,index)=>stackOnMobile?
      `<td role="cell"${head[index]==='사유'?' class="cell--wide"':''}><span class="cell-label" aria-hidden="true">${escapeHtml(head[index])}</span><span class="cell-value">${value}</span></td>`:
      `<td role="cell">${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function brand(){
  return '<span class="brand"><span class="brand-mark" aria-hidden="true"></span>OCEANS<span class="brand-end">PUB</span></span>';
}

const pointKinds=['발급','지급','차감','회수'];

function ledgerTable(rows,includeMember=false){
  return table(['처리 시각 (KST)',...(includeMember?['대상 회원']:[]),'구분','사유','변동','처리 후 잔액'],
    rows.map(item=>[
      transactionTime(item.at),
      ...(includeMember?[escapeHtml(item.nickname)]:[]),
      `<span class="badge" data-kind="${item.kind}">${item.kind}</span>`,
      escapeHtml(item.reason),
      `<span class="${item.amount>0?'plus':'minus'}">${item.amount>0?'+':''}${points(item.amount)}</span>`,
      points(item.balanceAfter)
    ]),'해당하는 포인트 이력이 없습니다.',true);
}

function ledgerView(id){
  return ledgerTable(data.ledger.filter(item=>item.member===id && (!ledgerKind || item.kind===ledgerKind)).reverse());
}

function ledgerFilter(){
  return `<label>거래 구분<select data-ledger-filter>${options([['','전체 거래'],...pointKinds.map(kind=>[kind,kind])],ledgerKind)}</select></label>`;
}

function stat(label,value){
  return `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
}

function finishedResults(id,games=data.games){
  return games.filter(game=>game.closed).flatMap(game=>
    game.players.filter(player=>player.member===id).map(player=>({game,player})));
}

function gameResults(id,games=data.games){
  return table(['게임','종료 시간','순위','순위 점수','획득 포인트'],
    finishedResults(id,games).slice().sort((a,b)=>Date.parse(b.game.closedAt)-Date.parse(a.game.closedAt) || b.game.no-a.game.no).map(({game,player})=>[
      escapeHtml(gameTitle(game)),game.closedAt?escapeHtml(time(game.closedAt)):'—',`${player.rank}위`,
      format(player.score),resultPrizeLabel(player)
    ]),'아직 종료된 참가 게임이 없습니다.',true);
}

function loginPage({subtitle,title,nameLabel,passwordLabel,numeric=false}){
  return `<div class="login">
    <section class="login-brand">
      <svg width="88" height="88" viewBox="0 0 44 44" fill="none" aria-hidden="true">
        <circle cx="22" cy="22" r="20" stroke="currentColor"/>
        <path d="M10 19c4 0 4-3 8-3s4 3 8 3 4-3 8-3M10 25c4 0 4-3 8-3s4 3 8 3 4-3 8-3M10 31c4 0 4-3 8-3s4 3 8 3 4-3 8-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
      <div><p>OCEANS PUB</p><p class="login-brand-name">오션스펍</p></div>
    </section>
    <section class="login-form">
      <h1>${title}</h1><p class="login-caption">${subtitle}</p>
      <form class="stack" data-form="login">
        <label>${nameLabel}<input name="name" ${numeric?'type="text"':'type="email"'} autocomplete="username" required></label>
        <label>${passwordLabel}<input name="password" type="password"
          ${numeric?'inputmode="numeric" pattern="[0-9]{6}"':''} autocomplete="current-password" required></label>
        <button class="primary">로그인</button>
      </form>
    </section></div>`;
}

function fail(text,tone='error'){
  message=text;
  const status=app.querySelector('dialog[open] :is([data-password-feedback], [data-result-feedback])') ?? app.querySelector('[role="status"]');
  status.textContent=text;
  status.dataset.tone=tone;
}

let remotePending=false;
const progressBanner=document.createElement('div');
progressBanner.className='request-progress';
progressBanner.setAttribute('role','status');
progressBanner.innerHTML='<span class="request-spinner" aria-hidden="true"></span><span></span>';
progressBanner.hidden=true;
header.after(progressBanner);

async function runRemote(operation,label='데이터를 불러오는 중…'){
  if(remotePending) return;
  remotePending=true;
  app.setAttribute('aria-busy','true');
  progressBanner.hidden=false;
  progressBanner.lastElementChild.textContent=label;
  let failure;
  try { await operation(); }
  catch(error){ failure=error.message || '연결을 확인하고 다시 시도해 주세요.'; }
  finally {
    progressBanner.hidden=true;
    progressBanner.lastElementChild.textContent='';
    app.removeAttribute('aria-busy');
    remotePending=false;
  }
  if(failure) fail(failure);
}
