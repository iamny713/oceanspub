'use strict';

let session=null;
let tab='points';
let staffAccounts=null;
const staffRoleLabels={admin:'관리자',dealer:'딜러'};
let selectedMember=data.members[0]?.id;
const pendingRequests=new Map();
const liveGames=()=>data.games.filter(game=>!game.closed);
const adjustmentReasons={발급:['결제','미션 달성','운영 보상','기타'],회수:['오발급 정정','환불','기타']};
const memberChoices=()=>data.members.map(member=>[
  member.id,`${member.name} · ${points(balance(member.id))}`
]);

function memberPicker(label,choices=[],selected='',filter=false){
  return `<label>${label}<select data-searchable-select="${label}" data-search-placeholder="닉네임 검색" ${filter?'data-member-filter':'name="member" required'}>${options([
    ['','회원 선택'],...choices
  ],selected)}</select></label>`;
}

const ledgerCodes={발급:'issue',지급:'award',차감:'buy_in',회수:'revoke'};
let allLedger=null;
let adjustmentMember='';

function emptyAdminLedger(kind='',member='',day=''){
  return {kind,member,day,cursors:[null],next:null,rows:[]};
}

async function loadAdminLedger(state){
  const args={p_before_id:state.cursors.at(-1),p_kind:ledgerCodes[state.kind] ?? null};
  const result=state.member || state.day
    ?await supabaseBackend.rpc('oceans_admin_filter_ledger',{...args,p_member:state.member || null,p_day:state.day || null})
    :await supabaseBackend.rpc('oceans_admin_ledger',args);
  return {...state,...result};
}

async function navigateAdminLedger(forward){
  if(forward?!allLedger.next:allLedger.cursors.length===1) return;
  const cursors=forward?[...allLedger.cursors,allLedger.next]:allLedger.cursors.slice(0,-1);
  allLedger=await loadAdminLedger({...allLedger,cursors});
  render();
}

function pointAdjustment(){
  return `<section class="panel action-panel" id="point-adjustment" tabindex="-1"><h2>포인트 발급 · 회수</h2>
      ${data.members.length?`<form class="stack" data-form="adjust">
        ${memberPicker('대상 회원',memberChoices(),adjustmentMember || (allLedger?'':selectedMember))}
        <label>처리 구분<select name="kind"><option>발급</option><option>회수</option></select></label>
        <label>포인트<input name="amount" type="number" min="1" step="1" required placeholder="포인트 입력"></label>
        <label>사유<select name="reason" required>${reasonOptions('발급')}</select></label>
        <button class="primary" data-adjust-submit>포인트 발급</button>
      </form>`:'<p class="small">계정 발급 메뉴에서 회원을 먼저 등록해 주세요.</p>'}
    </section>`;
}

function ticketAdjustment(){
  if(!data.premiumTickets || !data.members.length) return '';
  return `<section class="panel action-panel"><h2>${ticketName} 발급 · 회수</h2>
    <form class="stack" data-form="adjust-tickets">
      ${memberPicker('대상 회원',data.members.map(member=>[member.id,`${member.name} · ${format(member.ticketBalance)}장`]),adjustmentMember)}
      <label>처리 구분<select name="kind"><option value="issue">발급</option><option value="revoke">회수</option></select></label>
      <label>수량 (장)<input name="amount" type="number" min="1" max="2147483647" required></label>
      <label>사유<select name="reason" required>${reasonOptions('발급')}</select></label>
      <button class="primary">티켓 처리</button>
    </form>
  </section>`;
}

function pointOverview(){
  const total=data.members.reduce((sum,member)=>sum+member.balance,0);
  return `<div class="point-overview">
    <section class="panel hero point-total">
      <h2>회원 보유 포인트</h2><div class="balance">${points(total)}</div>
    </section>
    <button type="button" class="overview-link" data-action="tab" data-tab="members">
      <span>등록 회원</span><strong>${format(data.members.length)}명</strong><span class="overview-arrow" aria-hidden="true">↗</span>
    </button>
    <button type="button" class="overview-link" data-action="tab" data-tab="games">
      <span>진행 중인 게임</span><strong>${format(liveGames().length)}개</strong><span class="overview-arrow" aria-hidden="true">↗</span>
    </button>
  </div>`;
}

function pointPage(){
  const title=`<div class="page-title heading"><h1>포인트 관리</h1>
    <button type="button" class="point-form-link" data-action="focus-point-adjustment">발급 · 회수 바로가기</button></div>`;
  if(allLedger){
    return `${title}${pointOverview()}<div class="work-grid">
      <section class="panel"><div class="heading"><h2>전체 포인트 이력</h2>
        <form class="row" data-form="admin-ledger-filter"><label>거래 구분<select name="kind">${options([
          ['','전체 거래'],...pointKinds.map(kind=>[kind,kind])
        ],allLedger.kind)}</select></label>
        <label>회원<select name="filterMember" data-searchable-select="조회 회원" data-search-placeholder="닉네임 또는 이름 검색">${options([['','전체 회원'],...data.members.map(m=>[m.id,m.memberName?m.name+' · '+m.memberName:m.name])],allLedger.member)}</select></label>
        <label>영업일<input type="date" name="day" value="${escapeHtml(allLedger.day)}"></label><button type="submit">조회</button>
        </form>
      </div>
      ${ledgerTable(allLedger.rows,true)}
      ${allLedger.rows.length || allLedger.cursors.length>1?historyControls(allLedger,'ledger'):''}
      </section><div class="stack">${pointAdjustment()}${ticketAdjustment()}</div></div>`;
  }
  return `${title}${pointOverview()}<div class="work-grid">
    <section class="panel">
      <div class="heading"><h2>회원별 포인트 이력</h2>${ledgerFilter()}</div>
      <p class="small">전체 이력은 Supabase에 6차 DB 업데이트를 적용하면 사용할 수 있습니다.</p>
      ${memberPicker('조회 회원',data.members.map(member=>[member.id,member.name]),selectedMember,true)}
      ${ledgerView(selectedMember)}
    </section>
    <div class="stack">${pointAdjustment()}${ticketAdjustment()}</div>
  </div>`;
}

function initialDailyStatistics(){
  return {day:latestBusinessDay(new Date()),report:null,error:''};
}
let dailyStatistics=initialDailyStatistics();

