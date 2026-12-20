'use strict';

let memberInstallPrompt;
let memberAppInstalled=false;
const standaloneDisplay=window.matchMedia('(display-mode: standalone)');

function hideMemberInstallButton(){
  return memberAppInstalled || standaloneDisplay.matches || navigator.standalone===true;
}

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  memberInstallPrompt=event;
});
window.addEventListener('appinstalled',()=>{
  memberAppInstalled=true;
  memberInstallPrompt=null;
  const button=document.querySelector('[data-action="install-member-app"]');
  if(button) button.hidden=true;
});

function showInstallGuide(){
  const dialog=document.createElement('dialog');
  dialog.className='panel member-password-panel';
  dialog.setAttribute('aria-labelledby','member-install-title');
  dialog.innerHTML=`<div class="stack">
    <h2 id="member-install-title">홈 화면에 오션스펍 추가</h2>
    <p><strong>안드로이드</strong> · Chrome에서 메뉴 ⋮ → 홈 화면에 추가 → 설치</p>
    <p><strong>아이폰</strong> · Safari에서 공유 → 홈 화면에 추가</p>
    <form method="dialog"><button type="submit" autofocus>닫기</button></form>
  </div>`;
  // Place the guide outside the login form's event handlers.
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.showModal();
}

async function installMemberApp(){
  if(hideMemberInstallButton()) return;
  if(!memberInstallPrompt) return showInstallGuide();
  const prompt=memberInstallPrompt;
  memberInstallPrompt=null;
  try{await prompt.prompt();}
  catch{showInstallGuide();}
}

if('serviceWorker' in navigator){
  void navigator.serviceWorker.register('./member-sw.js').catch(error=>console.warn(error.message));
}
