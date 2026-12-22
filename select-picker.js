'use strict';

(() => {
  if(typeof HTMLDialogElement==='undefined' || !HTMLDialogElement.prototype.showModal) return;

  const selector='select:not([multiple]):not([size]):not(:disabled)';
  const inline=document.createElement('div');
  inline.className='select-picker-options select-picker-inline';
  inline.id='select-picker-inline';
  inline.setAttribute('popover','auto');
  inline.setAttribute('role','group');
  inline.setAttribute('aria-label','선택 가능한 항목');
  let inlineSource=null;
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

  function optionButtons(select,query=''){
    return Array.from(select.options).filter(option=>
      !option.hidden && !option.matches(':disabled') &&
      !(select.required && !option.value) && normalize(option.label).includes(query)
    ).map(option=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=option.label;
      optionByButton.set(button,option);
      button.setAttribute('aria-pressed',String(option.selected));
      return button;
    });
  }

  function renderOptions(){
    const query=normalize(search.value);
    const options=optionButtons(source,query);
    list.replaceChildren(...options);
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

  function closeInline(restoreFocus=false){
    if(typeof inline.hidePopover!=='function' || !inline.matches(':popover-open')) return;
    inline.hidePopover();
    if(restoreFocus) inlineSource?.focus({preventScroll:true});
  }

  function openInline(select){
    if(inline.matches(':popover-open')){
      const same=inlineSource===select;
      closeInline(same);
      if(same) return;
    }
    inlineSource=select;
    const rect=select.getBoundingClientRect();
    const roomBelow=window.innerHeight-rect.bottom-12;
    const roomAbove=rect.top-12;
    const above=roomBelow<200 && roomAbove>roomBelow;
    const width=Math.min(Math.max(rect.width,160),window.innerWidth-16);
    inline.style.width=width+'px';
    inline.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-width-8))+'px';
    inline.style.top=above?'auto':rect.bottom+4+'px';
    inline.style.bottom=above?window.innerHeight-rect.top+4+'px':'auto';
    inline.style.maxHeight=Math.max(0,Math.min(288,above?roomAbove:roomBelow))+'px';
    const items=optionButtons(select);
    inline.replaceChildren(...items);
    if(!items.length) return;
    const parent=select.closest('dialog[open]') || document.body;
    if(inline.parentElement!==parent) parent.append(inline);
    inline.showPopover();
    (items.find(item=>optionByButton.get(item).selected) || items[0]).focus();
  }

  function supportsPicker(select){
    return select.hasAttribute('data-searchable-select') || typeof inline.showPopover==='function';
  }

  function openPicker(select){
    if(select.hasAttribute('data-searchable-select')) open(select);
    else openInline(select);
  }

  document.addEventListener('mousedown',event=>{
    const select=event.target.closest(selector);
    if(event.button===0 && select && supportsPicker(select)) event.preventDefault();
  });
  document.addEventListener('click',event=>{
    const select=event.target.closest(selector);
    if(!select || event.defaultPrevented || !supportsPicker(select)) return;
    event.preventDefault();
    openPicker(select);
  });
  document.addEventListener('keydown',event=>{
    const select=event.target.closest(selector);
    if(!select || event.defaultPrevented || event.isComposing || !supportsPicker(select) ||
      !['Enter',' ','ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    openPicker(select);
  });

  function choose(select,item,close){
    if(!item || !select?.isConnected || select.matches(':disabled')) return;
    const option=optionByButton.get(item);
    if(option?.closest('select')!==select || option.matches(':disabled')) return;
    const changed=select.selectedIndex!==option.index;
    select.selectedIndex=option.index;
    close();
    if(changed){
      select.dispatchEvent(new Event('input',{bubbles:true}));
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }

  inline.addEventListener('click',event=>choose(inlineSource,event.target.closest('button'),()=>closeInline(true)));
  inline.addEventListener('keydown',event=>{
    const items=Array.from(inline.querySelectorAll('button'));
    const index=items.indexOf(document.activeElement);
    if(event.key==='Tab'){
      closeInline(true);
    }else if(['Escape','ArrowUp','ArrowDown','Home','End'].includes(event.key)){
      event.preventDefault();
      if(event.key==='Escape') closeInline(true);
      else if(event.key==='Home') items[0]?.focus();
      else if(event.key==='End') items.at(-1)?.focus();
      else items[index+(event.key==='ArrowDown'?1:-1)]?.focus();
    }
  });
  document.addEventListener('focusin',event=>{
    if(inline.contains(event.target) || event.target===inlineSource) return;
    closeInline();
  });
  window.addEventListener('resize',()=>closeInline());
  document.addEventListener('scroll',event=>{
    if(event.target!==inline) closeInline();
  },true);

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
    choose(source,event.target.closest('.select-picker-options button'),()=>picker.close());
  });

  picker.addEventListener('close',()=>{
    if(picker.open) return;
    source?.focus({preventScroll:true});
    source=null;
  });
})();
