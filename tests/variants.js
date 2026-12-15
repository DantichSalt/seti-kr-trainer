// Изолированный профиль без подстановки приватных данных.
(()=>{
 const assert=(test,label)=>{if(!test)throw Error(label)};
 try{
  assert(!sourceData,'Ожидался публичный профиль');
  const spec=['fw ospf vrrp','ospf nssa bfdO dpi','fw vrrp track ha','fw ospf qos','ospf dpi classes','fw ospf nssa vrrp','ospf bfdO vrrp','fw ha qos','dpi bfdS vrrp track','fw ospf bfdO vrrp'];
  const damage={
   fw:['R1','nat source|ruleset OUT|rule 10|enable','PAT R1'],
   ospf:['R2','router ospf 1|ospf router-id ','OSPF · оба соседа Full'],
   vrrp:['R3','interface gigabitethernet 1/0/1|vrrp 3|enable','VRRP'],
   nssa:['R1','router ospf 1|area 0.0.0.2|area-type nssa','NSSA · область 2'],
   bfdO:['R2','router ospf 1|bfd all-interfaces','BFD · OSPF'],
   bfdS:['R2','interface e0|bfd session ','BFD · статический маршрут'],
   track:['R1','track 1|enable','Отказ R1 → R2'],
   ha:['R1','ip dhcp-server failover|enable','DHCP HA'],
   dpi:['R1','object-group application VIDEO|application youtube','DPI · youtube / web'],
   qos:['R1','interface gigabitethernet 1/0/2|traffic-shape 5000','QoS · DSCP и лимиты'],
   classes:['R1','class-map URGENT|set dscp 46','QoS · class-map']
  };
  const legacy=krComparable({
   'router ospf 1|network 10.64.0.0 0.0.0.3 area 1':true,
   'router ospf 1|area 1 virtual-link 10.64.0.11':true,
   'interface gigabitethernet 1/0/1|vrrp 3|priority track 1 decrement 100':true,
   'security zone-pair WAN self|rule 20|match protocol 89':true
  });
  assert(legacy['router ospf 1|network 10.64.0.0/30 area 0.0.0.1']&&
    legacy['router ospf 1|area 0.0.0.1 virtual-link 10.64.0.11']&&
    legacy['interface gigabitethernet 1/0/1|vrrp priority track 1 decrement 100']&&
    legacy['security zone-pair WAN self|rule 20|match protocol ospf'],'Старые сохранения');
  let signature,count=0,broken=0;
  for(let t=1;t<=10;t++){
   assert(spec[t-1]===VARIANTS[t].slice(1).join(' '),'Темы '+t);
   for(let seed=1;seed<=4096;seed++)krData(seed,t);
   for(const seed of [1,17,256,257,4096]){
    store.krSeed=seed;store.krTicket=t;store.view='source';sourceModel=null;
    const m=moduleNow();
    signature??=JSON.stringify(m.links);
    assert(JSON.stringify(m.links)===signature,'Схема '+t);
    assert(JSON.stringify(m.source)===JSON.stringify(krData(seed,t)),'Повтор '+t);
    assert(krReport(m).some(row=>row[1]!=='✓'),'Пустая попытка');
    for(const d of m.devices){
     stage().device=d.name;
     if(seed===1&&d.name==='R1'&&t===1){
       for(const x of ['configure','security zone WAN','exit','security zone-pair WAN self','rule 20','match protocol ospf','match protocol-id 89'])assert(cmdRun(d,x),'CLI '+x);
       const key='security zone-pair WAN self|rule 20|match protocol';
       assert(devstate(d).candidate[key+'-id 89']&&!devstate(d).candidate[key+' ospf'],'Замена протокола');
       for(const x of ['match protocol 89','match protocol-id 256'])assert(!cmdRun(d,x),'Принята неверная команда '+x);
       assert(cmdRun(d,'end'),'Выход');
     }
     if(seed===17){
       const plan=commandPlan(m,d),recent=[];
       for(let j=0;j<=plan.lines.length*2;j++){
         const line=pendingCommand(plan);
         if(!line||plan.checks.includes(line))break;
         recent.push(line);
         assert(cmdRun(d,line)&&j<plan.lines.length*2,'Подсказка КР '+t+' '+d.name+' '+recent.slice(-6)+' '+plan.entries.filter(e=>!devstate(d).candidate[e.key]).slice(0,3).map(e=>e.key));
       }
       continue;
     }
     for(const cmd of krCommands(m,d).concat(krDiagnostics(d)))assert(cmdRun(d,seed===257?cmd.trim().replaceAll('LAN_NET','USERS').replaceAll('VIDEO','MOVIES').replaceAll('LAN_POOL','LOCAL_CLIENTS'):seed===256?cmd.trim().replace('match protocol ospf','match protocol-id 89'):cmd.trim()),t+' '+d.name+' '+cmd);
    }
    for(const device of m.devices){
      const todo=deviceSteps(m,device).filter(x=>!x.ok);
      assert(todo.length===0,'План '+t+' '+device.name+' '+JSON.stringify(todo));
      const plan=commandPlan(m,device);attachLinks(plan);
      assert(breakdown(plan,plan.lines).includes(device.name),'Разбор устройства');
      const next=pendingCommand(plan);
      assert(!next||plan.checks.includes(next),'Повтор конфигурации '+device.name+' '+next);
    }
    const fail=krReport(m).filter(r=>r[1]!=='✓');
    assert(!fail.length,'Вариант '+t+' '+JSON.stringify(fail));count++;
    if(m.features.ospf){
      const cfg=krState(m).st('R1').running,pre='security zone-pair WAN self|rule 20|match protocol';
      const key=seed===256?pre+'-id 89':pre+' ospf';
      assert(cfg[key],'OSPF в WAN self');
      delete cfg[key];cfg[pre+'-id 17']=true;
      assert(!krState(m).peers[0],'Неверный протокол пропустил OSPF');
      delete cfg[pre+'-id 17'];cfg[key]=true;
    }
    if(m.features.track)assert(krState(m).has('R1','interface gigabitethernet 1/0/1|vrrp priority track 1 decrement 100'),'Режим Track');
    for(const feature of VARIANTS[t].slice(1)){
     const [device,prefix,label]=damage[feature];
     const cfg=krState(m).st(device).running,key=Object.keys(cfg).find(k=>k.startsWith(seed===257?prefix.replaceAll("VIDEO","MOVIES"):prefix));
     assert(key,'Не найдена строка '+prefix);
     delete cfg[key];
     assert(krReport(m).some(row=>row[0]===label&&row[1]!=='✓'),t+' пропущено '+label);
     if(feature==='bfdS'){
       assert(!packetWalk(m,m.devices.find(d=>d.name==='PC1'),m.source.dns,false),'BFD не снял default');
       assert(!sourceTable(m).includes('>bfd<'),'Неверный next-hop');
      }
      cfg[key]=true;broken++;
    }
    store.krSessions={};
   }
   navigate('practice');store.ticket=t;krPrep();
   assert($('krLessons').querySelectorAll('button').length===9,'Уроки '+t);
   $('practiceSteps').children[5].click();
   assert(!$('dialog').open&&$('stepCheck'),'Шаг без окна '+t);
   $('stepCheck').click();
   assert(moduleNow().ticket===t&&!$('dialog').open&&$('stepQuiz').querySelectorAll('input').length===spec[t-1].split(' ').length,'Технологии '+t);
   $('dialog').close();
  }
  return 'OK · 40960 таблиц, '+count+' конфигураций, '+broken+' отказов, подготовка 1–10';
 }catch(e){return String(e)+' '+e.stack}
})()
