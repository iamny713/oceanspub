'use strict';

let memberRecords=null;
let recordsView='grade';
let recordsPeriod='month';
let recordsFilter='all';
let challengeMonth=null;

const achievementGrades=[
  ['루키',0],['크루',5],['레귤러',10],['스페셜리스트',17],['챌린저',25],
  ['베테랑',35],['에이스',45],['마스터',57],['오션스타',70],['레전드',100]
];

const achievementGroups=[
  ['방문과 참가',[
    ['참가한 경기','played','경기',[1,10,30,50,100,200]],
    ['서로 다른 영업일에 참가','visits','일',[3,5,10,20,50,100]],
    ['통산 우승','wins','승',[1,5,20,50]],
    ['통산 머니인','cashes','회',[1,10,30,100]]
  ]],
  ['게임 종류별 기록',[
    ['데일리 누적 우승','types.daily.wins','승',[1,3,5,10,15,25]],
    ['랭크 누적 우승','types.ranked.wins','승',[1,3,5,10,25]],
    ['딥랭크 누적 우승','types.deep.wins','승',[1,3,5,10,25]],
    ['MTT 9위 이내','types.mtt.final','회',[1,5]],
    ['MTT 3위 이내','types.mtt.top3','회',[1,3,10]],
    ['MTT 우승','types.mtt.wins','승',[1,3,5]],
    ['오션스 대회 12위 이내','types.tournament.top12','회',[1,3]],
    ['오션스 대회 3위 이내','types.tournament.top3','회',[1,3]],
    ['오션스 대회 우승','types.tournament.wins','승',[1,3]]
  ]],
  ['하루 기록',[
    ['하루에 연속 우승','streak','연승',[2,3,4,5,6]],
    ['하루에 우승','dailyWins','승',[2,3,4,5]],
    ['하루에 참가','dailyGames','경기',[3,4,5,6,8]],
    ['하루에 머니인','dailyCashes','회',[2,3,4,5]],
    ['하루에 서로 다른 게임 종류 참가','dailyKinds','종류',[2,3]]
  ]],
  ['주간랭킹과 꾸준함',[
    ['참가한 주','weeks','주',[2,5,10]],
    ['연속으로 참가한 주','consecutiveWeeks','주',[4,8,12]],
    ['주간랭킹 10위 이내','weeklyTop10','회',[1,3,10]],
    ['주간랭킹 3위 이내','weeklyTop3','회',[1,3,10]],
    ['주간랭킹 1위','weeklyFirst','회',[1,3,10]]
  ]],
  ['빙고·미션·별',[
    ['누적 별','stars','개',[1,10,20,50,100]],
    ['빙고 3줄을 완성한 달','bingoLines','개월',[1,3,6]],
    ['올빙고를 완성한 달','fullBingo','개월',[1,3,6]],
    ['빙고 누적 달성 칸','bingoTiles','칸',[5,15,30,60,100]],
    ['월간 미션 5개 이상 달성한 달','missionFive','개월',[1,3,6]],
    ['월간 미션 6개 달성한 달','missionSix','개월',[1,3,6]],
    ['월간 미션 누적 달성','missionTiles','개',[5,15,30]]
  ]]
];
const hiddenAchievements=[
  ['첫날부터 우승','firstWin','처음 참가한 게임 종류에서 바로 우승'],
  ['세 번째엔 우승','thirdTime','같은 종류에서 두 경기 연속 준우승 후 우승'],
  ['다시 돌아온 우승자','comeback','리엔트리한 경기에서 우승'],
  ['준우승 다음은 우승','winAfterSecond','같은 영업일에 준우승 직후 우승'],
  ['전 종목 우승','threeCrown','데일리·랭크·딥랭크에서 각각 우승'],
  ['종목을 가리지 않아요','winningVariety','서로 다른 게임 종류 네 가지에서 우승'],
  ['완벽한 하루','perfectDay','하루 3경기 이상 참가해서 전승'],
  ['오션스 올클리어','fullClear','같은 달에 올빙고와 월간 미션 6개를 모두 달성'],
  ['오늘은 풀코스','allKindsDay','같은 영업일에 서로 다른 게임 종류 네 가지 참가'],
  ['더블 크라운','doubleCrown','같은 영업일에 데일리와 딥랭크 모두 우승']
];
const monthlyChallenges=[
  ['서로 다른 영업일 3일 참가','monthVisits','일',3],
  ['서로 다른 영업일에 데일리 2승','monthWinningDays','일',2],
  ['빙고 한 줄과 월간 미션 하나 달성',null,'개',2]
];
const achievementTotal=achievementGroups.reduce((sum,[,items])=>
  sum+items.reduce((count,[,,,goals])=>count+goals.length,0),hiddenAchievements.length);

