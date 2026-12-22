'use strict';

let memberRecords=null;
let recordsView='grade';
let recordsPeriod='month';
let recordsFilter='all';

const achievementGrades=[
  ['루키',0],['크루',10],['레귤러',20],['스페셜리스트',30],['챌린저',40],
  ['베테랑',50],['에이스',60],['마스터',75],['오션스타',90],['레전드',120]
];

const achievementGroups=[
  ['방문과 참가',[
    ['참가한 경기','played','경기',[1,10,30,50,100,200,300,500]],
    ['출석일수','visits','일',[3,5,10,20,50,100,200,300,400,500]],
    ['통산 우승','wins','승',[1,5,10,20,30,50,70,100,150]],
    ['통산 머니인','cashes','회',[1,10,30,50,100,150,200,300]]
  ]],
  ['게임 종류별 기록',[
    ['데일리 누적 우승','types.daily.wins','승',[1,3,5,10,15,25,35,50,75,100]],
    ['딥랭크 누적 우승','types.deep.wins','승',[1,3,5,10,15,25,35,50]],
    ['MTT 3위 이내','types.mtt.top3','회',[1,3,5,10,15]],
    ['MTT 우승','types.mtt.wins','승',[1,3,5,7,10]],
    ['오션스 대회 참가','types.tournament.played','회',[1,3,5,7,10,15,20]],
    ['오션스 대회 12위 이내','types.tournament.top12','회',[1,5,10]],
    ['오션스 대회 3위 이내','types.tournament.top3','회',[1,3,5]],
    ['오션스 대회 우승','types.tournament.wins','승',[1,2,3,4,5]]
  ]],
  ['하루 기록',[
    ['하루에 연속 우승','streak','연승',[2,3,4,5]],
    ['하루에 우승','dailyWins','승',[2,3,4,5]],
    ['하루에 참가','dailyGames','경기',[4,6,8]],
    ['하루에 머니인','dailyCashes','회',[2,3,4,5]]
  ]],
  ['주간랭킹',[
    ['주간랭킹 1위','weeklyFirst','회',[1,3,5,7,10]],
    ['주간랭킹 5위 이내','weeklyTop5','회',[1,3,5,10,15,20,30,40,50]]
  ]],
  ['빙고·미션·별',[
    ['누적 별','stars','개',[1,10,20,50,100]],
    ['빙고 3줄을 완성한 달','bingoLines','개월',[1,2,3,4,5,6]],
    ['월간 미션 5개 이상 달성한 달','missionFive','개월',[1,3,6]],
    ['월간 미션 6개 달성한 달','missionSix','개월',[1,3,6]]
  ]]
];
const hiddenAchievements=[
  ['월 출석일수 1위','monthlyVisitLeader','집계가 끝난 달에 출석일수 1위 (공동 1위 포함)'],
  ['월 경기 수 1위','monthlyGameLeader','집계가 끝난 달에 경기 참가 횟수 1위 (공동 1위 포함)'],
  ['프로포커플레이어','proPokerPlayer','같은 주에 MTT·오션스 대회에서 3위 이내 머니인 2회 (일요일 19시 시작)'],
  ['노리바인 대회 우승','noRebuyTournamentWin','첫 바이인만으로 오션스 대회 우승'],
  ['일주일 개근','consecutiveVisits','7일 연속 출석',7],
  ['보름 개근','consecutiveVisits','15일 연속 출석',15],
  ['세 번째엔 우승','thirdTime','같은 종류에서 두 경기 연속 준우승 후 우승'],
  ['다시 돌아온 우승자','comeback','데일리 또는 딥랭크에서 리엔트리 후 우승'],
  ['준우승 다음은 우승','winAfterSecond','같은 영업일에 준우승 직후 우승'],
  ['완벽한 하루','perfectDay','하루 3경기 이상 참가해서 전승'],
  ['오션스 올클리어','fullClear','같은 달에 올빙고와 월간 미션 6개를 모두 달성'],
  ['더블 크라운','doubleCrown','같은 영업일에 데일리와 딥랭크 모두 우승']
];
const achievementTotal=achievementGroups.reduce((sum,[,items])=>
  sum+items.reduce((count,[,,,goals])=>count+goals.length,0),hiddenAchievements.length);

function achievementValue(key){
  return Number(key.split('.').reduce((node,part)=>node?.[part],memberRecords.metrics) ?? 0);
}

function earnedHiddenAchievements(){
  return hiddenAchievements.filter(([,key,,goal=1])=>achievementValue(key)>=goal);
}

function achievementStanding(){
  const fixedAchieved=achievementGroups.reduce((sum,[,items])=>sum+items.reduce((count,[,key,,goals])=>
    count+goals.filter(goal=>achievementValue(key)>=goal).length,0),0) +
    earnedHiddenAchievements().length;
  const fullBingos=achievementValue('fullBingo');
  const achieved=fixedAchieved+fullBingos;
  const index=achievementGrades.findLastIndex(([,goal])=>goal<=achieved);
  return {achieved,fixedAchieved,fullBingos,index,current:achievementGrades[index],next:achievementGrades[index+1]};
}

