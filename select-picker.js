'use strict';

(() => {
  if(typeof HTMLDialogElement==='undefined' || !HTMLDialogElement.prototype.showModal) return;

  const selector='select[data-searchable-select]:not([multiple]):not(:disabled)';
  const picker=document.createElement('dialog');
  picker.className='select-picker';
  picker.setAttribute('aria-labelledby','select-picker-title');
  picker.innerHTML=`<div class="heading">
    <h2 id="select-picker-title"></h2>
    <button type="button" data-picker-close>닫기</button>
  </div>
  <label>검색<input type="search" autocomplete="off" spellcheck="false"></label>
  <p class="small select-picker-empty" role="status" hidden></p>
  <div class="select-picker-options" aria-label="선택 가능한 항목" role="group"></div>`;
  document.body.append(picker);

  const title=picker.querySelector('h2');
  const search=picker.querySelector('input');
  const list=picker.querySelector('.select-picker-options');
  const empty=picker.querySelector('.select-picker-empty');
  let source=null;
  const optionByButton=new WeakMap();

  const normalize=value=>value.normalize('NFC').trim().toLocaleLowerCase('ko-KR');

  function renderOptions(){
    const query=normalize(search.value);
    const options=Array.from(source.options).filter(option=>
      !option.hidden && !option.matches(':disabled') &&
      !(source.required && !option.value) && normalize(option.label).includes(query));
    list.replaceChildren(...options.map(option=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=option.label;
      optionByButton.set(button,option);
      button.setAttribute('aria-pressed',String(option.selected));
      return button;
    }));
    list.scrollTop=0;
    empty.hidden=options.length>0;
    empty.textContent=query?'검색 결과가 없습니다.':'선택할 수 있는 항목이 없습니다.';
  }

  function open(select){
    if(picker.open) return;
    source=select;
    title.textContent=select.dataset.searchableSelect;
    search.placeholder=select.dataset.searchPlaceholder || '항목 검색';
    search.value='';
    renderOptions();
    picker.showModal();
    search.focus();
  }

  document.addEventListener('mousedown',event=>{
    if(event.button===0 && event.target.closest(selector)) event.preventDefault();
  });
  document.addEventListener('click',event=>{
    const select=event.target.closest(selector);
    if(!select || event.defaultPrevented) return;
    event.preventDefault();
    open(select);
  });
  document.addEventListener('keydown',event=>{
    const select=event.target.closest(selector);
    if(!select || event.defaultPrevented || event.isComposing || !['Enter',' ','ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    open(select);
  });

  search.addEventListener('input',renderOptions);
  picker.addEventListener('keydown',event=>{
    if(event.isComposing || event.keyCode===229) return;
    const items=Array.from(list.querySelectorAll('button'));
    if(event.target===search && event.key==='Enter'){
      event.preventDefault();
      items[0]?.click();
    }else if(event.key==='ArrowDown' || event.key==='ArrowUp'){
      event.preventDefault();
      const index=items.indexOf(document.activeElement);
      if(event.key==='ArrowUp' && index===0) search.focus();
      else if(index===-1) items[event.key==='ArrowDown'?0:items.length-1]?.focus();
      else items[index+(event.key==='ArrowDown'?1:-1)]?.focus();
    }
  });

  picker.addEventListener('click',event=>{
    if(event.target.closest('[data-picker-close]')){
      picker.close();
      return;
    }
    const item=event.target.closest('.select-picker-options button');
    if(!item || !source?.isConnected || source.disabled) return;
    const select=source;
    const option=optionByButton.get(item);
    if(option?.closest('select')!==select || option.matches(':disabled')) return;
    const changed=select.selectedIndex!==option.index;
    select.selectedIndex=option.index;
    picker.close();
    if(changed){
      select.dispatchEvent(new Event('input',{bubbles:true}));
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
  });

  picker.addEventListener('close',()=>{
    if(picker.open) return;
    source?.focus({preventScroll:true});
    source=null;
  });
})();