function achievementValue(key){
  return Number(key.split('.').reduce((node,part)=>node?.[part],memberRecords.metrics) ?? 0);
}

function achievementStanding(){
  const achieved=achievementGroups.reduce((sum,[,items])=>sum+items.reduce((count,[,key,,goals])=>
    count+goals.filter(goal=>achievementValue(key)>=goal).length,0),0) +
    hiddenAchievements.filter(([,key])=>achievementValue(key)>0).length;
  const index=achievementGrades.findLastIndex(([,goal])=>goal<=achieved);
  return {achieved,index,current:achievementGrades[index],next:achievementGrades[index+1]};
}

function achievementBadge(index){
  return `<img class="achievement-emblem" src="icons/achievement-grades/${index+1}.webp" alt="" width="96" height="80">`;
}

function memberWalletAchievement(){
  if(!memberRecords) return '';
  const {index,current,next,achieved}=achievementStanding();
  return `<button class="member-wallet-achievement" data-record-view="grade">
    ${achievementBadge(index)}<span><strong>업적등급 · ${current[0]}</strong>
    <small>${next?`${next[0]}까지 업적 ${next[1]-achieved}개`:'최고 등급 달성'}</small></span><span aria-hidden="true">›</span>
  </button>`;
}

function recordControls(items,selected,attribute,label){
  return `<div class="record-controls" role="group" aria-label="${label}">${items.map(([id,name])=>
    `<button type="button" data-${attribute}="${id}" aria-pressed="${id===selected}">${name}</button>`
  ).join('')}</div>`;
}

function achievementGradePage(){
  const {achieved,index,current,next}=achievementStanding();
  return `<section class="panel hero achievement-grade">
    ${achievementBadge(index)}<h1>${current[0]}</h1><p>누적 업적 <strong>${achieved}개</strong></p>
    ${next?`<progress aria-label="다음 업적등급까지 진행도" value="${achieved-current[1]}" max="${next[1]-current[1]}"></progress>
    <p>${next[0]}까지 업적 ${next[1]-achieved}개</p>`:'<p>최고 등급 달성</p>'}
  </section>
  <section class="panel"><h2>업적등급 10단계</h2>
    <ol class="achievement-ladder">${achievementGrades.map(([name,goal],i)=>`
      <li ${i===index?'aria-current="true"':''}>${achievementBadge(i)}<strong>${name}</strong>
      <span>${goal}개${i===index?' · 현재':''}</span></li>`).join('')}</ol>
  </section>`;
}

function achievementCard(name,value,unit,goals){
  const earned=goals.filter(goal=>value>=goal).length;
  const goal=goals[earned];
  return `<article class="achievement-item"><div class="heading"><h3>${name}</h3>
    <strong>${goal===undefined?'달성':`${format(value)} / ${goal}${unit}`}</strong></div>
    ${goal===undefined?'':`<progress aria-label="${name} 진행도" value="${value}" max="${goal}"></progress>`}
    ${goals.length>1?`<p class="small">달성 단계 ${earned} / ${goals.length} · ${goals.join(' · ')}${unit}</p>`:''}
  </article>`;
}

