'use strict';

// Оформление и интерактивные реплики исходного V5.
const humor = window.SETI_HUMOR_BANK_V5;
extendPortal(humor);
function setupPortal() {
  const bank = humor;
  const put = (id, value) => $(id).textContent = value;
  // История на время вкладки. Если хранилище закрыто, используем память страницы.
  const history=new Map();
  function pick(items,key,initial=false){
    const storageKey='seti-v5-'+key;
    let recent=history.get(key);
    if(!recent){
      try{recent=JSON.parse(sessionStorage.getItem(storageKey))}catch{}
      if(!Array.isArray(recent))recent=[];
      recent=recent.slice(-Math.max(1,Math.min(8,items.length-1)));
    }
    const available=items.map((_,i)=>i).filter(i=>!recent.includes(i));
    const i=initial?0:randomFrom(available,0);
    const next=[...recent,i].slice(-Math.max(1,Math.min(8,items.length-1)));
    history.set(key,next);
    try{sessionStorage.setItem(storageKey,JSON.stringify(next))}catch{}
    return items[i];
  }
  let section;
  function refreshPortal(view,returning=false){
    if(!returning&&section===view)return;
    const first=!section;
    if(section!==view)portalTitle=pickQuip('title');
    section=view;
    const id=view==='exam'?'real':view;
    const rare=Math.random()<.045;
    put('sectionNote',rare?pick(editorial.rare,'rare'):pick(editorial.sections[id]||editorial.sections.home,'footer-'+id));
    put('site-title',pick(bank.names,'name',first));
    put('site-subtitle',pick(bank.subtitles,'subtitle',first));
    put('greeting',pick(bank.greetings,'greeting'));
    put('bulletin',pick(bank.announcements,'notice'));
    const node=pick(bank.nodeNames,'node');
    put('nodeTop',node);
    put('nodeBottom',node);
    for(const id of ['banner1','banner2']){
      const [top,bottom]=pick(bank.banners,'banner');
      $(id).dataset.ink=String((top.length+bottom.length)%5);
      $(id).style.fontSize=Math.min(10,Math.floor(108/Math.max(top.length,bottom.length)))+'px';
      $(id).replaceChildren(document.createTextNode(top),document.createElement('br'),document.createTextNode(bottom));
    }
    if(view==='record')put('recordnote',pick(bank.recordNotes,'record'));
    if(view==='labs')$('labnote').dataset.lab='';
    if(['exam','real','real2'].includes(view))examNote=pick(bank.examNotes,'exam');
  }
  // Меняем только декор. Терминал, черновик, ответы и таймер не перерисовываем.
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&section==='home')refreshPortal(section,true);
  });
  $('egg').onclick=e=>{e.preventDefault();put('eggtext',pick(bank.easterEggs,'egg'))};
document.querySelectorAll('[data-reply]').forEach((b,i)=>b.onclick=()=>put('reply',pick(bank.entryReplies[['voluntary','forced','asm','look'][i]],'entry'+i)));
  installSearch(bank,pick);
let cn;try{cn=localStorage.getItem('seti-v5-case');if(!bank.caseNumbers.includes(cn)){cn=pick(bank.caseNumbers,'case');localStorage.setItem('seti-v5-case',cn)}}catch(e){cn=pick(bank.caseNumbers,'case')}put('caseNum',cn);
  return {refreshPortal,pick};
}
  function randomFrom(values, fallback) {
    const list = Array.isArray(values) ? values : [];
    return list.length ? list[Math.floor(Math.random() * list.length)] : fallback;
  }

  function recentHumor() {
    try { return JSON.parse(localStorage.getItem('seti.stage2.humor.recent') || '[]'); } catch (_) { return []; }
  }

  function chooseHumor(kind,key) {
    const messages=humor[kind]?.[key]||humor.announcements;
    const previous = recentHumor();
    const recent = Array.isArray(previous)?previous:[];
    const available = messages.filter(message => !recent.includes(message));
    const text = randomFrom(available.length ? available : messages, 'Пакет ждёт следующую проверку.');
    const next = [...recent.filter(message => message !== text), text].slice(-12);
    try { localStorage.setItem('seti.stage2.humor.recent', JSON.stringify(next)); } catch (_) {}
    return text;
  }

