// Проверяет приватный профиль, не содержит таблицы или ключей.
(()=>{
 const errors=[];
 window.addEventListener('error',e=>errors.push(e.message));
 const assert=(ok,text)=>{if(!ok)throw Error(text)};
 try{
  navigate('real2');
  const select=document.querySelector('[aria-label="Вариант подготовки"]');
  select.value='photo';select.onchange();
  assert($('rrCase')?.querySelectorAll('input').length===4,'RR');
  assert($('planSheet').querySelectorAll('tbody tr').length===11,'worksheet');
  $('startTraining').click();
  const m=moduleNow(),s=m.source;
  assert(s.photo&&m.links.length===8&&s.rows.length===11,'profile');
  assert(!$('map').textContent.includes('ISP'),'ISP');
  const source=$('workspaceAddresses');
  assert(source.querySelectorAll('tbody tr').length===7,'source');
  assert(source.querySelectorAll('.explainIP').length===11,'interactive');
  for(const [i,a] of krAddressCards(m).entries()){
    $('addressGuide').selectCard(i,true);
    assert($('addressGuide').textContent.includes('Строка '+(a.cell[0]+1)+'.'),a.name+' row '+i);
    if(a.peer)assert(source.querySelector('.guidePeer')?.textContent===a.via,'peer '+i);
  }
  for(const d of m.devices){
    pickDevice(d.name);
    const plan=commandPlan(m,d);
    assert(!plan.lines.some(line=>/ip route |ge2|nat source/.test(line)),d.name+' extra');
    $('commandLine').value=plan.lines.join('\n');$('sendCmd').click();
  }
  const missing=krReport(m).filter(r=>r[1]!=='✓');
  assert(!missing.length,missing.map(r=>r[0]).join());
  for(const d of m.devices){
   pickDevice(d.name);
   for(const cmd of commandPlan(m,d).checks){
    assert(cmdRun(d,cmd),d.name+' '+cmd);
    if(cmd.startsWith('ping'))assert(packetTrace.ok,d.name+' '+cmd+' '+packetTrace.reason);
   }
  }
  const pe=m.devices.find(d=>d.name==='PE');
  let routes;
  k2Show(m,pe,'show ip route',text=>{routes=text});
  assert(routes.includes('B '+s.lan[0])&&!routes.includes('O '+s.lan[1]),'routes '+routes);
  assert(!k2Ping(m,m.devices[0],s.ip[1],false),'extra reachability');
  pickDevice(pe.name);
  for(const cmd of ['configure terminal','ip route 0.0.0.0 0.0.0.0 '+s.ip[3],'end','write'])assert(cmdRun(pe,cmd),cmd);
  assert(krReport(m).some(row=>row[1]!=='✓'),'prohibited default');
  navigate('real2');$('startTimed').click();
  assert(krTimed()&&!$('hint')&&!$('addressGuide')&&moduleNow().source.photo,'exam privacy');
  assert(!errors.length,errors.join());
  return 'OK photo, original table, addresses, CLI, ping, route sources, exam, RR';
 }catch(e){return String(e)+' '+e.stack+' '+errors.join()}
})()