function achievementBadge(index){
  return `<img class="achievement-emblem" src="icons/achievement-grades/${index+1}.png" alt="" width="96" height="80">`;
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
  const {achieved,fixedAchieved,fullBingos}=achievementStanding();
  const filter=item=>recordsFilter==='all' ||
    (recordsFilter==='earned'?item.earned>0:item.earned<item.goals.length);
  const fullBingoCard=recordsFilter!=='earned' || fullBingos>0
    ?`<article class="achievement-item"><div class="heading"><h3>올빙고를 완성한 달</h3>
      <span class="achievement-count">${format(fullBingos)}개 달성</span></div>
      <p class="achievement-next">올빙고를 완성한 달마다 업적 1개가 쌓여요.</p></article>`:'';
  const groups=achievementGroups.map(([name,items])=>{
    const stages=items.map(([title,key,unit,goals])=>{
      const value=achievementValue(key);
      return {title,value,unit,goals,earned:goals.filter(goal=>value>=goal).length};
    });
    const total=stages.reduce((count,item)=>count+item.goals.length,0);
    const earned=stages.reduce((count,item)=>count+item.earned,0);
    const cards=stages.filter(filter).map(achievementStageCard).join('')+(name==='빙고·미션·별'?fullBingoCard:'');
    return cards?`<section class="panel achievement-group">
      <div class="heading"><h2>${name}</h2><strong>${earned} / ${total}개 달성</strong></div>
      <progress aria-label="${name} 달성도" value="${earned}" max="${total}"></progress>${cards}
    </section>`:'';
  }).join('');
  const hidden=earnedHiddenAchievements();
  const hiddenVisible=recordsFilter!=='pending' && hidden.length>0;
  return `<section class="panel achievement-overview">
      <h1>내 업적</h1>
      <p><strong>${format(achieved)}</strong>개 달성</p>
      <progress aria-label="단계형 업적 달성도" value="${fixedAchieved}" max="${achievementTotal}"></progress>
      <p class="small">단계형 업적 ${fixedAchieved} / ${achievementTotal}개 · 올빙고 누적 ${format(fullBingos)}개</p>
    </section>
    ${recordControls([['all','전체'],['earned','달성 단계 있음'],['pending','남은 단계 있음']],recordsFilter,'record-filter','업적 필터')}
    ${groups || hiddenVisible?'':'<p class="empty-state">해당하는 상시 업적이 없어요.</p>'}
    ${groups}
    ${hiddenVisible?`<section class="panel achievement-group"><div class="heading"><h2>히든 업적</h2>
      <strong>${hidden.length} / ${hiddenAchievements.length}개 달성</strong></div>
      ${hidden.map(([title,,condition])=>`<article class="achievement-item"><h3>${title}</h3><p>${condition}</p></article>`).join('')}</section>`:''}`;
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

function achievementRankingPage(){
  const ranking=memberRecords.achievementRanking;
  if(!ranking?.updatedAt) return '<p class="empty-state">아직 집계된 업적 랭킹이 없어요.</p>';
  const {rows,mine,total,updatedAt}=ranking;
  const row=entry=>{
    const index=achievementGrades.findLastIndex(([,goal])=>goal<=entry.gradeCount);
    return `<li class="achievement-ranking-row">
      <strong>${entry.rank}위</strong>
      ${achievementBadge(index)}
      <span><strong>${escapeHtml(entry.nickname)}</strong><small>${achievementGrades[index][0]}</small></span>
      <strong>${entry.achieved} / ${total}</strong>
    </li>`;
  };
  return `<section class="panel achievement-ranking">
    <h2>업적 랭킹</h2>
    <p>고정 업적 기준 · ${transactionTime(updatedAt)} 집계</p>
    <h3>내 순위</h3>
    ${mine?`<ol class="record-recent">${row(mine)}</ol>`:'<p class="empty-state">고정 업적을 달성하면 순위에 표시돼요.</p>'}
    <h3>상위 20위</h3>
    ${rows.length?`<ol class="record-recent">${rows.map(row).join('')}</ol>`:'<p class="empty-state">달성 기록이 아직 없어요.</p>'}
  </section>`;
}

function memberRecordsPage(){
  return `${recordControls([['grade','업적등급'],['achievements','업적'],['ranking','업적 랭킹'],['stats','게임 통계']],recordsView,'record-view','내 기록 메뉴')}
    ${memberRecords?({grade:achievementGradePage,achievements:achievementListPage,ranking:achievementRankingPage,stats:memberGameStatsPage})[recordsView]():
      '<p class="empty-state">기록을 불러오지 못했어요. 새로고침해 주세요.</p>'}`;
}

async function readMemberRecords(){
  try { return await supabaseBackend.rpc('oceans_member_records'); }
  catch(error){ if(error.code==='PGRST202') return null; throw error; }
}