function installStatus(bench){
  const strip=document.createElement('div');
  strip.id='networkStatus';
  strip.innerHTML='<span role="status"></span>';
  const again=button(strip,'↻',()=>networkNote(strip.dataset.event,strip.dataset.label,strip.dataset.key));
  again.title='Ещё реплика';again.setAttribute('aria-label',again.title);
  bench.after(strip);
  networkNote('device',current().name);
}
function networkNote(event,label='',key='syntax'){
  const strip=$('networkStatus');if(!strip)return;
  const titles={device:'Выбран узел',accepted:'Принято',bad:'Ошибка ввода',applied:'Применено',saved:'Сохранено',
    repaired:'Исправлено',restored:'Связность восстановлена',zone:'Зона создана',failed:'Проверка не пройдена',check:'Проверка',finished:'Задание выполнено'};
  Object.assign(strip.dataset,{event,label,key});
  const text=strip.querySelector('span');
  const message=krTimed()?portal.pick(humor.examNotes,'exam'):event==='device'?chooseHumor('announcements'):
    event==='zone'?randomFrom(['Теперь бы ещё кого-нибудь туда поселить.','Без интерфейса это пока табличка на двери.','Осталось выдать пропуска пакетам.']):
    chooseHumor(['bad','failed'].includes(event)?'errors':'success',key);
  text.textContent=(titles[event]||'Сеть')+' · '+label+' — '+message;
  text.title=text.textContent;
}
// Не сохраняем введённую строку в статистике и не считаем повторный рендер ошибкой.
const commandFailures=new WeakMap();
function commandNote(d,raw,ok,repair,previous){
  const m=moduleNow(),s=devstate(d);
  const check=/^(show |ping |ip route$|nmcli (?:device show|con show))/.test(raw);
  const ping=packetTrace!==previous&&packetTrace;
  const saved=/^(write|confirm)$/.test(raw),apply=/^(commit|nmcli con up )/.test(raw);
  if(m.source&&ok){
    if(check&&(!ping||ping.ok))s.seen[raw]=true;
    if(apply||s.mode==='cfg'&&d.os==='EcoRouter')s.seen={};
  }
  if(!$('networkStatus'))return;
  const topic=raw.toLowerCase().match(/\b(gre|nhrp|ike|ipsec|l2tpv3|ospf|bgp|nat|vrrp|dhcp|bfd|qos|firewall|route|vlan|arp|vpn|vrf|interface|mask)\b/)?.[0];
  const key=['gre','nhrp','ike','ipsec','l2tpv3'].includes(topic)?topic:saved||apply?'commit':check?'check':/\b(gw4|default-router)\b/.test(raw)?'gateway':
    /^security (zone|zone-pair) /.test(raw)?'firewall':topic||(/^ip /.test(raw)?'ip':'syntax');
  const failed=ping&&!ping.ok||check&&!m.free&&d.checks.some(c=>c.cmd===raw&&!s.seen[c.cmd]);
  const event=!ok?'bad':failed?'failed':ping?.kind==='repair'?'restored':saved?'saved':apply?'applied':
    check?'check':repair?'repaired':raw.startsWith('security zone ')?'zone':'accepted';
  networkNote(event,d.name+' · '+raw.split(' ').slice(0,3).join(' '),key);
  if(krTimed())return;
  const cause=ping?.steps?.find(x=>!x.pass)?.kind||key;
  const last=commandFailures.get(s);
  if(ok&&!failed){commandFailures.delete(s);return}
  const count=last?.cause===cause?last.count+1:1;
  commandFailures.set(s,{cause,count});
  if(count<2)return;
  const advice={
    gateway:['Проверь, что шлюз в сети порта.','Курьер до подъезда идёт пешком. До шлюза тоже нужен прямой путь.'],
    firewall:['Раздели доступ к self и пересылку.','Пропуск в деканат не открывает проходной двор.'],
    route:['Сверь маршрут туда и обратно.','Односторонний билет для ping — это командировка без суточных.'],
    ospf:['Сверь область и таймеры у обоих соседей.','Hello звучит, но часы у соседей из разных часовых поясов.'],
    bgp:['Проверь достижимость соседа и AS.','У посольства опять занят номер.'],
    port:['Сверь порт и активный адрес на обоих концах.','Стук в соседнюю дверь громче не поможет.'],
    back:['Проверь обратный маршрут.','Ответ тоже хочет домой.'],
    address:['Сравни адрес и префикс с таблицей.','Лишняя единица в маске делит даже дружный коллектив.']
  }[cause]||(!ok?['Проверь режим CLI и доступные аргументы.','Enter не превращает опечатку в команду.']:['Начни с ближайшего узла.','Пакет опять просит карту.']);
  const text=$('networkStatus').querySelector('span');
  text.textContent=d.name+' · '+(ok?'Проверка не прошла':'Команда не принята')+' ×'+count+'. '+advice.join(' ');
  text.title=text.textContent;
}
function reportCompletion(m){
  if(store.view!=='practice'||!$('networkStatus'))return;
  const strip=$('networkStatus'),done=complete(m);
  if(done&&strip.dataset.done==='false')networkNote('finished',m.title,'check');
  strip.dataset.done=String(done);
}
function navigate(view) {
  if(view==='exam'&&store.krExam?.finished&&!store.krExam.logged)return krOpenResult();
  if(view==='exam'&&store.krExam&&!store.krExam.finished){
    if(krTick()||store.krExam.finished)return krOpenResult();
    return krStart(1,true);
  }
  elapsed();
  if(view==='practice'||view==='full'){
    store.practiceMode=view==='full'?'full':'topics';
    view='practice';
  }
  store.view = view;
  save();
  if (!timedOut()) render();
  window.scrollTo(0,0);
}
function showSection(view) {
  document.querySelector('.layout>aside .coachCmd')?.remove();
  const page = ['exam','free','source','practice','real','real2'].includes(view) ? 'workspace' : view;
  document.querySelectorAll('body > .page').forEach(el => el.hidden = el.id !== page);
  const section=view==='exam'?'real':view==='source'?(store.krCourse===2?'real2':'real'):view==='practice'&&unifiedMode()?'full':view;
  portal.refreshPortal(section);
  document.querySelectorAll('#nav button').forEach(btn => {
    const active = btn.dataset.view === section;
    btn.classList.toggle('on',active);
    if(active) btn.setAttribute('aria-current','page');
    else btn.removeAttribute('aria-current');
  });
  updateTitle(false);
  $('workspace').classList.toggle('examdesk',view==='exam');
  $('workspace').classList.remove('consoleWide');
  if(page!=='labs'&&$('labContent').childElementCount)$('labContent').replaceChildren();
  if (page !== 'workspace') $('main').replaceChildren();
  if(view==='record') drawRecord();
  return page==='workspace' || page==='labs';
}

