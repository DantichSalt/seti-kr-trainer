// Проверка обеих КР в изолированном профиле WebKit.
(()=>{
 const assert=(v,msg)=>{if(!v)throw Error(msg)};
 const errors=[];
 window.addEventListener('error',e=>errors.push(e.message));
 let total=0,pings=0,stages=0;
 try{
  for(const course of [1,2])for(let t=1;t<=10;t++){
   const name=course+'/'+t;
   krStart(1,false,180,t,course);
   const m=moduleNow();
   $('startMath').click();
   const panel=$('addressPractice'),select=panel.querySelector('select'),form=panel.querySelector('form');
   assert(panel.open&&form.querySelector('div').hidden,'Скрытый разбор '+name);
   for(const [index,a] of krAddressCards(m).entries()){
    select.value=index;select.onchange();
    const fields=krMathFields(a),inputs=[...form.querySelectorAll('input')];
    assert(inputs.length===fields.length,name+' '+a.name);
    if(a.cidr.endsWith('/30'))assert(fields[0][1]==='255.255.255.252'&&ipNumber(fields[2][1])-ipNumber(fields[3][1])===2,'/30');
    if(a.cidr.endsWith('/32'))assert(fields.length===3&&fields[0][1]==='255.255.255.255','/32');
    form.requestSubmit();assert(form.querySelector('[aria-invalid=true]'),'Пустая попытка');
    inputs.forEach((v,i)=>{v.value=fields[i][1];v.oninput()});
    form.requestSubmit();assert(!form.querySelector('[aria-invalid=true]'),'Ответ '+a.cidr);
    form.querySelector('button:last-of-type').click();
    assert(!form.querySelector('div').hidden&&form.querySelector('div').textContent.includes(k2host(a.cidr)),'Разбор '+a.cidr);
    total++;
   }
   const pc=m.devices.find(d=>d.name===(m.kr2?'PC-HQ':'PC1'));
   pickDevice(pc.name);
   const ip=m.kr2?m.source.ip[1]:m.source.rows[0][3];
   const ping=target=>{
     $('commandLine').value='ping -c 1 '+target;$('sendCmd').click();$('showPacket').click();
     assert($('packetSteps').open&&$('packetSteps').textContent.includes(target),'Нет разбора '+name);
     pings++;
     return packetTrace;
   };
   const empty=ping(ip);
   assert(!empty.ok&&$('packetSteps').querySelector('i'),'Нет причины '+name);
   for(const d of m.devices){
     pickDevice(d.name);
     $('commandLine').value=commandPlan(m,d).lines.join('\n');$('sendCmd').click();
     assert(!devstate(d).draft,name+' '+d.name);
   }
   pickDevice(pc.name);
   const reply=ping(ip);
   assert(reply.ok&&reply.steps.every(x=>x.pass),'Ответ '+name+' '+reply.reason);
   if(m.kr2){
     assert(reply.nodes.includes('HQ-PE')&&reply.nodes.includes('PE-BR'),'L2 '+name);
     const opts=devstate(pc).pcOptions,gw=opts.gw4;
     opts.gw4='192.168.10.222';
     assert(ping(ip).steps.at(-1).kind==='gateway','Шлюз '+name);
     assert(ping(gw).ok,'Локальный ping '+name);
     opts.gw4=gw;
     if(m.source.f.dual){
       const br=devstate(m.devices.find(d=>d.name==='BR')).running;
       const network=Object.keys(br).find(x=>x.endsWith('|network '+m.source.lan[1]));
       delete br[network];
       assert(ping(ip).steps.at(-1).kind==='announce','Анонс BR '+name);
       br[network]=true;
     }
   }else{
     assert(reply.steps.some(x=>x.where.startsWith('Ответ')),'Обратный путь '+name);
     if(!m.features.ha){
       const opts=devstate(pc).pcOptions,gw=opts.gw4;
       opts.gw4='192.0.2.222';
       assert(ping(m.source.dns).steps.at(-1).kind==='gateway','Шлюз КР1 '+name);
       opts.gw4=gw;
     }
   }
   stages++;
  }
  let drills=0;
  for(const [index,[,ticket,keys]] of K2_DRILLS.entries()){
    const template=k2Module(k2Data(1,ticket));
    for(const mode of ['setup','fault','solo','both']){
      const devices=mode==='both'?['all']:template.devices.filter(d=>template.plans[d.name].groups.some(g=>keys.split(' ').includes(g.key))).map(d=>d.name);
      for(const focus of devices){
        const id=[index,mode,focus].join(':');
        krStart(1,false,180,ticket,2,id);
        const m=moduleNow();
        assert(m.drill&&$('startMath')&&$('showPacket'),id+' инструменты');
        assert(!!$('hint')===(mode!=='solo'),id+' режим');
        for(const d of m.devices){
          if(d.name!==focus&&focus!=='all')continue;
          pickDevice(d.name);
          const plan=commandPlan(m,d);
          for(let count=0;count<=2*plan.lines.length;count++){
            const command=pendingCommand(plan);
            if(!command||plan.checks.includes(command))break;
            assert(cmdRun(d,command),id+' '+d.name+' '+command);
          }
        }
        const failed=krReport(m).filter(r=>r[1]!=='✓');
        assert(!failed.length,id+' '+failed.map(r=>r[0]));
        drills++;
      }
    }
  }
  for(const course of [1,2]){
    krStart(1,true,180,1,course);
    assert(!$('showPacket')&&!$('startMath')&&!$('addressPractice')&&!$('packetSteps'),'Утечка в экзамене');
    const m=moduleNow();packetWalk(m,current(),'192.0.2.1');
    assert(!packetTrace.steps&&packetTrace.reason==='Нет ответа','Утечка диагностики');
    store.krExam.end=Date.now()-1;krTick();
  }
  assert(!errors.length,errors.join());
  return 'OK '+stages+' вариантов, '+total+' карточек, '+pings+' ping, '+drills+' тренировок, оба экзамена';
 }catch(e){return String(e)+' '+e.stack+' '+errors.join()}
})()
