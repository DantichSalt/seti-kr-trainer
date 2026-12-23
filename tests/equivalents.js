// Проверка альтернатив через обычный CLI и отрицательные пробы на копиях.
(()=>{
 const assert=(ok,text)=>{if(!ok)throw Error(text)};
 const errors=[];
 window.addEventListener('error',e=>errors.push(e.message));
 try{
  for(const [course,t] of [[1,1],[2,3],[2,8],[2,10]]){
   krStart(1,false,180,t,course);
   const m=moduleNow();
   for(const d of m.devices){
    pickDevice(d.name);
    const commands=commandPlan(m,d).lines.map(c=>c.trim()).flatMap(c=>{
     if(c.startsWith('ip address-range '))return c.slice(17).split('-').map(ip=>'ip address-range '+ip);
     return c.replace(/^service-instance .+/,'service-instance custom')
       .replace(/\bCLIENTS\b/g,'friends').replace(/\bCTRL\b/g,'ports')
       .replace(/\bVPN\b/g,'mainVpn').replace(/\bSPOKES\b/g,'meshVpn')
       .replace(/\bDIRECT\b/g,'dynamicGw').replace(/\bPEER\b/g,'gw')
       .replace(/\b(IKE|ESP)\b/g,'proposalOne');
    });
    for(const cmd of commands)assert(cmdRun(d,cmd),t+' '+d.name+' '+cmd);
   }
   const missing=krReport(m).filter(r=>r[1]!=='✓');
   assert(!missing.length,t+' '+missing.map(r=>r[0]).join());
   const pc=m.devices[0];
   pickDevice(pc.name);
   const target=m.kr2?m.source.ip[1]:m.source.dns;
   assert(packetWalk(m,pc,target),t+' forward');
   const trace=packetTrace.steps.map(e=>e.note).join(' ');
   assert(trace.includes('TTL 64 → 63')&&trace.includes('ARP')&&trace.includes('Маршрут'),t+' trace '+trace);
   if(!m.kr2){
    assert(trace.includes('Firewall')&&trace.includes('Source NAT')&&trace.includes('Обратное преобразование'),trace);
    const st=krState(m).st('R1'),pool=Object.keys(st.running).filter(k=>k.includes('|ip address-range '));
    assert(pool.length===2,'two pool entries');
    delete st.running[pool[1]];
    assert(!krState(m).nat,'partial pool');
   }else if(t===10){
    const d=m.devices.find(d=>d.name==='HQ'),run=devstate(d).running;
    const link='security ipsec vpn meshVpn|ike gateway dynamicGw';
    assert(run[link],'mesh binding');
    delete run[link];run['security ipsec vpn meshVpn|ike gateway gw']=true;
    assert(!k2State(m).overlay,'dangling ipsec link');
   }else{
    const d=m.devices.find(d=>d.name==='PE'),run=devstate(d).running;
    delete run['port ge1|service-instance custom|encapsulation untagged'];
    assert(!k2State(m).local.PE.addr,'missing encapsulation');
   }
  }
  const lab={lab:true,entries:[]};
  const rows=commandRows(lab,['ip failover','vrrp-group 3','exit','policy-map X','class Y','police 100','exit','exit','ip firewall failover','enable']);
  assert(rows[1].ctx[0]==='ip failover'&&rows[5].ctx[1]==='class Y'&&rows[9].ctx[0]==='ip firewall failover','modes');
  assert(vendorSection('EcoRouter','show pppoe-profile TEST',[])[0].includes('02-Настройки-PPPoE'),'BRAS');
  assert(vendorSection('Eltex vESR','ip policy route-map PBR',[])[0].endsWith('242'),'PBR');
  assert(!errors.length,errors.join());
  return 'OK aliases, PAT, DMVPN, trace, negative checks, CLI modes';
 }catch(e){return String(e)+' '+e.stack+' '+errors.join()}
})()