function labProgress(n){
  const blocks=Object.values(store.labBook[n]||{});
  const row=document.querySelector('#labs tbody').rows[n-1];
  row.cells[2].textContent=blocks.length && blocks.every(x=>x.done)?'✓':blocks.some(x=>x.n)?'Начато':'—';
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
    labProgress(n);
  });
  const note=$('labnote');
  if(note.dataset.lab!==String(no)){
    note.dataset.lab=String(no);
    note.textContent=portal.pick(humor.labNotes,'lab');
  }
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
    if(!inputs[0].checked && drill){
      for(let d=drill;d;d=d.parentElement.closest('details'))d.open=true;
      drill.scrollIntoView({block:'center'});
      drill.querySelector('textarea:not([hidden]),button:not([hidden])')?.focus({preventScroll:true});
    }else $('labContent').scrollIntoView();
  };
}
function drawRecord(){
  const lines=document.querySelectorAll('#record .line');
  const log=document.querySelector('#record tbody');
  const passed=Object.entries(store.practice.stages||{}).filter(([,state])=>state.verdict);
  const errors=Object.entries(store.cliErrors||{}).sort((a,b)=>b[1]-a[1]);
  const topicName=id=>titles[id.replace(/^(lesson|incident)\//,'').split('~')[0]]||id;
  lines[2].textContent='Тем с результатом проверки — '+passed.length+' · Завершено КР — '+(store.examCount||0);
  lines[3].textContent='Ошибки ввода — '+errors.reduce((sum,[,count])=>sum+count,0);
  const rows=[
    ...(store.examHistory||[]).map(e=>[e.timeout?'Время истекло':'Сдано','КР № '+(e.course||1)+' · вариант '+e.ticket+(e.setId?' · набор '+e.setId:''),e.result]),
    ...errors.map(([id,n])=>['Ошибка',topicName(id),'Ошибок ввода — '+n]),
    ...passed.map(([id])=>['Проверка',topicName(id),'Есть результат'])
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
    const routes=Object.keys(cfg).filter(k=>cfg[k]&&/(^|\|)ip route /.test(k)).map(k=>k.replace(/ bfd$/,'').split(' ').at(-1));
    const gw=st?.active&&st.pcOptions?.gw4 || routes.join(', ') || (!exam&&!m.free&&d?.gw?'План '+d.gw:'—');
    return [name,port,exam?networkOf(val):m.free?addrStatus(name,port):val,actualIP(m,name,port),gw];
  });
  return tableGrid(['Узел','Интерфейс',exam?'Дано · сеть':'Задание','Настроено','Шлюз / next-hop'],rows);
}
function refreshParameters(m){
  const table=$('workspaceAddresses');
  if(m.source)return refreshPaper(m,table);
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
  const sheet=$('workspaceAddresses');
  sheet.querySelectorAll('.portPeer').forEach(row=>row.classList.remove('portPeer'));
  for(const [name,port] of ends){
    const idx=m.source?m.rows.findIndex(([n,p])=>n===name&&p===port):-1;
    if(sheet.dataset.sheet==='source'&&!m.kr2){
      const cell=krCells[idx];if(!cell)continue;
      sheet.querySelectorAll('tbody tr')[cell[0]].cells[cell[1]].classList.add('portPeer');
    }else{
      const tr=m.source?sheet.querySelectorAll('tbody tr')[idx]:[...sheet.querySelectorAll('tbody tr')].find(row=>row.cells[0].textContent.split(' ·')[0]===name&&row.cells[1].textContent===port);
      tr?.classList.add('portPeer');
    }
  }
  const peerRow=$('workspaceAddresses').querySelector('.portPeer');
  if(peerRow){
    const scroller=peerRow.closest('.tabler');
    scroller.scrollTop=peerRow.closest('tr').offsetTop-peerRow.closest('table').tHead.offsetHeight;
    if(peerRow.tagName==='TD')scroller.scrollLeft=peerRow.offsetLeft-scroller.clientWidth/2;
  }
  button(out,'Закрыть',()=>{
    out.replaceChildren();out.hidden=true;
    $('workspaceAddresses').querySelectorAll('.portPeer').forEach(row=>row.classList.remove('portPeer'));
    updateMapSelection(el);
  });
}
function openSolverMap(m){
  dial('Топология · '+m.title,'<div id="zoomBar"></div><div id="expandedMap"></div><div id="mapReadout"></div>',[['Закрыть']]);
  solverMap($('expandedMap'),m,true,true);
}

document.addEventListener('click',e=>{
  if(!e.target.closest('.workspaceTools'))document.querySelectorAll('.workspaceTools[open]').forEach(menu=>menu.open=false);
  if(e.defaultPrevented)return;
  const nav=e.target.closest('[data-view],a[href^="#"]');
  if(!nav)return;
  const target=nav.dataset.view||nav.hash.slice(1);
  if(target==='contents')$('contents').open=true;
  if(!['home','labs','exam','practice','full','real','real2','free','sim','wiki','record'].includes(target))return;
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
let examNote='';
let portalTitle='';
const portal=setupPortal();
store.view='home';
timedOut();
render();
setInterval(tick,1000);
$('menuLoading')?.remove();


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
    if(m?.source&&!m.kr2){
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
    if(model.kr2&&edge.overlay){
      place(edge.name,(x+X)/2,y-101,'segmentName',edge);
      continue;
    }
    for(const [id,p] of edge.ends||[]){
      if(model.kr2&&id!==edge.u)continue;
      if(!p||/^(—|L2|IPv4|VIP|Сеть)$/.test(p))continue;
      const first=id===edge.u,dx=first?X-x:x-X,dy=first?Y-y:y-Y;
      const [a,b]=pts.get(id);
      const label=p.replace(' → ','/');
      const side=Math.sign(dx);
      const offset=side?(half+label.length*3.65+6):0;
      // На горизонтальной линии подпись держим ниже кабеля, на диагонали — у его выхода из узла.
      const rise=model.kr2&&!dx?Math.sign(dy)*84:dy===0?15:model.photo&&dx?Math.sign(dy)*(offset*Math.abs(dy/dx)-16):Math.sign(dy)*(side?24:58);
      place(label,a+side*offset+(model.kr2&&!dx?42:0),b+rise,'wireEnd',edge);
    }
    place(edge.name,(x+X)/2,(y+Y)/2-(y===Y?24:0),'segmentName',edge);
  }
  return result.join('');
}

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
  const map=brief.querySelector('.labMap');
  if(map){
    const bar=document.createElement('div');bar.className='mapHead';map.before(bar);
    mapControls(map,bar);
    button(bar,'Открыть схему',()=>{
      dial('Топология · ЛР '+no,'<div id="zoomBar"></div><div id="expandedMap">'+networkSvg(ref,{fit:true})+'</div>',[['Закрыть']]);
      mapControls($('expandedMap'),$('zoomBar'));
    });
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
      const box=pre.nextElementSibling;
      const lines=pre.textContent.split('\n').map(l=>l.trim()).filter(l=>l&&!/^[!#]/.test(l));
      if(box?.classList.contains('labDrill')&&lines.length)labCoach(box,pre,box,lines,name,name,ref,no);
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
    const visibility=['.coachHint','.coachCmd'].map(selector=>area.querySelector(selector));
    const {pre,box,lines,name,part}=sessions[i];area.replaceChildren();
    const update=()=>{const v=box.querySelector('summary').textContent;return Number(v.match(/(\d+) \//)?.[1]||0)};
    const plan=deskSection(area,'Что необходимо настроить · '+name);
    plan.append(document.createTextNode(part+' · '+lines.length+' строк. Проверяется ввод по методичке. Для проверки состояния сети используй раздел «По темам».'));
    const term=document.createElement('pre');term.className='screen';
    const refresh=()=>{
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
    labCoach(tools,pre,box,lines,name,part,ref,no,visibility);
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
