'use strict';

// Описание сети и состояние CLI отделены от приватной таблицы и учебных билетов.
let sourceData,sourceModel;
function readSource(text){
  const data=JSON.parse(text);
  if(data?.schema!=='seti-kr3-photo-1'||!ipOK(data.dns)||!Array.isArray(data.rows)||data.rows.length!==9||
      !data.rows.every((r,i)=>Array.isArray(r)&&r.length===6&&r.every(x=>typeof x==='string')&&
      (i===1||i===2||cidrOK(r[1]))&&ipOK(r[3])&&(r[5]==='—'||ipOK(r[5])))||
      !Array.isArray(data.requirements)||!data.requirements.every(x=>typeof x==='string'))throw Error('Проверь формат KR3.json');
  sourceData=data;
  sourceModel=null;
}
if($('kr-data')){
  try{readSource($('kr-data').textContent)}catch(error){console.warn(error.message)}
}
const photoNodes=[
  ['PC1','pc','Клиент ALT',0,0],['Srv-DMZ','pc','Сервер',2,0],
  ['LAN','switch','Общий L2',1,0],
  ['R3','router','Eltex vESR',0,1],['R1','router','Eltex vESR',2,1],
  ['R2','eco','EcoRouter',1,2],['ISP','provider','Преднастроен',2,2],
  ['Интернет','external','DNS',3,2]
];
function photoModule(){
  if(sourceModel)return sourceModel;
  if(store.krCourse===2){
    sourceModel=k2Module(k2Data(store.krSeed,store.krTicket));
    krRepair(sourceModel);
    return sourceModel;
  }
  const os={router:'Eltex vESR',eco:'EcoRouter',pc:'ALT Linux'};
  const devices=photoNodes.filter(([,type])=>os[type]).map(([name,type])=>
    workstation(name,os[type],'',type==='pc'?['hostnamectl set-hostname '+name,nm('IP/префикс','шлюз'),'nmcli con up static']:[],[],'',{free:true}));
  // Обозначение eX относится к схеме. Физический geX задаёт сама тренировка.
  const ge=slot().ports||['ge0','ge1','ge2'];
  const links=[
    ['PC1','ens19','LAN','L2'],['Srv-DMZ','ens19','LAN','L2'],
    ['R1','gi1/0/1','LAN','L2'],['R3','gi1/0/1','LAN','L2'],
    ['R1','gi1/0/2','R2',ge[0]],['R3','gi1/0/2','R2',ge[1]],
    ['R2',ge[2],'ISP','—'],['ISP','—','Интернет','—']
  ];
  const ticket=store.krTicket||3,source=krData(store.krSeed||0),r=source.rows;
  const rows=krDeviceRows(r,ge);
  const ids=photoNodes.map(n=>n[0]);
  sourceModel={source,ticket,features:krFeatures(ticket),id:'source',free:true,title:krTitle(),devices,links,rows,ge,
    diagram:{nodes:photoNodes,edges:links.map(([a,,b])=>[ids.indexOf(a),ids.indexOf(b),''])}};
  if(+ticket===8&&!stage(sourceModel).provided){
    for(const d of devices.filter(d=>d.os==='Eltex vESR')){
      const st=devstate(d,sourceModel);
      const ready=Object.fromEntries(parseTree([gi('1/0/1',krVrrp(sourceModel,d.name==='R1'))]).map(o=>[o.key,true]));
      for(const field of ['candidate','running','saved'])Object.assign(st[field],ready);
    }
    stage(sourceModel).provided=true;
  }
  sourceModel.grammar={};
  for(const d of devices){
    (sourceModel.grammar[d.os]||=[]).push(...parseTree(krPlan(sourceModel,d)));
  }
  // В числовом фильтре Eltex использует отдельное ключевое слово.
  const esr=sourceModel.grammar['Eltex vESR'];
  esr.push(...esr.filter(o=>o.name.startsWith('match protocol ')).map(o=>({...o,name:'match protocol-id 89'})));
  krRepair(sourceModel);
  return sourceModel;
}
function sourceAddress(name,port){
  if(store.krCourse===2)return k2Actual(photoModule(),name,port);
  const m=photoModule();
  if(name==='ISP')return m.source.rows[8][3]+'/'+m.source.rows[8][1].split('/')[1];
  if(name==='Интернет')return m.source.dns;
  if(name==='LAN')return 'L2';
  return actualIP(m,name,port);
}
function photoMap(m){
  if(m.kr2)return k2Map(m);
  const model=atlasModel(m,[m],false);
  model.photo=true;
  for(const node of model.nodes){
    node.at=photoNodes.find(row=>row[0]===node.id).slice(3);
    const name=node.id;
    node.ports=m.rows.filter(r=>r[0]===name).map(([,p])=>[
      name==='R2'?'E'+(1+m.ge.indexOf(p))+' → '+p+'?':p,sourceAddress(name,p)
    ]);
    if(name==='LAN')node.ports=[[m.features.vrrp||m.features.ha?'VIP':'Шлюз',m.source.rows[0][3]]];
    if(name==='Интернет')node.ports=[['DNS',m.source.dns]];
  }
  return model;
}
function sourceTable(m){
  if(m.kr2)return k2Table(m.source,m);
  const state=krState(m);
  const data=m.rows.map(([name,port,val],i)=>{
    const d=m.devices.find(x=>x.name===name);
    const st=d&&devstate(d);
    const routes=Object.keys(st?.running||{}).filter(k=>k.startsWith('ip route ')&&(!k.endsWith(' bfd')||state.staticBfd)).map(k=>k.split(' ')[3]);
    if(name==='R2'&&state.learned)routes.push(m.source.rows[3][3]+' (OSPF)');
    const binding=Object.keys(st?.running||{}).find(k=>k.startsWith('port '+port+'|')&&k.includes('|connect ip interface '));
    const label=name==='R2'?'e'+(m.ge.indexOf(port)+1)+(binding?' → '+binding.split(' ').at(-1):'')+' / '+port+'?':port;
    const next=st?.active&&st.pcOptions?.gw4||routes.join(', ');
    const cidr=sourceAddress(name,port);
    return [name,label,cidr,next||'—',cidr==='—'?'—':networkOf(cidr)];
  });
  return tableGrid(['Узел','Схема / порт','Настроено','Шлюз / next-hop','Сеть по факту'],data);
}
function sourcePanel(task,m){
  if(m.kr2)return k2Panel(task,m);
  const paper=task.querySelector('.notepaper');
  const r=m.source.rows;
  paper.innerHTML=krPaper(m.source,m.ticket)+'<p class="small">Быстрый симулятор. Знак ? отмечает условные порты.'+
    (m.source.ticket?'':' В модели приняты синхронизация по LAN и предварительное чтение пула PAT '+esc(m.source.patDraft||'не подтверждено')+'.')+'</p>';
  if(!krTimed())paper.insertAdjacentHTML('beforeend','<p>Проверить синтаксис · <a target="_blank" rel="noopener" href="https://docs.eltex-co.ru/pages/viewpage.action?pageId=593367255">Track</a> · <a target="_blank" rel="noopener" href="https://docs.eltex-co.ru/pages/viewpage.action?pageId=593367257">Резервирование</a> · <a target="_blank" rel="noopener" href="https://docs.ecorouter.ru/Руководство/12-VRRP/04-Пример-конфигурации">EcoRouter</a> · <a target="_blank" rel="noopener" href="https://www.networkmanager.dev/docs/api/1.34/nmcli-examples.html">nmcli</a></p>');
  const bar=document.querySelector('.workspaceHeader .actions');
  const controls=document.createElement('span');bar.prepend(controls);
  const more=document.querySelector('.workspaceTools menu');
  button(more,'Порты R2',()=>{
    dial('Привязка R2 в модели','<p>Слева — метки линий на схеме. В списке выбери физический порт модели. В скобках указан логический интерфейс CLI для учебного примера. На реальном стенде проверь привязки. Уже введённая конфигурация останется без изменений.</p>'+
      ['R1','R3','ISP'].map((peer,i)=>'<p><label>E'+(i+1)+' ↔ '+peer+' (CLI e'+i+') · физический порт <select class="portChoice">'+['ge0','ge1','ge2','ge3'].map(p=>'<option '+(p===m.ge[i]?'selected':'')+'>'+p+'</option>').join('')+'</select></label></p>').join('')+
      '<p id="portError" role="status"></p>',[['Закрыть']]);
    button($('dialogBody').lastChild,'Применить',()=>{
      const ports=Array.from(document.querySelectorAll('.portChoice'),x=>x.value);
      if(new Set(ports).size!==3){$('portError').textContent='Для каждой связи нужен свой порт.';return}
      slot().ports=ports;sourceModel=null;packetTrace=null;save();$('dialog').close();render();
    });
  });
  button(more,'Границы подсетей',()=>{
    const drafts=slot().calculations||={};
    const networks=r.filter(row=>row[1]&&!row[1].endsWith('/32'));
    const rows=networks.map(([name,prefix],i)=>'<tr><td>'+esc(prefix)+'</td>'+['Первый хост','Последний хост','Broadcast'].map((title,j)=>{
      const key=i+'-'+j;
      return '<td><input data-calc="'+key+'" aria-label="'+esc(prefix+' '+title)+'" value="'+esc(drafts[key]||'')+'"></td>';
    }).join('')+'</tr>');
    dial('Мои расчёты','<div class="tabler"><table><thead><tr><th>Источник</th><th>Первый хост</th><th>Последний хост</th><th>Broadcast</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div><p id="calcResult">Записи сохраняются отдельно от CLI.</p>',[['Закрыть']]);
    const fields=[...$('dialogBody').querySelectorAll('[data-calc]')];
    for(const field of fields)field.oninput=()=>{
      drafts[field.dataset.calc]=field.value;
      field.removeAttribute('aria-invalid');save();$('calcResult').textContent=savedOK?'Расчёты сохранены':'Сохранить не удалось. Не закрывай страницу.';
    };
    if(krTimed())return;
    button($('dialogBody').lastChild,'Сверить',()=>{
      let correct=0;
      for(const field of fields){
        const [i,j]=field.dataset.calc.split('-');
        const [net,bits]=networks[i][1].split('/');
        const start=ipNumber(net),end=start+2**(32-Number(bits))-1;
        const ok=ipOK(field.value)&&ipNumber(field.value)===[start+1,end-1,end][j];
        field.setAttribute('aria-invalid',String(!ok));
        if(ok)correct++;
      }
      $('calcResult').textContent='Верно '+correct+' из '+fields.length+'. Проверь выделенные поля.';
    });
  });
  krControls(task,m,controls);
}
function addIspEndpoints(m,endpoints,ip){
  // Граница модели. Провайдер отвечает на WAN и на заданном DNS, без реального трафика.
  const isp={name:'ISP'},wan=m.source.rows[8];
  endpoints.push({d:isp,port:'—',cidr:wan[3]+'/'+wan[1].split('/')[1]});
  if(ip===m.source.dns)endpoints.push({d:isp,port:'external',cidr:ip+'/32'});
}