function offsetStatisticsDay(day,days){
  const date=new Date(day+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().split('T')[0];
}

function initialGameStatistics(){
  const to=latestBusinessDay(new Date());
  return {from:offsetStatisticsDay(to,-6),to,rows:null,error:''};
}
let gameStatistics=initialGameStatistics();

async function loadGameStatistics(from,to){
  try{
    const rows=await supabaseBackend.rpc('oceans_game_statistics_range',{p_from:from,p_to:to});
    gameStatistics={from,to,rows,error:''};
  }catch(error){
    if(error.code!=='PGRST202') throw error;
    gameStatistics={from,to,rows:null,error:'기간별 게임 차트를 보려면 Supabase에 18차 DB 업데이트를 적용해 주세요.'};
  }
}

async function refreshStatistics(){
  const [detail,points]=await Promise.all([
    loadDailyStatistics(dailyStatistics.day),
    loadPointStatistics(pointStatistics),
    loadGameStatistics(gameStatistics.from,gameStatistics.to)
  ]);
  dailyStatistics=detail;
  pointStatistics=points;
}

async function loadDailyStatistics(day){
  const activeSession=supabaseBackend.sessionId();
  try{
    const [report,store]=await Promise.all([
      supabaseBackend.rpc('oceans_daily_game_statistics',{p_day:day}),
      supabaseBackend.rpc('oceans_daily_store_currency_statistics',{p_day:day}).catch(error=>{
        if(error.code==='PGRST202') return null;
        throw error;
      })
    ]);
    if(supabaseBackend.sessionId()!==activeSession) throw new Error('다시 로그인해 주세요.');
    return {day,report,store,error:''};
  }catch(error){
    if(error.code==='PGRST202'){
      return {day,report:null,error:'일별 게임 통계를 보려면 Supabase에 17차 DB 업데이트를 적용해 주세요.'};
    }
    throw error;
  }
}

function statisticsLedger(rows){
  return table(['시각 (KST)','회원','구분','포인트','사유'],rows.map(row=>[
    transactionTime(row.at),escapeHtml(row.nickname),
    {issue:'발급',award:'지급',buy_in:'차감',revoke:'회수'}[row.kind] ?? '—',
    points(row.amount),escapeHtml(row.reason)
  ]),'포인트 내역이 없습니다.',true);
}

const gameStatColumns=[['gameCount','게임 수','개'],['visitorCount','방문객','명']];

function gameStatisticsChart(){
  const {from,to,rows,error}=gameStatistics;
  const selected=rows?.find(row=>row.day===dailyStatistics.day);
  return `<section class="panel point-chart-panel">
    <div class="heading"><h2>기간별 게임 통계</h2></div>
    <form class="row point-stat-form" data-form="game-statistics">
      <label>시작일 (KST)<input type="date" name="from" value="${escapeHtml(from)}" required></label>
      <label>종료일 (KST)<input type="date" name="to" value="${escapeHtml(to)}" required></label>
      <button class="primary">조회</button>
    </form>
    ${rows?`<p class="small">게임 개설 시각 기준 · 당일 19:00~다음 날 19:00 (KST). 막대를 선택하면 해당 영업일의 게임 내역을 볼 수 있어요.</p>
      ${selected?`<div class="point-chart-reading"><strong>${escapeHtml(selected.day)}</strong>
        <ul>${gameStatColumns.map(([key,label,unit])=>`<li data-series="${key}">
          <span class="point-series-dot" aria-hidden="true"></span>${label} <b>${format(selected?.[key] ?? 0)}${unit}</b>
        </li>`).join('')}</ul>
      </div>`:''}
      ${statisticsBars(rows,gameStatColumns,'game-chart-day',dailyStatistics.day,'day',
        day=>day.slice(5).replace('-','/'),(value,unit)=>format(value)+unit)}`:
      `<p class="small">${escapeHtml(error)}</p>`}
  </section>`;
}

function dailyStatisticsControls(){
  const today=latestBusinessDay(new Date());
  const {day}=dailyStatistics;
  return `<section class="panel" aria-labelledby="daily-statistics-title">
    <h2 id="daily-statistics-title">일별 조회</h2>
    <form class="daily-statistics-controls" data-form="daily-statistics">
      <label>영업일 (KST)<input type="date" name="day" value="${escapeHtml(day)}" max="${today}" required></label>
      <div class="row">
        <button class="primary" type="submit">조회</button>
        <button type="button" data-action="daily-stat-previous">이전 날</button>
        <button type="button" data-action="daily-stat-next" ${day>=today?'disabled':''}>다음 날</button>
        <button type="button" data-action="daily-stat-today">오늘 영업일</button>
      </div>
    </form>
    <p class="small">영업일은 당일 19:00부터 다음 날 19:00까지입니다.</p>
  </section>`;
}

function selectStatisticsDay(day,focusSelector){
  return runRemote(async()=>{
    const chart=app.querySelector('.point-chart-panel .point-chart-scroll');
    const scroll=chart?.scrollLeft;
    dailyStatistics=await loadDailyStatistics(day);
    message='';
    render();
    const newChart=app.querySelector('.point-chart-panel .point-chart-scroll');
    if(newChart && scroll!=null) newChart.scrollLeft=scroll;
    (app.querySelector(focusSelector) || app.querySelector('[data-form="daily-statistics"] [name="day"]'))?.focus({preventScroll:true});
  },'일별 통계를 불러오는 중…');
}

function dailyStoreStatistics(){
  const {day,store}=dailyStatistics;
  const currencies=[['points','포인트','P'],['ticket','프리미엄 티켓','장']];
  const metrics=[['payment','결제 발급'],['netDeducted','게임 순차감']];
  return `<section class="panel">
    <div class="heading"><h2>영업일 포인트 · 티켓 현황</h2><time datetime="${escapeHtml(day)}">${escapeHtml(day)}</time></div>
    ${store?`<div class="store-metrics">
      ${metrics.map(([key,title])=>`<article class="store-metric" data-metric="${key}">
        <h3>${title}</h3>
        <dl>${currencies.map(([currency,label,unit])=>{
          const value=store[currency][key];
          const sign=key==='netDeducted' && value>0?'+':'';
          return `<div><dt>${label}</dt><dd><strong>${sign}${format(value)} <small>${unit}</small></strong>
            ${key==='payment'?`<span>${format(store[currency].paymentCount)}건</span>`:''}</dd></div>`;
        }).join('')}</dl>
      </article>`).join('')}
    </div>
    <details class="point-stat-details"><summary>게임 순차감 상세</summary>
      ${table(['항목','포인트','프리미엄 티켓'],[
        ['바이인 차감 · 반환 반영',gameAmount(store.points.netBuyIn,'points'),gameAmount(store.ticket.netBuyIn,'ticket')],
        ['프라이즈 지급 · 정산 취소 반영',gameAmount(store.points.netPrizes,'points'),gameAmount(store.ticket.netPrizes,'ticket')]
      ],'',true)}
    </details>`:'<p class="small">포인트 · 티켓 영업일 지표를 불러올 수 없습니다.</p>'}
    <p class="small">당일 19:00~다음 날 19:00 (KST)의 거래 시각 기준입니다. 게임 순차감은 반환을 반영한 바이인에서 정산 취소를 반영한 프라이즈를 뺀 값입니다.</p>
  </section>`;
}

function dailyGameStatistics(){
  const {day,report,error}=dailyStatistics;
  return `<section class="panel" data-daily-game-summary>
    <h2>${escapeHtml(day)} 게임 통계</h2>
    ${report?`<div class="stats">
      <div class="stat"><span>게임 수</span><strong>${format(report.gameCount)}개</strong></div>
      <div class="stat"><span>방문객</span><strong>${format(report.visitorCount)}명</strong></div>
    </div>
    <p class="small">해당 영업일에 열린 게임을 집계해요. 삭제된 게임은 제외하고, 같은 영업일에 여러 게임에 참가한 회원은 한 명으로 셉니다.</p>`:
      `<p class="small">${escapeHtml(error)}</p>`}
  </section>
  ${report?`<section class="panel">
    <h2>게임별 포인트 내역</h2>
    <p class="small">게임을 선택하면 해당 영업일의 포인트 이력을 볼 수 있어요.</p>
    ${report.games.length?report.games.map(game=>`<details class="statistics-game">
      <summary><strong>${escapeHtml(gameTitle(game))}</strong>
        <span class="small">${game.cancelled?'삭제됨':game.closedAt?'종료':'진행 중'}${game.cancelled?'':` · 참가 ${format(game.playerCount)}명`}</span>
        <span class="statistics-game-points"><span>차감 <b>${points(game.deducted)}</b></span>
          <span>회수 <b>${points(game.recovered)}</b></span><span>지급 <b>${points(game.paid)}</b></span></span>
      </summary>
      ${statisticsLedger(game.history)}
    </details>`).join(''):'<p class="empty-state">이 날짜에 등록된 게임이 없습니다.</p>'}
  </section>
  ${report.manualRecoveries.length?`<section class="panel"><h2>수동 포인트 회수</h2>
    ${statisticsLedger(report.manualRecoveries)}</section>`:''}`:''}`;
}

const pointStatColumns=[
  ['payment','결제 발급','발급 사유가 결제인 포인트'],
  ['deducted','차감 + 회수','바이인 차감과 수동 회수의 합계'],
  ['prize','프라이즈 지급','게임 종료 시 지급한 포인트']
];

function initialPointStatistics(){
  const today=latestBusinessDay(new Date());
  return {unit:'day',month:today.slice(0,7),year:today.slice(0,4),rows:null,error:''};
}
let pointStatistics=initialPointStatistics();
let pointStatisticsExpanded=false;

async function loadPointStatistics(query){
  const activeSession=supabaseBackend.sessionId();
  const period=query.unit==='day'?`${query.month}-01`:`${query.year.padStart(4,'0')}-01-01`;
  try{
    const rows=await supabaseBackend.rpc('oceans_point_statistics',{p_unit:query.unit,p_period:period});
    if(supabaseBackend.sessionId()!==activeSession) throw new Error('다시 로그인해 주세요.');
    const selected=rows.find(row=>row.period===(query.unit==='day'?latestBusinessDay(new Date()):latestBusinessDay(new Date()).slice(0,7)))
      ?? rows.find(row=>pointStatColumns.some(([key])=>row[key]>0)) ?? rows[0];
    return {...query,rows,selected:selected?.period,error:''};
  }catch(error){
    if(error.code==='PGRST202'){
      return {...query,rows:null,error:'포인트 통계를 보려면 Supabase에 9차 DB 업데이트를 적용해 주세요.'};
    }
    throw error;
  }
}

function pointStatisticsTotals(rows){
  return `<div class="stats point-stat-totals">${pointStatColumns.map(([key,label,description])=>`
    <section class="stat point-stat-total" data-series="${key}">
      <span>${label}</span><strong>${points(rows.reduce((total,row)=>total+row[key],0))}</strong>
      <p class="small">${description}</p>
    </section>`).join('')}</div>`;
}

function chartReading(row){
  if(!row) return '';
  return `<strong>${escapeHtml(row.period)}</strong><ul>${pointStatColumns.map(([key,label])=>
    `<li data-series="${key}"><span class="point-series-dot" aria-hidden="true"></span>${label} <b>${points(row[key])}</b></li>`
  ).join('')}</ul>`;
}

function statisticsBars(rows,columns,action,selected,dateKey,dateLabel,valueLabel){
  if(!rows.length) return '';
  const max=Math.max(0,...rows.flatMap(row=>columns.map(([key])=>row[key])));
  const step=Math.max(1,Math.ceil(max/4));
  return `<div class="point-chart">
    <div class="point-chart-scale" aria-hidden="true">${[4,3,2,1,0].map(tick=>`<span>${format(tick*step)}</span>`).join('')}</div>
    <div class="point-chart-scroll">
      <div class="point-chart-columns" style="--period-count:${rows.length}">
        ${rows.map(row=>`<button type="button" data-action="${action}"
          data-period="${escapeHtml(row[dateKey])}" aria-pressed="${row[dateKey]===selected}"
          aria-label="${escapeHtml([row[dateKey],...columns.map(([key,label,unit])=>label+' '+valueLabel(row[key],unit))].join(', '))}">
          <span class="point-chart-bars" aria-hidden="true">${columns.map(([key])=>
            `<span data-series="${key}" style="--bar-height:${row[key]/(step*4)*100}%"></span>`
          ).join('')}</span>
          <span class="point-chart-label">${escapeHtml(dateLabel(row[dateKey]))}</span>
        </button>`).join('')}
      </div>
    </div>
  </div>`;
}

function pointStatisticsChart(rows,unit,selected){
  const hasTransactions=rows.some(row=>pointStatColumns.some(([key])=>row[key]>0));
  return `<section class="panel point-chart-panel">
    <div class="heading"><h2>${unit==='day'?'일별':'월별'} 포인트 흐름</h2><span class="small">단위 P</span></div>
    <div class="point-chart-reading" data-chart-reading aria-live="polite">${chartReading(rows.find(row=>row.period===selected))}</div>
    ${hasTransactions?'':'<p class="empty-state">이 기간의 집계 대상 거래가 없습니다.</p>'}
    ${statisticsBars(rows.slice().reverse(),pointStatColumns,'point-chart-period',selected,'period',
      period=>Number(period.slice(-2))+(unit==='day'?'일':'월'),points)}
  </section>`;
}

function pointStatisticsPage(){
  const {unit,month,year,rows,error,selected}=pointStatistics;
  return `<div class="page-title"><h1>통계</h1></div>
    ${dailyStatisticsControls()}
    <div aria-live="polite">${dailyStoreStatistics()}${dailyGameStatistics()}</div>
    ${gameStatisticsChart()}
    <details class="panel point-stat-details" ${pointStatisticsExpanded?'open':''} data-point-summary>
      <summary>기간별 포인트 흐름</summary>
    <p class="small">영업일 기준 · 당일 19:00~다음 날 19:00 (KST)</p>
    <section class="panel">
      <form class="row point-stat-form" data-form="point-statistics">
        <label>집계 단위<select name="unit">${options([['day','일별'],['month','월별']],unit)}</select></label>
        ${unit==='day'
          ?`<label>조회 월 (KST)<input type="month" name="period" value="${escapeHtml(month)}" required></label>`
          :`<label>조회 연도 (KST)<input type="number" name="period" min="1" max="9999" step="1" value="${escapeHtml(year)}" required></label>`}
        <button class="primary">조회</button>
      </form>
    </section>
    ${rows?`${pointStatisticsTotals(rows)}
      ${rows.length?pointStatisticsChart(rows,unit,selected):''}
      <details class="panel point-stat-details"><summary>${unit==='day'?'일별':'월별'} 포인트 내역</summary>
      ${table([unit==='day'?'일자 (KST)':'월 (KST)',...pointStatColumns.map(([,label])=>label)],
        rows.map(row=>[escapeHtml(row.period),...pointStatColumns.map(([key])=>points(row[key]))]),
        '조회 기간에 포인트 내역이 없습니다.')}
      </details>`:`<p class="small">${escapeHtml(error)}</p>`}</details>`;

}

function reasonOptions(kind){
  return options([['','사유 선택'],...adjustmentReasons[kind].map(reason=>[reason,reason])]);
}

function ruleRow(rank){
  return `<div class="rules ${data.combinedPrizes?'rules-with-prize':''}"><strong>${rank}위</strong>
    <label>순위 점수<input name="score" type="number" step="1" value="0" required></label>
    ${prizeFields(data.combinedPrizes,{},false)}
  </div>`;
}

const entryKinds={buy:'바인',rebuy:'리바인',reentry:'리엔트리'};
let entrySelection={game:'',kind:'buy'};

function entryLimitLabel(limit){
  return limit==null?'무제한':format(limit)+'개';
}

function entryLimitField(limit=null){
  return `<label>최대 엔트리<input name="entryLimit" type="number" min="1" step="1"
    value="${limit ?? ''}" placeholder="비우면 무제한"></label>`;
}

function entryRegistration(running){
  if(!running.length) return '<p class="small">진행 중인 게임이 없습니다.</p>';
  return `<form class="stack" data-form="entry">
    <label>게임 번호<select name="game" data-searchable-select="게임 번호">${options(running.map(game=>[
      game.no,gameTitle(game)
    ]),entrySelection.game)}</select></label>
    <label>등록 유형<select name="kind">${options(Object.entries(entryKinds),entrySelection.kind)}</select></label>
    ${memberPicker('회원')}
    ${data.entryAmountOverride?`<label data-buy-amount-field><span data-entry-amount-label>차감액 P</span>
      <input name="entryAmount" type="number" min="0" step="1" required>
    </label>`:''}
    <p class="small" data-entry-note aria-live="polite"></p>
    <button class="primary" data-register-entry>등록하고 포인트 차감</button>
  </form>`;
}

function updateEntryRegistration(form){
  const game=liveGames().find(item=>item.no===Number(form.elements.game.value));
  if(!game) return;
  const kind=form.elements.kind.value;
  entrySelection={game:form.elements.game.value,kind};
  const remaining=game.entryLimit==null?null:Math.max(0,game.entryLimit-game.entriesUsed);
  const available=kind==='rebuy' || remaining!==0;
  const eligible=available?data.members.filter(member=>{
    const player=game.players.find(item=>item.member===member.id);
    if(kind==='buy') return !player;
    if(kind==='rebuy') return player && player.rank===null;
    return Boolean(player);
  }):[];
  const select=form.elements.member;
  const selected=select.value;
  select.innerHTML=options([['',eligible.length?'회원 선택':'등록 가능한 회원 없음'],...eligible.map(member=>[
    member.id,`${member.name} · ${game.buyCurrency==='ticket'?gameAmount(member.ticketBalance,'ticket'):points(balance(member.id))}`
  ])],selected);
  form.querySelector('[data-register-entry]').disabled=!eligible.length;
  updateEntryCharge(form,true);
}

function updateEntryCharge(form,reset=false){
  const game=liveGames().find(item=>item.no===Number(form.elements.game.value));
  if(!game) return;
  const kind=form.elements.kind.value;
  const input=form.elements.entryAmount;
  const custom=Boolean(input && (kind==='buy' || data.entryAmountOverride==='all'));
  if(input){
    input.closest('[data-buy-amount-field]').hidden=!custom;
    input.disabled=!custom || !form.elements.member.value;
    form.querySelector('[data-entry-amount-label]').textContent=`${entryKinds[kind]} 차감량 (${game.buyCurrency==='ticket'?'장':'P'})`;
    if(reset) input.value=game.buyIn;
  }
  const amount=custom?input.value:game.buyIn;
  const remaining=game.entryLimit==null?null:Math.max(0,game.entryLimit-game.entriesUsed);
  const charge=amount===''?'차감액 입력':Number(amount)===0?'차감 없음':gameAmount(Number(amount),game.buyCurrency)+' 차감';
  form.querySelector('[data-entry-note]').textContent=kind!=='rebuy' && remaining===0
    ?'남은 엔트리가 없습니다.'
    :`${entryKinds[kind]} · ${charge} · 남은 엔트리 ${entryLimitLabel(remaining)}`;
  form.querySelector('[data-register-entry]').textContent=amount!=='' && Number(amount)===0
    ?`무료 ${entryKinds[kind]} 등록`:'등록하고 차감';
}

const gameCategoryOptions=[
  ['daily','데일리'],['ranked','랭크'],['deep','딥랭크'],['tournament','오션스 대회'],['mtt','MTT'],['other','기타']
];

function templatePage(){
  return `<h1>게임 종류</h1><div class="grid">
    <section class="panel"><h2>게임 템플릿 등록</h2>
      <form class="stack" data-form="template">
        <label>게임 이름<input name="name" maxlength="30" required></label>
        ${data.gameCategories?`<label>게임 구분<select name="category" required>${options([
          ['','게임 구분 선택'],...gameCategoryOptions
        ],'')}</select></label><p class="small">같은 구분의 게임은 회원 통계와 업적에 합산돼요.</p>`:''}
        ${data.premiumTickets?`<label>바이인 화폐<select name="buyCurrency">${options(currencyOptions,'points')}</select></label>`:''}
        <label>바이인 수량<input name="buyIn" type="number" min="0" step="1" required></label>
        ${data.entryManagement?entryLimitField():''}
        <div id="rules" class="stack">${ruleRow(1)}${ruleRow(2)}</div>
        <p class="small">기본 프라이즈를 비우면 해당 수량을 0으로 설정합니다.</p>
        <div class="row"><button type="button" data-action="add-rank">순위 추가</button>
        <button class="primary">템플릿 저장</button></div>
      </form>
    </section>
    <section class="panel"><h2>등록된 게임 종류</h2>
      ${data.templates.map(template=>`<article class="registered-template"><div class="heading registered-template-title"><div>
        <h3>${escapeHtml(template.name)}</h3><p class="small">바이인 ${gameAmount(template.buyIn,template.buyCurrency)}${data.entryManagement?` · 최대 엔트리 ${entryLimitLabel(template.entryLimit)}`:''}</p>
        </div><button type="button" class="danger" data-action="archive-template" data-template="${escapeHtml(template.id)}">종류 삭제</button></div>
        ${data.gameCategories?`<form class="row template-category-form" data-form="template-category">
          <input type="hidden" name="template" value="${escapeHtml(template.id)}">
          <label>게임 구분<select name="category">${options(gameCategoryOptions,template.category)}</select></label>
          <button type="submit">구분 저장</button>
        </form>`:''}
        ${table(['순위','점수','프라이즈'],template.rules.map((rule,index)=>[
          `${index+1}위`,format(rule.score),rule.prize==null && !rule.prizeTickets?'미설정 (기본 0P)':resultPrizeLabel(rule)
        ]),'등록된 순위가 없습니다.')}</article>`).join('') || '<p class="small">등록된 게임 종류가 없습니다.</p>'}
    </section>
  </div>`;
}

function gameResultForm(game,player){
  const taken=new Set(game.players.filter(item=>item.member!==player.member).map(item=>item.rank));
  const ranks=game.players.map((_,index)=>index+1).filter(rank=>!taken.has(rank));
  return `<dialog class="panel result-dialog" aria-labelledby="result-dialog-title">
  <form class="stack" data-form="out" data-result-editor>
    <h2 id="result-dialog-title">${escapeHtml(memberName(player.member))} · 순위와 프라이즈</h2>
    <p class="small">${escapeHtml(gameTitle(game))}</p>
    <input type="hidden" name="game" value="${game.no}">
    <input type="hidden" name="member" value="${escapeHtml(player.member)}">
    <label>순위<select name="rank" data-searchable-select="순위" autofocus>${options(ranks.map(rank=>[rank,`${rank}위`]),player.rank ?? ranks.at(-1))}</select></label>
    ${prizeFields(data.combinedPrizes)}
    <p class="small">게임을 종료하면 저장한 프라이즈를 한 번에 지급합니다.</p>
    <p class="status" role="status" data-result-feedback></p>
    <div class="row result-dialog-actions"><button type="button" data-action="close-result-editor">닫기</button>
      <button type="submit" class="primary">결과 저장</button></div>
  </form>
</dialog>`;
}

function prizeSummary(rows,amount,currency){
  const pointTotal=rows.reduce((total,row)=>total+(currency(row)==='ticket'?0:amount(row)),0);
  const ticketTotal=rows.reduce((total,row)=>total+(currency(row)==='ticket'?amount(row):0),0);
  return [pointTotal?points(pointTotal):'',ticketTotal?gameAmount(ticketTotal,'ticket'):''].filter(Boolean).join(' + ') || '0 P';
}

function settlementReversalDialog(game,rows){
  const total=prizeSummary(rows,row=>row.amount,row=>row.currency);
  return `<dialog class="panel result-dialog settlement-dialog" aria-labelledby="settlement-dialog-title">
    <div class="stack">
      <h2 id="settlement-dialog-title">정산 취소 후 수정</h2>
      <p class="small">${escapeHtml(gameTitle(game))}</p>
      <p>프라이즈 ${total}를 회수하고 게임을 다시 엽니다. 순위와 프라이즈는 수정할 수 있고, 바이인 차감 기록은 유지됩니다.</p>
      ${table(['회원','회수 프라이즈','예상 잔액'],rows.map(row=>[
        escapeHtml(row.nickname),gameAmount(row.amount,row.currency),
        `${gameAmount(row.balanceAfter,row.currency)}${row.balanceAfter<0?' · 마이너스':''}`
      ]),'회수할 프라이즈가 없습니다.',true)}
      <p class="status" role="status" data-result-feedback></p>
      <div class="row result-dialog-actions">
        <button type="button" data-action="close-result-editor" autofocus>닫기</button>
        <button type="button" class="primary" data-action="reopen-settlement" data-game="${game.no}">정산 취소</button>
      </div>
    </div>
  </dialog>`;
}

function gameCard(game){
  const open=game.players.filter(player=>player.rank===null);
  const taken=new Set(game.players.filter(player=>player.rank!==null).map(player=>player.rank));
  const ranks=game.players.map((_,index)=>index+1).filter(rank=>!taken.has(rank));
  const canEdit=data.editableResults && !game.closed;
  const canCancel=data.entryCancellation && !game.closed && !taken.has(game.players.length);
  const state=game.closed?'closed':!game.players.length?'registration':open.length?'live':'settlement';
  const stateLabel=!game.closed && game.settlementEditId?'정산 수정 중':
    game.dealerCompletedAt && !game.closed?'딜러 입력 완료':
    {closed:'종료',registration:'참가 접수',live:'진행 중',settlement:'정산 대기'}[state];
  return `<section class="panel game-card" data-game-state="${state}">
    <div class="game-card-heading">
      <h3>${escapeHtml(gameTitle(game))}</h3>
      <span class="game-state"><span class="game-state-dot" aria-hidden="true"></span>${stateLabel}</span>
    </div>
    ${game.closed && game.closedAt?`<p class="game-closed-time">종료 시각 ${transactionTime(game.closedAt)} (KST)</p>`:''}
    ${'dealerName' in game?`<p class="game-card-meta">담당 딜러 <strong>${escapeHtml(game.dealerName ?? '미지정')}</strong></p>`:''}
    <p class="game-card-meta">바이인 ${gameAmount(game.buyIn,game.buyCurrency)} · 참가 ${game.players.length}명
    ${!game.closed && game.players.length?` · 남은 인원 <strong>${open.length}명</strong>`:''}
    ${data.entryManagement?` · 엔트리 ${game.entriesUsed} / ${entryLimitLabel(game.entryLimit)}`:''}</p>
    ${game.closed?`<details class="game-results-detail"><summary>경기 결과 보기</summary>`:''}
    ${table(['회원','상태','순위','프라이즈',...(data.entryManagement?['참가 내역']:[]),...(canCancel || canEdit?['관리']:[])],game.players.map(player=>[
      escapeHtml(memberName(player.member)),player.rank===null?'참가 중':canEdit?'결과 저장됨':'아웃 기록',
      player.rank===null?'—':`${player.rank}위`,
      player.prize===null?'—':resultPrizeLabel(player),
      ...(data.entryManagement?[Object.entries(entryKinds).filter(([key])=>player.entries?.[key])
        .map(([key,label])=>`${label} ${player.entries[key]}회`+
          (key==='buy' && player.firstBuyAmount!=null?` (${gameAmount(player.firstBuyAmount,game.buyCurrency)})`:'')).join(' · ') || '—']:[]),
      ...(canCancel || canEdit?[`<div class="row game-player-actions">
        ${canEdit?`<button type="button" data-action="edit-result" data-game="${game.no}" data-member="${escapeHtml(player.member)}">${player.rank===null?'순위·프라이즈 입력':'결과 수정'}</button>`:''}
        ${canEdit && player.rank!==null?`<button type="button" data-action="undo-result" data-game="${game.no}" data-member="${escapeHtml(player.member)}">아웃 취소</button>`:''}
        ${canCancel && player.rank===null?`<button type="button" class="danger" data-action="cancel-member-entry"
          data-game="${game.no}" data-member="${escapeHtml(player.member)}">참가 취소</button>`:''}
      </div>`]:[])
    ]),game.closed?'기록된 참가자가 없습니다.':'참가 회원을 등록해 주세요.')}
    ${game.closed?'</details>':''}
    ${game.canReopenSettlement?`<div class="row game-actions">
      <button type="button" data-action="preview-reopen-settlement" data-game="${game.no}">정산 취소 후 수정</button>
    </div>`:''}
    ${!canEdit && !game.closed && open.length?`<form class="stack" data-form="out">
      <input type="hidden" name="game" value="${game.no}">
      ${memberPicker('아웃 회원',open.map(player=>[player.member,memberName(player.member)]))}
      <label>확정 순위<select name="rank" data-searchable-select="순위">${options(ranks.map(rank=>[rank,`${rank}위`]),ranks.at(-1))}</select></label>
      ${prizeFields(data.combinedPrizes)}
      <small data-prize-note></small>
      <button class="primary">아웃 기록</button>
    </form>`:''}
    ${!game.closed?`${open.length?`<p class="small">순위 미입력 ${open.length}명 · ${open.map(player=>escapeHtml(memberName(player.member))).join(', ')}</p>`:''}<div class="row game-actions">
      <button type="button" data-action="finish" data-game="${game.no}"
        ${!game.players.length || game.players.some(player=>player.rank===null || player.prize===null)?'disabled':''}>게임 종료 · 프라이즈 지급</button>
      <button type="button" class="danger" data-action="cancel-game" data-game="${game.no}">게임 삭제</button>
    </div>`:''}
  </section>`;
}

function emptyHistory(day=''){
  return {day,games:[],next:null,cursors:[null]};
}

let gameHistory=emptyHistory(latestBusinessDay(new Date()));
let memberHistory=emptyHistory();

async function loadHistory(state,member=null){
  const cursor=state.cursors.at(-1);
  const result=await supabaseBackend.rpc('oceans_game_history',{
    p_before_at:cursor?.at ?? null,p_before_id:cursor?.id ?? null,
    p_day:state.day || null,p_member:member ?? null
  });
  return {...state,games:result.games,next:result.next};
}

function historyControls(state,scope){
  return `<div class="row">
    <button type="button" data-action="history-previous" data-scope="${scope}"
      ${state.cursors.length===1?'disabled':''}>이전</button>
    <span>페이지 ${state.cursors.length}</span>
    <button type="button" data-action="history-next" data-scope="${scope}"
      ${state.next?'':'disabled'}>다음</button>
  </div>`;
}

async function navigateHistory(scope,forward){
  const isMember=scope==='member';
  const state=isMember?memberHistory:gameHistory;
  if(forward?!state.next:state.cursors.length===1) return;
  const cursors=forward?[...state.cursors,state.next]:state.cursors.slice(0,-1);
  const next=await loadHistory({...state,cursors},isMember?selectedMember:null);
  if(isMember) memberHistory=next;
  else gameHistory=next;
  render();
}

let announcementOpen=false;
let announcementDraft=null;
let announcementGenerated=null;

function announcementPanel(){
  if(!announcementOpen) return '';
  return `<section class="panel" id="kakao-announcement">
    <div class="heading"><h2>카톡 현황 문구</h2><div class="row">
      <button type="button" data-action="generate-announcement">최신 현황으로 다시 만들기</button>
      <button type="button" class="primary" data-action="copy-announcement" ${announcementDraft?'':'disabled'}>복사</button>
    </div></div>
    <label>공유할 문구<textarea id="kakao-message" rows="16" spellcheck="false">${escapeHtml(announcementDraft ?? '')}</textarea></label>
  </section>`;
}

async function fetchAnnouncement(){
  const before=announcementDraft;
  const activeSession=supabaseBackend.sessionId();
  const day=latestBusinessDay(new Date());
  const snapshot=await supabaseBackend.rpc('oceans_snapshot');
  let closed;
  if(snapshot.entryManagement){
    closed=[];
    let cursor=null;
    do{
      const page=await supabaseBackend.rpc('oceans_game_history',{
        p_day:day,p_before_at:cursor?.at ?? null,p_before_id:cursor?.id ?? null
      });
      closed.push(...page.games);
      cursor=page.next;
    }while(cursor);
  }else{
    closed=snapshot.games.filter(game=>game.closedAt && latestBusinessDay(new Date(game.closedAt))===day);
  }
  if(supabaseBackend.sessionId()!==activeSession) return;
  if(announcementDraft!==before) throw new Error('작성 중인 문구를 유지했습니다. 최신 현황이 필요하면 다시 만들기를 눌러 주세요.');
  announcementGenerated=buildGameAnnouncement(snapshot.games,closed,snapshot.members,
    snapshot.branches?.find(item=>item.slug===supabaseBackend.branch)?.name);
  announcementDraft=announcementGenerated;
  message='';
  render();
  app.querySelector('#kakao-message')?.focus();
}

async function copyAnnouncement(){
  const field=app.querySelector('#kakao-message');
  if(!field?.value.trim()) return;
  try{
    await navigator.clipboard.writeText(field.value);
  }catch{
    field.focus();
    field.select();
    try{
      if(!document.execCommand('copy')) throw new Error();
    }catch{
      return fail('문구를 선택했습니다. Ctrl+C 또는 복사 메뉴를 사용해 주세요.');
    }
  }
  fail('카톡 현황 문구를 복사했습니다.','success');
}

function gamePage(){
  const namedDealers=(staffAccounts ?? []).filter(account=>account.role==='dealer' && account.name);
  const running=liveGames();
  const accepting=running.filter(game=>game.players.every(player=>player.rank===null));
  const closed=data.entryManagement?gameHistory.games:data.games.filter(game=>
    game.closedAt && latestBusinessDay(new Date(game.closedAt))===gameHistory.day).slice().reverse();
  const ready=running.filter(game=>game.players.length && game.players.every(player=>player.rank!==null && player.prize!==null));
  return `<div class="page-title heading"><div><h1>게임 진행</h1><p>게임을 열고 바이인과 순위를 기록한 뒤 프라이즈를 지급합니다.</p></div>
    <button type="button" data-action="toggle-announcement" aria-expanded="${announcementOpen}">카톡 현황 문구</button></div>
    ${announcementPanel()}
    <section class="panel"><h2>정산 대기 ${ready.length}건</h2>
      ${ready.length?`<ul>${ready.map(game=>`<li><button type="button" data-action="finish" data-game="${game.no}">${escapeHtml(gameTitle(game))} · 정산 확인</button></li>`).join('')}</ul>`:'<p class="small">정산할 게임이 없습니다.</p>'}
    </section><div class="game-work-grid">
    <section class="panel game-open-panel"><h2>게임 열기</h2>
      ${data.templates.length?`<form class="stack" data-form="open">
        <label>게임 종류<select name="template" data-searchable-select="게임 종류">${options(data.templates.map(item=>[
          item.id,`${item.name} · ${gameAmount(item.buyIn,item.buyCurrency)}`
        ]))}</select></label>
        ${data.entryManagement?entryLimitField(data.templates[0].entryLimit):''}
        ${staffAccounts!==null?`<label>담당 딜러 (선택)<select name="dealer" data-searchable-select="담당 딜러">${options([
          ['','미지정'],...namedDealers.map(account=>[account.id,`${account.name} · ${account.email}`])
        ],'')}</select></label>`:''}
        <button class="primary">새 게임 생성</button>
      </form>`:'<p>등록된 게임 종류가 없습니다.</p><button type="button" data-action="tab" data-tab="templates">게임 종류 등록</button>'}
    </section>
    <section class="panel action-panel game-entry-panel"><h2>바이인 등록</h2>
      ${data.entryManagement?entryRegistration(running):accepting.length?`<form class="stack" data-form="buy">
        ${memberPicker('회원',memberChoices())}
        <label>게임 번호<select name="game" data-searchable-select="게임 번호">${options(accepting.map(game=>[
          game.no,`${gameTitle(game)} · ${gameAmount(game.buyIn,game.buyCurrency)}`
        ]))}</select></label><button class="primary">등록하고 포인트 차감</button>
      </form>`:'<p class="small">참가 접수 중인 게임이 없습니다.</p>'}
    </section>
    <section class="game-live-panel" aria-labelledby="live-games-heading"><div class="heading"><h2 id="live-games-heading">진행 중인 게임</h2><span class="game-live-count">${running.length}개</span></div>
      <div class="games">${running.map(gameCard).join('') || '<p class="empty-state">진행 중인 게임이 없습니다.</p>'}</div>
    </section>
  </div>
  <section class="panel game-archive" aria-labelledby="closed-games-heading">
    <div class="heading"><h2 id="closed-games-heading">종료된 게임 이력</h2>
      ${data.entryManagement?`<div class="row">
        <label>종료 영업일 (KST)<input type="date" data-game-history-date value="${escapeHtml(gameHistory.day)}"></label>
        <button type="button" data-action="today-history">최근 영업일</button>
      </div>`:''}
    </div>
    <p class="small">종료 시각 기준 · 당일 19:00~다음 날 19:00 (KST)</p>
    <div class="grid">${closed.map(gameCard).join('') || '<p class="empty-state">해당하는 종료 게임이 없습니다.</p>'}</div>
    ${data.entryManagement && (closed.length || gameHistory.cursors.length>1)?historyControls(gameHistory,'games'):''}
  </section>`;

}

let directoryQuery='';

const memberMetrics=[
  ['종료 경기',member=>member.matches ?? finishedResults(member.id).length,'회'],
  ['우승',member=>member.wins ?? finishedResults(member.id).filter(({player})=>player.rank===1).length,'회'],
  ['누적 순위 점수',member=>member.score ?? finishedResults(member.id).reduce((sum,{player})=>sum+player.score,0),'점']
];

function matchesDirectory(member){
  const query=directoryQuery.trim().normalize('NFC').toLowerCase();
  return [member.name,member.memberName ?? ''].some(name=>name.normalize('NFC').toLowerCase().includes(query));
}

async function loadMemberAchievementGrades(){
  try{
    return await supabaseBackend.rpc('oceans_admin_member_achievement_grades');
  }catch(error){
    return null;
  }
}

function memberAchievementGrade(member){
  const count=data.memberAchievementGrades?.counts?.[member.id];
  if(!Number.isInteger(count)) return '<span class="small">미집계</span>';
  const index=achievementGrades.findLastIndex(([,goal])=>goal<=count);
  return `<span class="admin-member-grade">${achievementBadge(index)}<span>${achievementGrades[index][0]}</span></span>`;
}

function memberAdmin(){
  const selected=data.members.find(member=>member.id===selectedMember);
  return `<div class="page-title"><h1>회원 관리</h1></div><div class="member-management">
    <section class="panel member-directory" data-member-directory>
      <div class="heading"><h2>회원 목록</h2><span class="small" data-directory-count aria-live="polite">${data.members.filter(matchesDirectory).length}명</span></div>
      <label>회원 검색<input type="search" data-directory-search placeholder="닉네임 또는 이름" autocomplete="off" value="${escapeHtml(directoryQuery)}"></label>
      <ul class="member-directory-list">${data.members.map(member=>`<li data-directory-member="${escapeHtml(member.id)}" ${matchesDirectory(member)?'':'hidden'}>
        <button type="button" data-action="member-detail" data-id="${escapeHtml(member.id)}" aria-current="${member.id===selectedMember}">
          <span><strong class="admin-member-nickname">${escapeHtml(member.name)}</strong>${member.memberName?`<small>${escapeHtml(member.memberName)}</small>`:''}${memberAchievementGrade(member)}</span><span class="member-directory-balances"><strong>${points(member.balance)}</strong>
          ${data.premiumTickets?`<small>${gameAmount(member.ticketBalance,'ticket')}</small>`:''}</span>
        </button>
      </li>`).join('')}</ul>
      <p class="empty-state" data-directory-empty ${data.members.some(matchesDirectory)?'hidden':''}>${data.members.length?'검색 결과가 없습니다.':'등록된 회원이 없습니다.'}</p>
    </section>
    <div id="member-detail" tabindex="-1">
      ${selected?`<section class="panel hero">
        <div class="heading"><h2>${escapeHtml(selected.name)}</h2><div class="row"><button type="button" data-action="member-adjustment">발급 · 회수</button>
        ${data.memberPasswordReset?`<button type="button" data-action="reset-member-password" data-id="${escapeHtml(selected.id)}">비밀번호 초기화</button>`:''}
        </div></div><form class="row" data-form="member-name"><input type="hidden" name="member" value="${escapeHtml(selected.id)}"><label>회원 이름<input name="memberName" value="${escapeHtml(selected.memberName ?? '')}" maxlength="40" required></label><button type="submit">이름 저장</button></form><p class="balance-label">사용 가능 포인트</p>
        <div class="balance">${points(selected.balance)}</div>
        <div class="admin-member-grade-detail"><span>업적등급</span> ${memberAchievementGrade(selected)}
          ${data.memberAchievementGrades?.updatedAt?`<span class="small">${transactionTime(data.memberAchievementGrades.updatedAt)} 기준</span>`:''}
        </div>
      </section>
      ${data.premiumTickets?`<section class="panel"><h2>${ticketName}</h2>
        <p>보유 <strong>${format(selected.ticketBalance)}장</strong></p>
        ${ticketHistory(data.tickets ?? [])}
      </section>`:''}
      <div class="stats member-metrics">${memberMetrics.map(([label,value,unit])=>stat(label,format(value(selected))+unit)).join('')}</div>
      <section class="panel"><h2>경기 결과</h2>${gameResults(selectedMember,data.entryManagement?memberHistory.games:data.games)}
        ${data.entryManagement && (memberHistory.games.length || memberHistory.cursors.length>1)?historyControls(memberHistory,'member'):''}
      </section>
      <section class="panel"><div class="heading"><h2>포인트 이력</h2>${ledgerFilter()}</div>${ledgerView(selectedMember)}</section>`
        :'<p class="empty-state">등록된 회원의 잔액과 경기 결과를 여기에서 확인할 수 있습니다.</p>'}
    </div>
  </div>`;
}

async function loadStaffAccounts(){
  const activeSession=supabaseBackend.sessionId();
  const accounts=await supabaseBackend.rpc('oceans_staff_accounts');
  if(supabaseBackend.sessionId()===activeSession) staffAccounts=accounts;
}

function accountPage(){
  return `<h1>계정 관리</h1>
    <section class="panel">
      <div class="row"><h2>관리자 · 딜러 계정</h2><a href="${escapeHtml(branchUrl('dealer.html'))}" target="_blank" rel="noopener">딜러 로그인 열기 ↗</a></div>
      ${staffAccounts===null?'<p>계정 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>':
        table(['계정 유형','이름','이메일','발급일 (한국 시간)','관리'],staffAccounts.map(account=>[
          staffRoleLabels[account.role],escapeHtml(account.name || '미등록'),escapeHtml(account.email || '—'),transactionTime(account.createdAt),
          account.id?`<button type="button" data-action="staff-name" data-id="${escapeHtml(account.id)}">${account.name?'이름 수정':'이름 등록'}</button>`:'—'
        ]),'발급된 관리자 · 딜러 계정이 없습니다.',true)}
    </section>
    <section class="panel"><h2>새 계정 발급</h2>
    <form class="stack" data-form="issue-account">
      <label>계정 유형<select name="role"><option value="member">회원</option><option value="admin">관리자</option><option value="dealer">딜러</option></select></label>
      <label><span data-account-name>닉네임</span><input name="name" maxlength="40" autocomplete="off" required></label>
      <label>이름<input name="displayName" maxlength="40" autocomplete="off" required></label>
      <p data-member-password-hint>초기 비밀번호는 <strong>000000</strong>입니다. 회원이 첫 로그인에서 새 비밀번호를 설정합니다.</p>
      <label data-account-password hidden>비밀번호 (12자 이상)
        <input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password" disabled></label>
      <button class="primary">계정 발급</button>
    </form>
  </section>`;
}

function setAccountFields(form){
  const isMember=form.elements.role.value==='member';
  form.querySelector('[data-account-name]').textContent=isMember?'닉네임':staffRoleLabels[form.elements.role.value]+' 이메일';
  form.querySelector('[data-account-password]').hidden=isMember;
  form.querySelector('[data-member-password-hint]').hidden=!isMember;
  const name=form.elements.name;
  const password=form.elements.password;
  const displayName=form.elements.displayName;
  displayName.value='';
  name.type=isMember?'text':'email';
  name.maxLength=isMember?40:254;
  password.disabled=isMember;
  password.required=!isMember;
  name.value='';
  password.value='';
}

async function applySnapshot(next,member=selectedMember){
  const activeSession=supabaseBackend.sessionId();
  const id=next.members.some(item=>item.id===member)?member:next.members[0]?.id;
  let ledger=allLedger;
  if(tab==='points'){
    try{ledger=await loadAdminLedger(emptyAdminLedger(allLedger?.kind,allLedger?.member,allLedger?.day));}
    catch(error){
      if(error.code!=='PGRST202') throw error;
      ledger=null;
    }
  }
  if(id && (tab==='members' || (tab==='points' && !ledger))){
    next.ledger=await supabaseBackend.rpc('oceans_ledger',{p_member:id});
  }
  if(tab==='members') next.memberAchievementGrades=await loadMemberAchievementGrades();
  if(next.premiumTickets && tab==='members' && id) next.tickets=await supabaseBackend.rpc('oceans_ticket_history',{p_member:id});
  const closed=next.entryManagement && tab==='games'?await loadHistory(emptyHistory(gameHistory.day)):null;
  const memberClosed=next.entryManagement && tab==='members' && id?await loadHistory(emptyHistory(),id):null;
  if(!activeSession || activeSession!==supabaseBackend.sessionId()) throw new Error('다시 로그인해 주세요.');
  data=next;
  allLedger=ledger;
  selectedMember=id;
  if(closed) gameHistory=closed;
  if(memberClosed) memberHistory=memberClosed;
}

async function refreshRemote(member=selectedMember){
  await applySnapshot(await supabaseBackend.rpc('oceans_snapshot'),member);
}

function resetAdmin(){
  staffAccounts=null;
  session=null;
  pendingRequests.clear();
  allLedger=null;
  adjustmentMember='';
  pointStatistics=initialPointStatistics();
  pointStatisticsExpanded=false;
  dailyStatistics=initialDailyStatistics();
  gameStatistics=initialGameStatistics();
  tab='points';
  selectedMember=undefined;
  directoryQuery='';
  entrySelection={game:'',kind:'buy'};
  gameHistory=emptyHistory(latestBusinessDay(new Date()));
  memberHistory=emptyHistory();
  announcementOpen=false;
  announcementDraft=null;
  announcementGenerated=null;
  ledgerKind='';
  message='';
  render();
}

async function signInAdmin(snapshot){
  tab='points';
  await applySnapshot(snapshot);
  session={role:'admin'};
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
  if(mode==='member-name'){
    const member=data.members.find(item=>item.id===get('member'));
    if(!member) return;
    member.memberName=await supabaseBackend.rpc('oceans_admin_set_member_name',{
      p_member:member.id,p_name:get('memberName')
    });
    message='회원 이름을 저장했습니다.';
    render();
    return;
  }
  if(mode==='template-category'){
    const template=data.templates.find(item=>item.id===get('template'));
    if(!template || template.category===get('category')) return;
    await supabaseBackend.rpc('oceans_set_template_category',{p_template:template.id,p_category:get('category')});
    template.category=get('category');
    message='게임 구분을 저장했습니다. 새로 열리는 게임부터 적용돼요.';
    render();
    return;
  }
  if(mode==='issue-account'){
    const account={role:get('role'),name:get('name'),displayName:get('displayName').trim()};
    if(account.role!=='member') account.password=get('password');
    const issued=await supabaseBackend.issueAccount(account);
    status=issued.role!=='member'?`${issued.displayName || issued.name} ${staffRoleLabels[issued.role]} 계정을 발급했습니다.`:
      `${issued.name} 회원 계정을 발급했습니다. 초기 비밀번호는 000000입니다.`;
  }else if(mode==='adjust-tickets'){
    nextMember=get('member');
    await retryableRpc('oceans_adjust_tickets',{p_member:nextMember,p_kind:get('kind'),p_amount:Number(get('amount')),p_reason:get('reason')});
    status='티켓을 처리했습니다.';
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
  }else if(mode==='entry'){
    const kind=get('kind');
    const payload={p_game:get('game'),p_member:get('member'),p_kind:kind};
    if(data.entryAmountOverride && (kind==='buy' || data.entryAmountOverride==='all')){
      const amount=get('entryAmount');
      if(!positiveInteger(amount,true)) throw new Error('차감량에는 0 이상의 정수를 입력해 주세요.');
      payload.p_amount=Number(amount);
    }
    await retryableRpc('oceans_register_game_entry',payload);
    status=payload.p_amount===0?`무료 ${entryKinds[kind]}을 등록했습니다.`:`${entryKinds[kind]}을 등록했습니다.`;
  }else{
    const payload={p_action:mode};
    if(mode==='template'){
      const prizes=values.getAll('prize');
      const tickets=values.getAll('prizeTickets');
      Object.assign(payload,{p_name:get('name'),p_buy_in:Number(get('buyIn')),
        p_rules:values.getAll('score').map((score,index)=>({score:Number(score),prize:prizes[index]===''?null:Number(prizes[index]),
          ...(tickets.length?{prizeTickets:tickets[index]===''?null:Number(tickets[index])}:{})}))});
    }
    if(mode==='open') payload.p_template=get('template');
    if(get('game')) payload.p_game=get('game');
    if(get('member')) payload.p_member=get('member');
    if(['out','undo_out','finish'].includes(mode)){
      const game=liveGames().find(item=>item.no===Number(payload.p_game));
      if(game?.settlementEditId) payload.p_request_id=game.settlementEditId;
    }
    if(mode==='out'){
      payload.p_rank=Number(get('rank'));
      payload.p_prize=get('prize')===''?null:Number(get('prize'));
      if(get('prizeTickets')!==null) payload.p_prize_tickets=Number(get('prizeTickets'));
    }
    const entryLimit=get('entryLimit');
    if(data.entryManagement && mode==='open'){
      const open={p_template:payload.p_template,p_entry_limit:entryLimit===''?null:Number(entryLimit)};
      if(get('dealer')) open.p_dealer=get('dealer');
      await retryableRpc('oceans_open_game',open);
    }else if(data.entryManagement && mode==='template'){
      delete payload.p_action;
      await supabaseBackend.rpc(data.premiumTickets?'oceans_register_template_with_currency':'oceans_register_template',{
        ...payload,p_entry_limit:entryLimit===''?null:Number(entryLimit),
        ...(data.gameCategories?{p_category:get('category')}:{}),
        ...(data.premiumTickets?{p_buy_currency:get('buyCurrency')}:{})
      });
    }else if(mode==='open') await retryableRpc('oceans_game_command',payload);
    else await supabaseBackend.rpc(payload.p_prize_tickets!==undefined?'oceans_game_command_with_prizes':'oceans_game_command',payload);
    if(data.editableResults && ['out','undo_out'].includes(mode)){
      const player=data.games.find(item=>item.no===Number(payload.p_game))?.players.find(item=>item.member===payload.p_member);
      if(player){
        const rule=data.games.find(item=>item.no===Number(payload.p_game)).rules[payload.p_rank-1];
        Object.assign(player,mode==='out'
          ?{rank:payload.p_rank,score:rule?.score ?? 0,prize:payload.p_prize,prizeTickets:payload.p_prize_tickets ?? rule?.prizeTickets ?? 0,prizeCurrency:'points'}
          :{rank:null,score:null,prize:null,prizeTickets:0});
      }
      status=mode==='out'?'결과를 저장했습니다.':'아웃을 취소했습니다.';
    }
  }
  // The write has completed. Clear the form even if the follow-up read fails.
  message=status;
  if(mode==='adjust' || mode==='adjust-tickets') adjustmentMember='';
  try {
    if(mode==='issue-account') await loadStaffAccounts();
    else await refreshRemote(nextMember);
  }
  catch { message+= ' 목록을 갱신하려면 새로고침 버튼을 눌러 주세요.'; }
  ledgerKind='';
  render();
  if(mode==='out' && data.editableResults){
    const trigger=Array.from(app.querySelectorAll('[data-action="edit-result"]')).find(button=>
      button.dataset.game===get('game') && button.dataset.member===get('member'));
    trigger?.focus({preventScroll:true});
  }
}

function showPrizeFields(form,useSaved=false){
  const game=data.games.find(item=>item.no===Number(form.elements.game.value));
  const rule=game.rules[Number(form.elements.rank.value)-1];
  const prize=rule?.prize ?? null;
  form.elements.prize.readOnly=!allLedger && prize!==null;
  form.elements.prize.required=Boolean(allLedger) || prize===null;
  const saved=useSaved && form.hasAttribute('data-result-editor')
    ?game.players.find(item=>item.member===form.elements.member.value):null;
  const defaults=prizeAmounts(saved?.rank!=null?saved:rule);
  form.elements.prize.value=defaults.points;
  if(form.elements.prizeTickets) form.elements.prizeTickets.value=defaults.tickets;
  if(form.hasAttribute('data-result-editor')) return;
  form.querySelector('[data-prize-note]').textContent=prize===null && !rule?.prizeTickets
    ?'기본 프라이즈가 없어 수량을 0으로 채웠습니다. 필요하면 수정할 수 있습니다.'
    :allLedger
      ?'템플릿 기본 프라이즈를 불러왔습니다. 지급 수량을 바꿀 수 있습니다.'
      :'템플릿 기본 프라이즈입니다. 수정하려면 6차 DB 업데이트를 적용해 주세요.';
}

function render(){
  document.body.classList.toggle('admin-shell',Boolean(session));
  header.innerHTML=`<div class="topbar">
    <span class="admin-wordmark" aria-label="Oceans Pub">OCEANS<span aria-hidden="true">♦</span>PUB</span>
    ${session?`${data.branches?`<div class="admin-branches">
      <div data-branch-picker></div><button type="button" data-action="add-branch">지점 추가</button>
    </div>`:''}<nav aria-label="주 메뉴">
      <div class="nav-group" role="group" aria-labelledby="shop-nav-heading">
        <h2 id="shop-nav-heading">매장 관리</h2>
        ${[
          ['points','포인트 관리'],['point-stats','통계'],['games','게임 진행'],['templates','게임 종류'],['members','회원 관리'],['accounts','계정 관리']
        ].map(([id,label])=>`<button data-action="tab" data-tab="${id}" aria-current="${tab===id}">${label}</button>`).join('')}
      </div>
      <div class="nav-group" role="group" aria-labelledby="ranking-nav-heading">
        <h2 id="ranking-nav-heading">미션과 랭킹 관리</h2>
        <a class="nav-link" href="${escapeHtml(branchUrl('weekly-ranking.html'))}" target="_blank" rel="noopener">주간랭킹 <span aria-hidden="true">↗</span></a>
        <a class="nav-link" href="${escapeHtml(branchUrl('monthly-bingo.html'))}">월간 빙고</a>
        <a class="nav-link" href="${escapeHtml(branchUrl('monthly-missions.html'))}">월간 미션</a>
        <a class="nav-link" href="${escapeHtml(branchUrl('star-mission.html'))}">별 미션</a>
      </div>
    </nav>
      <div class="account"><span>관리자</span><button data-action="refresh">새로고침</button><button data-action="logout">로그아웃</button></div>`:''}</div>`;
  app.innerHTML=`<p class="status" role="status">${escapeHtml(message)}</p>`+
    (!session?loginPage({subtitle:'회원 · 포인트 · 게임 운영',title:'관리자 로그인',nameLabel:'관리자 이메일',passwordLabel:'비밀번호'}):
      ({games:gamePage,templates:templatePage,points:pointPage,'point-stats':pointStatisticsPage,members:memberAdmin,accounts:accountPage})[tab]());
  if(session) renderBranchPicker(header.querySelector('[data-branch-picker]'),data.branches);
  const selectedDay=app.querySelector('[data-action="game-chart-day"][aria-pressed="true"]');
  if(selectedDay){
    const chart=selectedDay.closest('.point-chart-scroll');
    chart.scrollLeft=selectedDay.getBoundingClientRect().left-chart.getBoundingClientRect().left-chart.clientWidth/2;
  }
  app.querySelectorAll('[data-form="out"]').forEach(form=>showPrizeFields(form,true));
  const entryForm=app.querySelector('[data-form="entry"]');
  if(entryForm) updateEntryRegistration(entryForm);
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
  if(action==='staff-name'){
    const account=staffAccounts?.find(item=>item.id===button.dataset.id);
    if(!account) return;
    const name=window.prompt(`${account.email} 계정에 표시할 이름`,account.name ?? '')?.trim();
    if(!name || name===account.name) return;
    return runRemote(async()=>{
      await supabaseBackend.rpc('oceans_set_staff_name',{p_user:account.id,p_name:name});
      account.name=name;
      message='이름을 저장했습니다.';
      render();
    },'이름을 저장하는 중…');
  }
  if(action==='add-branch'){
    const name=window.prompt('추가할 지점 이름을 입력해 주세요.','')?.trim();
    if(!name) return;
    return runRemote(async()=>{
      const branch=await supabaseBackend.rpc('oceans_add_branch',{p_name:name});
      switchBranch(branch);
    },'지점을 추가하는 중…');
  }
  if(action==='tab'){
    const nextTab=button.dataset.tab;
    const showTab=()=>{
      tab=nextTab;ledgerKind='';message='';render();
      const title=app.querySelector('h1');
      title?.setAttribute('tabindex','-1');
      title?.focus({preventScroll:true});
      window.scrollTo(0,0);
    };
    if(nextTab==='accounts'){
      showTab();
      return runRemote(async()=>{await loadStaffAccounts();render();},'계정 목록을 불러오는 중…');
    }
    if(nextTab==='point-stats'){
      return runRemote(async()=>{
        await refreshStatistics();
        showTab();
      },'포인트 통계를 불러오는 중…');
    }
    if(nextTab==='points' && allLedger){
      return runRemote(async()=>{allLedger=await loadAdminLedger(emptyAdminLedger(allLedger.kind,allLedger.member,allLedger.day));showTab();});
    }
    if((data.entryManagement && nextTab==='games') || (nextTab==='members' && selectedMember)){
      return runRemote(async()=>{
        if(nextTab==='games'){
          [gameHistory]=await Promise.all([
            loadHistory(emptyHistory(latestBusinessDay(new Date()))),
            loadStaffAccounts().catch(error=>{if(error.code!=='PGRST202') throw error;})
          ]);
        }
        else{
          const [ledger,grades]=await Promise.all([
            supabaseBackend.rpc('oceans_ledger',{p_member:selectedMember}),loadMemberAchievementGrades()
          ]);
          data.ledger=ledger;
          data.memberAchievementGrades=grades;
          if(data.premiumTickets) data.tickets=await supabaseBackend.rpc('oceans_ticket_history',{p_member:selectedMember});
          if(data.entryManagement) memberHistory=await loadHistory(emptyHistory(),selectedMember);
        }
        showTab();
      });
    }
    return showTab();
  }
  if(action==='game-chart-day'){
    return selectStatisticsDay(button.dataset.period,'[data-action="game-chart-day"][aria-pressed="true"]');
  }
  if(['daily-stat-previous','daily-stat-next','daily-stat-today'].includes(action)){
    const today=latestBusinessDay(new Date());
    const day=action==='daily-stat-today'?today:
      offsetStatisticsDay(dailyStatistics.day,action==='daily-stat-previous'?-1:1);
    if(day<=today) return selectStatisticsDay(day,`[data-action="${action}"]:not(:disabled)`);
    return;
  }
  if(action==='point-chart-period'){
    const row=pointStatistics.rows?.find(item=>item.period===button.dataset.period);
    if(!row) return;
    pointStatistics.selected=row.period;
    for(const item of app.querySelectorAll('[data-action="point-chart-period"]')){
      item.setAttribute('aria-pressed',String(item===button));
    }
    app.querySelector('[data-chart-reading]').innerHTML=chartReading(row);
    return;
  }
  if(action==='member-adjustment'){
    adjustmentMember=selectedMember;
    tab='points';
    ledgerKind='';
    message='';
    return runRemote(async()=>{
      await refreshRemote(selectedMember);
      render();
      const panel=app.querySelector('#point-adjustment');
      panel?.scrollIntoView({block:'center'});
      panel?.querySelector('[name="amount"]')?.focus({preventScroll:true});
    });
  }
  if(action==='focus-point-adjustment'){
    const panel=app.querySelector('#point-adjustment');
    (panel?.querySelector('select[data-searchable-select]') ?? panel)?.focus({preventScroll:true});
    panel?.scrollIntoView({block:'start'});
    return;
  }
  if(action==='toggle-announcement'){
    announcementOpen=!announcementOpen;
    render();
    if(announcementOpen && announcementDraft===null){
      return runRemote(fetchAnnouncement,'카톡 현황 문구를 만드는 중…');
    }
    return;
  }
  if(action==='generate-announcement'){
    if(announcementDraft!==null && announcementDraft!==announcementGenerated &&
       !window.confirm('수정한 문구를 최신 게임 현황으로 바꿀까요?')) return;
    return runRemote(fetchAnnouncement,'카톡 현황 문구를 만드는 중…');
  }
  if(action==='copy-announcement') return copyAnnouncement();
  if(action==='history-next' || action==='history-previous'){
    const forward=action==='history-next';
    return runRemote(()=>button.dataset.scope==='ledger'?navigateAdminLedger(forward):navigateHistory(button.dataset.scope,forward));
  }
  if(action==='today-history'){
    return runRemote(async()=>{gameHistory=await loadHistory(emptyHistory(latestBusinessDay(new Date())));render();});
  }
  if(action==='refresh'){
    return runRemote(async()=>{
      if(tab==='point-stats'){
        await refreshStatistics();
      }
      else if(tab==='accounts') await loadStaffAccounts();
      else if(tab==='games') await Promise.all([refreshRemote(),loadStaffAccounts()]);
      else await refreshRemote();
      message='';
      render();
    });
  }
  if(action==='reset-member-password'){
    const member=data.members.find(item=>item.id===button.dataset.id);
    if(!member || !window.confirm(`${member.name} 회원의 비밀번호를 000000으로 초기화할까요? 기존 로그인은 종료됩니다.`)) return;
    return runRemote(async()=>{
      await supabaseBackend.memberPassword({action:'reset',member:member.id});
      message=`${member.name} 회원의 비밀번호를 000000으로 초기화했습니다. 다음 로그인 때 새 비밀번호를 설정합니다.`;
      render();
    },'비밀번호를 초기화하는 중…');
  }
  if(action==='member-detail'){
    return runRemote(async()=>{
      await refreshRemote(button.dataset.id);
      render();
      const detail=app.querySelector('#member-detail');
      detail?.focus({preventScroll:true});
      if(window.matchMedia('(max-width: 780px)').matches) detail?.scrollIntoView({block:'start'});
    });
  }
  if(action==='preview-reopen-settlement'){
    const game=gameHistory.games.find(item=>item.no===Number(button.dataset.game));
    if(!game?.canReopenSettlement) return;
    return runRemote(async()=>{
      const rows=await supabaseBackend.rpc('oceans_settlement_reversal_preview',{
        p_game:game.no,p_closed_at:game.closedAt
      });
      if(!session) return;
      app.insertAdjacentHTML('beforeend',settlementReversalDialog(game,rows));
      const dialog=app.lastElementChild;
      dialog.addEventListener('cancel',event=>{if(remotePending) event.preventDefault();});
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      dialog.showModal();
    },'회수할 프라이즈를 확인하는 중…');
  }
  if(action==='reopen-settlement'){
    const game=gameHistory.games.find(item=>item.no===Number(button.dataset.game));
    if(!game?.canReopenSettlement) return;
    const feedback=button.closest('dialog').querySelector('[data-result-feedback]');
    feedback.removeAttribute('data-tone');
    feedback.textContent='정산을 취소하는 중…';
    return runRemote(async()=>{
      const opened=await retryableRpc('oceans_reopen_settlement',{p_game:game.no,p_closed_at:game.closedAt});
      if(!session) return;
      gameHistory.games=gameHistory.games.filter(item=>item.no!==game.no);
      data.games=[...data.games.filter(item=>item.no!==game.no),opened];
      message=`#${game.no} 정산을 취소했습니다. 순위와 프라이즈를 수정한 뒤 다시 정산해 주세요.`;
      try{await refreshRemote();}
      catch{message+=' 최신 내역은 새로고침 후 확인해 주세요.';}
      render();
      const editButton=Array.from(app.querySelectorAll('[data-action="edit-result"]'))
        .find(item=>Number(item.dataset.game)===game.no);
      editButton?.focus();
    },'정산을 취소하는 중…');
  }
  if(action==='edit-result'){
    const game=liveGames().find(item=>item.no===Number(button.dataset.game));
    const player=game?.players.find(item=>item.member===button.dataset.member);
    if(!player) return;
    app.insertAdjacentHTML('beforeend',gameResultForm(game,player));
    const dialog=app.lastElementChild;
    showPrizeFields(dialog.querySelector('form'),true);
    dialog.addEventListener('cancel',event=>{if(remotePending) event.preventDefault();});
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
    return;
  }
  if(action==='close-result-editor'){
    button.closest('dialog').close();
    return;
  }
  if(action==='undo-result'){
    const values=new FormData();
    values.set('game',button.dataset.game);
    values.set('member',button.dataset.member);
    return runRemote(()=>remoteSubmit('undo_out',values),'아웃을 취소하는 중…');
  }
  if(action==='cancel-member-entry'){
    const game=liveGames().find(item=>item.no===Number(button.dataset.game));
    const player=game?.players.find(item=>item.member===button.dataset.member && item.rank===null);
    if(!player) return;
    const name=memberName(player.member);
    if(!window.confirm(`#${game.no} ${game.name}에서 ${name} 회원의 참가를 취소할까요? 실제 차감한 수량이 반환됩니다.`)) return;
    return runRemote(async()=>{
      const refunded=await retryableRpc('oceans_cancel_member_entry',{p_game:game.no,p_member:player.member});
      game.players=game.players.filter(item=>item.member!==player.member);
      game.entriesUsed-=(player.entries?.buy ?? 0)+(player.entries?.reentry ?? 0);
      message=refunded?`${name} 회원의 참가를 취소하고 ${gameAmount(refunded,game.buyCurrency)}를 반환했습니다.`:`${name} 회원의 참가를 취소했습니다. 반환할 바이인은 없습니다.`;
      try{await refreshRemote();}
      catch{message+=' 최신 잔액은 새로고침 후 확인해 주세요.';}
      render();
    },'참가를 취소하는 중…');
  }
  if(action==='cancel-game'){
    const game=liveGames().find(item=>item.no===Number(button.dataset.game));
    if(!game) return;
    const refund=game.players.length?' 참가자의 바이인은 반환됩니다.':'';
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
    const game=liveGames().find(item=>item.no===Number(button.dataset.game));
    if(!game || !game.players.length || game.players.some(player=>player.rank===null || player.prize===null)) return;
    if(data.editableResults){
      const recipients=game.players.map(player=>({player,...prizeAmounts(player)}))
        .filter(prize=>prize.points>0 || prize.tickets>0)
        .sort((a,b)=>a.player.rank-b.player.rank);
      const pointTotal=recipients.reduce((total,prize)=>total+prize.points,0);
      const ticketTotal=recipients.reduce((total,prize)=>total+prize.tickets,0);
      app.insertAdjacentHTML('beforeend',`<dialog class="panel result-dialog settlement-dialog" aria-labelledby="finish-title">
        <form class="stack" data-form="finish" data-result-editor>
          <h2 id="finish-title">${escapeHtml(gameTitle(game))} 정산</h2>
          <input type="hidden" name="game" value="${game.no}">
          <div class="stats">${stat('지급 대상',recipients.length+'명')}${stat('포인트',points(pointTotal))}
            ${stat('프리미엄 티켓',format(ticketTotal)+'장')}</div>
          ${table(['순위','회원','포인트','티켓'],recipients.map(({player,points:quantity,tickets})=>[
            player.rank+'위',escapeHtml(memberName(player.member)),points(quantity),format(tickets)+'장'
          ]),'지급할 프라이즈가 없습니다.',true)}
          <p data-result-feedback role="status"></p>
          <div class="row result-dialog-actions"><button type="button" data-action="close-result-editor" autofocus>돌아가기</button>
            <button type="submit" class="primary">정산 확정</button></div>
        </form>
      </dialog>`);
      const dialog=app.lastElementChild;
      dialog.addEventListener('cancel',event=>{if(remotePending) event.preventDefault();});
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      dialog.showModal();
      return;
    }
    const values=new FormData();
    values.set('game',button.dataset.game);
    return runRemote(()=>remoteSubmit('finish',values),'게임을 정산하는 중…');
  }
  if(action==='add-rank'){
    const rules=document.querySelector('#rules');
    rules.insertAdjacentHTML('beforeend',ruleRow(rules.children.length+1));
  }

});

