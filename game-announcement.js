'use strict';

const businessDateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'});
const businessHourFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',hourCycle:'h23'});

function latestBusinessDay(date){
  return businessDateFormat.format(new Date(date.getTime()-19*60*60*1000));
}

function eventBusinessDay(date){
  const hour=Number(businessHourFormat.format(date));
  return hour>=19 || hour<6?latestBusinessDay(date):null;
}

function announcementGameType(name){
  const key=name.trim().replace(/\s+/g,'').toLowerCase();
  if(key==='mtt' || key==='미니mtt') return '미니 MTT';
  return ['데일리','랭크','딥랭크'].includes(key)?key:name.trim();
}

function buildGameAnnouncement(games,closedGames,members,branchName){
  const groups=new Map([
    ['데일리',[]],['랭크',[]],['딥랭크',[]],['미니 MTT',[]]
  ]);

  for(const game of games.filter(item=>!item.closed).sort((a,b)=>a.no-b.no)){
    const type=announcementGameType(game.name);
    if(!groups.has(type)) groups.set(type,[]);
    groups.get(type).push(game);
  }

  const sections=Array.from(groups,([name,rounds])=>{
    const lines=rounds.map(game=>{
      const inPlay=game.players.filter(player=>player.rank===null).length;
      const entries=game.entriesUsed ?? game.players.length;
      const number=rounds.length>1?` #${game.no}`:'';
      const status=inPlay?'진행중!!':entries?'정산 대기중!!':'참가 접수중!!';
      return `▪️${name}${number} ${entries}엔트리 / ${inPlay}포 ${status}`;
    });
    if(!lines.length) lines.push(name==='미니 MTT'?'▪️수, 일 진행!!':'▪️예약중!!');
    return [name==='랭크'?'✨️  랭크 ✨':`✨ ${name} ✨`,...lines].join('\n');
  });

  const names=new Map(members.map(member=>[member.id,member.name]));
  const wins=new Map();
  for(const game of closedGames){
    if(!game.closed) continue;
    for(const player of game.players){
      if(player.rank===1 && names.has(player.member)){
        wins.set(player.member,(wins.get(player.member) ?? 0)+1);
      }
    }
  }
  const highest=Math.max(0,...wins.values());
  const leaders=Array.from(wins).filter(([,count])=>count===highest)
    .map(([id])=>names.get(id)).sort((a,b)=>a.localeCompare(b,'ko'));
  const winnerLine=leaders.length?`🎖️ ${leaders.join(', ')} 님 ${highest}승🎖️`:'▪️아직 기록된 승자가 없습니다.';

  return [
    branchName && branchName!=='미사점'?`☀️ 𝗢𝗖𝗘𝗔𝗡𝗦 𝗣𝗨𝗕 ${branchName} ☀️`:'☀️ 𝗢𝗖𝗘𝗔𝗡𝗦 𝗣𝗨𝗕 𝗠𝗜𝗦𝗔 ☀️',
    '•················· ⭑·················•',
    ...sections,
    `🏆 오늘의 다승왕 🏆\n${winnerLine}`,
    '🖤 영업시간 오후 7시 ~ 새벽 6시 🖤'
  ].join('\n\n');
}
