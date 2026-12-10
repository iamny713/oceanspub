'use strict';

const connectedMode = new URLSearchParams(location.search).get('backend') === 'supabase';
const supabaseBackend = (() => {
  const url = 'https://ozwqcvtogxvwzmzovqey.supabase.co';
  const key = 'sb_publishable_DLwonL82oPmnGHP9wing6g_8e0YuLCO';
  let token = '';
  let refreshToken = '';
  let expiresAt = 0;
  let refreshing;

  function setSession(result){
    token=result.access_token;
    refreshToken=result.refresh_token;
    expiresAt=Date.now()+result.expires_in*1000;
  }

  async function request(path,body,authorization){
    const headers={apikey:key,'Content-Type':'application/json'};
    if(authorization) headers.Authorization='Bearer '+authorization;
    const response=await fetch(url+path,{method:'POST',headers,body:JSON.stringify(body)});
    const result=await response.json().catch(()=>null);
    if(!response.ok){
      const error=new Error(result?.message || result?.msg || 'Supabase 요청에 실패했습니다.');
      error.status=response.status;
      throw error;
    }
    return result;
  }

  async function accessToken(){
    if(token && Date.now()+30000 < expiresAt) return token;
    if(!refreshToken) throw new Error('다시 로그인해 주세요.');
    refreshing ??= request('/auth/v1/token?grant_type=refresh_token',{refresh_token:refreshToken})
      .then(result=>{setSession(result);return token;}).finally(()=>{refreshing=null;});
    return refreshing;
  }

  async function rpc(name,body={}){
    return request('/rest/v1/rpc/'+name,body,await accessToken());
  }

  async function login(name,password,role){
    let email=name.trim().toLowerCase();
    if(role==='member'){
      const data=new TextEncoder().encode(name.trim().normalize('NFC'));
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
      const id=Array.from(digest.slice(0,24),byte=>byte.toString(16).padStart(2,'0')).join('');
      email=`m-${id}@members.oceanspub.example`;
    }
    setSession(await request('/auth/v1/token?grant_type=password',{email,password}));
    try{
      if(await rpc('oceans_account_role')!==role) throw new Error('이 화면에서 사용할 수 없는 계정입니다.');
      return await rpc('oceans_snapshot');
    }catch(error){
      logout();
      throw error;
    }
  }

  function logout(){
    if(token) void request('/auth/v1/logout?scope=local',{},token).catch(()=>{});
    token='';
    refreshToken='';
    expiresAt=0;
  }

  return {
    login,logout,rpc,
    async issueAccount(body){return request('/functions/v1/issue-account',body,await accessToken());}
  };
})();
