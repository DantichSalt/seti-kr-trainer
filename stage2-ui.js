'use strict';

// Оформление и интерактивные реплики исходного V5.
const humor = window.SETI_HUMOR_BANK_V5;
function setupPortal() {
  const bank = humor;
  const put = (id, value) => $(id).textContent = value;
function pick(arr,key){let history=[];try{history=JSON.parse(sessionStorage.getItem('seti-v5-'+key)||'[]')}catch(e){} let choices=arr.map((v,i)=>i).filter(i=>!history.includes(i)); if(!choices.length){history=[];choices=arr.map((v,i)=>i)} const i=choices[Math.floor(Math.random()*choices.length)];history.push(i);try{sessionStorage.setItem('seti-v5-'+key,JSON.stringify(history.slice(-Math.min(8,Math.max(1,arr.length-1)))))}catch(e){}return arr[i]}
function roll(first=false){put('site-title',first?bank.names[0]:pick(bank.names,'name'));put('site-subtitle',first?bank.subtitles[0]:pick(bank.subtitles,'subtitle'));put('greeting',pick(bank.greetings,'greeting'));put('bulletin',pick(bank.announcements,'notice'));const n=pick(bank.nodeNames,'node');put('nodeTop',n);put('nodeBottom',n);for(const id of ['banner1','banner2']){const a=pick(bank.banners,'banner');$(id).replaceChildren(document.createTextNode(a[0]),document.createElement('br'),document.createTextNode(a[1]))}put('eggtext','')}
roll(true);
$('reroll').onclick=()=>roll();$('egg').onclick=e=>{e.preventDefault();put('eggtext',pick(bank.easterEggs,'egg'))};
document.querySelectorAll('[data-reply]').forEach((b,i)=>b.onclick=()=>put('reply',pick(bank.entryReplies[['voluntary','forced','asm','look'][i]],'entry'+i)));
const oldAu=$('auform'), newAu=oldAu.cloneNode(true);oldAu.replaceWith(newAu);newAu.onsubmit=e=>{e.preventDefault();const q=$('auquery').value.trim().toLowerCase(),r=$('auresult');r.replaceChildren();if(['аутим','au_team','#au_team','ау тим','ауteam','ау'].includes(q)){const p=document.createElement('p');p.textContent=pick(bank.auSearch,'au');const a=document.createElement('a');a.href='https://t.me/au_team_news';a.target='_blank';a.rel='noopener noreferrer';a.textContent='#au_team — внешний Telegram-канал';r.append(p,a)}else{r.textContent='Ошибка 404: маршрут до результатов поиска не найден.'}};
let cn;try{cn=localStorage.getItem('seti-v5-case');if(!bank.caseNumbers.includes(cn)){cn=pick(bank.caseNumbers,'case');localStorage.setItem('seti-v5-case',cn)}}catch(e){cn=pick(bank.caseNumbers,'case')}put('caseNum',cn);
  put('recordnote', pick(bank.recordNotes, 'record'));
}
  function randomFrom(values, fallback) {
    const list = Array.isArray(values) ? values : [];
    return list.length ? list[Math.floor(Math.random() * list.length)] : fallback;
  }

  function recentHumor() {
    try { return JSON.parse(localStorage.getItem('seti.stage2.humor.recent') || '[]'); } catch (_) { return []; }
  }

  function chooseHumor() {
    const bad = document.querySelector('#main .feed.bad, #main .cfgWarn, #main .issue');
    const good = document.querySelector('.feed.good, .cfgProgress');
    const category = bad ? 'errors' : good ? 'success' : document.getElementById('clock') ? 'examNotes' : 'announcements';
    const values = humor[category];
    const context=(bad?.textContent||current().name+' '+devstate(current()).stack.join(' ')).toLowerCase();
    const categoryKey=Object.keys(values).find(k=>context.includes(k.toLowerCase()));
    const messages=Array.isArray(values)?values:values[categoryKey]||Object.values(values||{}).flat();
    const recent = recentHumor();
    const available = messages.filter(message => !recent.includes(message));
    const text = randomFrom(available.length ? available : messages, 'Пакет ждёт следующую проверку.');
    const next = [...recent.filter(message => message !== text), text].slice(-12);
    try { localStorage.setItem('seti.stage2.humor.recent', JSON.stringify(next)); } catch (_) {}
    return text;
  }

  function renderHumorPanel(taskColumn) {
    if (!taskColumn || document.querySelector('.stage2-humor')) return;
    const panel = document.createElement('aside');
    panel.className = 'stage2-humor';
    panel.setAttribute('aria-live', 'polite');
    panel.innerHTML = '<strong>Сетевой комментарий</strong><p>' + esc(chooseHumor()) + '</p><button type="button" class="secondary">Ещё реплика</button>';
    panel.querySelector('button').onclick = () => panel.querySelector('p').textContent = chooseHumor();
    taskColumn.append(panel);
  }

  function markWindow(element, title) {
    if (!element || element.classList.contains('stage2-window')) return;
    element.classList.add('stage2-window');
    element.dataset.stage2Title = title;
    const existing = element.querySelector('.stage2-titlebar, .thead, .mapHead');
    const bar = existing || document.createElement('div');
    element.classList.add('stage2-has-title');
    if (!existing) {
      bar.className = 'stage2-titlebar';
      bar.textContent = title;
      element.prepend(bar);
    } else if (existing.classList.contains('thead') || existing.classList.contains('mapHead')) {
      existing.classList.add('stage2-titlebar');
    }
    if (!bar.querySelector('[data-stage2-reset]')) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.textContent = '↺';
      reset.title = 'Восстановить положение окна';
      reset.dataset.stage2Reset = '';
      reset.onclick = event => {
        event.stopPropagation();
        resetWindow(element);
      };
      bar.append(reset);
    }
    const pin=button(bar,'◇',()=>{
      const active=element.classList.toggle('pinned');
      pin.setAttribute('aria-pressed',String(active));
      pin.textContent=active?'◆':'◇';
      saveWindow(element);
    });
    pin.title='Закрепить окно поверх остальных';
    pin.className='pinButton';
    restoreWindow(element);
    enableDrag(element, bar);
  }

  function windowStore() {
    try { return JSON.parse(localStorage.getItem('seti.stage2.windows') || '{}'); } catch (_) { return {}; }
  }

  function saveWindow(element) {
    const data = windowStore();
    data[element.dataset.stage2Title] = {transform:element.style.transform,pinned:element.classList.contains('pinned')};
    try { localStorage.setItem('seti.stage2.windows', JSON.stringify(data)); } catch (_) {}
  }

  function restoreWindow(element) {
    const value = windowStore()[element.dataset.stage2Title];
    if (!value || matchMedia('(max-width:700px)').matches) return;
    element.style.transform = typeof value==='string'?value:value.transform||'';
    const bounds=element.getBoundingClientRect();
    if(bounds.right<80||bounds.left>innerWidth-80||bounds.top<0||bounds.top>innerHeight-30)element.style.transform='';
    if(value.pinned)element.querySelector('.pinButton').click();
  }

  function resetWindow(element) {
    if(element.classList.contains('pinned'))element.querySelector('.pinButton').click();
    const data = windowStore();
    delete data[element.dataset.stage2Title];
    element.style.transform = '';
    element.style.width = element.style.height = '';
    try { localStorage.setItem('seti.stage2.windows', JSON.stringify(data)); } catch (_) {}
  }

  function enableDrag(element, bar) {
    if (bar.dataset.dragBound) return;
    bar.dataset.dragBound = '1';
    bar.addEventListener('pointerdown', event => {
      if (matchMedia('(max-width:700px)').matches || event.target.closest('button')) return;
      event.preventDefault();
      const startX = event.clientX, startY = event.clientY;
      const match = (element.style.transform || '').match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/);
      const originX = match ? Number(match[1]) : 0, originY = match ? Number(match[2]) : 0;
      bar.setPointerCapture?.(event.pointerId);
      const rect=element.getBoundingClientRect();
      const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
      const move = moveEvent => {
        element.style.transform = 'translate(' + (originX + clamp(moveEvent.clientX - startX,50-rect.right,innerWidth-rect.left-60)) + 'px, ' + (originY + clamp(moveEvent.clientY - startY,-rect.top,innerHeight-rect.top-35)) + 'px)';
      };
      const stop = () => {
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', stop);
        saveWindow(element);
      };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('lostpointercapture', stop, {once: true});
    });
  }