// Исходные адреса из личной таблицы используются только при выборе её профиля.
function krTimed(){return store.view==='source'&&store.krMode==='exam'}
function krTitle(){
  if(store.krCourse===2&&store.krSeed==='photo')return 'КР №2 · по фото · OSPF и eBGP'+(krTimed()?' · экзамен':'');
  if(store.krCourse===2)return 'КР №2 · вариант '+store.krTicket+' · учебный набор '+store.krSeed+(krTimed()?' · экзамен':'');
  return 'КР №1 · вариант '+(store.krTicket||3)+' · '+(store.krSeed?(store.krTicket?'учебный набор ':'архивный набор ')+store.krSeed:'таблица по фото')+(krTimed()?' · экзамен':'');
}
function krSlot(){
  if(krTimed())return store.krExam;
  if(store.krDrill==='repair:solo:all')return (store.repairSessions||={})[[store.krCourse,store.krTicket,store.krSeed].join('-')]||={...fresh(),sel:'source'};
  if(store.krCourse===2)return (store.k2sessions||={})[[store.krTicket,store.krSeed,store.krDrill||''].join('-')]||={...fresh(),sel:'source'};
  if(store.krTicket&&store.krSeed)return (store.krSessions||={})[store.krTicket+'-'+store.krSeed]||={...fresh(),sel:'source'};
  if(!store.krSeed)return store.source||={...fresh(),sel:'source'};
  return (store.krTraining||={})[store.krSeed]||={...fresh(),sel:'source'};
}
function krReset(){
  if(krTimed())return;
  Object.assign(krSlot(),fresh(),{sel:'source',calculations:{},subnetWork:{},ports:null});
  sourceModel=null;packetTrace=null;
}
const krRefs=[0,0,0,3,0,4,3,4,8,8];
function krIP(m,i){return m.rows[i][2]+'/'+m.source.rows[krRefs[i]][1].split('/')[1]}
function krData(seed,ticket=store.krTicket){
  if(ticket&&seed)return validateKr(krTrainingData(ticket,seed));
  if(ticket&&Number(ticket)!==3)throw Error('Личная таблица доступна для варианта 3.');

  if(!sourceData)throw Error('Для этой схемы нужна таблица KR3.json');
  const base=sourceData.rows[0][3].split('.').slice(0,3).join('.');
  const data={pool:[base+'.100',base+'.200'],...sourceData};
  const prefix=base.split('.').slice(0,2).join('.')+'.';
  const d=seed?JSON.parse(JSON.stringify(data).replaceAll(prefix,'10.'+(20+seed)+'.')):data;
  if(seed)d.source='Локальный набор на основе импорта '+seed+'.';
  return validateKr(d);
}
function validateKr(d){
  const r=d.rows,ips=new Set(),nets=[];
  for(const [i,row] of r.entries()){
    if(row[1]){
      const [net,n]=row[1].split('/'),lo=ipNumber(net),size=2**(32-n),hi=lo+size-1;
      if(lo%size||nets.some(([a,b])=>lo<=b&&hi>=a))throw Error('Конфликт сетей в строке '+(i+1));
      nets.push([lo,hi]);
    }
    const [a,b]=nets.at(-1);
    for(const ip of (i===0&&row[2]==='Шлюз R1'?[row[5]]:[row[3],row[5]]).filter(ipOK)){
      const val=ipNumber(ip);
      if(ips.has(val)||(a===b?val!==a:val<=a||val>=b))throw Error('Проверь адреса строки '+(i+1));
      ips.add(val);
    }
  }
  const [a,b]=d.pool.map(ipNumber),client=ipNumber(r[1][5]);
  if(!(nets[0][0]<a&&(!d.ticket||krFeatures(d.ticket).ha?a<=client&&client<=b:client<a)&&b<nets[0][1])||[...ips].some(i=>i!==client&&i>=a&&i<=b))throw Error('Конфликт DHCP');
  if(d.patDraft){
    if(!cidrOK(d.patDraft)||!d.patDraft.endsWith('.0/30'))throw Error('Проверь префикс PAT');
    const start=ipNumber(d.patDraft.split('/')[0]);
    if(nets.some(([a,b])=>start<=b&&start+3>=a)||inSubnet(d.dns,d.patDraft))throw Error('Конфликт PAT');
  }
  if(nets.some(([a,b])=>ipNumber(d.dns)>=a&&ipNumber(d.dns)<=b))throw Error('Конфликт DNS');
  return d;
}
function krVrrp(m,main){
  const r=m.source.rows;
  return b('vrrp 3','ip address '+r[0][3]+'/'+r[0][1].split('/')[1],'group 3','priority '+(main?150:100),
    'enable');
}
function krPlan(m,d){
  if(m.kr2)return m.plans[d.name].tree;
  const f=m.features;

  const {rows:r,dns,pool,patDraft}=m.source,name=d.name;
  if(d.os==='ALT Linux'){
    const client=name==='PC1'&&f.ha,profile=client?'dhcp':'static';
    return ['hostnamectl set-hostname '+name,
      client?'nmcli con add type ethernet con-name dhcp ifname ens19 ipv4.method auto':nm(krIP(m,name==='PC1'?0:1),r[0][3])+' ipv4.dns '+dns,
      'nmcli con up '+profile];
  }
  const host='hostname '+name;
  if(name==='R2')return mergeTree([host,b('interface loopback.1','ip address '+r[6][1]),
    ...m.ge.flatMap((port,i)=>[b('interface e'+i,'ip address '+krIP(m,i+6)),
      b('port '+port,b('service-instance '+port+'/e'+i,'encapsulation untagged','connect ip interface e'+i))]),
    'ip route 0.0.0.0/0 '+r[8][3],
    ...(patDraft?['ip route '+patDraft+' '+r[3][3]]:f.ospf?[]:['ip route '+r[0][1]+' '+r[3][3]])],krExtraPlan(m,d));
  const main=name==='R1',i=main?2:4,lan=r[0][1],vip=r[0][3];
  const permit=(num,proto,...conditions)=>rule(num,'match protocol '+proto,...conditions,'action permit');
  const start=[host,b('interface loopback 1','ip address '+r[main?5:7][1]),z('LAN'),z('WAN'),
    gi('1/0/2','ip address '+krIP(m,i+1),'security-zone WAN','no ip firewall disable'),
    'ip route 0.0.0.0/0 '+r[main?3:4][5]+(main&&f.bfdS?' bfd':''),
    ...(main&&f.track?[b('track 1','track interface gigabitethernet 1/0/2 state down','enable')]:[]),
    gi('1/0/1','ip address '+krIP(m,i),'security-zone LAN','no ip firewall disable',
      ...(f.vrrp?[krVrrp(m,main)]:[]),
      ...(main&&f.track?['vrrp priority track 1 decrement 100']:[])),
    ...(f.ha?[og('DHCP_SYNC',873),og('FW_SYNC',3333),og('DHCP_PORT',67)]:[]),
    zp('LAN','self',...(f.vrrp||f.ha?[permit(10,'vrrp')]:[]),
      ...(f.ha?[permit(20,'tcp','match destination-port object-group DHCP_SYNC'),
        permit(30,'udp','match destination-port object-group FW_SYNC'),permit(40,'udp','match destination-port object-group DHCP_PORT')]:[]),permit(50,'icmp')),
    zp('WAN','self',permit(10,'icmp'),...(f.ospf?[permit(20,'ospf')]:[]),
      ...(f.bfdO||main&&f.bfdS?[permit(30,'udp','match destination-port object-group BFD')]:[]))];
  if(f.bfdO||main&&f.bfdS)start.splice(3,0,og('BFD',3784));
  if(!f.fw&&!f.dpi&&main)start.push(zp('LAN','WAN',permit(10,'icmp')));
  if(main&&f.fw){
    const from='match source-address object-group network LAN_NET';
    start.push(b('object-group network LAN_NET','ip prefix '+lan),b('object-group network SERVER','ip prefix '+r[2][3]+'/32'),
      zp('LAN','WAN',permit(10,'icmp',from),permit(20,'ospf',from)),zp('WAN','LAN',permit(10,'icmp')));
    if(patDraft){
      const net=patDraft.split('/')[0].split('.').slice(0,3).join('.');
      start.push(b('nat source',b('pool PAT','ip address-range '+net+'.1-'+net+'.2'),
        b('ruleset OUT','to zone WAN',rule(10,'match source-address prefix '+lan,'action source-nat pool PAT'))));
    }
  }
  // Команды сервисов идут после базовых адресов. Создаём классификаторы
  // и процессы маршрутизации до подключения политики к интерфейсам.
  const extra=[...start,...krExtraPlan(m,d)];
  if(!f.ha)return extra;
  return [...extra,b('ip failover','local-address '+m.rows[i][2],'remote-address '+m.rows[main?4:2][2],'vrrp-group 3'),
    b('ip dhcp-server pool LAN_POOL','network '+lan,'address-range '+pool.join('-'),'default-router '+vip,'dns-server '+dns),
    'ip dhcp-server',b('ip dhcp-server failover','mode active-standby','enable'),
    b('ip firewall failover','sync-type unicast','source-address '+m.rows[i][2],
      'destination-address '+m.rows[main?4:2][2],'port 3333','enable')];
}
function krSyntax(cmd){
  return cmd.replace(/(?:\d+\.){3}\d+(?:\/\d+)?/g,'<IPv4>').replace(/\b(?:ge\d+|e\d+|ens\d+|\d+\/\d+\/\d+)\b/g,'<порт>').replace(/\b\d+\b/g,'<число>').replace(/\b[A-Z][A-Z_\d]*\b/g,'<имя>');
}
function krDiagnostics(d){
  if(store.krCourse===2)return [...photoModule().plans[d.name].checks];
  if(d.os==='ALT Linux')return ['nmcli device show ens19','ip route'];
  const f=moduleNow().features,eco=d.os==='EcoRouter';
  return ['show running-config','show ip route',
    ...(f.ospf?[eco?'show ip ospf neighbor':'show ip ospf neighbors']:[]),
    ...(f.nssa&&d.name!=='R3'?[eco?'show ip ospf virtual-links':'show ip ospf 1 virtual-links']:[]),
    ...(f.bfdO||f.bfdS&&d.name!=='R3'?[eco?'show bfd session detail':'show bfd neighbors']:[]),
    ...(!eco&&(f.vrrp||f.ha)?['show vrrp']:[]),...(f.track&&d.name==='R1'?['show tracks']:[]),
    ...(!eco&&f.ha?['show ip dhcp server failover','show ip firewall failover']:[]),
    ...(f.classes&&d.name==='R1'?['show qos policy binding gi1/0/1','show qos policy binding gi1/0/2']:[])];
}
function krCommands(m,d){
  return solution(d,teachingTree(m,d)).split('\n');
}

