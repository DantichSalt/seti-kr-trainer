// Выгрузка команд учебных наборов в изолированном WebKit. Без импорта данных преподавателя.
(()=>{
 try{
 const blocks=[];
 let mpls=0;
 const sources=[];
 function explain(plan,label){
   const lines=[...plan.lines,...plan.checks];
   const rendered=breakdown(plan,lines);
   if(/\b(?:undefined|NaN|exit-placeholder)\b/.test(rendered))throw Error('Разбор '+label+' '+plan.d.name);
   const links=Array.from(rendered.matchAll(/<a href="([^"]+)"/g),m=>m[1]);
   if(links.length!==lines.length)throw Error('Источники '+label+' '+plan.d.name+' '+links.length+' из '+lines.length);
   sources.push(links);
 }
 function collect(label){
   const m=moduleNow();
   for(const d of m.devices){
     stage().device=d.name;
     const plan=commandPlan(m,d);
     explain(plan,label);
     blocks.push([label,d.name,d.os,plan.lines,plan.checks]);
   }
 }
 store.view='practice';store.practiceMode='topic';
 for(const id in titles)for(let i=0;i<scenarioChoices(id).length;i++){
   store.practice={...fresh(),sel:id,cases:{[id]:i}};
   collect('topic/'+id+'/'+i);
 }
 store.practiceMode='full';
 for(const ticket of [...Object.keys(VARIANTS),'all']){
   store.full={...fresh(),ticket};collect('full/'+ticket);
 }
 for(const course of [1,2])for(let t=1;t<=10;t++){
   krStart(1,false,180,t,course);collect('kr'+course+'/'+t);
 }
 // Пары «есть в условии / отсутствует» проверяем по составу выданного плана.
 const requireWhen=(condition,found,why)=>{if(!!condition!==!!found)throw Error(why)};
 for(const [label,name,os,lines,checks] of blocks){
   const text=lines.map(x=>x.trim()).join('\n'),ticket=+label.split('/')[1];
   const check=(on,re)=>requireWhen(on,re.test(text),label+' '+name+' '+re);
   if(/exit-placeholder|undefined|NaN|IP\/префикс/.test(text))throw Error('Шаблон '+label+' '+name);
   if(os==='ALT Linux')continue;
   if(os==='EcoRouter')check(false,/^(commit|confirm|security zone .*)$/m);
   if(os==='Eltex vESR')check(false,/^(write|configure terminal|service-instance .*)$/m);
   if(label.startsWith('kr1/')){
     const f=krFeatures(ticket);
     check(f.ospf,/^router ospf /m);
     check(f.nssa&&name!=='R3',/virtual-link/);
     check(f.bfdO,/ip ospf bfd-enable|bfd all-interfaces/);
     check(f.bfdS&&name!=='R3',/ip bfd neighbor |bfd session /);
     check(f.fw&&name==='R1',/^nat source$/m);
     check(f.vrrp&&name!=='R2',/^vrrp 3$/m);
     check(f.track&&name==='R1',/^vrrp priority track /m);
     check(f.ha&&name!=='R2',/^ip dhcp-server failover$/m);
   }
   if(label.startsWith('kr2/')){
     if(new Set(checks).size!==checks.length)throw Error('Повтор проверки '+label+' '+name);
     check(false,/^interface loopback 1\n(?:ip address .*\n)?ip firewall disable$/m);
     const pe=name==='PE',bgp=[1,2,3,4,5,7,9].includes(ticket)&&!(name==='BR'&&[1,7,9].includes(ticket));
     check(bgp,/^router bgp /m);
     check(bgp&&![3,5].includes(ticket),/ebgp-multihop/);
     check(pe&&[3,5].includes(ticket),/route-reflector-client/);
     check(bgp&&[5,9].includes(ticket),/fall-over bfd/);
     check(!pe&&(ticket===4||bgp&&[5,9].includes(ticket)),/^ip bfd multiplier /m);
     check(ticket===4,/bfd all-interfaces|ip ospf bfd-enable/);
     check(ticket<=5||ticket===10||!pe&&[6,8].includes(ticket),/^router ospf /m);
     check(ticket===10||!pe&&[6,8].includes(ticket),/^tunnel gre /m);
     check(ticket===8&&!pe,/^tunnel vti /m);
     check(ticket===10||!pe&&[8,9].includes(ticket),/^security ike gateway /m);
     check(ticket===8&&!pe,/^bind-interface vti 1$/m);
     check(ticket===8&&!pe,/^mode route-based$/m);
     check(ticket===10||ticket===9&&!pe,/^mode policy-based$/m);
     check(ticket===10||!pe&&[8,9].includes(ticket),/^ike establish-tunnel route$/m);
     check(ticket===10,/^type transport$/m);
     check(!pe&&[8,9].includes(ticket),/^type tunnel$/m);
     check(ticket===10,/^ip nhrp ipsec \S+ dynamic$/m);
     check(ticket===10&&!pe,/^ip nhrp ipsec VPN static$/m);
     check(ticket===10&&!pe,/^security ike gateway DIRECT$/m);
     check(ticket===10,/^ip nhrp enable$/m);
     check(ticket===10&&pe,/^ip nhrp redirect$/m);
     check(ticket===10&&!pe,/^ip nhrp shortcut$/m);
     check(pe||name==='BR'&&ticket===1,/^ip route 0\.0\.0\.0\/0 /m);
   }
 }
 $('labsNav').click();
 document.querySelectorAll('[name=labmode]')[1].click();
 for(let i=1;i<=18;i++){
   document.querySelector('[data-lab="'+i+'"]').click();
   for(const pre of $('labContent').querySelectorAll('pre')){
     if(!pre.nextElementSibling?.classList.contains('labDrill'))continue;
     const name=pre.previousElementSibling?.textContent.trim().slice(0,44)||'Узел';
     const os=labPlatform(name,pre.textContent,i);
     const lines=pre.textContent.split('\n').map(l=>l.trim()).filter(l=>l&&!/^[!#]/.test(l));
     if(i===18&&os==='EcoRouter'&&lines[0]==='configure'){
       const box=pre.nextElementSibling,input=box.querySelector('textarea');
       input.value='configure terminal';
       input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
       if(!box.querySelector('summary').textContent.includes('1 /'))throw Error('ЛР 18 · полный вход в CLI');
       mpls++;
     }
     explain({m:{rows:[]},d:{name,os,checks:[]},entries:[],lab:true,lines,checks:[]},'lab/'+i);
     blocks.push(['lab/'+i,name,os,lines,[]]);
   }
 }
 if(mpls!==5)throw Error('Не все блоки MPLS '+mpls);
 if(blocks.some(a=>!a[2]))throw Error('Не определена платформа');
 return window.exportCommandLinks?'OK '+JSON.stringify(sources):window.exportCommandAudit?'OK '+JSON.stringify(blocks):'OK '+blocks.length+' блоков · '+blocks.reduce((n,x)=>n+x[3].length+x[4].length,0)+' строк';
 }catch(e){return String(e)+e.stack}
})()
