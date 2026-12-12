// Выполнять только в изолированном тестовом профиле WebKit.
(()=>{
  const errors=[];
  const onError=e=>errors.push(e.message);
  window.addEventListener('error',onError);
  const check=(ok,name)=>{if(!ok)throw Error(name)};
  const click=selector=>document.querySelector(selector).click();
  try{
    check($('nav').children.length===6 && !$('home').hidden && $('christmas'),'Главная');
    for(const theme of ['light','dark']){
      if(document.documentElement.dataset.theme!==theme)$('themeSwitch').click();
      for(const tab of $('nav').children){
        tab.click();
        check(tab.getAttribute('aria-current')==='page',tab.id);
        check(document.documentElement.scrollWidth<=innerWidth,tab.id+' · ширина');
        if(tab.id==='examNav')check(document.querySelectorAll('.ticket').length===10,'Билеты');
      }
    }
    $('labsNav').click();
    for(let i=1;i<=18;i++){
      click('[data-lab="'+i+'"]');
      check($('labtitle').textContent.startsWith('ЛР'+i+'.')&&$('labContent').textContent.length>20,'ЛР '+i);
    }
    for(const mode of [1,2]){
      document.querySelectorAll('[name=labmode]')[mode].click();
      for(let i=1;i<=18;i++){
        click('[data-lab="'+i+'"]');
        const lab=$('labContent');
        check(lab.querySelector('.labStudy tr'),'Таблица ЛР '+i);
        if(mode===1)check(lab.querySelector('pre')&&!lab.querySelector('.labConsole'),'Подробный режим '+i);
        else{
          check(lab.querySelector('.labConsole textarea')&&!lab.querySelector('pre:not(.screen)'),'Самостоятельная ЛР '+i);
          const btn=lab.querySelector('.hintLauncher');
          btn.click();
          check(lab.querySelector('.hintText').textContent.length>0,'Подсказки ЛР '+i);
          btn.click();
        }
      }
    }
    $('practiceNav').click();
    click('[data-mode=topics]');
    check($('menu').children.length===15,'Каталог тем');
    let scenarios=0;
    for(const id of Object.keys(titles)){
      for(let i=0;i<scenarioChoices(id).length;i++){
        selectScenario(id,i);
        check(moduleNow().id===id&&$('termTabs').children.length&&$('map').querySelector('[data-node]')&&$('sendCmd'),id+' '+i);
        scenarios++;
      }
      $('hint').click();
      for(let k=0;k<4;k++){
        check(Number($('nextHintText').dataset.level)===k,'Подсказка '+k);
        $('nextHint').click();
      }
      check($('dialog').open,'Разбор');
      $('dialog').close();
    }
    click('[data-mode=full]');
    for(const id of [...Object.keys(VARIANTS),'all']){
      $('fullTicket').value=id;
      $('fullTicket').dispatchEvent(new Event('change'));
      check(moduleNow().unified&&document.querySelector('.extaskbar'),'Полная тренировка '+id);
    }
    $('examNav').click();
    for(let i=1;i<=10;i++){
      click('[data-ticket="'+i+'"]');
      $('wikiNav').click();$('examNav').click();$('start').click();
      check(store.exam.ticket===i&&$('clock')&&!$('answer')&&!$('hint'),'КР '+i);
      $('mapOpen').click();
      const svg=$('expandedMap').firstElementChild, rect=svg.getBoundingClientRect();
      for(const node of svg.querySelectorAll('[data-node]')){
        const r=node.getBoundingClientRect();
        check(r.x>=rect.x-1&&r.right<=rect.right+1&&r.y>=rect.y-1&&r.bottom<=rect.bottom+1,'Вписывание '+i);
      }
      const box=svg.getAttribute('viewBox');
      $('zoomBar').lastChild.click();
      check(box!==svg.getAttribute('viewBox'),'Масштаб');
      $('zoomBar').children[1].click();
      check(box===svg.getAttribute('viewBox'),'Вписать всё');
      $('dialog').close();
      if(i%2){$('finish').click();$('dialogBody').lastChild.lastChild.click()}
      else{store.exam.end=Date.now()-1;tick()}
      check($('repeat')&&$('main').innerText.includes('Результат')&&!$('main').innerText.includes('NaN'),'Результат '+i);
      $('repeat').click();
    }
    for(const v of ['practice','free']){
      navigate(v);
      click('.workspaceTools summary');
      const b=$('consoleSize').getBoundingClientRect();
      check(document.elementFromPoint(b.x+5,b.y+5)?.id==='consoleSize','Меню '+v);
    }
    $('commandLine').value='hostnamectl set-hostname PC-1';
    $('sendCmd').click();navigate('home');navigate('free');
    check($('screen').innerText.includes('hostnamectl'),'Сессия стенда');
    navigate('home');
    check(!errors.length,errors.join(', '));
    return 'OK · '+scenarios+' сценариев, 18 ЛР, 10 КР';
  }catch(error){return String(error)+' '+error.stack}
  finally{window.removeEventListener('error',onError)}
})()
