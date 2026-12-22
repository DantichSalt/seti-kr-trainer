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
    const before=JSON.stringify(devstate(d).running);
    $('insertConfig').click();
    assert(!$('dialog').open&&$('commandLine').value===copied&&devstate(d).draft===copied&&
      JSON.stringify(devstate(d).running)===before,'Вставка без выполнения '+d.name);
    $('sendCmd').click();commands+=copied.split('\n').length;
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
   for(const j of [0,1]){
     const pc=m.devices[j],options=devstate(pc).pcOptions,gw=options.gw4;
     options.gw4=gw.replace(/\.1$/,'.222');
     assert(k2Ping(m,pc,gw,false)&&!k2Ping(m,pc,m.source.ip[1-j],false),'Локальный ping при ошибке шлюза '+t+' '+pc.name);
     options.gw4=gw;
   }
   hq.running[off]=true;
   assert(!k2State(m).end&&!k2Ping(m,m.devices[0],m.source.ip[1],false),'Выключенный порт');
   delete hq.running[off];
   if(m.source.f.bgp){
    const key=Object.keys(hq.running).find(k=>k.endsWith('|network '+m.source.lan[0]));
    delete hq.running[key];assert(k2State(m).bgp&&!k2State(m).announced,'Сессия без анонса');hq.running[key]=true;
   }
   const pe=devstate(m.devices.find(d=>d.name==='PE')).running;
   const show=(name,cmd)=>{
     let output='';
     k2Show(m,m.devices.find(d=>d.name===name),cmd,line=>output=line);
     return output;
   };
   if(m.source.f.under){
     const br=devstate(m.devices.find(d=>d.name==='BR')).running;
     br[off]=true;
     const state=k2State(m);
     assert(!state.adj&&state.ospfLinks[0]&&!state.ospfLinks[1]&&state.bgpLinks[0]&&!state.bgpLinks[1],'Частичные соседства '+t);
     assert(show('HQ','show ip ospf neighbors').includes('Full')&&show('BR','show ip ospf neighbors').includes('Down'),'OSPF '+t);
     assert(show('PE','show ip bgp summary').includes('Established')&&k2Ping(m,m.devices[2],m.source.lo[1],false),'Доступность PE '+t);
     assert(!show('HQ','show ip route').includes(m.source.lo[2]+'/32'),'Удалённый loopback BR '+t);
     if(m.source.f.bfdO||m.source.f.bfdB){
       const detail=show('PE','show bfd session detail');
       assert(state.bfdLinks.join()==='true,false'&&show('HQ','show bfd neighbors').includes('Up')&&
         detail.includes('Up')&&detail.includes('Down'),'Отказ одной BFD-сессии '+t);
     }
     delete br[off];
     if(m.source.f.dual){
       const key=Object.keys(pe).find(k=>k.endsWith('neighbor '+m.source.lo[2]+' activate'));
       delete pe[key];
       assert(k2State(m).bgpLinks.join()==='true,false'&&!k2State(m).end,'Один сосед BGP '+t);
       pe[key]=true;
     }
   }
   if(m.source.f.bgp&&!m.source.f.dual){
     const key=Object.keys(pe).find(k=>k.endsWith('|network 10.10.10.0/24'));
     delete pe[key];
     assert(k2State(m).bgp&&!show('HQ','show bgp ipv4 unicast').includes('10.10.10.0/24')&&
       !show('HQ','show ip route').includes('10.10.10.0/24')&&
       krReport(m).some(r=>r[0].includes('префиксами')&&r[1]==='—'),'Отзыв WAN '+t);
     pe[key]=true;
   }
   const via='ip route 0.0.0.0/0 '+m.source.isp;
   delete pe[via];
   assert(k2Ping(m,m.devices[3],m.source.isp,false)&&!k2State(m).local.PE.static&&
     krReport(m).find(r=>r[0]==='PE ↔ ISP')[1]==='✓','Сосед ISP без default '+t);
   pe[via]=true;
   if(m.source.zones.includes('HQ')){
     const rule='security zone-pair WAN self|rule 10|enable';
     assert(hq.running[rule],'Правило self');
     delete hq.running[rule];
     assert(k2Ping(m,m.devices[0],m.source.ip[2],false)&&!k2State(m).local.HQ.zones,'LAN → self без правила WAN '+t);
     hq.running[rule]=true;
   }
   if(m.source.f.under){
     const key='router ospf 1|network '+m.source.lo[1]+'/32 area '+m.source.area;
     const alt=key.replace('/32',' 0.0.0.0').replace('area 0.0.0.0','area 0');
     assert(pe[key],'Loopback PE '+t);
     delete pe[key];pe[alt]=true;
     assert(k2State(m).loAdvertised[1]&&k2State(m).local.PE.ospf,'Wildcard /32 '+t);
     delete pe[alt];pe[key]=true;
   }
   if(m.source.crypto){
     assert(show('HQ','show security ipsec vpn status').includes('Фактическое создание SA модель не измеряет'),'Ограничения модели '+t);
   }
   if(m.source.overlay){
     const [a,mid,b]=m.devices.slice(2);
     const target=m.source.overlay.at(-1),dm=m.source.f.dm;
     assert(k2Ping(m,mid,target,true)===dm,'PE участник только в DMVPN '+t);
     if(!dm)assert(packetTrace.steps.at(-1).kind==='route','Транзитный PE '+t);
     if(m.source.f.gre||dm){
       const ospf='tunnel gre 1|ip ospf',gre='tunnel gre 1|enable';
       assert(hq.running[ospf]&&hq.running[gre],'Проверка настройки GRE '+t);
       delete hq.running[ospf];
       assert(k2Ping(m,a,target,false)&&!k2State(m).adj&&!k2State(m).end,'Туннель без OSPF '+t);
       hq.running[ospf]=true;
       delete hq.running[gre];
       assert(!k2Ping(m,a,target,false),'Отключение GRE '+t);
       if(m.source.f.vti){
         assert(k2Ping(m,a,m.source.vti[1],true)&&packetTrace.steps.some(v=>v.where==='VTI'&&v.pass),'VTI без GRE');
         assert(k2Ping(m,b,m.source.vti[0],false),'Ответ через VTI');
         const binding='security ike gateway PEER|bind-interface vti 1';
         assert(hq.running[binding],'Привязка IKE');
         delete hq.running[binding];
         assert(!k2Ping(m,a,m.source.vti[1],true)&&packetTrace.steps.at(-1).where==='IKE','Потеря привязки VTI');
         hq.running[binding]=true;
       }
       hq.running[gre]=true;
     }
   }
   if(m.source.f.policy){
     const remote='security ike gateway PEER|remote network '+m.source.lan[1];
     assert(hq.running[remote],'Селектор HQ');
     delete hq.running[remote];
     assert(!k2Ping(m,m.devices[0],m.source.ip[1],true)&&packetTrace.steps.at(-1).repair.includes('remote network'),'Селекторы LAN');
     hq.running[remote]=true;
   }
   if(m.source.f.bfdB){
     const key='ip bfd multiplier '+m.source.bfd.mult;
     assert(hq.running[key]&&show('HQ','show bfd neighbors').includes('множитель '+m.source.bfd.mult),'Таймеры HQ '+t);
     delete hq.running[key];
     const k=k2State(m);
     assert(!k.local.HQ.bfdTimers&&k.bgp&&k.bfd&&show('HQ','show bfd neighbors').includes('множитель по умолчанию'),'Таймер отдельно от соседства '+t);
     hq.running[key]=true;
   }
   if(t===5){
     const root='router bgp '+m.source.as[1]+'|neighbor ',suffix=' fall-over bfd multihop';
     const [a,b]=[0,2].map(j=>root+m.source.lo[j]+suffix);
     assert(pe[a]&&pe[b],'Явные клиенты BFD');
     delete pe[b];
     assert(k2State(m).bfdLinks.join()==='true,false'&&k2State(m).bgp,'Независимые клиенты BFD');
     delete pe[a];pe[root+'CLIENTS'+suffix]=true;
     assert(k2State(m).bfd&&k2State(m).local.PE.bgp,'Прежняя группа BFD');
     delete pe[root+'CLIENTS'+suffix];pe[a]=pe[b]=true;
   }
   if(!m.source.f.dm){
     pe['port ge2|shutdown']=true;
     assert(!k2Actual(m,'PE','ge2')&&!show('PE','show ip route').includes('C 10.10.10.0/24')&&!k2Ping(m,m.devices[3],m.source.isp,false),'Отключённый WAN '+t);
     delete pe['port ge2|shutdown'];
   }
   navigate('wiki');krStart(t*401,false,180,t,2);
   assert(krReport(moduleNow()).every(r=>r[1]==='✓'),'Восстановление '+t);
   navigate('real2');$('startTimed').click();
   const exam=store.krExam;
   assert(exam.end-Date.now()>10795000&&!$('hint')&&!q('.coachCmd')&&!q('.cmdSolution')&&!$('devicePlan')&&!$('addressGuide')&&!q('.explainIP'),'Экзамен '+t);
   navigate('home');navigate('real2');$('krLessons').firstElementChild.click();
   assert(exam===store.krExam&&krTimed(),'Таймер '+t);
   if(t%2){$('finish').click();[...document.querySelectorAll('#dialog button')].find(x=>x.textContent==='Сдать').click()}
   else{
     navigate(t===2?'real':'real2');
     const resume=$('krResume');
     exam.end=Date.now()-1;
     if(t!==4){tick();assert(resume.textContent==='Итоги экзамена','Истечение в меню')}
     resume.click();
     assert(store.krExam===exam&&q('.krResult')&&store.krCourse===2,'Не потеряна попытка '+t);
   }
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
