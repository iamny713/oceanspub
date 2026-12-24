'use strict';

const selectPicker=(() => {
  if(typeof HTMLDialogElement==='undefined' || !HTMLDialogElement.prototype.showModal) return;

  let backdropTarget=null;

  function clickedBackdrop(event){
    const dialog=event.target;
    if(!(dialog instanceof HTMLDialogElement) || !dialog.matches(':modal')) return null;
    const {left,right,top,bottom}=dialog.getBoundingClientRect();
    return event.clientX<left || event.clientX>=right || event.clientY<top || event.clientY>=bottom
      ?dialog:null;
  }

  document.addEventListener('pointerdown',event=>{
    const menuOpen=typeof inline.hidePopover==='function' && inline.matches(':popover-open');
    backdropTarget=event.button===0 && !menuOpen?clickedBackdrop(event):null;
    if(menuOpen && !inline.contains(event.target) && event.target!==triggers.get(inlineSource)){
      closeInline();
    }
  });
  document.addEventListener('pointercancel',()=>{backdropTarget=null;});
  document.addEventListener('click',event=>{
    const dialog=backdropTarget;
    backdropTarget=null;
    if(!dialog || clickedBackdrop(event)!==dialog) return;
    if(typeof dialog.requestClose==='function') dialog.requestClose();
    else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true}))) dialog.close();
  });

  const selector='select:not([hidden]):not([multiple]):not([size])';
  const inline=document.createElement('div');
  inline.className='select-picker-options select-picker-inline';
  inline.id='select-picker-inline';
  inline.setAttribute('popover','manual');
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
  let searchPosition=null;
  let renderedQuery=null;
  const optionByButton=new WeakMap();
  const triggers=new WeakMap();

  function sync(select){
    const trigger=triggers.get(select);
    if(!trigger) return;
    const label=select.selectedOptions[0]?.label || '선택';
    if(trigger.textContent!==label) trigger.textContent=label;
    if(trigger.disabled!==select.disabled) trigger.disabled=select.disabled;
    trigger.setAttribute('aria-label',trigger.dataset.label+' · '+trigger.textContent);
    if(select.validity.valid) trigger.removeAttribute('aria-invalid');
  }

  function enhance(select){
    if(!supportsPicker(select) || triggers.has(select)) return;
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.className='select-picker-trigger';
    trigger.dataset.label=select.dataset.searchableSelect || select.labels?.[0]?.firstChild?.textContent?.trim() || '항목';
    if(select.hasAttribute('data-searchable-select')) trigger.setAttribute('aria-haspopup','dialog');
    if(select.autofocus){
      select.autofocus=false;
      trigger.autofocus=true;
    }
    select.hidden=true;
    select.after(trigger);
    trigger.closest('label')?.after(select);
    triggers.set(select,trigger);
    sync(select);
    trigger.addEventListener('click',()=>openPicker(select));
    trigger.addEventListener('keydown',event=>{
      if(inlineSource===select && inline.matches(':popover-open')){
        if(event.key==='Escape' || event.key==='Tab'){
          closeInline();
          if(event.key==='Escape') event.preventDefault();
          return;
        }
        if(['ArrowDown','ArrowUp'].includes(event.key)){
          event.preventDefault();
          const items=inline.querySelectorAll('button');
          focusOption(items[event.key==='ArrowDown'?0:items.length-1],inline);
          return;
        }
      }
      if(!['ArrowDown','ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      openPicker(select);
    });
    select.addEventListener('change',()=>sync(select));
    select.addEventListener('invalid',event=>{
      event.preventDefault();
      trigger.setAttribute('aria-invalid','true');
      trigger.focus({preventScroll:true});
    });
  }

  function focus(select){
    if(!select) return;
    if(select.matches(selector)) enhance(select);
    (triggers.get(select) || select).focus({preventScroll:true});
  }

  function enhanceWithin(root){
    root.querySelectorAll(selector).forEach(enhance);
  }

  const pendingSelects=new Set();
  new MutationObserver(records=>{
    for(const record of records){
      const select=record.target.closest?.('select') || record.target.parentElement?.closest('select');
      if(select) pendingSelects.add(select);
      for(const element of record.addedNodes){
        if(element.nodeType!==1) continue;
        if(element.matches(selector)) pendingSelects.add(element);
        element.querySelectorAll(selector).forEach(item=>pendingSelects.add(item));
      }
    }
    for(const select of pendingSelects){
      if(!select.isConnected) continue;
      if(select.matches(selector)) enhance(select);
      sync(select);
    }
    pendingSelects.clear();
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,
    attributeFilter:['disabled','selected','label','value']});
  enhanceWithin(document.body);
  document.addEventListener('reset',event=>{
    queueMicrotask(()=>event.target.querySelectorAll('select').forEach(sync));
  });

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
    if(query===renderedQuery) return;
    renderedQuery=query;
    const options=optionButtons(source,query);
    list.replaceChildren(...options);
    list.scrollTop=0;
    empty.hidden=options.length>0;
    empty.textContent=query?'검색 결과가 없습니다.':'선택할 수 있는 항목이 없습니다.';
  }

  function updateSearchViewport(){
    if(!picker.open || !window.visualViewport) return;
    picker.style.setProperty('--picker-viewport-top',window.visualViewport.offsetTop+'px');
    picker.style.setProperty('--picker-viewport-height',window.visualViewport.height+'px');
  }

  function freezeSearchPosition(select){
    if(!window.matchMedia?.('(pointer: coarse)').matches) return;
    const dialog=select.closest('dialog[open]');
    searchPosition={x:window.scrollX,y:window.scrollY,dialog,dialogTop:dialog?.scrollTop};
    document.body.style.setProperty('--picker-scroll-top',-searchPosition.y+'px');
    document.body.style.setProperty('--picker-scroll-left',-searchPosition.x+'px');
    document.body.classList.add('select-search-active');
  }

  function restoreSearchPosition(){
    if(!searchPosition) return;
    const {x,y,dialog,dialogTop}=searchPosition;
    searchPosition=null;
    document.body.classList.remove('select-search-active');
    document.body.style.removeProperty('--picker-scroll-top');
    document.body.style.removeProperty('--picker-scroll-left');
    window.scrollTo({left:x,top:y,behavior:'instant'});
    if(dialog?.open) dialog.scrollTop=dialogTop;
  }

  window.visualViewport?.addEventListener('resize',updateSearchViewport);
  window.visualViewport?.addEventListener('scroll',updateSearchViewport);

  function open(select){
    if(picker.open) return;
    source=select;
    title.textContent=select.dataset.searchableSelect;
    search.placeholder=select.dataset.searchPlaceholder || '항목 검색';
    search.value='';
    renderedQuery=null;
    renderOptions();
    focus(select);
    freezeSearchPosition(select);
    picker.showModal();
    updateSearchViewport();
    search.focus({preventScroll:true});
  }

  function closeInline(restoreFocus=false){
    if(typeof inline.hidePopover!=='function' || !inline.matches(':popover-open')) return;
    inline.hidePopover();
    if(restoreFocus) focus(inlineSource);
  }

  function positionInline(select){
    const rect=(triggers.get(select) || select).getBoundingClientRect();
    const viewport=window.visualViewport;
    const top=viewport?.offsetTop ?? 0;
    const bottom=top+(viewport?.height ?? window.innerHeight);
    const left=viewport?.offsetLeft ?? 0;
    const right=left+(viewport?.width ?? window.innerWidth);
    const roomBelow=bottom-rect.bottom-12;
    const roomAbove=rect.top-top-12;
    const above=roomBelow<200 && roomAbove>roomBelow;
    const width=Math.min(Math.max(rect.width,160),right-left-16);
    inline.style.width=width+'px';
    inline.style.left=Math.max(left+8,Math.min(rect.left,right-width-8))+'px';
    inline.style.top=above?'auto':rect.bottom+4+'px';
    inline.style.bottom=above?window.innerHeight-rect.top+4+'px':'auto';
    inline.style.maxHeight=Math.max(0,Math.min(288,above?roomAbove:roomBelow))+'px';
  }

  function openInline(select){
    if(inline.matches(':popover-open')){
      const same=inlineSource===select;
      closeInline(same);
      if(same) return;
    }
    inlineSource=select;
    positionInline(select);
    const items=optionButtons(select);
    inline.replaceChildren(...items);
    if(!items.length) return;
    const parent=select.closest('dialog[open]') || document.body;
    if(inline.parentElement!==parent) parent.append(inline);
    focus(select);
    inline.showPopover();
    if(!window.matchMedia?.('(pointer: coarse)').matches){
      focusOption(items.find(item=>optionByButton.get(item).selected) || items[0],inline);
    }
  }

  function supportsPicker(select){
    return select.hasAttribute('data-searchable-select') || typeof inline.showPopover==='function';
  }

  function openPicker(select){
    if(select.hasAttribute('data-searchable-select')) open(select);
    else openInline(select);
  }

  function focusOption(item,container){
    if(!item) return;
    item.focus({preventScroll:true});
    const option=item.getBoundingClientRect();
    const menu=container.getBoundingClientRect();
    if(option.bottom>menu.bottom) container.scrollTop+=option.bottom-menu.bottom;
    if(option.top<menu.top) container.scrollTop-=menu.top-option.top;
  }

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
    sync(select);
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
      else if(event.key==='Home') focusOption(items[0],inline);
      else if(event.key==='End') focusOption(items.at(-1),inline);
      else focusOption(items[index+(event.key==='ArrowDown'?1:-1)],inline);
    }
  });
  function repositionInline(){
    if(typeof inline.hidePopover==='function' && inline.matches(':popover-open')){
      if(inlineSource?.isConnected) positionInline(inlineSource);
      else closeInline();
    }
  }
  window.addEventListener('resize',repositionInline);
  window.visualViewport?.addEventListener('resize',repositionInline);
  window.visualViewport?.addEventListener('scroll',repositionInline);
  document.addEventListener('scroll',event=>{
    if(event.target!==inline) repositionInline();
  },true);

  picker.addEventListener('touchmove',event=>{
    if(!list.contains(event.target)) event.preventDefault();
  },{passive:false});
  search.addEventListener('input',event=>{
    if(!event.isComposing) renderOptions();
  });
  search.addEventListener('compositionend',renderOptions);
  picker.addEventListener('keydown',event=>{
    if(event.isComposing || event.keyCode===229) return;
    const items=Array.from(list.querySelectorAll('button'));
    if(event.target===search && event.key==='Enter'){
      event.preventDefault();
      items[0]?.click();
    }else if(event.key==='ArrowDown' || event.key==='ArrowUp'){
      event.preventDefault();
      const index=items.indexOf(document.activeElement);
      if(event.key==='ArrowUp' && index===0) search.focus({preventScroll:true});
      else if(index===-1) focusOption(items[event.key==='ArrowDown'?0:items.length-1],list);
      else focusOption(items[index+(event.key==='ArrowDown'?1:-1)],list);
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
    restoreSearchPosition();
    focus(source);
    source=null;
  });
  return {enhanceWithin,sync,focus};
})();