function monthlyComboPage(){
  const history=memberRecords.monthlyChallenge;
  if(!history?.length) return '';
  const selected=history.find(item=>item.month===challengeMonth) ?? history[0];
  const checks=[
    ['빙고 1줄 완성',selected.bingoLines,1,'줄'],
    ['월간 미션 3개 달성',selected.missions,3,'개'],
    ['주간랭킹 10위 이내',selected.top10,1,'회'],
    ['별 10개 획득',selected.stars,10,'개']
  ];
  const completed=checks.filter(([,value,goal])=>value>=goal).length;
  return `<section class="panel monthly-combo">
    <div class="heading">
      <div><p class="small">월간 도전</p><h2>오션스 한 바퀴</h2></div>
      <label>조회 월<select data-challenge-month>${options(history.map(({month})=>[
        month,month.replace('-', '년 ')+'월'
      ]),selected.month)}</select></label>
    </div>
    <div class="heading monthly-combo-progress">
      <strong>${completed===checks.length?'도전 완료':`${completed} / ${checks.length}개 조건 달성`}</strong>
      <progress aria-label="오션스 한 바퀴 달성 조건" value="${completed}" max="${checks.length}"></progress>
    </div>
    <ul>${checks.map(([label,value,goal,unit])=>`<li data-completed="${value>=goal}">
      <span aria-hidden="true">${value>=goal?'✓':'○'}</span><strong>${label}</strong>
      <span>${value>=goal?'달성 · ':''}${format(value)} / ${goal}${unit}</span>
    </li>`).join('')}</ul>
    <p class="small">주간랭킹은 집계가 끝난 날의 월로, 별은 한국 시간 지급일의 월로 계산해요.</p>
  </section>`;
}

function achievementStageCard({title,value,unit,goals,earned}){
  const next=goals[earned];
  return `<article class="achievement-item">
    <div class="heading"><h3>${title}</h3><span class="achievement-count">${earned} / ${goals.length}개 달성</span></div>
    <p class="achievement-next">현재 <strong>${format(value)}${unit}</strong> · ${next===undefined
      ?'모든 단계 달성':`다음 목표 <strong>${format(next)}${unit}</strong>`}</p>
    <ul class="achievement-stages" aria-label="${title} 단계">${goals.map((goal,index)=>`<li data-stage="${index<earned?'earned':index===earned?'next':'locked'}">
      <span aria-hidden="true">${index<earned?'✓':index===earned?'◉':'○'}</span>
      ${format(goal)}${unit}<span class="achievement-stage-status"> · ${index<earned?'달성':index===earned?'다음':'미달성'}</span>
    </li>`).join('')}</ul>
  </article>`;
}