app.addEventListener('input',event=>{
  if(event.target.matches('[data-directory-search]')){
    const directory=event.target.closest('[data-member-directory]');
    directoryQuery=event.target.value;
    const matches=new Set(data.members.filter(matchesDirectory).map(member=>member.id));
    for(const item of directory.querySelectorAll('[data-directory-member]')){
      item.hidden=!matches.has(item.dataset.directoryMember);
    }
    directory.querySelector('[data-directory-count]').textContent=`${matches.size}명`;
    directory.querySelector('[data-directory-empty]').hidden=matches.size>0;
    return;
  }
  if(event.target.id==='kakao-message'){
    announcementDraft=event.target.value;
    app.querySelector('[data-action="copy-announcement"]').disabled=!announcementDraft.trim();
    return;
  }
  const form=event.target.form;
  if(form?.dataset.form==='entry' && event.target.name==='entryAmount') updateEntryCharge(form);
});

app.addEventListener('toggle',event=>{
  if(event.target.matches('[data-point-summary]')) pointStatisticsExpanded=event.target.open;
},true);

app.addEventListener('change',event=>{
  if(event.target.form?.dataset.form==='point-statistics' && event.target.name==='unit'){
    const unit=event.target.value;
    event.target.value=pointStatistics.unit;
    return runRemote(async()=>{
      pointStatistics=await loadPointStatistics({...pointStatistics,unit});
      message='';
      render();
      app.querySelector('[data-form="point-statistics"] [name="unit"]')?.focus();
    },'포인트 통계를 불러오는 중…');
  }
  if(event.target.matches('[data-game-history-date]')){
    const day=event.target.value || latestBusinessDay(new Date());
    event.target.value=gameHistory.day;
    return runRemote(async()=>{gameHistory=await loadHistory(emptyHistory(day));render();});
  }
  if(event.target.form?.dataset.form==='issue-account' && event.target.name==='role'){
    setAccountFields(event.target.form);
  }
  if(event.target.matches('[data-member-filter]')){
    const id=event.target.value;
    if(!id) return;
    event.target.value=selectedMember;
    return runRemote(async()=>{await refreshRemote(id);render();});
  }
  if(event.target.matches('[data-ledger-filter]')){
    ledgerKind=event.target.value;
    render();
    app.querySelector('[data-ledger-filter]')?.focus();
  }
  if(event.target.form?.dataset.form==='entry'){
    if(['game','kind'].includes(event.target.name)) updateEntryRegistration(event.target.form);
    if(event.target.name==='member') updateEntryCharge(event.target.form,true);
  }
  if(event.target.name==='template' && data.entryManagement){
    const template=data.templates.find(item=>item.id===event.target.value);
    event.target.form.elements.entryLimit.value=template?.entryLimit ?? '';
  }
  if(event.target.form?.dataset.form==='adjust-tickets' && event.target.name==='kind'){
    event.target.form.elements.reason.innerHTML=reasonOptions(event.target.value==='revoke'?'회수':'발급');
  }
  if(event.target.form?.dataset.form==='adjust' && event.target.name==='kind'){
    event.target.form.elements.reason.innerHTML=reasonOptions(event.target.value);
    event.target.form.querySelector('[data-adjust-submit]').textContent='포인트 '+event.target.value;
  }
  if(event.target.name==='rank') showPrizeFields(event.target.form);
});

