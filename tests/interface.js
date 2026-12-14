// Выполнять только в изолированном тестовом профиле WebKit.
(()=>{
  const errors=[];
  const onError=e=>errors.push(e.message);
  window.addEventListener('error',onError);
  const check=(ok,name)=>{if(!ok)throw Error(name)};
  const click=selector=>document.querySelector(selector).click();
  try{
    check(!$('menuLoading') && $('nav').children.length===9 && !$('home').hidden && $('christmas'),'Главная');
    if(location.protocol==='http:'){
      check(!document.querySelector('script[src],link[rel="stylesheet"]'),'Неполная сборка предпросмотра');
    }
    for(const theme of ['light','dark']){
      if(document.documentElement.dataset.theme!==theme)$('themeSwitch').click();
      for(const tab of $('nav').children){
        tab.scrollIntoView({block:'nearest'});
        const r=tab.getBoundingClientRect();
        const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        check(hit?.closest('button')===tab,'Кнопка перекрыта · '+tab.id);
        hit.click();
        check(tab.getAttribute('aria-current')==='page',tab.id);
        check(document.documentElement.scrollWidth<=innerWidth,tab.id+' · ширина');
        if(tab.id==='examNav')check(document.querySelectorAll('.ticket').length===10,'Билеты');
      }
    }
    $('labsNav').click();
    for(let i=1;i<=18;i++){
      const link=document.querySelector('[data-lab="'+i+'"]');
      link.scrollIntoView({block:'center'});
      const r=link.getBoundingClientRect();
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      check(hit===link,'Область нажатия ЛР '+i);
      hit.click();
      check($('labtitle').textContent.startsWith('ЛР'+i+'.')&&$('labContent').textContent.length>20,'ЛР '+i);
    }
    let labBlocks=0;
    for(const mode of [1,2]){
      document.querySelectorAll('[name=labmode]')[mode].click();
      for(let i=1;i<=18;i++){
        click('[data-lab="'+i+'"]');
        const lab=$('labContent');
        check(lab.querySelector('.labStudy tr'),'Таблица ЛР '+i);
        $('labStart').click();
        check(document.activeElement.matches('.labDrill textarea'),'Ввод после открытия ЛР '+i);
        if(mode===1)check(lab.querySelector('pre')&&!lab.querySelector('.labConsole'),'Подробный режим '+i);
        else{
          check(lab.querySelector('.labConsole textarea')&&!lab.querySelector('pre:not(.screen)'),'Самостоятельная ЛР '+i);
          const btn=lab.querySelector('.hintLauncher');
          btn.click();
          check(lab.querySelector('.hintText').textContent.length>0,'Подсказки ЛР '+i);
          lab.querySelector('.coachHint button').click();
          const blocks=lab.querySelector('.labConsole select');
          for(let j=0;j<blocks.options.length;j++){
            labBlocks++;blocks.selectedIndex=j;blocks.dispatchEvent(new Event('change'));
            check(lab.querySelector('.coachHint[open]')&&lab.querySelector('.coachCmd[open]'),'Смена блока '+i);
            lab.querySelector('.coachCmd button').click();
            const page=$('dialogBody');
            const config=page.querySelector('.cmdSolution')?.textContent||'';
            const checks=page.querySelector('.cmdChecks')?.textContent||'';
            check(!/^(?:ping |show )/m.test(config)&&!!(config||checks),'Диагностика ЛР '+i);
            page.querySelector('[aria-expanded=false]').click();
            check(page.querySelectorAll('.cmdcard').length===[config,checks].filter(Boolean).join('\n').split('\n').length,'Разбор ЛР '+i+' '+j);
            $('dialog').close();
          }
        }
      }
    }
    $('practiceNav').click();
    check(!document.querySelector('.practiceModes'),'Лишняя навигация');
    check($('menu').children.length===15,'Каталог тем');
    let scenarios=0;
    for(const id of Object.keys(titles)){
      for(let i=0;i<scenarioChoices(id).length;i++){
        selectScenario(id,i);
        check(moduleNow().id===id&&$('termTabs').children.length&&$('map').querySelector('[data-node]')&&$('sendCmd'),id+' '+i);
        scenarios++;
      }
      $('hint').click();
      check($('taskHint').open&&$('taskHint').querySelector('.hintText').textContent,'Объяснение '+id);
      $('taskHint').querySelector('button').click();
      const left=document.querySelector('.coachCmd');
      check(left.open&&left.querySelector('code').textContent,'Команда '+id);
      left.querySelector('button').click();
      check($('dialog').open&&document.querySelector('.cmdSolution'),'Команды '+id);
      const toggle=document.querySelector('.commandTools button:nth-child(2)');
      toggle.click();
      check(document.querySelector('.commandPage .cmdcard'),'Разбор '+id);
      toggle.click();
      check(document.querySelector('.cmdSolution'),'Скрыть разбор '+id);
      $('dialog').close();
    }
    click('#fullNav');
    for(const id of [...Object.keys(VARIANTS),'all']){
      $('fullTicket').value=id;
      $('fullTicket').dispatchEvent(new Event('change'));
      check(moduleNow().unified&&$('fullTicket'),'Полная тренировка '+id);
    }
    $('realNav').click();$('examNav').click();
    for(let i=1;i<=10;i++){
      click('[data-ticket="'+i+'"]');
      $('wikiNav').click();$('realNav').click();$('examNav').click();$('start').click();
      check(store.krExam.ticket===i&&$('krClock')&&moduleNow().source.ticket===i&&!$('answer')&&!$('hint'),'КР '+i);
      $('mapOpen').click();
      const svg=$('expandedMap').firstElementChild, rect=svg.getBoundingClientRect();
      for(const node of svg.querySelectorAll('[data-node]')){
        const r=node.getBoundingClientRect();
        check(r.x>=rect.x-1&&r.right<=rect.right+1&&r.y>=rect.y-1&&r.bottom<=rect.bottom+1,'Вписывание '+i);
      }
      const box=svg.getAttribute('viewBox');
      $('zoomBar').querySelector('button:last-child').click();
      check(box!==svg.getAttribute('viewBox'),'Масштаб');
      $('zoomBar').querySelector('button:nth-child(2)').click();
      check(box===svg.getAttribute('viewBox'),'Вписать всё');
      $('dialog').close();
      if(i%2){$('finish').click();$('dialogBody').lastChild.lastChild.click()}
      else{if(i===10)navigate('wiki');store.krExam.end=Date.now()-1;tick();if(i===10)navigate('exam')}
      check($('repeat')&&$('main').innerText.includes('Результат')&&!$('main').innerText.includes('NaN'),'Результат '+i);
      const count=store.examCount;
      check(store.examHistory[0].ticket===i,'Статистика '+i);
      $('repeat').click();
      if(i===10){
        krOpenResult();
        check(store.examCount===count,'Повторный просмотр');
        $('repeat').click();
      }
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
    const send=cmd=>{$('commandLine').value=cmd;$('sendCmd').click()};
    send('ip addr');
    check($('screen').innerText.includes('нет IPv4'),'Адрес до настройки');
    send('nmcli con add con-name static ifname ens19 autoconnect yes type ethernet ip4 10.10.10.10/24 gw4 10.10.10.1\nnmcli con up static\nip addr\nip route');
    check($('screen').innerText.includes('inet 10.10.10.10/24')&&$('screen').innerText.includes('default via 10.10.10.1'),'Диагностика стенда');
    $('resetFree').click();
    $('dialogBody').lastChild.lastChild.click();
    navigate('home');
    check(!errors.length,errors.join(', '));
    return 'OK · '+scenarios+' сценариев, 18 ЛР ('+labBlocks+' блоков), 10 КР';
  }catch(error){return String(error)+' '+error.stack}
  finally{window.removeEventListener('error',onError)}
})()
