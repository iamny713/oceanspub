'use strict';

const storageKey = 'oceanspub-points-demonstration-v2';
const dailyTemplate = {
  id:'daily',name:'데일리',buyIn:2,rules:[{score:2,prize:3},{score:1,prize:1}]
};
const participants = [
  {id:'sanchez',name:'산체스',pin:'123456',opening:24},
  {id:'euro',name:'유로',pin:'123456',opening:17},
  {id:'noyou',name:'노유킹',pin:'123456',opening:13},
  {id:'naong',name:'나옹이',pin:'123456',opening:10}
];
const initial = {
  sampleVersion: 2,
  members: participants,
  templates: [
    dailyTemplate,
    {id:'deep',name:'딥랭크',buyIn:3,rules:[
      {score:5,prize:null},{score:3,prize:null}
    ]},
    {id:'first',name:'첫 게임',buyIn:0,rules:[]},
    {id:'mtt',name:'MTT',buyIn:5,rules:[100,65,40,25,15].map(score=>({score,prize:null}))}
  ],
  games: [
    {...dailyTemplate,no:1,closed:true,closedAt:'2026-12-09T12:10:00+09:00',
      players:[
        {member:'sanchez',rank:1,score:2,prize:3},
        {member:'euro',rank:2,score:1,prize:1}
      ]},
    {...dailyTemplate,no:2,closed:false,players:[{member:'noyou',rank:null,score:null,prize:null}]}
  ],
  ledger: [
    ...participants.map(member=>({
      member:member.id,kind:'발급',amount:member.opening,
      reason:'결제',at:'2026-12-09T11:00:00+09:00'
    })),
    ...['sanchez','euro'].map(member=>({
      member,kind:'차감',amount:-2,reason:'#1 데일리 바이인',at:'2026-12-09T11:30:00+09:00'
    })),
    {member:'sanchez',kind:'지급',amount:3,reason:'#1 데일리 1위',at:'2026-12-09T12:10:00+09:00'},
    {member:'euro',kind:'지급',amount:1,reason:'#1 데일리 2위',at:'2026-12-09T12:10:00+09:00'},
    {member:'sanchez',kind:'회수',amount:-1,reason:'오발급 정정',at:'2026-12-09T12:40:00+09:00'},
    {member:'noyou',kind:'차감',amount:-2,reason:'#2 데일리 바이인',at:'2026-12-10T11:00:00+09:00'}
  ],
  achievements: [],
  nextGame:3
};

function load(){
  const saved=JSON.parse(localStorage.getItem(storageKey) ?? 'null');
  if(!saved) return structuredClone(initial);
  if(saved.sampleVersion!==2){
    saved.templates=saved.templates.map(template=>template.id==='daily'?structuredClone(dailyTemplate):template);
    saved.games.push({...structuredClone(dailyTemplate),no:saved.nextGame++,closed:false,players:[]});
    saved.sampleVersion=2;
  }
  return saved;
}
let data=connectedMode?{members:[],ledger:[],templates:[],games:[],achievements:[]}:load();
let ledgerKind='';
let message='';
const app=document.querySelector('#app');
const header=document.querySelector('#header');

const escapeHtml=value=>String(value ?? '').replace(/[&<>"']/g,
  char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const format=value=>value.toLocaleString('ko-KR');
const points=value=>`${format(value)} P`;
const time=value=>new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
}).format(new Date(value));
const transactionClock=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
function transactionTime(value){
  const date=new Date(value ?? NaN);
  if(Number.isNaN(date.getTime())) return '—';
  return `<time class="small" datetime="${date.toISOString()}">${transactionClock.format(date)}</time>`;
}
const memberName=id=>data.members.find(member=>member.id===id)?.name ?? '';
const balance=id=>data.members.find(member=>member.id===id)?.balance ?? data.ledger.filter(item=>item.member===id)
  .reduce((total,item)=>total+item.amount,0);
const options=(items,selected)=>items.map(([id,label])=>
  `<option value="${escapeHtml(id)}"${String(id)===String(selected)?' selected':''}>${escapeHtml(label)}</option>`).join('');
function table(head,rows,empty){
  if(!rows.length) return `<p class="small">${escapeHtml(empty)}</p>`;
  return `<div class="table"><table><thead><tr>${head.map(label=>
    `<th scope="col">${escapeHtml(label)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>
    `<tr>${row.map(value=>`<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const pointKinds=['발급','지급','차감','회수'];

function ledgerView(id){
  const entries=data.ledger.filter(item=>item.member===id);
  let running=0;
  const rows=entries.map(item=>({item,running:item.balanceAfter ?? (running+=item.amount)}));
  return table(['처리 시각 (KST)','구분','사유','변동','처리 후 잔액'],
    rows.reverse().filter(({item})=>!ledgerKind || item.kind===ledgerKind).map(({item,running})=>[
      transactionTime(item.at),
      `<span class="badge" data-kind="${item.kind}">${item.kind}</span>`,
      escapeHtml(item.reason),
      `<span class="${item.amount>0?'plus':'minus'}">${item.amount>0?'+':''}${points(item.amount)}</span>`,
      points(running)
    ]),'해당하는 포인트 이력이 없습니다.');
}

function ledgerFilter(){
  return `<label>거래 구분<select data-ledger-filter>${options([['','전체 거래'],...pointKinds.map(kind=>[kind,kind])],ledgerKind)}</select></label>`;
}

function stat(label,value){
  return `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
}

function finishedResults(id){
  return data.games.filter(game=>game.closed).flatMap(game=>
    game.players.filter(player=>player.member===id).map(player=>({game,player})));
}

function gameResults(id){
  return table(['게임','종료 시간','순위','순위 점수','획득 포인트'],
    finishedResults(id).reverse().map(({game,player})=>[
      escapeHtml(`#${game.no} ${game.name}`),game.closedAt?escapeHtml(time(game.closedAt)):'—',`${player.rank}위`,
      format(player.score),points(player.prize)
    ]),'아직 종료된 참가 게임이 없습니다.');
}

function loginPage({subtitle,title,nameLabel,passwordLabel,numeric=false,demo=''}){
  return `<div class="login">
    <section class="login-brand">
      <svg width="88" height="88" viewBox="0 0 44 44" fill="none" aria-hidden="true">
        <circle cx="22" cy="22" r="20" stroke="currentColor"/>
        <path d="M10 19c4 0 4-3 8-3s4 3 8 3 4-3 8-3M10 25c4 0 4-3 8-3s4 3 8 3 4-3 8-3M10 31c4 0 4-3 8-3s4 3 8 3 4-3 8-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
      <div><p>OCEANS PUB</p><h1>오션스펍</h1>
      <p>${subtitle}</p></div>
    </section>
    <section class="login-form">
      <h2>${title}</h2>
      <form class="stack" data-form="login">
        <label>${nameLabel}<input name="name" autocomplete="username" required></label>
        <label>${passwordLabel}<input name="password" type="password"
          ${numeric?'inputmode="numeric" pattern="[0-9]{6}"':''} autocomplete="current-password" required></label>
        <button class="primary">로그인</button>
      </form>
      ${demo?`<p class="demo">체험 계정 <strong>${demo}</strong></p>`: ''}
    </section></div>`;
}

function fail(text){
  message=text;
  app.querySelector('[role="status"]').textContent=text;
}