function navigate(view) {
  elapsed();
  store.view = view;
  save();
  if (!timedOut()) render();
  window.scrollTo(0,0);
}
function showSection(view) {
  const page = ['exam','free','source','practice'].includes(view) ? 'workspace' : view;
  document.querySelectorAll('body > .page').forEach(el => el.hidden = el.id !== page);
  document.querySelectorAll('#nav button').forEach(btn => {
    const active = btn.dataset.view === (['free','source'].includes(view)?'practice':view);
    btn.classList.toggle('on',active);
    if(active) btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  });
  $('workspace').classList.toggle('examdesk',view==='exam');
  $('workspace').classList.remove('consoleWide');
  if (page !== 'workspace') $('main').replaceChildren();
  if(view==='record') drawRecord();
  return page==='workspace' || page==='labs';
}

function prepareLab(no) {
  const list = document.querySelector('#labs tbody');
  manuals.forEach(({title},i)=>{
    const n=i+1;
    let row=list.rows[i];
    if(!row){
      row=list.insertRow();
      row.innerHTML='<td>'+n+'</td><td><a href="#labs" data-lab="'+n+'">'+esc(title.replace(/^ЛР\d+\. /,''))+'</a></td><td>—</td>';
    }
    row.classList.toggle('currentRow',no===n);
    const blocks=Object.values(store.labBook[n]||{});
    row.cells[2].textContent=blocks.length && blocks.every(x=>x.done)?'✓':blocks.some(x=>x.n)?'Начато':'—';
  });
  $('labnote').textContent=humor.labNotes[(no-1)%humor.labNotes.length];
  $('labcrumb').textContent='ЛР'+no;
  $('labtitle').textContent='ЛР'+no+'. '+list.rows[no-1].querySelector('a').textContent+' ';
  const inputs=[...document.querySelectorAll('[name=labmode]')];
  const apply=()=>{
    $('labContent').className=['read','guided','independent'][inputs.findIndex(x=>x.checked)];
  };
  inputs.forEach(input=>input.onchange=()=>{if(input.checked)drawLabs()});
  apply();
  $('labStart').onclick=()=>{
    apply();
    const drill=$('labContent').querySelector('.labDrill');
    if(!inputs[0].checked && drill)drill.open=true;
    $('labContent').scrollIntoView();
  };
}
function drawRecord(){
  const lines=document.querySelectorAll('#record .line');
  const log=document.querySelector('#record tbody');
  const passed=Object.entries(store.practice.stages||{}).filter(([,state])=>state.verdict);
  const errors=Object.entries(store.cliErrors||{}).sort((a,b)=>b[1]-a[1]);
  lines[2].textContent='Тем с результатом проверки — '+passed.length+' · Завершено КР — '+(store.examCount||0);
  lines[3].textContent='Ошибки ввода — '+errors.reduce((sum,[,count])=>sum+count,0);
  const rows=[
    ...(store.examHistory||[]).map(e=>[e.timeout?'Время истекло':'Сдано','КР · вариант '+e.ticket,e.result]),
    ...errors.map(([id,n])=>['Ошибка',titles[id]||id,'Ошибок ввода — '+n]),
    ...passed.map(([id])=>['Проверка',titles[id]||id,'Есть результат'])
  ];
  if(rows.length)log.innerHTML=rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('');
  document.querySelector('#record h2:last-of-type + p').textContent=errors.length?
    'Повторить в первую очередь — '+(titles[errors[0][0]]||errors[0][0]):'Ошибок ввода пока нет. Неофициальные звания выдаются только за реальные результаты.';
}
function finishExam(timeout) {
  const attempt=store.exam;
  if(!attempt || attempt.finished)return;
  elapsed();
  attempt.finished=true;
  attempt.timeout=timeout;
  store.examCount=(store.examCount||0)+1;
  save();
  if(store.view==='exam'){
    $('dialog').close();
    render();
  }
}
function examToolbar(){
  const toolbar=$('examBar').content.firstElementChild.cloneNode(true);
  $('main').prepend(toolbar);
  const attempt=store.exam;
  if(!attempt){
    sourceLauncher(toolbar.querySelector('.inside'));
    const note=document.createElement('p');
    button(toolbar.querySelector('.inside'),'КР №1 · подготовка и экзамен',krPrep);
    note.textContent='Билеты 1–10 используют учебные адреса. Для варианта 3 по фотографии доступны тренировка и отдельный экзамен.';
    toolbar.querySelector('.inside').append(note);
  }
  const active=attempt&&!attempt.finished;
  const select=$('examvariant');
  for(const k of Object.keys(VARIANTS))select.add(new Option('Вариант '+k,k));
  select.value=attempt?.ticket||store.ticket;
  select.disabled=!!active;
  select.onchange=()=>{
    store.ticket=+select.value;
    store.exam=null;
    save();render();
  };
  if(attempt?.finished){
    const result=$('main').querySelector('h1').textContent;
    if(!attempt.recorded){
      attempt.recorded=true;
      (store.examHistory||=[]).unshift({ticket:attempt.ticket,timeout:attempt.timeout,result});
      store.examHistory.length=Math.min(30,store.examHistory.length);
      save();
    }
    $('main').querySelector('h1').prepend(attempt.timeout?'Время истекло. ':'Сдано. ');
  }
  const actions={
    exDraft:openDraft, variant:()=>active?$('finish').click():select.focus(),
    devices:()=>$('termTabs').querySelector('button')?.focus(),
    reset:resetDesktop,help:introHelp,exTopo:()=>$('mapOpen').click(),
    exData:()=>dial('Исходные сети учебного варианта',examInputs(moduleNow()),[['Закрыть']]),
    exPorts:()=>dial('Интерфейсы',parameterTable(moduleNow()),[['Закрыть']]),
    exCheck:()=>document.querySelector('.checkPanel').scrollIntoView({block:'center'})
  };
  toolbar.querySelectorAll('[data-open]').forEach(btn=>{
    btn.hidden=!active&&!['variant','help'].includes(btn.dataset.open);
    btn.onclick=actions[btn.dataset.open];
  });
}
function openDraft(){
  const session=slot();
  dial('Черновик · расчёт адресации','<textarea id="scratch" rows="10" aria-label="Свои расчёты"></textarea>',[['Закрыть']]);
  $('scratch').value=session.scratch||'';
  $('scratch').oninput=e=>{session.scratch=e.target.value;save()};
  $('scratch').focus();
}
function resetDesktop(){
  document.querySelectorAll('.stage2-window').forEach(resetWindow);
}
function enhanceWorkspace(m){
  const bench=document.querySelector('.workbench');
  const dock=document.createElement('section');
  dock.className='networkDock win';
  dock.append(document.querySelector('.mapPanel'),$('workspaceAddresses'));
  bench.prepend(dock);
  $('workspaceAddresses').open=true;
  delete $('workspaceAddresses').dataset.device;
  refreshParameters(m);
  const task=document.querySelector('.taskColumn');
  const checks=task.querySelector('.checkPanel');
  const terminal=document.querySelector('.terminal');
  if(checks){
    bench.append(checks);
    checks.classList.add('win','exwindow');
    checks.querySelector('h2').hidden=true;
    markWindow(checks,'Проверки');
  }
  task.classList.add('win','exwindow');
  task.firstElementChild.classList.add('notepaper');
  markWindow(task,'Условие задания');
  markWindow(terminal,'Терминал');
  markWindow(dock,'Топология');
  if(m.source)sourcePanel(task,m);
  if(store.view==='practice'){
    const access=document.querySelector('.workspaceHeader .actions');
    const toggle=$('hint');
    toggle.textContent='Подсказки';
    toggle.className='hintLauncher';
    access.prepend(toggle);
    const panel=$('taskHint');
    task.querySelector('.stage2-titlebar').after(panel);
    toggle.onclick=()=>{toggleHint();task.scrollTop=0};
    $('answer').hidden=true;
  }
  renderHumorPanel(task);
  const bar=document.createElement('div');
  bar.className='extaskbar';
  $('main').append(bar);
  button(bar,'▣ Пуск',()=>navigate('home'));
  if(store.view!=='exam')button(bar,m.free?'Тренажёр':'Свободный стенд',()=>navigate(m.free?'practice':'free'));
  if(store.view==='practice')sourceLauncher(bar);
  button(bar,'Адреса',()=>dial('Сетевые параметры',parameterTable(m),[['Закрыть']]));
  button(bar,'Терминал',()=>$('commandLine').focus());
  button(bar,'Условие задания',()=>task.scrollIntoView({block:'nearest'}));
  button(bar,'Черновик',openDraft);
  if(store.view==='practice'&&!m.unified){
    button(bar,'План повторения',revisionPlan);
    button(bar,'Мои ошибки',()=>mistakes((store.practice.faults||[]).filter(f=>titles[f.topic])));
  }
  button(bar,'Восстановить окна',resetDesktop);
  if(store.view==='exam')examToolbar();
  if(store.view==='free'||store.view==='source')$('practiceNav').classList.add('on');
}