app.addEventListener('submit',event=>{
  event.preventDefault();
  const mode=event.target.dataset.form;
  const values=new FormData(event.target);
  if(mode==='admin-ledger-filter'){
    return runRemote(async()=>{
      allLedger=await loadAdminLedger(emptyAdminLedger(values.get('kind'),values.get('filterMember'),values.get('day')));
      message='';
      render();
    },'거래 이력을 불러오는 중…');
  }
  if(mode==='adjust' || mode==='adjust-tickets'){
    const member=data.members.find(item=>item.id===values.get('member'));
    const amount=Number(values.get('amount'));
    if(!member || !positiveInteger(values.get('amount'))) return;
    const ticket=mode==='adjust-tickets';
    const revoke=['회수','revoke'].includes(values.get('kind'));
    const after=(ticket?member.ticketBalance:member.balance)+(revoke?-amount:amount);
    const currency=ticket?'ticket':'points';
    if(!window.confirm(`${member.name}${member.memberName?' ('+member.memberName+')':''} · ${gameAmount(amount,currency)} ${revoke?'회수':'발급'}\n예상 잔액 ${gameAmount(after,currency)} · 사유 ${values.get('reason')}`)) return;
  }
  if(mode==='daily-statistics'){
    return selectStatisticsDay(values.get('day'),'[data-form="daily-statistics"] [name="day"]');
  }
  if(mode==='game-statistics'){
    return runRemote(async()=>{
      await loadGameStatistics(values.get('from'),values.get('to'));
      message='';
      render();
    },'기간별 게임 통계를 불러오는 중…');
  }
  if(mode==='point-statistics'){
    const key=pointStatistics.unit==='day'?'month':'year';
    return runRemote(async()=>{
      pointStatistics=await loadPointStatistics({...pointStatistics,[key]:values.get('period')});
      message='';
      render();
    },'포인트 통계를 불러오는 중…');
  }
  if(event.target.hasAttribute('data-result-editor')){
    if(remotePending) return;
    const submit=event.target.querySelector('[type="submit"]');
    const feedback=event.target.querySelector('[data-result-feedback]');
    submit.disabled=true;
    feedback.removeAttribute('data-tone');
    const progress=mode==='finish'?'게임을 정산하는 중…':'결과를 저장하는 중…';
    feedback.textContent=progress;
    return runRemote(()=>remoteSubmit(mode,values),progress)
      .finally(()=>{submit.disabled=false;});
  }
  return runRemote(()=>remoteSubmit(mode,values),mode==='login'?'로그인하는 중…':'변경 내용을 저장하는 중…');
});

supabaseBackend.onSessionEnded(resetAdmin);
render();
if(supabaseBackend.hasSession()){
  void runRemote(async()=>signInAdmin(await supabaseBackend.restore()),'로그인 상태를 확인하는 중…');
}
