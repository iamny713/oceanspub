'use strict';

function branchUrl(path,branch=supabaseBackend.branch){
  const url=new URL(path,location.href);
  url.searchParams.set('branch',branch);
  return url.href;
}

function switchBranch(branch){
  if(branch!==supabaseBackend.branch) location.assign(branchUrl(location.href,branch));
}

function renderBranchPicker(host,branches,onSwitch=switchBranch){
  if(!host || !branches?.length) return;
  const label=document.createElement('label');
  label.className='branch-picker';
  label.textContent='지점';
  const select=document.createElement('select');
  for(const item of branches) select.add(new Option(item.name,item.slug));
  select.value=supabaseBackend.branch;
  select.addEventListener('change',()=>{
    const next=select.value;
    select.value=supabaseBackend.branch;
    if(next) void onSwitch(next);
  });
  label.append(select);
  host.replaceChildren(label);
}

async function loadDisplayBranches(onSwitch){
  if(!supabaseBackend.hasSession()) return;
  try{
    const branches=await supabaseBackend.rpc('oceans_branch_list');
    if(!supabaseBackend.hasSession()) return;
    renderBranchPicker(document.querySelector('[data-branch-picker]'),branches,onSwitch);
    const selected=branches.find(item=>item.slug===supabaseBackend.branch);
    if(selected) document.querySelector('[data-branch-name]').textContent=selected.name;
  }catch(error){
    if(error.code!=='PGRST202') console.warn(error.message);
  }
}