function actualIP(m,name,port){
  const d=m.devices.find(x=>x.name===name.split(' ·')[0]);
  if(!d)return '—';
  const p=port.split(' → ')[0].replace('gigabitethernet ','gi');
  const a=freeAddresses(d,true).find(x=>x.port===p || x.port===port.split(' → ').at(-1));
  if(a)return a.ip;
  const key='interface '+p.replace(/^gi(?=\d)/,'gigabitethernet ')+'|ip address ';
  const cfg=activeCfg(d);
  return Object.keys(cfg).find(k=>cfg[k]&&k.startsWith(key))?.slice(key.length)||'—';
}
function networkOf(value){
  if(!cidrOK(value))return '—';
  const [addr,len]=value.split('/');
  const size=2**(32-Number(len)),ip=Math.floor(ipNumber(addr)/size)*size;
  return [24,16,8,0].map(n=>(ip>>>n)&255).join('.')+'/'+len;
}
function examInputs(m){
  return tableGrid(['Устройство','Порт','Сеть по условию'],m.rows.map(([n,p,v])=>[n,p,networkOf(v)]));
}
function parameterTable(m){
  if(m.source)return sourceTable(m);
  const exam=store.view==='exam';
  const rows=atlasRows(m).map(([name,port,val])=>{
    const d=m.devices.find(x=>x.name===name.split(' ·')[0]);
    const st=d&&devstate(d,m);
    const cfg=d?activeCfg(d):{};
    const routes=Object.keys(cfg).filter(k=>cfg[k]&&/(^|\|)ip route /.test(k)).map(k=>k.split(' ').at(-1));
    const gw=st?.active&&st.pcOptions?.gw4 || routes.join(', ') || (!exam&&!m.free&&d?.gw?'План '+d.gw:'—');
    return [name,port,exam?networkOf(val):m.free?addrStatus(name,port):val,actualIP(m,name,port),gw];
  });
  return tableGrid(['Узел','Интерфейс',exam?'Дано · сеть':'Задание','Настроено','Шлюз / next-hop'],rows);
}
function refreshParameters(m){
  const table=$('workspaceAddresses');
  const previous=table.querySelector('.tabler');
  const who=current().name;
  const html=parameterTable(m);
  if(table.dataset.signature!==html){
    const y=previous.scrollTop,x=previous.scrollLeft;
    previous.outerHTML=html;
    table.dataset.signature=html;
    table.querySelector('.tabler').scrollTo(x,y);
    highlightDevice(m,current());
    if(store.view==='exam')solverMap($('map'),m);
  }
  const rows=[...table.querySelectorAll('tbody tr')];
  const ctx=portContext(current());
  let selected=rows.filter(r=>r.classList.contains('currentRow'));
  const focus=selected.find(r=>ctx.match(r.cells[1].textContent.split(' / ').at(-1).replace('?','')));
  const row=focus||selected[0];
  const display=who+' '+ctx.context;
  if(focus)selected=[focus];
  for(const entry of rows){
    entry.classList.toggle('focusRow',entry===focus);
    const port=entry.cells[1].textContent.split(' / ').at(-1).replace('?','');
    const device=m.devices.find(d=>d.name===entry.cells[0].textContent.split(' ·')[0]);
    if(!device||!port)continue;
    const cfg=activeCfg(device);
    const down=cfg['interface '+port.replace(/^gi(?=\d)/,'gigabitethernet ')+'|shutdown'];
    const cell=entry.cells[m.source?4:3];
    cell.dataset.state=down?'down':cell.textContent==='—'?'unknown':'configured';
    cell.title=down?'Интерфейс выключен':cell.textContent==='—'?'Нет адреса в модели':'IPv4 в активной конфигурации';
  }
  let summary=$('portSummary');
  if(!summary){
    summary=document.createElement('div');summary.id='portSummary';table.querySelector('summary').after(summary);
  }
  summary.replaceChildren();
  for(const tr of selected){
    const [name,port,given]=Array.from(tr.cells,c=>c.textContent);
    const idx=m.source?4:3,actual=tr.cells[idx],gw=tr.cells[idx+1].textContent;
    const item=document.createElement('div');
    item.textContent=name+' · '+port+' · '+given+(m.source?' · Расчёт '+tr.cells[3].textContent:'')+
      ' | Факт '+actual.textContent+(actual.dataset.state==='down'?' ↓':'')+' · Шлюз '+gw;
    summary.append(item);
  }
  if(row && table.dataset.device!==display){
    table.dataset.device=display;
    const scroller=table.querySelector('.tabler');
    scroller.scrollTop+=row.getBoundingClientRect().top-scroller.getBoundingClientRect().top-row.closest('table').tHead.offsetHeight;
  }
}
function selectConnection(el,model,edge,m,expanded){
  const ends=edgePorts(model,edge,m);
  const out=$(expanded?'mapReadout':'portFocus');
  if(!ends?.length)return;
  out.hidden=false;
  out.innerHTML='<b>'+esc(edge.name||edge.u+' ↔ '+edge.v)+'</b>'+tableGrid(['Устройство','Интерфейс',store.view==='exam'?'Настроено':'Адрес'],ends);
  el.querySelectorAll('[data-edge]').forEach(g=>g.classList.toggle('linked',g.dataset.edge===edgeKey(edge.u,edge.v)));
  el.querySelectorAll('[data-node]').forEach(g=>g.classList.toggle('linked',[edge.u,edge.v].includes(g.dataset.node)));
  $('workspaceAddresses').querySelectorAll('tbody tr').forEach(row=>row.classList.toggle('portPeer',ends.some(([n,p])=>row.cells[0].textContent===n&&row.cells[1].textContent===p)));
  const peerRow=$('workspaceAddresses').querySelector('.portPeer');
  if(peerRow)peerRow.closest('.tabler').scrollTop=peerRow.offsetTop-peerRow.closest('table').tHead.offsetHeight;
  button(out,'Закрыть',()=>{
    out.replaceChildren();out.hidden=true;
    $('workspaceAddresses').querySelectorAll('.portPeer').forEach(row=>row.classList.remove('portPeer'));
    updateMapSelection(el);
  });
}
function openSolverMap(m){
  dial('Топология · '+m.title,'<div id="zoomBar"></div><div id="expandedMap"></div><div id="mapReadout"></div>',[['Закрыть']]);
  const pane=$('expandedMap'),bar=$('zoomBar');
  solverMap(pane,m,true,true);
  const svg=pane.querySelector('svg');
  const start=svg.getAttribute('viewBox');
  const box=svg.viewBox.baseVal;
  let scale=1;
  function zoom(factor){
    const prev=scale;
    scale=Math.max(1,Math.min(10,scale*factor));
    if(scale===1){svg.setAttribute('viewBox',start);return}
    const k=prev/scale;
    box.x+=box.width*(1-k)/2;
    box.y+=box.height*(1-k)/2;
    box.width*=k;box.height*=k;
  }
  button(bar,'−',()=>zoom(1/1.35));
  button(bar,'Вписать всё',()=>zoom(0));
  button(bar,'+',()=>zoom(1.35));
  pane.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.15:1/1.15)};
  pane.onpointerdown=e=>{
    if(scale===1||e.target.closest('[role=button]'))return;
    pane.setPointerCapture(e.pointerId);
    const x=box.x,y=box.y,unit=svg.getScreenCTM().a;
    pane.onpointermove=p=>{box.x=x+(e.clientX-p.clientX)/unit;box.y=y+(e.clientY-p.clientY)/unit};
    pane.onlostpointercapture=()=>pane.onpointermove=null;
  };
}