// Проверяем применённую конфигурацию. Имена профилей, номера правил и имена пулов произвольны.
// Сравниваем эквивалентные формы, не переписывая running и старые сохранения.
function krComparable(cfg){
  const out={};
  for(let [key,on] of Object.entries(cfg)){
    if(!on)continue;
    key=key.replace(/\|match protocol(?:-id)? (0x[\da-f]+|\d+)$/i,(_,id)=>
      '|match protocol '+({1:'icmp',6:'tcp',17:'udp',47:'gre',89:'ospf',112:'vrrp'}[Number(id)]||id))
      .replace('|vrrp 3|priority track ','|vrrp priority track ')
      // EcoRouter допускает CIDR и wildcard. Не меняем область или исходный running.
      .replace(/(\|network )([\d.]+) 0\.0\.0\.(0|3|255) area /,(_,prefix,ip,wildcard)=>
        prefix+networkOf(ip+'/'+({0:32,3:30,255:24}[wildcard]))+' area ')
      .replace(/(\|network \S+ area |\|area )([01])(?= virtual-link |$)/,'$10.0.0.$2');
    out[key]=on;
  }
  return out;
}
function krState(m,loss=false){
  const r=m.source.rows,dev=Object.fromEntries(m.devices.map(d=>[d.name,d]));
  const st=n=>devstate(dev[n],m),compared={};
  const cfg=n=>compared[n]??=krComparable(st(n).running);
  const keys=(n,prefix)=>Object.keys(cfg(n)).filter(k=>k.startsWith(prefix));
  const has=(n,k)=>!!cfg(n)[k];
  const addr=m.rows.slice(0,9).map(([name,port],i)=>{
    if(!freeAddresses(dev[name]).some(a=>a.port===port&&a.ip===krIP(m,i)))return false;
    if(name!=='R2')return true;
    return !has(name,'port '+port+'|shutdown')&&keys(name,'port '+port+'|service-instance ').some(k=>
      has(name,k+'|encapsulation untagged')&&keys(name,k+'|connect ip interface ').some(conn=>
        has(name,'interface '+conn.split(' ').at(-1)+'|ip address '+krIP(m,i))));
  });
  const lan='interface gigabitethernet 1/0/1|',wan='interface gigabitethernet 1/0/2|';
  const zones=n=>has(n,'security zone LAN')&&has(n,'security zone WAN')&&has(n,lan+'security-zone LAN')&&has(n,wan+'security-zone WAN')&&
    [lan,wan].every(p=>!has(n,p+'ip firewall disable'));
  function rules(n,p){
    return keys(n,p+'|rule ').filter(k=>/^\d+$/.test(k.slice(p.length+6))&&has(n,k+'|enable')).sort((a,b)=>+a.split(' ').at(-1)-b.split(' ').at(-1));
  }
  function permit(n,pair,proto,port,from=false){
    const rule=rules(n,'security zone-pair '+pair).find(k=>{
      const protocol=keys(n,k+'|match protocol ')[0]?.split(' ').at(-1);
      const group=keys(n,k+'|match destination-port object-group ')[0]?.split(' ').at(-1);
      return (!protocol||protocol==='any'||protocol===proto)&&
        (!group||port&&has(n,'object-group service '+group+'|port-range '+port));
    });
    if(!rule||!has(n,rule+'|action permit'))return false;
    const source=keys(n,rule+'|match source-address object-group network ')[0]?.split(' ').at(-1);
    if(source)return has(n,'object-group network '+source+'|ip prefix '+r[0][1]);
    return !from||has(n,rule+'|match source-address prefix '+r[0][1]);
  }
  const both=fn=>['R1','R3'].every(fn);
  const local=(n,p,port)=>permit(n,'LAN self',p,port);
  const v=lan+'vrrp 3|';
  const priority=n=>Number(keys(n,v+'priority ').find(k=>/priority \d+$/.test(k))?.split(' ').at(-1)||100);
  const ready=n=>addr[n==='R1'?2:4]&&has(n,v+'enable')&&has(n,v+'group 3')&&
    has(n,v+'ip address '+r[0][3]+'/'+r[0][1].split('/')[1])&&local(n,'vrrp');
  const track=keys('R1',lan+'vrrp priority track ').map(k=>k.match(/track (\d+) decrement (\d+)$/)).find(a=>a&&
    has('R1','track '+a[1]+'|track interface gigabitethernet 1/0/2 state down')&&has('R1','track '+a[1]+'|enable'));
  const down=loss||has('R1',wan+'shutdown');
  const prio=priority('R1')-(down&&track?Number(track[2]):0);
  const master=ready('R3')&&(!ready('R1')||priority('R3')>=prio)?'R3':ready('R1')?'R1':'—';
  const vrrp=both(ready)&&priority('R1')===150&&priority('R3')===100;
  const ha=vrrp&&both(n=>has(n,'ip failover|local-address '+m.rows[n==='R1'?2:4][2])&&
    has(n,'ip failover|remote-address '+m.rows[n==='R1'?4:2][2])&&has(n,'ip failover|vrrp-group 3'));
  const pool=n=>has(n,'ip dhcp-server')&&local(n,'udp',67)&&keys(n,'ip dhcp-server pool ').some(k=>
    ['network '+r[0][1],'address-range '+m.source.pool.join('-'),'default-router '+r[0][3],'dns-server '+m.source.dns].every(x=>has(n,k+'|'+x)));
  const dhcp=ha&&both(n=>pool(n)&&local(n,'tcp',873)&&has(n,'ip dhcp-server failover|mode active-standby')&&has(n,'ip dhcp-server failover|enable'));
  const sync=ha&&both(n=>{
    const localIp=m.rows[n==='R1'?2:4][2],remoteIp=m.rows[n==='R1'?4:2][2];
    return local(n,'udp',3333)&&['sync-type unicast','source-address '+localIp,
      'destination-address '+remoteIp,'port 3333','enable'].every(x=>has(n,'ip firewall failover|'+x));
  });
  const policy=zones('R1')&&keys('R1','object-group network ').some(k=>k.endsWith('|ip prefix '+r[0][1]))&&
    keys('R1','object-group network ').some(k=>k.endsWith('|ip prefix '+r[2][3]+'/32'))&&
    permit('R1','LAN WAN','icmp',null,true)&&permit('R1','LAN WAN','ospf',null,true)&&permit('R1','WAN LAN','icmp')&&
    !['LAN WAN','WAN LAN'].some(pair=>['tcp','udp','gre',...(pair==='WAN LAN'?['ospf']:[])].some(p=>permit('R1',pair,p)));
  const ranges=[];
  for(const set of keys('R1','nat source|ruleset ').filter(k=>has('R1',k+'|to zone WAN'))){
    for(const rule of rules('R1',set)){
      if(!has('R1',rule+'|match source-address prefix '+r[0][1]))continue;
      const name=keys('R1',rule+'|action source-nat pool ')[0]?.split(' ').at(-1);
      const singles=new Set();
      for(const row of keys('R1','nat source|pool '+name+'|ip address-range ')){
        const [a,b=a]=row.split(' ').at(-1).split('-');
        if(ipOK(a)&&ipOK(b)&&ipNumber(a)<=ipNumber(b)&&![a,b].some(ip=>r.some(row=>row[1]&&inSubnet(ip,row[1])))){
          ranges.push([a,b]);
          if(a===b)singles.add(a);
        }
      }
      // Два одиночных адреса должны принадлежать одному пулу с одним правилом.
      const wanted=[1,2].map(n=>m.source.patDraft?.replace('.0/30','.'+n));
      if(singles.size===2&&wanted.every(ip=>singles.has(ip)))ranges.push(wanted);
    }
  }
  const route=(n,ip)=>keys(n,'ip route ').map(k=>k.split(' ')).filter(a=>inSubnet(ip,a[2])).sort((a,b)=>+b[2].split('/')[1]-a[2].split('/')[1])[0]?.[3];
  const accepted=ranges.filter(([a,b])=>!m.source.ticket||a===m.source.patDraft?.replace('.0/30','.1')&&b===m.source.patDraft?.replace('.0/30','.2'));
  const returnPath=accepted.some(range=>range.every(ip=>route('R2',ip)===r[3][3]));
  const internet=addr[8]&&has('R2','ip route 0.0.0.0/0 '+r[8][3])&&route('R2',m.source.dns)===r[8][3];
  const services=krServices(m,{has,keys,addr,wan,lan,permit,rules,down,zones}),f=m.features;
  const transit=(!f.bfdS||services.staticBfd)&&addr[3]&&addr[6]&&route('R1',m.source.dns)===r[3][5]&&!down;
  const selfIcmp=(n,zone)=>!zones(n)||permit(n,zone+' self','icmp');
  const reverse=f.fw?returnPath:
    services.learned||route('R2',r[1][5])===r[3][3];
  const icmp=f.dpi?services.flows[2]==='permit':permit('R1','LAN WAN','icmp');
  return {...services,reverse,icmp,addr,st,has,master,prio,down,track,vrrp,dhcp,sync,policy,selfIcmp,patPool:accepted[0],nat:!!accepted.length,returnPath,internet,transit,
    dns:internet&&transit&&(!(f.vrrp||f.ha)||master==='R1')&&reverse&&icmp,lease:master!=='—'&&pool(master)};
}
function krLease(m){
  if(m.kr2)return;
  const k=krState(m),st=k.st('PC1'),p=st.pcOptions;
  if(!st.active||p?.['ipv4.method']!=='auto')return;
  if(k.lease)Object.assign(p,{ip4:krIP(m,0),gw4:m.source.rows[0][3],'ipv4.dns':m.source.dns});
  else for(const key of ['ip4','gw4','ipv4.dns'])delete p[key];
}
function showPcNetwork(st,x,msg){
  const p=st.active?st.pcOptions:null;
  if(/^ip (?:r|route)(?: show)?$/.test(x))return msg(p?.ip4?[(p.gw4?'default via '+p.gw4+' dev ens19':''),
    networkOf(p.ip4)+' dev ens19 src '+p.ip4.split('/')[0]].filter(Boolean).join('\n'):'Маршрутов нет.');
  if(/^ip (?:a|addr|address)(?: show)?(?: dev ens19)?$/.test(x))return msg('ens19 · '+(p?.ip4?'inet '+p.ip4:'нет IPv4'));
  return false;
}
function krShow(m,d,x,msg){
  if(m.kr2)return k2Show(m,d,x,msg);
  if(krServiceOutput(m,d,x,msg))return true;
  if(d.os==='EcoRouter'||d.os==='ALT Linux')return false;
  const k=krState(m),ok=v=>v?'Running':'Not ready';
  const answers={'show vrrp':'VIP · Master '+k.master+' · приоритет R1 '+k.prio,
    'show tracks':k.track?'R1 → R2 · '+(k.down?'down':'up'):'Нет активной привязки к VRRP',
    'show ip dhcp server failover':ok(k.dhcp),'show ip firewall failover':ok(k.sync)};
  if(!Object.hasOwn(answers,x))return false;
  return msg('Модель · '+answers[x]);
}
// Порядок ввода независимых строк не влияет на состояние сохранения.
function krSameConfig(a,b){
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(key=>a[key]===b[key]);
}
function krReport(m){
  if(m.kr2)return k2Report(m);
  const k=krState(m),r=m.source.rows,rows=[],f=m.features;
  const add=(name,ok,why)=>rows.push([name,ok?'✓':'—',ok?'Выполнено':why]);
  m.rows.slice(0,9).forEach(([name,p],i)=>add(name+' · '+p,k.addr[i],'Проверь активный IPv4, длину префикса и привязку порта.'));
  for(const [i,n] of ['R1','R2','R3'].entries()){
    const s=k.st(n);
    add(n+' · имя и loopback',k.has(n,'hostname '+n)&&freeAddresses(m.devices.find(d=>d.name===n)).some(a=>a.port.startsWith('loopback')&&a.ip===r[5+i][1]),'Проверь hostname и адрес /32.');
    add(n+' · сохранение',Object.keys(s.saved).length&&!s.pending&&krSameConfig(s.saved,s.running)&&krSameConfig(s.candidate,s.running),'Есть несохранённые изменения или пустая конфигурация.');
  }
  for(const n of ['PC1','Srv-DMZ']){
    const p=k.st(n).pcOptions;
    add(n+' · шлюз и DNS',k.st(n).active&&p?.gw4===r[0][3]&&p['ipv4.dns']===m.source.dns&&
      (n==='PC1'&&f.ha?p['ipv4.method']==='auto'&&k.lease:p['ipv4.method']!=='auto'),'Проверь способ получения адреса, шлюз и DNS активного профиля.');
  }
  const reaches=(name,ip)=>packetWalk(m,m.devices.find(d=>d.name===name),ip,false);
  for(const [name,peer,ip] of [['R1','R2',r[3][5]],['R3','R2',r[4][5]],['R1','Srv-DMZ',r[2][3]]]){
    add(name+' → '+peer,reaches(name,ip),'Пройди линию в обоих направлениях. Проверь порт и маску соседа.');
  }
  add(f.vrrp||f.ha?'PC1 → VIP':'PC1 → шлюз',reaches('PC1',r[0][3]),(f.ha?'Проверь аренду. ':'Проверь профиль PC1. ')+(f.vrrp||f.ha?'Сверь Master. ':'')+'Проверь ICMP к самому маршрутизатору.');
  add('R2 → ISP → DNS',k.internet&&reaches('R2',m.source.dns),'Проверь маршрут по умолчанию и WAN.');
  if(f.vrrp)add('VRRP',k.vrrp&&k.master==='R1','Сверь VIP, группу, приоритеты, разрешения к self.');
  if(f.track)add('Отказ R1 → R2',k.vrrp&&k.track&&!k.down&&krState(m,true).master==='R3','Проверь наблюдаемый интерфейс и достаточность снижения приоритета.');
  if(f.ha)add('DHCP HA',k.dhcp,'Сверь пулы и параметры пары, проверь доступность сервиса между узлами.');
  if(f.ha)add('Синхронизация МЭ',k.sync,'Проверь настройки обоих узлов и служебный UDP.');
  if(f.fw)add('МЭ R1',k.policy,'Сверь зоны, объекты сети и сервера, направления, протоколы и порядок правил.');
  if(f.fw)add('PAT R1',k.nat,'Проверь пул, направление и источник включённого правила.');
  krServiceChecks(m,k,add);
  add('R1 → R2 · default',k.has('R1','ip route 0.0.0.0/0 '+r[3][5]+(f.bfdS?' bfd':'')),'Проверь основной маршрут к R2.');
  add('R3 → R2 · default',k.has('R3','ip route 0.0.0.0/0 '+r[4][5]),'Сверь маршрут по умолчанию с соседом на транзите.');
  add('Из LAN до DNS по IP',k.dns&&k.addr[0]&&k.st('PC1').pcOptions?.gw4===r[0][3]&&reaches('PC1',m.source.dns),'Проверь шлюз, правила транзита, путь к ISP и обратный маршрут.');
  return rows;
}

