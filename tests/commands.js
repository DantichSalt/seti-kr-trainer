// swift tests/Interface.swift --commands · приватная таблица подгружается только в памяти тестового профиля
(()=>{
const assert=(ok,label)=>{if(!ok)throw Error(label)};
try{
let fails=[],n=0,devices=0,empty=[],diagnostic=0;store.view='practice';
// The coach must reach diagnostics from a blank device without replaying a step.
function follow(m,d,key){
 const plan=commandPlan(m,d);
 const history=[];
 for(let i=0;i<plan.lines.length*2+4;i++){
   const line=pendingCommand(plan);
   if(!line||plan.checks.includes(line))return;
   history.push(line);
   assert(cmdRun(d,line),key+' '+d.name+' отклонено '+history.slice(-5));
 }
 throw Error(key+' '+d.name+' цикл '+history.slice(-5));
}
function check(m,key){
 for(const d of m.devices){
  stage().device=d.name;devices++;
  let cmds=solution(d).split(/\n|; /).map(x=>x.trim()).filter(Boolean);
  for(const cmd of cmds){
    n++; if(!cmdRun(d,cmd)){fails.push([key,d.name,cmd,devstate(d).log.at(-1)?.[1]?.slice(0,42)]);break}
  }
  for(const cmd of practiceDiagnostics(d)){
    diagnostic++;
    assert(cmdRun(d,cmd),key+' '+d.name+' '+cmd);
  }
  const pending=deviceSteps(m,d).filter(x=>!x.ok);
  assert(!pending.length,'План '+key+' '+d.name+' '+JSON.stringify(pending.slice(0,2)));
  if(!savedAll(d,m))empty.push([key,d.name,annotations(d).filter(o=>!devstate(d).saved[o.key]).slice(0,2).map(o=>o.key)])
 }
}
for(const id in titles){for(let i=0;i<scenarioChoices(id).length;i++){store.practice={...fresh(),sel:id,cases:{[id]:i}};check(moduleNow(),id+i)}}
for(const id in titles){
  for(let i=0;i<scenarioChoices(id).length;i++){
    store.practice={...fresh(),sel:id,cases:{[id]:i}};
    const m=moduleNow();
    for(const d of m.devices){
      stage().device=d.name;follow(m,d,id+i);
      assert(savedAll(d,m),id+i+' '+d.name+' пропущен шаг');
    }
  }
}
store.practiceMode='full';for(const ticket of [...Object.keys(VARIANTS),'all']){store.full={...fresh(),ticket};check(moduleNow(),'T'+ticket)}

assert(!fails.length&&!empty.length,'Команды тренировки '+JSON.stringify([fails.slice(0,2),empty.slice(0,2)]));
readSource(new TextDecoder().decode(Uint8Array.from(atob(window.testSource),c=>c.charCodeAt(0))));
store.view='source';
let commands=0;
for(let seed=0;seed<=20;seed++){
  store.krSeed=seed;sourceModel=null;
  const m=moduleNow();
  assert(krReport(m).every(r=>r[1]==='—'),'Пустая конфигурация');
  for(const d of m.devices){
    stage().device=d.name;
    const plan=krCommands(m,d);
    // В последнем наборе изменяем допустимые имена и номера, сохраняя зависимости.
    const input=seed===20?plan.map(c=>c.replaceAll('LAN_POOL','LOCAL_CLIENTS').replaceAll('DHCP_SYNC','PARTNER').replaceAll('rule 10','rule 9').replaceAll('decrement 100','decrement 75')):plan;
    for(const cmd of input){
      assert(cmdRun(d,cmd.trim()),d.name+' · '+cmd);commands++;
    }
  }
  for(const d of m.devices){
    stage().device=d.name;
    for(const cmd of krDiagnostics(d)){
      diagnostic++;assert(cmdRun(d,cmd),d.name+' · '+cmd);
    }
  }
  const k=krState(m),r=m.source.rows;
  const failures=krReport(m).filter(r=>r[1]!=='✓');
  assert(!failures.length,'КР '+seed+' '+JSON.stringify(failures));
  const ping=(name,ip)=>packetWalk(m,m.devices.find(d=>d.name===name),ip);
  for(const [name,ip] of [['R1',r[3][5]],['R3',r[4][5]],['R1',r[2][3]],['PC1',r[0][3]],['R2',m.source.dns],['PC1',m.source.dns]]){
    assert(ping(name,ip),name+' → '+ip+' '+packetTrace.reason);
  }
  function breakLine(name,key,ok){
    const s=k.st(name).running;
    assert(s[key],key);delete s[key];
    assert(ok(krState(m)),'Пропущена ошибка '+key);s[key]=true;
  }
  breakLine('R2','port ge2|service-instance ge2/e2|encapsulation untagged',x=>!x.internet&&!ping('R2',m.source.dns));
  breakLine('R3','ip dhcp-server failover|enable',x=>!x.dhcp);
  breakLine('R2','ip route 0.0.0.0/0 '+r[8][3],x=>!x.internet&&!ping('R2',m.source.dns));
  breakLine('R1','interface gigabitethernet 1/0/1|vrrp 3|enable',x=>!x.vrrp&&x.master==='R3');
  breakLine('R1','nat source|ruleset OUT|rule '+(seed===20?9:10)+'|enable',x=>!x.nat&&!ping('PC1',m.source.dns));
  breakLine('R1','security zone-pair LAN self|rule 50|enable',x=>!ping('PC1',r[0][3]));
  breakLine('R2','interface loopback.1|ip address '+r[6][1],x=>!freeAddresses(m.devices.find(d=>d.name==='R2')).some(a=>a.ip===r[6][1]));
  breakLine('R1','ip firewall failover|enable',x=>!x.sync);
  breakLine('R1','track 1|enable',x=>krState(m,true).master==='R1');
  breakLine('R1','security zone-pair LAN WAN|rule '+(seed===20?9:10)+'|enable',x=>!x.policy&&!ping('PC1',m.source.dns));
  breakLine('R2','ip route '+m.source.patDraft+' '+r[3][3],x=>!x.returnPath&&!ping('PC1',m.source.dns));
}
// Проверяем именно элементы стенда и события терминала.
const click=label=>{
  const btn=[...document.querySelectorAll('button')].find(v=>v.getClientRects().length&&v.textContent.trim()===label);
  assert(btn,'Нет кнопки '+label);btn.click();
};
navigate('practice');store.ticket=3;krPrep();
document.querySelector('[aria-label="Архив варианта 3"]').value='20';
click('Открыть архив варианта 3');
assert(krSlot()===store.krTraining[20]&&krReport(moduleNow()).every(row=>row[1]==='✓'),'Архивные настройки');
krPrep(true);click($('startTraining').textContent);
pickDevice('PC1');click('Подсказка');click('Посмотреть команду');click('Полный список команд');
assert(document.querySelector('.cmdSolution').textContent.includes('hostnamectl'),'Полный разбор ПК');
$('dialog').close();
pickDevice('R1');
assert($('taskHint').open&&document.querySelector('.coachCmd[open] summary').textContent.startsWith('R1'),'Смена устройства');
click('Полный список команд');click('Объяснить команды');
assert(document.querySelector('.cmdcard')&&!document.querySelector('.commandPage').textContent.includes('hostnamectl'),'Команды R1');
$('dialog').close();
document.querySelector('.workspaceTools').open=true;click('Адресный план · мои расчёты');
const paper=$('workspaceAddresses');
assert(!$('dialog').open&&paper.dataset.sheet==='draft','Встроенный адресный план');
const field=paper.querySelector('[data-draft=ip0]');
field.value='черновик';field.dispatchEvent(new Event('input',{bubbles:true}));
paper.querySelector('[data-sheet=source]').click();
assert(paper.querySelectorAll('th').length===6,'Исходные шесть столбцов');
paper.querySelector('[data-sheet=draft]').click();
assert(paper.querySelector('[data-draft=ip0]').value==='черновик','Мой расчёт');
paper.querySelector('[data-sheet=live]').click();
assert(!paper.textContent.includes('черновик'),'Фактические адреса');
krPrep();click('Начать экзамен с таймером');
assert(krTimed()&&!$('addressGuide')&&!document.querySelector('.explainIP')&&!document.querySelector('.hintLauncher')&&!$('resetFree')&&!slot().calculations,'Экзамен без подсказок');
assert(krReport(moduleNow()).every(row=>row[1]==='—'),'Изоляция экзамена');
const exam=moduleNow();
for(const d of exam.devices){
  pickDevice(d.name);
  $('commandLine').value=krCommands(exam,d).join('\n');
  $('sendCmd').click();
  assert(!$('commandLine').value,'Ошибка ввода блока '+d.name);
}
assert(krReport(exam).every(row=>row[1]==='✓'),'Выполнение через терминалы');
click('Сдать КР');click('Сдать');assert(store.krExam.finished&&$('main').innerText.includes('Работа сдана'),'Сдача');
click('Новая попытка');$('start').click();slot().end=Date.now()-1;tick();
assert(store.krExam.finished&&$('main').innerText.includes('Время истекло'),'Таймер');
return 'OK · '+n+' строк / '+devices+' устройств тренировки, '+commands+' команд КР · 21 набор, диагностика '+diagnostic;
}catch(e){return String(e)+' '+e.stack}
})()