document.addEventListener('click',e=>{
  if(!e.target.closest('.workspaceTools'))document.querySelectorAll('.workspaceTools[open]').forEach(menu=>menu.open=false);
  if(e.defaultPrevented)return;
  const nav=e.target.closest('[data-view],a[href^="#"]');
  if(!nav)return;
  const target=nav.dataset.view||nav.hash.slice(1);
  if(target==='contents')$('contents').open=true;
  if(!['home','labs','exam','practice','sim','wiki','record'].includes(target))return;
  e.preventDefault();
  if(nav.dataset.lab)store.labNo=Number(nav.dataset.lab);
  navigate(target==='sim'?'practice':target);
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')document.querySelectorAll('.workspaceTools[open]').forEach(menu=>menu.open=false);
});
for(const [id,title] of Object.entries(titles)){
  const link=document.createElement('a');
  link.href='#topicText';link.textContent=title;
  link.onclick=()=>{$('topicText').innerHTML='<h2>'+esc(title)+'</h2><p>'+esc(whyTopic[id]||makeBank(0)[id]?.desc||'')+'</p>'};
  $('topicIndex').append(link,' · ');
}
setupPortal();
store.view='home';
timedOut();
render();
setInterval(tick,1000);


// На схеме сохраняются только известные порты. Подпись сети не заменяет имя порта.
function prepareWires(model,m){
  for(const e of model.edges){
    const pair=[e.u,e.v].map(id=>model.nodes.find(n=>n.id===id));
    const ends=m?edgePorts(model,e,m):pair.map((node,i)=>{
      const peer=pair[1-i];
      const candidates=node.ports.filter(([p,v])=>!/^VIP|Сеть|Router ID/i.test(p)&&
        peer.ports.some(([,ip])=>cidrOK(v)&&ipOK(ip.split('/')[0])&&inSubnet(ip.split('/')[0],v)));
      const port=candidates.length===1?candidates[0]:node.ports.length===1?node.ports[0]:null;
      return [node.id,...(port||['—','—'])];
    });
    e.ends=ends||[];
    if(m?.source){
      const label=m.ge.indexOf(e.ends.find(([n])=>n==='R2')?.[1]);
      e.name=label>=0?['TRANSIT R1','TRANSIT R3','WAN'][label]:e.v==='Интернет'?'Интернет':'LAN';
    }
    const names=e.ends.map(([name,p,v])=>[name,p,v].filter(Boolean).join(' '));
    e.caption=[e.name,names.join(' ↔ ')].filter(Boolean).join(' · ');
  }
}
// Координаты в системе SVG. Сначала резервируем узлы, затем места для подписей.
function wireCaptions(model,pts,half,step,w,h){
  const occupied=model.nodes.map(n=>{
    const [x,y]=pts.get(n.id);
    return [x,y,half+1,26+n.ports.length*step/2];
  });
  const result=[];
  function place(text,x,y,type,edge){
    if(!text)return;
    const rx=text.length*3.65+3,ry=8;
    for(let i=0;i<32;i++){
      const dy=Math.ceil(i/2)*17*(i%2?1:-1);
      const X=Math.max(rx+2,Math.min(w-rx-2,x)),Y=y+dy;
      if(Y<ry||Y>h-ry||occupied.some(([a,b,c,d])=>Math.abs(X-a)<c+rx&&Math.abs(Y-b)<d+ry))continue;
      occupied.push([X,Y,rx,ry]);
      result.push('<text class="edgeLabel '+type+'" x="'+X+'" y="'+(Y+4)+'" text-anchor="middle" paint-order="stroke" stroke="var(--map-bg)" stroke-width="4" fill="var(--map-ink)" font-size="12"><title>'+esc(edge.caption)+'</title>'+esc(text)+'</text>');
      return;
    }
  }
  for(const edge of model.edges){
    if(!edge.active)continue;
    const [x,y]=pts.get(edge.u),[X,Y]=pts.get(edge.v);
    for(const [id,p] of edge.ends||[]){
      if(!p||/^(—|L2|IPv4|VIP|Сеть)$/.test(p))continue;
      const first=id===edge.u,dx=first?X-x:x-X,dy=first?Y-y:y-Y;
      const [a,b]=pts.get(id);
      const label=p.replace(' → ','/');
      const side=Math.sign(dx);
      const offset=side?(half+label.length*3.65+6):0;
      // На горизонтальной линии подпись держим ниже кабеля, на диагонали — у его выхода из узла.
      const rise=dy===0?15:model.photo&&dx?Math.sign(dy)*(offset*Math.abs(dy/dx)-16):Math.sign(dy)*(side?24:58);
      place(label,a+side*offset,b+rise,'wireEnd',edge);
    }
    place(edge.name,(x+X)/2,(y+Y)/2-(y===Y?24:0),'segmentName',edge);
  }
  return result.join('');
}