function krStart(seed=1,timed=false,minutes=80,ticket=Number(store.ticket)||1,course=1,drill=""){
  // Нельзя перезаписать попытку, пока не зафиксирован её результат.
  const exam=store.krExam;
  if(exam&&!exam.finished&&Date.now()>=exam.end)krTick();
  if(exam?.finished&&!exam.logged)return krOpenResult();
  const active=exam&&!exam.finished;
  if(active&&!timed)return dial('Идёт экзамен','Заверши текущую попытку перед тренировкой.',[['Продолжить',krResume]]);
  if(active){
    course=store.krExam.course||1;ticket=store.krExam.ticket||3;seed=store.krExam.setId||0;
  }
  if(!seed&&!sourceData)return krImport(()=>krStart(0,timed,minutes,ticket));
  try{course===2?k2Data(seed,ticket):krData(seed,ticket)}catch(e){return dial('Таблица не загружена',esc(e.message),[['Закрыть']])}
  // После прямой вставки закрытый диалог мог всё ещё содержать прошлое решение.
  if(timed){$('dialog').close();$('dialogBody').replaceChildren()}
  store.krMode=timed?'exam':'practice';store.krSeed=seed;store.krTicket=ticket;
  store.krCourse=course;store.krDrill=timed?'':drill;
  if(course===2)store.k2ticket=ticket;else store.ticket=ticket;
  if(timed&&!active)store.krExam={...fresh(),sel:'source',ticket,course,setId:seed,end:Date.now()+minutes*60000};
  sourceModel=null;packetTrace=null;
  navigate('source');
}
function krImport(after){
  dial('Импорт · вариант 3','<p>Выбери личный KR3.json. Файл читается в этом браузере. Для учебных наборов импорт не нужен.</p><input type="file" id="sourceFile" accept=".json"><p id="fileStatus" role="status"></p>',[['Закрыть']]);
  $('sourceFile').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const previous=sourceData;
    try{readSource(await file.text());krData(0,3)}
    catch(error){sourceData=previous;if($('fileStatus'))$('fileStatus').textContent=error.message;return}
    if(!$('sourceFile'))return;
    $('dialog').close();after();
  };
}
function krPicker(host,ticket,prep=false,second=false){
  const controls=document.createElement('div'),brief=document.createElement('div');
  controls.className='actions krSelect';brief.className='krBrief';
  host.append(controls,brief);
  const variants=document.createElement('select');
  variants.setAttribute('aria-label','Вариант подготовки');
  if(prep){
    for(const n of Object.keys(VARIANTS))variants.add(new Option('Вариант '+n,n));
    if(second&&$('kr2-photo'))variants.add(new Option('По фото · OSPF и eBGP','photo'));
    variants.value=second&&$('kr2-photo')&&store.k2Photo?'photo':ticket;controls.append(variants);
  }
  const label=document.createElement('label');
  label.textContent='Учебный набор ';
  const number=document.createElement('input');number.type='number';number.min=1;number.max=4096;
  number.value=(second?store.k2Choice:store.krChoice)||1;label.append(number);controls.append(label);
  const generate=button(controls,'Другой набор',()=>{
    number.value=1+((Number(number.value)||1)+Math.floor(Math.random()*4095))%4096;
    imported=false;update();
  });
  const original=button(controls,'Импорт таблицы',()=>{
    if(imported){imported=false;update();return}
    if(sourceData){imported=true;update();return}
    const parent=host.parentElement;
    krImport(()=>{if(prep&&store.view!=='real')krPrep(true);else if(parent.isConnected){imported=true;update()}});
  });
  const minutes=document.createElement('select');minutes.setAttribute('aria-label','Длительность экзамена');
  for(const n of (second?[180]:[80,45,120]))minutes.add(new Option(n+' мин'+(second||n===80?' · по заданию':' · тренировка'),n));
  const options=deskSection(controls,'Набор и параметры');
  const inside=document.createElement('div');inside.className='actions';
  inside.append(label,generate,original,minutes);options.append(inside);
  const training=$('startTraining');
  const field=(title,element,note)=>{
    const holder=document.createElement('label');
    holder.append(title,element);
    const small=document.createElement('small');small.textContent=note;holder.append(small);
    controls.insertBefore(holder,options);
    return small;
  };
  if(prep){
    controls.classList.add('prepOptions');
    field('Вариант задания',variants,'Определяет темы и условия.');
    const mode=document.createElement('select');
    mode.setAttribute('aria-label','Режим обучения');
    mode.add(new Option('С объяснениями','guided'));mode.add(new Option('Самостоятельно','solo'));
    mode.value=store.studyMode||'guided';
    const note=field('Помощь на стенде',mode,'');
    const describe=()=>note.textContent=mode.value==='solo'?'План и разбор адресов свёрнуты.':'План и разбор адресов открыты.';
    describe();
    mode.onchange=()=>{store.studyMode=mode.value;describe();save()};
    const timeLabel=document.createElement('label');
    timeLabel.append('Время на экзамен ',minutes);
    if(second)minutes.disabled=true;
    const time=$('examTime');
    if(time)time.append(timeLabel);
    const noteSet=document.createElement('small');
    noteSet.textContent='Меняет адреса, сохраняет вариант. Прогресс у каждого набора свой.';
    options.after(noteSet);
    const setBlock=document.createElement('div');setBlock.className='setChoice';
    controls.append(setBlock);setBlock.append(options,noteSet);
    generate.textContent='Выбрать случайный набор';
  }
  let imported=false;
  function update(){
    const photo=second&&variants.value==='photo';
    ticket=photo?1:prep?+variants.value:ticket;
    if(second)store.k2Photo=photo;
    if(second&&prep)$('practiceSteps').querySelector('[data-step="4"]').textContent=photo?'5. Найти соседа PE':'5. Выбрать шлюз на PE';
    original.hidden=second||ticket!==3;
    original.textContent=imported?'Учебные адреса':sourceData?'Личная таблица':'Импорт KR3.json';
    number.disabled=imported||photo;generate.disabled=imported||photo;
    if(second)label.hidden=generate.hidden=photo;
    const invalid=!photo&&!imported&&(!number.checkValidity()||!number.value);
    if(prep)for(const b of $('krLessons').querySelectorAll('button'))b.disabled=invalid;
    if(invalid){
      brief.textContent='Введи целый номер от 1 до 4096.';return false;
    }
    const seed=photo?'photo':imported?0:+number.value;
    if(second){if(!photo)store.k2Choice=seed;store.k2ticket=ticket}
    else{if(seed)store.krChoice=seed;store.ticket=ticket}
    save();
    const d=second?k2Data(seed,ticket):krData(seed,ticket);
    const saved=second?store.k2sessions?.[ticket+'-'+seed+'-']:seed?store.krSessions?.[ticket+'-'+seed]:store.source;
    if(prep&&training)training.textContent=saved?'Продолжить тренировку':'Начать тренировку';
    options.querySelector('summary').textContent=photo?'Фиксированная таблица по фото':(seed?'Адреса · набор № '+seed:'Личная таблица')+' · изменить';
    const open=brief.querySelector('details')?.open;
    brief.innerHTML='<details'+(open?' open':'')+'><summary>Посмотреть исходную таблицу адресов</summary>'+krOriginal(d)+'</details>'+krPaper(d,ticket);
    if(prep){
      krPlanSheet(brief,d,ticket,seed,second,saved);
      if(second&&$('kr2-photo'))k2ReflectorLesson(brief);
      const key=[second?2:1,ticket,seed].join('-');
      const repair=store.repairSessions?.[key];
      const bar=document.createElement('div');bar.className='actions';
      $('planSheet').after(bar);
      const launch=()=>{$('dialog').close();krStart(seed,false,180,ticket,second?2:1,'repair:solo:all')};
      button(bar,repair?'Продолжить поиск неисправности':'Найти случайную неисправность',launch).id='repairStart';
      if(repair)button(bar,'Новая неисправность',()=>{
        if(!confirm('Начать новый ремонт вместо текущего? Обычная тренировка сохранится.'))return;
        store.repairSessions[key]={...fresh(),sel:'source',lastFault:repair.lastFault};
        launch();
      });
    }
    return true;
  }
  if(second)button(inside,'Случайный вариант',()=>{variants.value=1+Math.floor(Math.random()*10);update()});
  variants.onchange=number.oninput=()=>{imported=false;update()};
  update();
  return {start(i){
    if(!update())return;
    $('dialog').close();
    krStart(variants.value==='photo'?'photo':imported?0:+number.value,i===8,+minutes.value,ticket,second?2:1);
    if(i<7&&store.view==='source'&&!krTimed())krOpenStep(photoModule(),i);
  },original};
}
function krPrep(importNow=false,inPage=false){
  krTick();
  const exam=store.krExam;
  if(!inPage)dial('Подготовка к контрольной работе №1','<div id="krSetup"></div><div id="krLessons" class="krLessons"></div>',[['Закрыть']]);
  if(exam&&!exam.logged){
    const action=button($('krLessons'),'',krResume);
    action.id='krResume';
    $('krSetup').innerHTML='<b>КР № '+(exam.course||1)+' · вариант '+(exam.ticket||3)+'</b><p id="attemptNotice"></p>';
    krAttemptNotice(exam);
    return;
  }
  const second=store.view==='real2';
  const menu=$('krLessons');
  menu.innerHTML='<section><h3>Тренировка</h3><div id="practiceStart"></div><p>Без таймера. Настройки сохраняются. Подсказки можно открыть в любой момент.</p></section>'+
    '<section><h3>Разобрать по шагам</h3><p>Открой нужное место той же тренировки. Вопросы для самопроверки — по желанию.</p><div id="practiceSteps"></div></section>'+
    '<section><h3>Пробный экзамен</h3><div id="examTime"></div><p>Чистый стенд без подсказок. Таймер запустится сразу. Тренировка сохранится.</p><div id="examStart"></div></section>';
  button($('practiceStart'),'Начать тренировку',()=>picker.start(7)).id='startTraining';
  button($('examStart'),'Начать экзамен с таймером',()=>picker.start(8)).id='startTimed';
  const actions=['Найти устройства и порты','Разобрать условие','Прочитать таблицу адресов','Настроить '+(second?'ПК обеих площадок':'ПК и сервер'),'Выбрать шлюз на '+(second?'PE':'R2'),'Настроить технологии варианта','Проверить связность'];
  actions.forEach((v,i)=>button($('practiceSteps'),(i+1)+'. '+v,()=>picker.start(i)).dataset.step=i);
  const picker=krPicker($('krSetup'),Number(second?store.k2ticket:store.ticket)||1,true,second);
  if(!second)button($('krSetup'),'Обычная КР № 1 · прежние варианты',()=>navigate('exam')).id='examNav';
  if(exam?.finished&&(exam.course||1)===(second?2:1))button($('krSetup'),'Последний результат',krOpenResult);
  // Сохранения ранней версии использовали другой алгоритм генерации и личную таблицу.
  const legacy=Object.keys(store.krTraining||{}).filter(x=>Number.isInteger(+x)&&+x>0&&+x<=20);
  if(!second&&legacy.length){
    const select=document.createElement('select');
    select.setAttribute('aria-label','Архив варианта 3');
    for(const seed of legacy)select.add(new Option('Старый набор №'+seed,seed));
    const host=$('krSetup');
    host.append(select);
    const open=()=>{
      if(!sourceData)return krImport(open);
      $('dialog').close();
      store.krCourse=1;store.krTicket=null;store.ticket=3;store.krSeed=+select.value;store.krMode='practice';
      sourceModel=null;packetTrace=null;navigate('source');
    };
    button(host,'Открыть архив варианта 3',open);
  }
  if(importNow===true)picker.original.click();

}
function krAttemptNotice(exam){
  if(!$('krResume'))return;
  $('krResume').textContent=exam.finished?'Итоги экзамена':'Продолжить экзамен';
  $('attemptNotice').textContent=exam.finished?'Время истекло. Открой результат, чтобы перейти к новой попытке.':
    'Таймер идёт и в других разделах. Осталось '+timerString(exam.end-Date.now())+'.';
}
function krResume(){
  $('dialog').close();
  const exam=store.krExam;
  if(!exam)return;
  if(exam.finished||Date.now()>=exam.end){
    krTick();
    return krOpenResult();
  }
  krStart(1,true);
}
function krOpenResult(){
  const exam=store.krExam;
  if(!exam)return;
  if(!exam.result&&!exam.setId&&!sourceData)return krImport(krOpenResult);
  store.krCourse=exam.course||1;store.krDrill='';store.krMode='exam';store.krTicket=exam.ticket||3;store.krSeed=exam.setId||0;
  sourceModel=null;packetTrace=null;navigate('source');
}
function krTick(){
  const exam=store.krExam;
  if(!exam||exam.finished)return false;
  if($('krClock'))$('krClock').textContent=timerString(exam.end-Date.now());
  if(Date.now()<exam.end){krAttemptNotice(exam);return false}
  exam.finished=true;exam.timeout=true;save();krAttemptNotice(exam);
  if(!krTimed())return false;
  $('dialog').close();render();return true;
}
function krResults(){
  const exam=store.krExam;
  const rows=exam.result||=krReport(photoModule());
  const total=rows.filter(a=>a[1]==='✓').length;
  if(!exam.logged){
    (store.examHistory||=[]).unshift({course:exam.course||1,ticket:exam.ticket||3,setId:exam.setId||0,timeout:!!exam.timeout,result:total+' / '+rows.length});
    store.examCount=(store.examCount||0)+1;exam.logged=true;save();
  }
  $('main').innerHTML='<section class="win krResult"><div class="bar">Результат · '+(exam.timeout?'Время истекло':'Работа сдана')+
    ' · '+esc(krTitle())+' · '+total+' / '+rows.length+'</div><div class="actions"></div>'+krReportHtml(rows)+'</section>';
  const bar=$('main').querySelector('.actions');
  button(bar,'Новая попытка',()=>navigate(exam.course===2?'real2':'exam')).id='repeat';
  button(bar,'Разобрать в тренировке',()=>krStart(exam.setId||0,false,80,exam.ticket||3,exam.course||1));
}
function krReportHtml(rows){
  return tableGrid(['Контроль модели','Итог','Что проверить'],rows)+
    '<p>Учебная оценка. Соседства и состояние сервисов вычислены по конфигурациям. Передача реальных пакетов, перенос таблиц сессий и время сходимости не измеряются.</p>';
}
function krIntro(m,d){
  if(m.kr2)return m.plans[d.name].groups.map(g=>g.title).join(' → ');
  const intros={
    PC1:'Адрес из строки PC1 — ожидаемая аренда. Сначала активируй автоматический профиль. Аренда появится после настройки DHCP и VIP.',
    'Srv-DMZ':'Сервер находится в общем LAN. Префикс возьми из первой строки таблицы, шлюзом служит VIP пары, DNS дан в условии.',
    R1:'Сверь строки LAN и транзита к R2. Уменьшение приоритета при отказе должно сделать R3 старше. Разрешение OSPF в МЭ не запускает OSPF.',
    R3:'Нужны свой адрес LAN, общий VIP и меньший приоритет. Пул должен совпасть с R1. Адреса партнёров синхронизации зеркальны.',
    R2:'На каждую линию создай логический интерфейс и свяжи его через service-instance с физическим портом. Шлюз по умолчанию ищи в строке ISP. Для ответов на PAT нужен путь к пулу.'
  };
  const f=m.features;
  const gateway=f.vrrp||f.ha?'виртуальный адрес пары':'LAN-адрес R1';
  if(!f.ha)intros.PC1='Статический профиль. Адрес узла бери из строки PC1, префикс из общей LAN. Шлюз — '+gateway+'.';
  intros['Srv-DMZ']='Сервер находится в общем LAN. Шлюз — '+gateway+'. DNS дан в условии.';
  if(m.ticket!==3){
    intros.R1='Сначала LAN и транзит через R2. Затем '+VARIANTS[m.ticket].slice(1).map(key=>titles[key]).join(', ')+'. Проверь трафик к self отдельно от транзита.';
    intros.R3='Сопоставь LAN и линию к R2. '+(f.vrrp?'Приоритет R3 ниже R1. ':'')+(f.ospf?'На транзите с R2 нужна область 0. ':'')+(f.ha?'Проверь зеркальные адреса синхронизации.':'');
    intros.R2='Сопоставь каждый ge с отдельным IP-интерфейсом. Укажи default к ISP. '+(f.fw?'Ответам на PAT нужен путь к пулу через R1. ':'')+(f.ospf?'Проверь обе сети /30 в OSPF.':'');
  }
  return intros[d.name];
}
function krControls(task,m,bar){
  bar.className='krActions';
  const more=document.querySelector('.workspaceTools menu');
  button(more,'Адресный план · мои расчёты',()=>{
    const host=$('workspaceAddresses');
    host.querySelector('[data-sheet=draft]').click();
    host.scrollIntoView({block:'nearest'});
  });
  if(krTimed()){
    $('resetFree')?.remove();
    const clock=document.createElement('b');clock.id='krClock';clock.textContent=timerString(slot().end-Date.now());bar.append(clock);
    button(bar,'Сдать КР',()=>dial('Завершить попытку?','Проверка оценит текущую конфигурацию.',[['Продолжить'],['Сдать',()=>{if(krTick())return;slot().finished=true;save();render()}]])).id='finish';
    return;
  }
  if(m.repair){
    const note=document.createElement('p');
    note.textContent=stage(m).noFault?'Для этого набора не найдена проверяемая неисправность. Выбери другой набор.':'Ремонт сети · одна настройка потеряна. Проверь доступность узлов и соседства, найди причину, восстанови и сохрани конфигурацию. Оцени результат чекером.';
    (task.querySelector('.notepaper')||task).prepend(note);
    $('resetFree')?.remove();
  }
  if(!m.repair&&m.drill?.mode!=='solo')button(bar,'Подсказка',()=>{}).id='hint';
  if(!m.repair)button(bar,'Расчёт IP',()=>$('addressPractice')?.start()).id='startMath';
  button(bar,'Варианты',()=>navigate(m.kr2?'real2':'real'));
  if(!m.repair)button(more,'Упражнения',()=>dial('Упражнения · '+krTitle(),'',[
    ...krSections.slice(0,7).map((name,i)=>[(i+1)+'. '+name,()=>krExercise(m,i)]),
    ['К стенду']
  ]));
  if(m.features.dpi||m.features.qos||m.features.classes)button(more,'Пробные потоки',()=>{
    const k=krState(m),lines=[];
    if(m.features.dpi)lines.push(['youtube',k.flows[0]],['Обычный web',k.flows[1]]);
    if(m.features.qos)lines.push(['Карта DSCP и лимиты',k.qos?'46 → 8, 34 → 6, 5000 / 3000':'Есть несоответствия']);
    if(m.features.classes)lines.push(['Два класса',k.classes?'PC1 → 46, сервер → 10 / 0':'Проверь ACL и привязки']);
    dial('Сопоставление правил',tableGrid(['Профиль','По конфигурации'],lines)+'<p>Проверка правил без реальной нагрузки и распознавания содержимого.</p>',[['Закрыть']]);
  });
  button(bar,'Чекер',()=>{
    const report=krReport(m),done=report.filter(row=>row[1]==='✓').length;
    networkNote(done===report.length?'finished':'failed',done+' / '+report.length,'check');
    if(m.repair)return dial('Проверка ремонта',done===report.length?'Все критерии выполнены. Сеть восстановлена.':'Пройдено '+done+' из '+report.length+'. Проверь активные адреса, маршруты, соседства и сохранение.',[['Закрыть']]);
    dial('Проверки · '+krTitle(),krReportHtml(report),[['Закрыть']]);
  });
  if(m.features.track)button(more,'Отказ R1 → R2',()=>{
    const k=krState(m),after=krState(m,true);
    dial('Сценарий отказа без изменения CLI',tableGrid(['Событие','Приоритет R1','Master'],[['Сейчас',k.prio,k.master],['Потеря транзита',after.prio,after.master],['Возврат',k.prio,k.master]])+
      '<p>VRRP отвечает за шлюз. Сохранение аренд и сессий требует отдельной синхронизации. Перехват VIP сам по себе не подтверждает доступ к Интернету.</p>',[['Закрыть']]);
  });
}
const krSections=['Схема и порты','Чтение условия','Адресация','Конечные узлы','Маршрутизаторы','Технологии','Диагностика','Полная тренировка','Экзамен'];
// Переход между шагами сохраняет черновик и состояние всех терминалов.
function krOpenStep(m,i){
  if(krTimed()||!$('addressGuide'))return;
  const device=(m.kr2?['HQ','PC-HQ','HQ','PC-BR','PE','HQ','PC-HQ']:['R2','PC1','PC1','PC1','R2','R1','PC1'])[i];
  const text=[
    m.kr2?'Проследи путь от PC-HQ через HQ, PE и BR к PC-BR. Сверь имена портов с таблицей.':'Найди общую LAN и обе линии к R2. Сравни порты R2 на схеме с таблицей.',
    m.source.photo?'Сравни список участков и требования. В этом задании ISP не участвует.':'Прочитай условие ниже. Отдели готовую часть сети ISP от того, что предстоит настроить.',
    'Нажми на IP в исходной таблице. Запиши результат в «Мои расчёты». «Факт» показывает применённые настройки.',
    m.kr2?'Сравни адрес PC-BR и шлюз в LAN-BR. Затем повтори для PC-HQ.':m.features.ha?'Получи адрес PC1 через DHCP. Для сервера задай статический адрес.':'Настрой PC1 и сервер. У них разные IP, но общие шлюз и DNS.',
    m.source.photo?'Найди обе пары с PE. Определи адрес первого порта и его соседа.':'Найди порт '+device+' в сторону ISP. Какой адрес принадлежит самому '+device+', а какой нужен для выхода в интернет?',
    'Сверь технологии варианта с условием. В плане устройства проверь, какие пункты ещё не выполнены.',
    'Сначала проверь связь со своим шлюзом, затем с удалённым узлом. Открой «Чекер» и разбери пропущенные пункты.'
  ][i];
  $('krStep')?.remove();
  const guide=$('addressGuide'),task=guide.parentElement;
  const step=deskSection(task,'Шаг '+(i+1)+' из 7 · '+krSections[i],true);
  step.id='krStep';guide.before(step);
  const note=document.createElement('p');note.textContent=text;step.append(note);
  const quiz=document.createElement('div');quiz.hidden=true;quiz.id='stepQuiz';
  const check=button(step,'Проверить себя',()=>{
    quiz.hidden=!quiz.hidden;
    check.setAttribute('aria-expanded',String(!quiz.hidden));
    check.textContent=quiz.hidden?'Проверить себя':'Скрыть вопросы';
    if(!quiz.hidden&&!quiz.childElementCount)krExercise(m,i,quiz);
    if(!quiz.hidden)quiz.querySelector('input')?.focus({preventScroll:true});
  });
  check.id='stepCheck';check.setAttribute('aria-expanded','false');check.setAttribute('aria-controls',quiz.id);
  if(i<6)button(step,'Следующий шаг →',()=>krOpenStep(m,i+1));
  button(step,'Убрать шаг',()=>step.remove());
  step.append(quiz);
  if(current().name!==device)pickDevice(device);
  guide.open=[0,2,3,4].includes(i)&&store.studyMode!=='solo';
  $('devicePlan').open=i!==1&&store.studyMode!=='solo';
  if(i===2||i===4){
    $('workspaceAddresses').querySelector('[data-sheet=source]').click();
    guide.selectCard(i===4?(m.source.photo?6:8):m.kr2?3:0);
    guide.mark(true);
  }
  task.scrollTop=0;
}
function krExercise(m,i,inline){
  if(m.kr2)return k2Exercise(m,i,inline);
  const r=m.source.rows,draft=slot().calculations||={},exam=krTimed();
  const topics=[
    ['Найди общий сегмент PC1 и сервера, затем проследи обе линии через R2 к ISP. Условное обозначение e на схеме и физический ge в модели могут различаться.',
      ['Какой узел соединяет оба vESR с ISP?', 'R2','Проследи обе сети /30.'],['Какой физический порт R2 сейчас ведёт к R3?',m.ge[1],'Смотри линию E2 к R3 в меню «Порты R2». Нужен физический порт ge, не имя интерфейса CLI.']],
    ['Отдели готовые узлы от тех, где нужны команды. Определи, кто выдаёт адрес, кто отвечает за перенос роли и кому нужен маршрут по умолчанию.',
      ['Какой узел уже подключён к интернету?', 'ISP','Прочитай вводную строку условия.'],['Кто получает адрес по DHCP?', 'PC1','Найди строку с требованием об аренде.']],
    ['Внеси IPv4 с префиксом. Используй первую строку общей сети и соответствующие строки транзита. Сохрани расчёт отдельно от фактической настройки.'],
    ['Настрой профиль сервера и включи автоматическую адресацию клиента. К выдаче аренды вернись после настройки пары DHCP.',
      ['На каком узле нужен статический профиль ALT?', 'Srv-DMZ','Проверь способ получения адреса.']],
    ['Начни с каждого конца /30. Затем проверь логические интерфейсы R2 и маршрут по умолчанию.',
      ['Следующий узел R2 в сторону интернета, IPv4',r[8][3],'Нужен адрес соседа в сети ISP.']],
    ['Зоны и правила → PAT → VRRP → Track → резервирование DHCP и сессий. Сверяй текущий вывод show с условиями. Открой «Отказ R1 → R2» для моделирования переключения.',
      ['Кто должен принять VIP при потере транзита R1?', 'R3','Сравни приоритеты после срабатывания Track.'],['Номер протокола OSPF в IP','89','Посмотри условие МЭ.']],
    ['Проверь ping до соседа, затем до шлюза и адреса DNS. Успешный ICMP до DNS ещё не проверяет разрешение имён.',
      ['R2 видит ISP, но не удалённые сети. Какой префикс маршрута по умолчанию проверить?','0.0.0.0/0','Ищи маршрут с наименьшей длиной префикса.'],
      ['У R1 приоритет 150, у R3 100. На сколько минимум снизить приоритет R1, чтобы он стал строго меньше?','51','Равенства приоритетов недостаточно.']]
  ];
  if(!m.features.ha){
    topics[1][0]='Раздели исходные параметры и требования к узлам. Найди шлюз и сеть провайдера.';
    topics[1][2]=['Какой маршрутизатор соединён с провайдером?','R2','Посмотри последнюю строку таблицы.'];
    topics[3]=['Задай статические профили обоих узлов ALT. Проверь длину префикса, DNS и шлюз.',['Какой префикс у LAN, числом без /?','24','Сверь первую строку таблицы.']];
  }
  const questionsByTopic={
    fw:['На каком маршрутизаторе нужен PAT?','R1','Найди выход из LAN.'],
    ospf:['Сколько соседей OSPF должно быть у R2?','2','Посчитай внутренние транзиты.'],
    nssa:['Через какую область проходит virtual-link?','1','Нужна обычная транзитная область.'],
    bfdO:['Какой протокол использует эти сессии BFD?','OSPF','Проверь привязку на транзитах.'],
    bfdS:['Какой множитель BFD требуется на статическом пути?','5','Посмотри параметры обоих концов.'],
    vrrp:['Кто Master в штатном режиме?','R1','Сравни приоритеты.'],
    track:['Кто принимает VIP при потере транзита R1?','R3','Сравни приоритеты после отказа.'],
    ha:['Какой узел получает аренду?','PC1','Проверь способ адресации узлов LAN.'],
    dpi:['Какое приложение должно блокироваться?','youtube','Проверь группу и порядок правил.'],
    qos:['В какую очередь попадёт DSCP 46?','8','Найди карту DSCP.'],
    classes:['Какой DSCP у сервера сверх лимита?','0','Сверь действие exceed.']
  };
  topics[5]=['Отработай технологии своего варианта. '+m.source.requirements.slice(3).join(' '),...VARIANTS[m.ticket].slice(1).map(x=>questionsByTopic[x])];
  if(!m.features.track)topics[6].pop();
  topics[6][0]+=' На R1 проверь '+krDiagnostics(m.devices.find(d=>d.name==='R1')).join(', ')+'.';
  const [intro,...questions]=topics[i];
  const fields=i===2?m.rows.slice(0,9).map(([name,p],j)=>[name+' · '+p,krIP(m,j),'Проверь строку узла и префикс сети.','ip'+j]).concat([
    ['Шлюз PC1 и сервера',r[0][3],'Найди общий шлюз пары.','gw'],['Следующий узел R2 → ISP',r[8][3],'Сосед на внешней линии.','hop']]):questions;
  const answerKey=j=>fields[j][3]||'q'+i+j;
  const control=(name,j)=>'<label>'+esc(name)+' <input autocomplete="off" data-kr-answer="'+j+'" data-answer-key="'+answerKey(j)+'" value="'+esc(draft[answerKey(j)]||'')+'"></label>';
  const fieldsHtml='<div class="krFields">'+fields.map(([name],j)=>control(name,j)).join('')+'</div><p class="krFeedback" role="status">Черновик сохраняется локально.</p>';
  if(inline)inline.innerHTML=fieldsHtml;
  else dial(krSections[i]+' · '+krTitle(),'<p>'+esc(intro)+'</p>'+
    (i===1?krPaper(m.source,m.ticket):'')+
    (i===2?krOriginal(m.source):'')+
    fieldsHtml,[['К стенду']]);
  const area=inline||$('dialogBody');
  const inputs=[...area.querySelectorAll('[data-kr-answer]')];
  inputs.forEach((v,j)=>v.oninput=()=>krSaveCalculation(answerKey(j),v));
  if(exam)return;
  slot().lesson=i;save();
  const bar=inline||$('dialogBody').lastChild;
  button(bar,'Сверить',()=>{
    const faults=[];
    inputs.forEach((v,j)=>{
      const ok=v.value.trim().toLowerCase()===fields[j][1].toLowerCase();
      v.setAttribute('aria-invalid',String(!ok));if(!ok)faults.push(fields[j][2]);
    });
    area.querySelector('.krFeedback').textContent=faults.length?'Верно '+(fields.length-faults.length)+' из '+fields.length+'. '+faults[0]:'Верно. Теперь проверь это на стенде.';
  });
  if(inline)return;
  for(const name of ([[],[],[],['Srv-DMZ','PC1'],['R1','R3','R2'],['R1','R3'],['R2','PC1']][i]))
    button(bar,'Настроить '+name,()=>{$('dialog').close();pickDevice(name)});
  if(i<6)button(bar,'Далее → '+krSections[i+1],()=>{$('dialog').close();krExercise(m,i+1)});
  else button(bar,'Далее → Полная тренировка',()=>{$('dialog').close();$('commandLine').focus()});
}

