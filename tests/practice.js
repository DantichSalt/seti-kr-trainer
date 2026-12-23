// Изолированная проверка в WebKit. Запускать без данных пользователя.
(()=>{
 const assert=(ok,text)=>{if(!ok)throw Error(text)};
 const errors=[];
 window.addEventListener('error',e=>errors.push(e.message));
 let plans=0,faults=0;
 try{
  for(const course of [1,2])for(let t=1;t<=10;t++){
   const name=course+'/'+t,view=course===1?'real':'real2';
   krStart(1,false,180,t,course);
   const original=krSlot();
   const m=moduleNow();
   const values=krAddressCards(m).filter(a=>a.name!=='ISP').flatMap(a=>[networkOf(a.cidr),a.cidr,...(a.via?[a.via]:[])]);
   if(!m.kr2)values.push(m.source.dns);
   navigate(view);
   const sheet=$('planSheet');
   sheet.open=true;
   const [check,start]=sheet.querySelectorAll('button'),inputs=[...sheet.querySelectorAll('input')];
   assert(values.length===inputs.length,name+' fields '+inputs.length+' vs '+values.length);
   check.click();
   assert(start.disabled&&sheet.querySelector('[aria-invalid=true]'),name+' blank');
   inputs.forEach((f,i)=>{f.value=values[i];f.oninput()});
   check.click();assert(!start.disabled,name+' check '+sheet.textContent.slice(-180));
   start.click();
   assert(store.view==='source'&&krSlot()===original&&krSlot().calculations.ip0===values[1],name+' transfer');
   assert(document.querySelector('[data-draft=ip0]')?.value===values[1],name+' draft');
   plans++;
   navigate(view);
   $('repairStart').click();
   const damaged=moduleNow(),key=slot().lastFault;
   assert(damaged.repair&&!$('hint')&&!$('devicePlan')&&!$('addressPractice')&&!coachingAllowed()&&krSlot()!==original,name+' isolated');
   assert(krReport(damaged).some(r=>r[1]!=='✓'),name+' undetected '+key);
   const device=damaged.devices.find(d=>parseTree(krPlan(damaged,d)).some(e=>e.key===key)&&!devstate(d).running[key]);
   assert(device,name+' fault '+key);
   pickDevice(device.name);
   $('commandLine').value=commandPlan(damaged,device).lines.join('\n');$('sendCmd').click();
   assert(devstate(device).running[key],name+' CLI '+key);
   const missing=krReport(damaged).filter(r=>r[1]!=='✓');
   assert(!missing.length,name+' repair '+key+' '+missing.map(r=>r[0]).join());
   faults++;
   krStart(1,false,180,t,course);
   assert(krSlot()===original&&original.calculations.ip0===values[1],name+' training');
  }
  assert(!errors.length,errors.join());
  return 'OK plans '+plans+', faults '+faults;
 }catch(e){return String(e)+' '+e.stack+' '+errors.join()}
})()
