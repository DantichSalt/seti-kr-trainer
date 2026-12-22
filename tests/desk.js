// Изолированный WebKit. Состояние сетевой модели сохраняется при перестройке сетки.
(()=>{
  const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const assert=(ok,label)=>{if(!ok)throw Error(label)};
  const errors=[],error=e=>errors.push(e.message);
  window.addEventListener('error',error);
  const rect=s=>q(s).getBoundingClientRect();
  const mobile=innerWidth<821;
  const layout=()=>{
    assert(document.documentElement.scrollWidth<=innerWidth,'Горизонтальная прокрутка '+store.view);
    const panels=['.mapPanel','#workspaceAddresses','.termRow .terminal','.termRow .taskColumn'].map(rect);
    panels.forEach((a,i)=>{
      assert(a.width>230&&a.height>140,'Панель '+i+' '+a.width+'×'+a.height);
      assert(a.right<=innerWidth+1&&a.left>=0,'Границы '+i);
      panels.slice(i+1).forEach(b=>assert(a.bottom<=b.top||a.top>=b.bottom||a.left>=b.right||a.right<=b.left,'Наложение '+i));
    });
    if(!mobile)assert(rect('.desk').bottom<=innerHeight+8,'За границей экрана '+rect('.desk').bottom);
  };
  const key=(el,key)=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  const send=cmd=>{$('commandLine').value=cmd;$('sendCmd').click()};
  try{
    assert(all('#nav button').map(b=>b.textContent).join('|')==='Главная|Лабораторные|По темам|Полная тренировка|Подготовка к КР № 1|Подготовка к КР № 2|Свободный стенд|Справочник|Личное дело','Разделы');
    if(!mobile)assert(new Set(all('#nav button').map(b=>b.offsetTop)).size===1,'Перенос');
    const cover=()=>['site-title','site-subtitle','greeting','bulletin','nodeTop','banner1','banner2'].map(id=>$(id).textContent);
    const changed=old=>cover().every((text,i)=>text&&text!==old[i])&&$('nodeTop').textContent===$('nodeBottom').textContent;
    const initial=cover();
    assert(!$('reroll')&&humor.names.includes(initial[0])&&(innerWidth!==1440||initial[0]===humor.names[0]),'Старт V5 без ручной смены');
    $('auquery').value='проверка';
    q('#home [data-reply]').click();
    assert(cover().join()===initial.join(),'Ответ не меняет оформление');
    q('#home a[href="#labs"]').click();
    assert(changed(initial),'Ссылка с главной');
    const labs=cover();
    render();
    assert(cover().join()===labs.join(),'Повторная отрисовка');
    $('homeNav').click();
    assert(changed(labs)&&changed(initial)&&$('auquery').value==='проверка','Возврат на главную');
    const beforeTab=cover();
    document.dispatchEvent(new Event('visibilitychange'));
    if(!document.hidden)assert(changed(beforeTab),'Возврат во вкладку');
    $('auquery').value='';
    for(const id of ['practiceNav','fullNav','freeNav']){
      $(id).click();layout();
      assert(!q('.practiceModes')&&$(id).getAttribute('aria-current')==='page','Режим '+id);
      assert(!!$('devicePlan')===(id!=='freeNav'),'План '+id);
    }
    store.practice={...fresh(),sel:'fw',cases:{fw:0}};
    $('practiceNav').click();pickDevice('R1');
    const beforeHelp=JSON.stringify(devstate(current()));
    $('hint').click();q('.coachHint button').click();
    const next=()=>q('.coachCmd code').textContent;
    assert(next()==='configure'&&q('.coachHint[open]'),'Обе панели');
    q('.coachHint summary').click();
    assert(q('.coachCmd[open]')&&!q('.coachHint[open]'),'Свёрнуто только объяснение');
    q('.coachHint summary').click();q('.coachCmd summary').click();
    assert(!q('.coachCmd[open]')&&q('.coachHint[open]'),'Свёрнута только команда');
    q('.coachCmd summary').click();q('.coachCmd button').click();
    const config=q('.cmdSolution').textContent;
    assert(config.indexOf('security zone WAN')<config.indexOf('security-zone WAN')&&!/show |ping /.test(config),'Порядок блока');
    // Запрет Clipboard API и резервного копирования. Системный буфер тест не трогает.
    const unavailable={get(){throw Error('Clipboard disabled')},configurable:true};
    const clipboard=Object.getOwnPropertyDescriptor(navigator,'clipboard');
    const copy=Object.getOwnPropertyDescriptor(document,'execCommand');
    try{
      Object.defineProperty(navigator,'clipboard',unavailable);
      Object.defineProperty(document,'execCommand',{value:()=>false,configurable:true});
      q('.commandTools button').click();
      const area=q('.copyFallback');
      assert(area&&area.value===config&&area.selectionStart===0&&area.selectionEnd===config.length,'Ручное копирование');
      assert(!q('.commandTools').textContent.includes('Скопировано'),'Ложное подтверждение копирования');
    }finally{
      if(clipboard)Object.defineProperty(navigator,'clipboard',clipboard);else delete navigator.clipboard;
      if(copy)Object.defineProperty(document,'execCommand',copy);else delete document.execCommand;
    }
    q('.commandTools button:nth-child(2)').click();
    assert(all('.cmdcard').length>=config.split('\n').length,'Построчный разбор');
    $('dialog').close();
    assert(beforeHelp===JSON.stringify(devstate(current())),'Подсказка изменила CLI');
    send('configure');assert(next()==='security zone LAN','Первая зона');
    send('security zone');assert(next()==='security zone LAN'&&$('networkStatus').textContent.includes('Ошибка ввода'),'Ошибка CLI');
    send('security zone LAN');assert(next()==='exit','Подрежим зоны');
    send('exit');assert(next()==='security zone WAN'&&q('.hintText').textContent.includes('gi1/0/2'),'Переход к WAN');
    assert($('devicePlan').textContent.includes('Требуется применить')&&!$('devicePlan').textContent.includes('□'),'Статус');
    layout();
    pickDevice('PC-1');assert(next().includes('hostnamectl')&&q('.coachHint summary').textContent.includes('PC-1'),'Смена узла');
    $('fullNav').click();$('hint').click();q('.coachHint button').click();layout();
    assert(q('.terminalColumn .coachCmd[open]')&&!q('aside .coachCmd'),'Команда в полном режиме');
    store.studyMode='guided';
    for(const section of ['real','real2']){
      for(let i=0;i<7;i++){
        navigate(section);
        assert(document.documentElement.scrollWidth<=innerWidth,'Ширина '+section);
        q('[data-step="'+i+'"]').click();
        assert(!$('dialog').open&&$('stepQuiz').hidden&&$('addressGuide'),'Без окна '+section+i);
        const device=current().name;
        if(i===4){
          assert(device===(section==='real2'?'PE':'R2'),'Активный маршрутизатор');
          const gateway=section==='real2'?'10.10.10.1':moduleNow().source.rows[8][3];
          assert(q('#addressGuide div').textContent.includes('Шлюз по умолчанию — '+gateway),'Шлюз провайдера');
          const why=commandLesson(moduleNow(),current(),'ip route 0.0.0.0/0 '+gateway);
          assert(why.includes('Следующий узел — '+gateway)&&why.includes('строка 9'),'Разбор маршрута');
        }
        $('stepCheck').click();
        assert(!$('dialog').open&&q('#stepQuiz input')&&!$('stepQuiz').hidden,'Встроенная проверка '+section+i);
        if(i===2){
          $('startMath').click();
          assert($('addressPractice').open&&!$('addressGuide').open&&q('#addressPractice form div').hidden,'Расчёт без решения');
          layout();
          $('showPacket').click();
          assert($('packetSteps').open&&$('packetSteps').textContent.includes('ping'),'Начало диагностики');
          layout();
          $('packetSteps').open=false;$('addressPractice').open=false;
        }
        if(i===2&&section==='real'){
          q('button[data-sheet=draft]').click();
          const answer=q('#stepQuiz [data-answer-key=ip0]'),cell=q('[data-draft=ip0]');
          answer.value='старое';answer.dispatchEvent(new Event('input',{bubbles:true}));
          assert(cell.value===answer.value,'Ответ попал в таблицу');
          cell.value='новое';cell.dispatchEvent(new Event('input',{bubbles:true}));
          assert(answer.value===cell.value&&slot().calculations.ip0===cell.value,'Черновик и самопроверка совпадают');
          q('button[data-sheet=source]').click();
        }
        if(i===4&&section==='real2'){
          const field=q('#stepQuiz input');
          for(const [ip,wrong] of [['10.10.10.2','true'],['10.10.10.1','false']]){
            field.value=ip;q('#stepQuiz button').click();
            assert(field.getAttribute('aria-invalid')===wrong,'Адрес PE или ISP');
          }
        }
        $('stepCheck').click();
        assert($('stepQuiz').hidden,'Свернуть вопросы');
        q('.explainIP').click();
        assert(current().name===device&&$('addressGuide').open&&q('.guideCell')&&q('.guidePeer'),'Ячейка и терминал');
        layout();
      }
    }
    $('realNav').click();
    assert($('krLessons').querySelectorAll('button').length===9&&!$('dialog').open,'Подготовка на странице');
    const sel=q('[aria-label="Вариант подготовки"]');
    sel.value='9';sel.dispatchEvent(new Event('change'));
    const mode=q('[aria-label="Режим обучения"]');
    mode.value='solo';mode.dispatchEvent(new Event('change'));
    $('startTraining').click();
    assert(moduleNow().ticket===9&&!$('devicePlan').open&&!$('addressGuide').open,'Самостоятельный режим');
    layout();
    localStorage.setItem(deskKey,'{"term":999,"map":-10,"height":"сломано"}');
    store.studyMode='guided';
    krStart(innerWidth,false,80,3);layout();
    resetDesktop();
    pickDevice('PC1');const m=moduleNow();
    assert($('devicePlan').open&&!rect('.packetTheatre').height,'План и пустая сцена');
    assert($('addressGuide').textContent.includes('DHCP')&&$('addressGuide').textContent.includes('строки 1'),'Аренда и общий префикс');
    q('[data-origin=gw]').click();
    assert(q('.givenCell').textContent===m.source.rows[0][3]&&q('.planNotes').innerText.includes('VIP'),'Источник шлюза');
    q('[data-origin=ip0]').click();
    assert(q('.planNotes').innerText.includes('255.255.255.0')&&q('.originPort'),'Префикс и порт');
    q('button[data-sheet=draft]').click();
    const draft=q('[data-draft=ip0]');draft.value='Мой расчёт';draft.dispatchEvent(new Event('input',{bubbles:true}));
    q('button[data-sheet=live]').click();
    assert(!$('workspaceAddresses').textContent.includes('Мой расчёт'),'Изоляция таблиц');
    pickDevice('R1');
    assert($('devicePlan').innerText.includes('Track')&&!$('devicePlan').innerText.includes('ens19'),'План R1');
    const edge=q('#map [data-edge]');
    edge.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    assert(!$('portFocus').hidden&&q('.portPeer')&&current().name==='R1','Линия и таблица');
    $('portFocus').querySelector('button').click();
    const camera=()=>q('#map svg').getAttribute('viewBox'),before=camera(),width=rect('#map').width;
    q('.mapScale button:last-child').click();assert(camera()!==before,'Масштаб');
    const zoomed=camera();$('map').dispatchEvent(new WheelEvent('wheel',{deltaY:-60,clientX:rect('#map').x+32,clientY:rect('#map').y+30,cancelable:true}));
    assert(camera()!==zoomed&&rect('#map').width===width,'Колесо');
    // Синтетические указатели не получают захват WebKit. Подменяем только системный метод захвата.
    const pane=$('map');pane.setPointerCapture=()=>{};
    const drag=(id,x,y)=>({button:0,target:pane,pointerId:id,clientX:x,clientY:y,preventDefault(){}});
    const old=camera();pane.onpointerdown(drag(1,15,20));pane.onpointermove(drag(1,55,35));
    assert(camera()!==old,'Перетаскивание');
    const z=Number(pane.dataset.zoom);
    pane.onpointerdown(drag(2,95,35));pane.onpointermove(drag(2,105,35));
    assert(Number(pane.dataset.zoom)>z,'Жест');
    pane.onpointerup(drag(1));pane.onpointerup(drag(2));delete pane.setPointerCapture;
    q('.mapScale button:nth-child(2)').click();assert(camera()===before,'Вписывание');
    $('mapOpen').click();assert(rect('#expandedMap').width>innerWidth*.78,'Большая схема');$('dialog').close();
    $('hint').click();q('.coachHint button').click();layout();
    const model=moduleNow(),d=current(),commands=krCommands(model,d);
    send(commands.slice(0,commands.indexOf('commit')).join('\n'));
    assert(!$('devicePlan').querySelector('.done'),'Не применено');
    send('commit');assert(q('#devicePlan .done')&&next()==='confirm','Применено');send('confirm');
    if(!mobile){
      const size=()=>['.mapPanel','.terminalColumn','.desk .mapRow'].map((s,i)=>Math.round(i===2?rect(s).height:rect(s).width)).join(' ');
      const normal=size();
      all('.splitter').forEach(el=>key(el,el.getAttribute('aria-orientation')==='horizontal'?'ArrowDown':'ArrowRight'));
      layout();const resized=size();assert(resized!==normal,'Размеры');
      render();layout();assert(size()===resized,'Загрузка размеров');
      const split=q('.mapRow .splitter');
      for(const x of [-500,9999]){
        split.setPointerCapture=()=>{};split.onpointerdown(drag(1,5,5));split.onpointermove(drag(1,x,0));split.onlostpointercapture();layout();
      }
      resetDesktop();assert(size()===normal,'Сброс');
    }
    assert(devstate(current()).saved['hostname R1']&&slot().calculations.ip0==='Мой расчёт','Сохранение данных '+JSON.stringify([current().name,slot().calculations,Object.keys(devstate(current()).saved).slice(0,4),$('screen').innerText.slice(-160)]));
    $('realNav').click();$('examNav').click();q('[data-ticket="9"]').click();
    assert(rect('#start').top<innerHeight||mobile,'Скрытый старт');
    $('start').click();layout();
    assert(!q('.hintLauncher,#devicePlan,.originLink,.cmdcard')&&$('krClock')&&!q('.quickChecks'),'Экзамен');
    assert(!/configure/.test($('screen').innerText),'Подсказка при входе на КР');
    q('button[data-sheet=draft]').click();
    assert(all('[data-draft]').every(x=>!x.value),'Чистая попытка');
    slot().end=Date.now()-1;tick();$('repeat').click();
    navigate('real');
    $('startTraining').click();
    const line=$('commandLine');
    line.value='мой черновик';line.dispatchEvent(new Event('input',{bubbles:true}));
    $('hint').click();q('.coachHint button').click();q('.coachCmd button').click();
    $('insertConfig').click();
    assert($('dialog').open&&line.value==='мой черновик','Вставка не затирает ввод');
    $('dialog').close();
    const write=Storage.prototype.setItem;
    try{
      Storage.prototype.setItem=()=>{throw new DOMException('quota','QuotaExceededError')};
      save();assert(!$('saveWarning').hidden&&!savedOK,'Предупреждение о заполнении хранилища');
    }finally{Storage.prototype.setItem=write}
    $('retrySave').click();assert($('saveWarning').hidden&&savedOK,'Повторное сохранение');
    navigate('home');
    assert(!errors.length,errors.join(' / '));
    return 'OK · '+innerWidth+' × '+innerHeight+' · вкладки, панели, масштаб, план, профиль и экзамен';
  }catch(e){return String(e)+' '+e.stack}
  finally{window.removeEventListener('error',error)}
})()
