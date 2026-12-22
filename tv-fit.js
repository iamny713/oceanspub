'use strict';

(() => {
  const board=document.querySelector('[data-tv-board]');
  const isDisplay=new URLSearchParams(location.search).get('display')==='1';
  if(!board || (!board.matches('.ranking-board') && !isDisplay)) return;
  const landscape=matchMedia('(min-width: 761px) and (orientation: landscape)');
  const toolbar=board.previousElementSibling;
  let frame;
  const updated=document.createElement('p');
  updated.className='tv-update-time small';
  updated.hidden=true;
  board.prepend(updated);
  const clock=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function showUpdated(){
    const stamp=board.dataset.tvUpdatedAt;
    updated.hidden=!stamp;
    if(stamp) updated.textContent=`갱신 ${clock.format(new Date(stamp))} KST${'tvDelayed' in board.dataset?' · 갱신 지연':''}`;
  }
  new MutationObserver(showUpdated).observe(board,{
    attributes:true,attributeFilter:['data-tv-updated-at','data-tv-delayed']
  });
  showUpdated();


  function fit(){
    frame=undefined;
    if(!landscape.matches){
      board.removeAttribute('data-tv-fit');
      return;
    }

    const top=toolbar.getBoundingClientRect().height;
    const available=Math.max(0,innerHeight-top);
    board.dataset.tvFit='';
    board.style.setProperty('--tv-height','0px');

    function fits(scale){
      board.style.setProperty('--tv-scale',scale);
      return board.getBoundingClientRect().height<=available-2;
    }

    // Preserve legibility at high density. Standard scrolling remains available.
    let lower=.72;
    let upper=1.65;
    if(fits(upper)) lower=upper;
    else if(fits(lower)){
      for(let step=0;step<8;step++){
        const mid=(lower+upper)/2;
        if(fits(mid)) lower=mid;
        else upper=mid;
      }
    }

    board.style.setProperty('--tv-scale',lower);
    board.style.setProperty('--tv-height',Math.floor(available/lower)+'px');
  }

  function scheduleFit(){
    if(frame===undefined) frame=requestAnimationFrame(fit);
  }

  // Polling replaces ranking rows and mission names, so refit when visible data changes.
  new MutationObserver(scheduleFit).observe(board,{
    subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden']
  });
  if(typeof ResizeObserver==='function') new ResizeObserver(scheduleFit).observe(toolbar);
  window.addEventListener('resize',scheduleFit);
  document.addEventListener('fullscreenchange',scheduleFit);
  document.fonts?.ready.then(scheduleFit);
  // Advance by one readable viewport when dense content exceeds the screen.
  setInterval(()=>{
    if(!landscape.matches || !document.fullscreenElement || document.hidden) return;
    const max=document.documentElement.scrollHeight-innerHeight;
    if(max<=10) return;
    const next=scrollY>=max-10?0:Math.min(max,scrollY+innerHeight*.82);
    window.scrollTo({top:next,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  },10000);
  scheduleFit();
})();
