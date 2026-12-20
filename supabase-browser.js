'use strict';

const supabaseBackend = (() => {
  const url = 'https://ozwqcvtogxvwzmzovqey.supabase.co';
  const key = 'sb_publishable_DLwonL82oPmnGHP9wing6g_8e0YuLCO';
  const role = document.body.dataset.view;
  const storageKey = `oceanspub.auth.${role}.v1`;
  let session = readStored();
  let persisted = Boolean(session);
  let refreshing;
  let onEnded;
  const branch=new URLSearchParams(location.search).get('branch') || 'misa';
  let branchCheck;
  let branchCheckSession;

  function readStored(){
    try{
      const stored=JSON.parse(localStorage.getItem(storageKey) || 'null');
      return stored?.id && stored?.token && stored?.refreshToken &&
        Number.isFinite(stored.expiresAt)?stored:null;
    }catch{return null;}
  }

  function persist(){
    try{
      localStorage.setItem(storageKey,JSON.stringify(session));
      persisted=true;
    }catch{persisted=false;}
  }

  function clear(){
    if(session && readStored()?.id===session.id){
      try{localStorage.removeItem(storageKey);}catch{/* Storage may be unavailable. */}
    }
    session=null;
    persisted=false;
  }

  function endSession(){
    clear();
    onEnded?.();
  }

  window.addEventListener('storage',event=>{
    if((event.key===storageKey || event.key===null) && persisted &&
      session && readStored()?.id!==session.id) endSession();
  });

  function toSession(result,id){
    return {id,token:result.access_token,refreshToken:result.refresh_token,
      expiresAt:Date.now()+result.expires_in*1000};
  }

  async function request(path,body,authorization){
    const headers={apikey:key,'Content-Type':'application/json'};
    if(authorization) headers.Authorization='Bearer '+authorization;
    if(path.startsWith('/rest/v1/rpc/')) headers['X-Client-Info']='oceans-branch:'+branch;
    const response=await fetch(url+path,{method:'POST',headers,body:JSON.stringify(body)});
    const result=await response.json().catch(()=>null);
    if(!response.ok){
      const error=new Error(result?.message || result?.msg || 'Supabase 요청에 실패했습니다.');
      error.status=response.status;
      error.code=result?.code;
      throw error;
    }
    return result;
  }

  function currentSession(){
    if(session && persisted){
      const stored=readStored();
      if(stored?.id!==session.id) endSession();
      else session=stored;
    }
    if(!session) throw new Error('다시 로그인해 주세요.');
    return session;
  }

  async function renew(rejectedToken){
    const active=currentSession();
    if(active.token!==rejectedToken && Date.now()+30000 < active.expiresAt) return active.token;
    try{
      const result=await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:active.refreshToken});
      const current=currentSession();
      if(current.id!==active.id) throw new Error('다시 로그인해 주세요.');
      // If another tab refreshed without Web Locks, keep its issued token.
      if(current.refreshToken!==active.refreshToken) return current.token;
      session=toSession(result,active.id);
      if(persisted) persist();
      return session.token;
    }catch(error){
      if(error.status===400 || error.status===401 || error.status===403){
        const stored=readStored();
        if(session?.id===active.id && stored?.id===active.id && stored.refreshToken!==active.refreshToken){
          session=stored;
          return stored.token;
        }
        if(session?.id===active.id) endSession();
        throw new Error('로그인이 만료됐습니다. 다시 로그인해 주세요.');
      }
      throw error;
    }
  }

  async function accessToken(rejectedToken){
    const active=currentSession();
    if(active.token!==rejectedToken && Date.now()+30000 < active.expiresAt) return active.token;
    refreshing ??= (navigator.locks
      ?navigator.locks.request(storageKey,()=>renew(rejectedToken))
      :renew(rejectedToken)).finally(()=>{refreshing=null;});
    return refreshing;
  }

  async function authorizedRequest(path,body){
    const token=await accessToken();
    try{return await request(path,body,token);}
    catch(error){
      if(error.status!==401) throw error;
      return request(path,body,await accessToken(token));
    }
  }

  async function rpc(name,body={}){
    if(branch!=='misa' && !['oceans_branch_list','oceans_account_role','oceans_member_password_status'].includes(name)){
      const id=currentSession().id;
      if(!branchCheck || id!==branchCheckSession){
        branchCheckSession=id;
        branchCheck=authorizedRequest('/rest/v1/rpc/oceans_branch_list',{}).then(branches=>{
          if(!branches.some(item=>item.slug===branch)) throw new Error('등록된 지점을 선택해 주세요.');
          return branches;
        }).catch(error=>{
          branchCheck=null;
          if(error.code==='PGRST202') throw new Error('지점 전환을 사용하려면 Supabase에 25번 SQL을 적용해 주세요.');
          throw error;
        });
      }
      await branchCheck;
      if(currentSession().id!==id) throw new Error('다시 로그인해 주세요.');
    }
    return authorizedRequest('/rest/v1/rpc/'+name,body);
  }

  async function restore(){
    const id=currentSession().id;
    if(await rpc('oceans_account_role')!==role){
      endSession();
      throw new Error('이 화면에서 사용할 수 없는 계정입니다.');
    }
    if(role==='member'){
      try{
        const status=await rpc('oceans_member_password_status');
        if(status==='required') return {passwordReset:true};
        if(status==='blocked') throw new Error('관리자에게 비밀번호 초기화 상태를 확인해 주세요.');
      }catch(error){
        if(error.code!=='PGRST202') throw error;
      }
    }
    const snapshot=await rpc(role==='dealer'?'oceans_dealer_snapshot':'oceans_snapshot');
    if(currentSession().id!==id) throw new Error('다시 로그인해 주세요.');
    return snapshot;
  }

  async function login(name,password){
    let email=name.trim().toLowerCase();
    if(role==='member'){
      const data=new TextEncoder().encode(name.trim().normalize('NFC'));
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
      const id=Array.from(digest.slice(0,24),byte=>byte.toString(16).padStart(2,'0')).join('');
      email=`m-${id}@members.oceanspub.example`;
    }
    const result=await request('/auth/v1/token?grant_type=password',{email,password});
    clear();
    session=toSession(result,crypto.randomUUID());
    try{
      const snapshot=await restore();
      persist();
      return snapshot;
    }catch(error){
      logout();
      throw error;
    }
  }

  function logout(){
    const stored=readStored();
    const active=stored?.id===session?.id?stored:session;
    clear();
    if(active) void request('/auth/v1/logout?scope=local',{},active.token).catch(()=>{});
  }

  return {
    login,logout,rpc,restore,branch,
    hasSession:()=>Boolean(session),
    sessionId:()=>session?.id,
    onSessionEnded(callback){onEnded=callback;},
    memberPassword(body){return authorizedRequest('/functions/v1/member-password',body);},
    issueAccount(body){return authorizedRequest('/functions/v1/issue-account',body);}
  };
})();