function krDeviceRows(r,ge){
  return [
    ['PC1','ens19',r[1][5]],['Srv-DMZ','ens19',r[2][3]],
    ['R1','gi1/0/1',r[0][5]],['R1','gi1/0/2',r[3][3]],
    ['R3','gi1/0/1',r[1][3]],['R3','gi1/0/2',r[4][3]],
    ['R2',ge[0],r[3][5]],['R2',ge[1],r[4][5]],['R2',ge[2],r[8][5]],
    ['ISP','—',r[8][3]]
  ];
}

// Отдельный стенд для ремонта. При повторном входе не меняем неисправность.
function krRepair(m){
  if(store.krDrill!=='repair:solo:all'||krTimed())return;
  m.repair=true;
  const session=stage(m);
  if(session.preset)return;
  const candidates=[];
  for(const d of m.devices){
    const st=devstate(d,m);
    if(d.os==='ALT Linux'){
      const i=m.rows.findIndex(row=>row[0]===d.name),auto=!m.kr2&&i===0&&m.features.ha;
      const name=auto?'dhcp':'static';
      st.active=true;st.hostName=st.shellHost=d.name;st.profileName=name;
      st.pcOptions={'con-name':name,type:'ethernet',ifname:'ens19',ip4:m.kr2?m.rows[i][2]:krIP(m,i),
        gw4:m.kr2?m.rows[i][4]:m.source.rows[0][3]};
      if(!m.kr2)st.pcOptions['ipv4.dns']=m.source.dns;
      if(auto)st.pcOptions['ipv4.method']='auto';
      continue;
    }
    for(const entry of parseTree(krPlan(m,d))){
      const key=entry.key;
      st.running[key]=st.saved[key]=st.candidate[key]=true;
      if(!entry.branch&&/^(ip address |ip route |connect ip interface |ip ospf instance |ip ospf area |neighbor \S+ remote-as |ip nhrp ipsec |action permit$|enable$)/.test(entry.name))
        candidates.push({st,key});
    }
  }
  session.preset=true;
  const previous=slot().lastFault;
  const pool=candidates.filter(x=>x.key!==previous);
  // Удаление необязательного правила не всегда ломает сеть.
  // Выдаём только неисправность, которую видит текущий чекер.
  const fields=['running','candidate','saved'];
  while(pool.length){
    const [fault]=pool.splice(Math.floor(Math.random()*pool.length),1);
    for(const field of fields)delete fault.st[field][fault.key];
    krLease(m);
    if(krReport(m).some(row=>row[1]!=='✓')){
      slot().lastFault=fault.key;save();return;
    }
    for(const field of fields)fault.st[field][fault.key]=true;
  }
  krLease(m);
  session.noFault=true;save();
}
