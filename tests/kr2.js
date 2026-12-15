// Изолированный WebKit. Системный буфер обмена не изменяется.
(()=>{
 const q=s=>document.querySelector(s),assert=(v,s)=>{if(!v)throw Error(s)};
 let copied='',commands=0,diagnostics=0,faults=0;
 const errors=[];
 window.addEventListener('error',e=>errors.push(e.message));
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{copied=text}},configurable:true});
 try{
  for(let t=1;t<=10;t++){
   for(let j=0;j<64;j++){
    const s=k2Data(j*65+1,t);
    assert(s.wan==='10.10.10.2/24'&&s.isp==='10.10.10.1'&&s.rows.length>=13,'WAN');
    assert(s.f.bgp===[1,2,3,4,5,7,9].includes(t)&&s.f.dm===(t===10)&&s.f.l2===(t===7),'Темы');
   }
   $('real2Nav').click();
   const v=q('[aria-label="Вариант подготовки"]');
   v.value=t;v.onchange();
   const seed=q('#krSetup input[type=number]');seed.value=t*401;seed.oninput();
   $('startTraining').click();
   const m=moduleNow();
   assert(m.kr2&&m.ticket===t&&m.source.seed===t*401&&m.links.length===11&&m.diagram.nodes.length===12,'Граф '+t);
   const sourceRows=q('#workspaceAddresses tbody').rows;
   m.rows.forEach(([name,port,cidr,,gw],i)=>{
    sourceRows[i].cells[3].querySelector('button').click();
    const why=q('#addressGuide div').textContent;
    assert(why.includes(cidr)&&why.includes('Строка '+(i+1)+' ·')&&(!gw||why.includes(gw))&&!/undefined|NaN/.test(why),'Строка '+t+' '+i);
   });
   for(const d of m.devices){
    pickDevice(d.name);$('hint').click();q('.coachHint button').click();q('.coachCmd button').click();
    copied='';q('.commandTools button').click();
    assert(copied&&copied===q('.cmdSolution').textContent,'Копирование '+d.name);
    q('.commandTools button:nth-child(2)').click();
    assert(document.querySelectorAll('.cmdcard').length>=copied.split('\n').length,'Разбор '+t+' '+d.name);
    $('dialog').close();
    $('commandLine').value=copied;$('sendCmd').click();commands+=copied.split('\n').length;
    assert(!devstate(d).draft,'CLI '+t+' '+d.name+' '+devstate(d).draft.slice(0,40));
   }
   for(const d of m.devices){
    pickDevice(d.name);
    for(const cmd of coachDiagnostics(m,d)){
     assert(cmdRun(d,cmd)&&(!cmd.startsWith('ping')||packetTrace.ok),'Диагностика '+t+' '+cmd);
     diagnostics++;
    }
   }
   const done=()=>krReport(m).every(r=>r[1]==='✓');
   assert(done(),'Итог '+t+' '+krReport(m).filter(r=>r[1]!=='✓').map(r=>r[0]));
   for(const d of m.devices.slice(2)){
    const st=devstate(d);
    for(const g of m.plans[d.name].groups){
     const key=g.entries.at(-1).key;
     delete st.running[key];
     assert(krReport(m).some(r=>r[0]===d.name+' · '+g.title&&r[1]!=='✓'),'Пропуск '+key);
     st.running[key]=true;faults++;
    }
   }
   const hq=devstate(m.devices[2]),off='interface gigabitethernet 1/0/2|shutdown';
   hq.running[off]=true;
   assert(!k2State(m).end&&!k2Ping(m,m.devices[0],m.source.ip[1],false),'Выключенный порт');
   delete hq.running[off];
   if(m.source.f.bgp){
    const key=Object.keys(hq.running).find(k=>k.endsWith('|network '+m.source.lan[0]));
    delete hq.running[key];assert(k2State(m).bgp&&!k2State(m).announced,'Сессия без анонса');hq.running[key]=true;
   }
   navigate('wiki');krStart(t*401,false,180,t,2);
   assert(krReport(moduleNow()).every(r=>r[1]==='✓'),'Восстановление '+t);
   navigate('real2');$('startTimed').click();
   const exam=store.krExam;
   assert(exam.end-Date.now()>10795000&&!$('hint')&&!q('.coachCmd')&&!q('.cmdSolution')&&!$('devicePlan')&&!$('addressGuide')&&!q('.explainIP'),'Экзамен '+t);
   navigate('home');navigate('real2');$('krLessons').firstElementChild.click();
   assert(exam===store.krExam&&krTimed(),'Таймер '+t);
   if(t%2){$('finish').click();[...document.querySelectorAll('#dialog button')].find(x=>x.textContent==='Сдать').click()}
   else{exam.end=Date.now()-1;tick()}
   assert(exam.finished&&exam.logged&&store.examHistory[0].course===2&&!!exam.timeout===(t%2===0),'Сдача '+t);
   $('repeat').click();assert(store.view==='real2','Повтор');
  }
  for(const [i,[,t,,d]] of K2_DRILLS.entries()){
   krStart(i+1,false,180,t,2,i+':fault:'+d);
   const m=moduleNow(),bad=krReport(m).filter(r=>r[1]!=='✓');
   assert(current().name===d&&bad.length>0,'Поиск ошибки '+i);
   const plan=commandPlan(m,current());
   for(let j=0;j<20&&krReport(m).some(r=>r[1]!=='✓');j++){
    const x=pendingCommand(plan);assert(x&&cmdRun(current(),x),'Ремонт '+i+' '+x);
   }
   assert(krReport(m).every(r=>r[1]==='✓'),'Исправление '+i);
  }
  krStart(1,false,180,1,2,'0:solo:PC-HQ');
  assert(!$('hint')&&!q('.coachCmd')&&!$('addressGuide')&&!q('.explainIP'),'Самостоятельно');
  assert(!errors.length,errors.join(', '));
  return 'OK · 640 наборов, 10 вариантов, 50 блоков, '+commands+' команд, '+diagnostics+' проверок, '+faults+' пропусков, 15 ремонтов, 10 сдач';
 }catch(e){return String(e)+' '+e.stack+' '+errors.join(', ')}
})()
