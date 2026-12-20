'use strict';

const scope=new URL(self.registration.scope);
const memberPages=new Set(['','index.html','guest.html'].map(path=>new URL(path,scope).pathname));

self.addEventListener('fetch',event=>{
  if(event.request.mode!=='navigate' || event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  if(url.origin!==scope.origin || !memberPages.has(url.pathname)) return;
  event.respondWith(fetch(event.request).catch(()=>new Response(
    '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>오션스펍</title><main><h1>인터넷 연결이 필요해요</h1><p>연결을 확인한 뒤 다시 열어 주세요.</p></main></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}}
  )));
});
