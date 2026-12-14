// Изолированный WebKit, обычные обработчики терминала и навигации.
(()=>{
 const assert=(ok,label)=>{if(!ok)throw Error(label)};
 const q=s=>document.querySelector(s),errors=[];
 const onError=e=>errors.push(e.message);
 window.addEventListener('error',onError);
 const send=cmd=>{$('commandLine').value=cmd;$('sendCmd').click()};
 const ping=(ip,kind)=>{
   const prev=packetTrace?.serial;
   send((current().os==='ALT Linux'?'ping -c 4 ':'ping ')+ip);
   const t=packetTrace;
   assert(t&&t.serial!==prev&&t.ip===ip,'Нет ICMP '+store.view+' '+current().name);
   assert(!kind||t.kind===kind,kind+' → '+t.kind+' '+t.reason);
   const box=q('.packetTheatre'),rect=box.getBoundingClientRect();
   assert(box.dataset.serial===String(t.serial)&&box.innerText.includes(t.speech[0]),'Сценка '+t.kind);
   assert(rect.width>0&&rect.x>=0&&rect.right<=innerWidth+1,'Границы '+rect.right);
   for(const selector of ['.terminal','.taskColumn','#workspaceAddresses','.mapPanel','#commandLine']){
     const el=q(selector);if(!el)continue;
     const r=el.getBoundingClientRect();
     assert(!r.width||!r.height||r.right<=rect.left||r.left>=rect.right||r.bottom<=rect.top||r.top>=rect.bottom,'Перекрытие '+selector);
   }
   return t;
 };
 try{
   navigate('home');
   const titleCount=quips.title.split('|').length,seen=new Set();
   bags.delete('title');
   for(let i=0;i<titleCount;i++){
     updateTitle(true);seen.add(document.title);updateTitle(false);
     assert(document.title===portalTitle,'Возврат');
   }
   assert(seen.size===titleCount&&extraTitles.length>=150,'Повтор заголовков');
   const lines=Object.values(packetLines).flat();
   assert(lines.every(s=>s.length>1&&s.every(Boolean))&&new Set(lines.map(s=>s.join('|'))).size===lines.length&&lines.length>=300,'Тексты');
   assert(new Set(packetScenes.map(s=>s.art.join('\n'))).size>=30,'Сценки');
   for(const category of Object.keys(packetLines))assert(packetScenes.some(s=>s.tags.includes(category)),category);
   for(let i=0;i<packetScenes.length;i++)for(let n=0;n<8;n++)
     assert(/^[\x20-\x7e\n]+$/.test(packetFrame(i,n)),'ASCII '+i);
   for(let t=1;t<=10;t++){
     krStart(1,true,80,t);pickDevice('PC1');
     const fail=ping(moduleNow().source.dns,'fail');
     assert(fail.exam&&fail.reason==='Нет ответа'&&fail.nodes.length===1&&!fail.failedEdge,'Причина КР '+t);
     assert(pingHistory(fail).length===1,'История КР '+t);
     slot().end=Date.now()-1;tick();assert(store.krExam.finished,'Истечение '+t);
   }
   const seed=innerWidth;
   krStart(seed,false,80,2);const m=moduleNow(),ip=m.source.dns;pickDevice('PC1');
   const height=q('.termRow').offsetHeight;
   for(const kind of ['fail','again','repeat','repeat','rage']){
     ping(ip,kind);assert(q('.termRow').offsetHeight===height,'Сдвиг');
   }
   const art=q('.packetTheatre pre'),speech=q('.packetSpeech');
   const font=getComputedStyle(art),ctx=document.createElement('canvas').getContext('2d');
   ctx.font=font.fontSize+' '+font.fontFamily;
   const available=speech.getBoundingClientRect().left-art.getBoundingClientRect().left;
   for(let i=0;i<packetScenes.length;i++)for(let n=0;n<8;n++)
     for(const line of packetFrame(i,n).split('\n'))assert(ctx.measureText(line).width<=available+1,'Ширина кадра '+i);
   if(document.documentElement.dataset.theme!=='light')$('themeSwitch').click();
   assert(ping('192.0.2.200').tries===1,'Другая цель');
   pickDevice('R1');assert(ping(ip).tries===1,'Другой источник');
   pickDevice('PC1');
   for(const d of m.devices){pickDevice(d.name);send(krCommands(m,d).join('\n'))}
   pickDevice('PC1');
   const fixed=ping(ip,'repair');
   assert(fixed.ok&&fixed.nodes.includes('ISP'),'Путь к DNS');
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
     const raf=window.requestAnimationFrame;
     const frames=[];
     try{
       window.requestAnimationFrame=fn=>frames.push(fn);
       $('map').dataset.packet='';
       paintPacket();
       const first=frames.find(fn=>fn.name==='frame');
       assert(first,'Анимация ping');
       first(fixed.started-8);
       assert($('map').querySelector('.echoDot')?.hasAttribute('cx'),'Ранний кадр');
     }finally{window.requestAnimationFrame=raf}
   }
   if(document.documentElement.dataset.theme!=='dark')$('themeSwitch').click();
   ping(ip,'dns');
   const start=performance.now();
   for(let i=0;i<20;i++)ping(ip,'dns');
   const elapsed=Math.round(performance.now()-start);
   q('.packetTheatre button').click();
   assert($('dialog').open&&$('dialogBody').querySelectorAll('section').length===12&&$('dialogBody').innerText.includes(packetTrace.speech[1]),'История');
   $('dialog').close();
   krStart(seed+1,false,80,2);pickDevice('PC1');assert(ping(ip).tries===1,'Другой набор');
   krStart(seed,false,80,9);
   const v=moduleNow(),r=v.source.rows;
   for(const d of v.devices){pickDevice(d.name);send(krCommands(v,d).join('\n'))}
   pickDevice('PC1');
   ping(r[1][5],'self');ping(r[0][3],'reply');
   const cfg=krState(v).st('R1').running,wan='interface gigabitethernet 1/0/2|shutdown';
   cfg[wan]=true;ping(r[0][3],'vrrp');
   delete cfg[wan];ping(r[0][3],'vrrp');
   const pc=devstate(current()).pcOptions;
   pc.gw4='192.0.2.201';ping(v.source.dns,'gateway');
   pc.gw4=r[0][3];ping(v.source.dns,'repair');
   const before=packetTrace.serial;
   send('ping -c 4 999.1.1.1');assert(packetTrace.serial===before,'Сценка для синтаксической ошибки');
   navigate('practice');selectScenario('addr',0);ping(current().gw);
   q('#fullNav').click();
   pickDevice(moduleNow().devices.find(d=>d.os==='ALT Linux').name);ping('192.0.2.200');
   navigate('free');pickDevice(moduleNow().devices.find(d=>d.os==='ALT Linux').name);ping('192.0.2.200');
   navigate('home');
   assert(!errors.length,errors.join(', '));
   return 'OK · '+seen.size+' заголовков, '+packetScenes.length+' сцен, '+lines.length+' диалогов, 20 ping за '+elapsed+' мс';
 }catch(e){return String(e)+' '+e.stack}
 finally{window.removeEventListener('error',onError)}
})()