function achievementListPage(){
  const {achieved}=achievementStanding();
  const filter=item=>recordsFilter==='all' ||
    (recordsFilter==='earned'?item.earned>0:item.earned<item.goals.length);
  const groups=achievementGroups.map(([name,items])=>{
    const stages=items.map(([title,key,unit,goals])=>{
      const value=achievementValue(key);
      return {title,value,unit,goals,earned:goals.filter(goal=>value>=goal).length};
    });
    const total=stages.reduce((count,item)=>count+item.goals.length,0);
    const earned=stages.reduce((count,item)=>count+item.earned,0);
    const cards=stages.filter(filter).map(achievementStageCard).join('');
    return cards?`<section class="panel achievement-group">
      <div class="heading"><h2>${name}</h2><strong>${earned} / ${total}개 달성</strong></div>
      <progress aria-label="${name} 달성도" value="${earned}" max="${total}"></progress>${cards}
    </section>`:'';
  }).join('');
  const hidden=hiddenAchievements.filter(([,key])=>achievementValue(key)>0);
  const hiddenVisible=recordsFilter!=='pending' && hidden.length;
  return `<section class="panel achievement-overview">
      <h1>내 업적</h1>
      <p><strong>${achieved}</strong> / ${achievementTotal}개 달성</p>
      <progress aria-label="전체 업적 달성도" value="${achieved}" max="${achievementTotal}"></progress>
      <p class="small">목표 단계 하나를 달성할 때마다 업적 1개가 추가돼요.</p>
    </section>
    ${recordControls([['all','전체'],['earned','달성 단계 있음'],['pending','남은 단계 있음']],recordsFilter,'record-filter','업적 필터')}
    ${groups || hiddenVisible?'':'<p class="empty-state">해당하는 상시 업적이 없어요.</p>'}
    ${groups}
    ${hiddenVisible?`<section class="panel achievement-group"><div class="heading"><h2>히든 업적</h2>
      <strong>${hidden.length} / ${hiddenAchievements.length}개 달성</strong></div>
      ${hidden.map(([title,,condition])=>`<article class="achievement-item"><h3>${title}</h3><p>${condition}</p></article>`).join('')}</section>`:''}
    ${monthlyComboPage()}
    <section class="panel"><h2>이번 달 도전</h2><p class="small">월간 도전은 업적등급 집계에서 제외돼요.</p>
    ${monthlyChallenges.map(([name,key,unit,goal])=>achievementCard(name,key?achievementValue(key):
      Number(achievementValue('monthBingoLines')>0)+Number(achievementValue('monthMissionTiles')>0),unit,[goal])).join('')}</section>`;
}

function recordRateStat(label,count,total,rate){
  return `<div class="stat"><span>${label}</span><strong>${rate(count,total)}</strong>
    ${total?`<small>${format(count)} / ${format(total)}경기</small>`:''}</div>`;
}

function memberGameStatsPage(){
  const {played,wins,cashes,streak,types,recent}=memberRecords.stats[recordsPeriod];
  const rate=(count,total)=>total?(100*count/total).toFixed(1)+'%':'—';
  return `<div class="page-title"><h1>내 게임 기록</h1><p>미사점 정산 완료 경기</p></div>
    ${recordControls([['month','이번 달'],['all','전체']],recordsPeriod,'record-period','통계 기간')}
    <div class="stats record-stats">
      ${stat('참가',format(played)+'회')}${stat('최고 하루 연승',format(streak)+'연승')}
      ${recordRateStat('우승률',wins,played,rate)}${recordRateStat('머니인율',cashes,played,rate)}
    </div>
    <p class="small record-note">머니인율은 정산된 참가 경기 중 포인트나 티켓 프라이즈를 받은 비율이에요.</p>
    <section class="panel"><h2>게임 구분별 성적</h2>
      ${table(['게임 종류','참가','우승률','머니인율'],types.map(row=>[
        escapeHtml(row.name),format(row.played)+'경기',rate(row.wins,row.played),rate(row.cashes,row.played)
      ]),'참가한 경기가 없어요.',true)}</section>
    <section class="panel"><h2>최근 경기</h2>
      ${recent.length?`<ol class="record-recent">${recent.map(game=>`
        <li><span>${escapeHtml(game.name)} ${transactionTime(game.started)}</span>
          <strong>${game.rank}위${game.paid?' · 머니인':''}</strong></li>`).join('')}</ol>`:
        '<p class="empty-state">종료된 참가 경기가 없어요.</p>'}</section>`;
}

function memberRecordsPage(){
  return `${recordControls([['grade','업적등급'],['achievements','업적'],['stats','게임 통계']],recordsView,'record-view','내 기록 메뉴')}
    ${memberRecords?({grade:achievementGradePage,achievements:achievementListPage,stats:memberGameStatsPage})[recordsView]():
      '<p class="empty-state">기록을 불러오지 못했어요. 새로고침해 주세요.</p>'}`;
}

async function readMemberRecords(){
  try { return await supabaseBackend.rpc('oceans_member_records'); }
  catch(error){ if(error.code==='PGRST202') return null; throw error; }
}