const helpNames=['Направление','Теория','Синтаксис','Конкретный шаг','Полный разбор'];
function manualHelp(parent,provider){
  let level=-1;
  const launch=button(parent,'Подсказки',()=>show(level===-1?0:-1));
  launch.className='hintLauncher';
  const panel=document.createElement('section');
  panel.className='hintbox win';panel.hidden=true;parent.append(panel);
  function show(n){
    level=n;panel.hidden=n<0;panel.replaceChildren();
    launch.setAttribute('aria-expanded',String(n>=0));
    launch.textContent=n<0?'Подсказки':'Скрыть подсказки';
    if(n<0)return;
    const head=document.createElement('div');head.className='bar';
    head.textContent=helpNames[n]+' · '+(n+1)+' из 5';panel.append(head);
    if(n>0)button(panel,'Назад',()=>show(n-1));
    if(n<4)button(panel,helpNames[n+1],()=>show(n+1));
    const text=document.createElement(n>=2?'pre':'div');text.className='hintText';
    text.textContent=provider(n);panel.append(text);
  }
  panel.refreshHint=()=>{if(level>=0)panel.querySelector('.hintText').textContent=provider(level)};
  return {launch,panel,show};
}
// Для работ без готовой SVG извлекаются только явно написанные адреса.
// Совпадающий префикс сам по себе не доказывает физическую связь.
function labAddressRows(blocks,no){
  const rows=[];
  for(const block of blocks){
    const who=(no===18?block.closest('details')?.querySelector('summary'):block.previousElementSibling)?.textContent.trim();
    if(!who||who.length>50)continue;
    let port='';
    for(const text of block.textContent.split('\n')){
      const line=text.trim();
      if(line==='exit')port='';
      if(line.startsWith('interface '))port=line.slice(10);
      const addr=line.match(/^ip address (\S+)/)?.[1];
      if(port&&cidrOK(addr))rows.push([who,port,addr,networkOf(addr)]);
      const ip=line.match(/\b(?:ip4|ipv4.addresses) (\S+)/)?.[1];
      if(cidrOK(ip))rows.push([who,line.match(/\bifname (\S+)/)?.[1]||'—',ip,networkOf(ip)]);
    }
  }
  return rows.sort((a,b)=>a[3].localeCompare(b[3]));
}
function studyLab(no,article,mode){
  const brief=document.createElement('section');
  brief.className='labStudy';
  const ref=labTitles[no]?referenceLab(no):null;
  const blocks=[...article.querySelectorAll('pre')].filter(pre=>pre.nextElementSibling?.classList.contains('labDrill'));
  const titles=[...article.children].map(d=>d.querySelector('summary')?.textContent.trim()).filter(t=>t&&(/^\d+[.)]/.test(t)||no>=17));
  brief.innerHTML='<h2>Условие задания</h2><p>'+esc(ref?.summary||manuals[no-1].title)+'</p><ol>'+titles.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>';
  if(ref){
    prepareWires(ref);
    brief.innerHTML+='<div class="labMap">'+networkSvg(ref,{fit:true})+'</div>'+
      tableGrid(['Узел','Интерфейс','Дано','Назначение'],ref.nodes.flatMap(n=>(n.details||n.ports).map(([p,v,role])=>[n.id,p,v,role||n.context])));
    if(ref.checks?.length)brief.innerHTML+='<h3>Критерии проверки</h3>'+tableGrid(['Этап','Действие','Ожидаемый результат'],ref.checks);
  }else{
    const first=article.querySelector('details');
    const intro=first?.querySelector('p')?.textContent;
    if(intro&&!/configure|nmcli|ip address|show /i.test(intro))brief.append(document.createTextNode(intro));
    const tables=[...article.querySelectorAll('table')].filter(tab=>
      /интерфейсы|адрес|соединения|платформа|шлюз|gi1\/0|критерий|проверяемый результат/i.test(tab.rows[0]?.textContent)&&
      !/команд|configure|nmcli|^\s*show /im.test(tab.textContent));
    for(const table of tables){
      const wrap=document.createElement('div');wrap.className='tabler';
      wrap.append(table.cloneNode(true));brief.append(wrap);
    }
    if(no===5||no===18||!tables.length){
      const data=labAddressRows(blocks,no);
      if(data.length)brief.insertAdjacentHTML('beforeend','<h3>Участники по сетям</h3><p>Адреса из блоков работы. Строки сгруппированы по префиксу, физические порты сверяй со схемой.</p>'+
        tableGrid(['Узел','Интерфейс','IPv4','Сеть'],data));
    }
    if(no===18)brief.append(article.querySelector('p').cloneNode(true));
  }
  article.prepend(brief);
  if(mode==='guided'){
    const note=document.createElement('p');
    note.textContent='У каждого блока проверь устройство и режим. Адрес бери из строки своего порта, длину префикса — из той же сети. Шлюз конечного узла должен быть доступен в его L2-сегменте. После применения сверь вывод диагностики с критериями.';
    brief.append(note);
    const guides=[...brief.querySelectorAll('td')].map(td=>td.textContent.trim()).filter(cidrOK);
    const sample=guides.find(v=>networkOf(v)!==v);
    if(sample){
      const mask=Number(sample.split('/')[1]),network=networkOf(sample);
      note.append(' Например, в строке с '+sample+' старшие '+mask+' бит задают сеть '+network+'. Чтобы получить сеть, обнули '+(32-mask)+' младших бит. Адрес соседа выбирай по этой линии, не по последней цифре имени.');
    }
    for(const pre of blocks){
      const details=document.createElement('details'),head=document.createElement('summary');
      head.textContent='Разобрать параметры блока';details.append(head);
      const name=pre.previousElementSibling?.textContent.trim().slice(0,44)||'Узел';
      const d={name,os:/nmcli|hostnamectl/.test(pre.textContent)?'ALT Linux':/EcoRouter|ECO-/i.test(name)?'EcoRouter':'',checks:[],hint:''};
      const notes=pre.textContent.split('\n').map(line=>line.trim()).filter(Boolean).map(cmd=>{
        const ip=cmd.split(/\s+/).find(cidrOK);
        const reason=explanation(d,cmd,[]);
        return [cmd,[reason,ip?'Префикс '+ip+' относится к сети '+networkOf(ip)+'. Сопоставь со строкой узла и его портом.':''].filter(Boolean).join(' ')];
      }).filter(row=>row[1]);
      if(notes.length){details.insertAdjacentHTML('beforeend',tableGrid(['Строка','Назначение'],notes));pre.nextElementSibling.after(details)}
    }
    return;
  }
  if(mode!=='independent')return;
  const desk=document.createElement('div');desk.className='labConsole win';
  desk.innerHTML='<div class="bar">Терминал · отработка команд ЛР'+no+'</div><p>Проверка ввода по блокам методички. Состояние протоколов здесь не моделируется.</p>';
  const list=document.createElement('select');list.setAttribute('aria-label','Устройство и этап');desk.append(list);
  const area=document.createElement('div');desk.append(area);
  const selectBlock=i=>{
    const {pre,box,lines,name,part}=sessions[i];area.replaceChildren();
    const update=()=>{const v=box.querySelector('summary').textContent;return Number(v.match(/(\d+) \//)?.[1]||0)};
    const term=document.createElement('pre');term.className='screen';
    const refresh=()=>{
      area.querySelector('.hintbox')?.refreshHint?.();
      term.textContent=name+' >\n'+lines.slice(0,update()).join('\n');
      list.options[i].text=(update()===lines.length?'✓ ':'')+part;
      term.scrollTop=term.scrollHeight;
    };
    area.append(term);box.open=true;area.append(box);refresh();
    box.onclick=refresh;
    const input=box.querySelector('textarea');
    if(box.refreshLog)input.removeEventListener('keydown',box.refreshLog);
    box.refreshLog=refresh;
    input.addEventListener('keydown',refresh);
    const tools=document.createElement('div');area.append(tools);
    manualHelp(tools,n=>{
      const cmd=lines[update()]||'Блок выполнен';
      const syntax=cmd.replace(/\b(?:\d+\.){3}\d+(?:\/\d+)?/g,'<IP>').replace(/\b(?:ge\d+|e\d+|ens\d+|\d+\/\d+\/\d+)\b/g,'<порт>').replace(/\b\d+\b/g,'<число>');
      return ['Уточни устройство и этап. '+part,ref?.summary||manuals[no-1].title,syntax,cmd,part+'\n'+pre.textContent+'\n'+(ref?.checks||[]).map(row=>row.join(' · ')).join('\n')][n];
    });
    if(i+1<sessions.length)button(tools,'Следующий блок',()=>{list.selectedIndex=i+1;selectBlock(i+1)});
  };
  const sessions=blocks.map((pre,i)=>{
    const label=pre.previousElementSibling?.textContent.trim()||'';
    const name=no>=17?pre.closest('details')?.querySelector('summary')?.textContent||label:label.length<46&&!/[#\n]/.test(label)?label:'Блок '+(i+1);
    const heading=pre.closest('details')?.querySelector('summary')?.textContent.trim()||'';
    const part=(i+1)+'. '+name+' · '+heading;
    list.add(new Option(part,i));
    const lines=pre.textContent.trim().split(/\n/).map(x=>x.trim()).filter(x=>x&&!/^[!#]/.test(x));
    return {pre,box:pre.nextElementSibling,lines,name,part};
  });
  article.replaceChildren(brief,desk);list.onchange=()=>selectBlock(list.selectedIndex);
  if(sessions.length)selectBlock(0);
}
