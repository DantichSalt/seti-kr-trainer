'use strict';
// КР №2. Фото задаёт граф и WAN. Все назначения портов и остальные числа — учебные.
const K2_TOPICS=['','OSPF · eBGP HQ–PE · зоны HQ','OSPF · eBGP с двух сторон · МЭ HQ',
 'OSPF · iBGP, peer-group и RR · зоны HQ и BR','OSPF · eBGP с двух сторон · BFD · МЭ HQ',
 'OSPF · iBGP, peer-group и RR · BFD · зоны HQ и BR','Статика · GRE L3 · OSPF в GRE · зоны HQ и BR',
 'Статика · L2TPv3 · eBGP HQ–PE · QoS HQ','Статика · VTI и GRE поверх IPsec · OSPF · зоны HQ и BR',
 'Статика · IPsec по политике · eBGP HQ–PE · BFD','Статика · DMVPN, mGRE, NHRP, OSPF и IPsec'];
const K2_NODES=[['PC-HQ','pc','ALT Linux',0,0],['PC-BR','pc','ALT Linux',4,0],
 ['LAN-HQ','switch','Сегмент',0,1],['LAN-BR','switch','Сегмент',4,1],
 ['HQ','router','vESR',0,2],['HQ-PE','switch','Транзит',1,2],['PE','eco','EcoRouter',2,2],
 ['PE-BR','switch','Транзит',3,2],['BR','router','vESR',4,2],
 ['WAN','switch','К провайдеру',2,3],['ISP','pc','Преднастроен',2,4],['INTERNET','switch','Внешняя сеть',2,5]];
const K2_SITES=['HQ','PE','BR'];
const k2host=x=>x.split('/')[0];
function k2Data(seed,ticket){
  if(!Number.isInteger(seed)||seed<1||seed>4096||!Number.isInteger(ticket)||!K2_TOPICS[ticket])throw Error('Проверь вариант и номер набора (1–4096)');
  const n=seed-1,a=n>>8,c=n%256,oct=i=>(c+i)%256;
  const lan=[0,1].map(i=>n?'10.'+(32+2*a+i)+'.'+c+'.':'192.168.'+(i?30:10)+'.');
  const transit=[12,23].map(i=>'172.'+(16+a)+'.'+oct(i)+'.');
  const lo=K2_SITES.map((_,i)=>'10.'+(255-a)+'.'+c+'.'+(i+1));
  const f={under:ticket<=5,rr:[3,5].includes(ticket),bgp:ticket<=5||[7,9].includes(ticket),
    dual:[2,3,4,5].includes(ticket),fw:[2,4].includes(ticket),bfdO:ticket===4,bfdB:[5,9].includes(ticket),
    gre:[6,8].includes(ticket),l2:ticket===7,vti:ticket===8,policy:ticket===9,dm:ticket===10};
  const d={kr2:true,seed,ticket,f,lo,lan:lan.map(p=>p+'0/24'),wan:'10.10.10.2/24',isp:'10.10.10.1',
    zones:ticket<=8&&ticket!==7?(ticket<=2||ticket===4?['HQ']:['HQ','BR']):[],rows:[],segments:[]};
  const row=(name,port,ip,segment,next='',tag='')=>d.rows.push([name,port,ip,segment,next,tag]);
  const pe=i=>f.dm?'gi1/0/'+(i+1):'ge'+i;
  const host=10+n%180;
  row('PC-HQ','ens19',lan[0]+host+'/24','LAN-HQ',lan[0]+'1','96:C8');
  row('PC-BR','ens19',lan[1]+host+'/24','LAN-BR',lan[1]+'1','90:14');
  row('HQ','gi1/0/1',lan[0]+'1/24','LAN-HQ','','30:10');
  row('HQ','gi1/0/2',transit[0]+'1/30','HQ-PE',transit[0]+'2','30:11');
  row('BR','gi1/0/1',lan[1]+'1/24','LAN-BR','','63:10');
  row('BR','gi1/0/2',transit[1]+'2/30','PE-BR',transit[1]+'1','63:11');
  row('PE',pe(0),transit[0]+'2/30','HQ-PE',transit[0]+'1','F1:5E');
  row('PE',pe(1),transit[1]+'1/30','PE-BR',transit[1]+'2','D0:09');
  row('PE',pe(2),d.wan,'WAN',d.isp,'E0:36');
  row('ISP','WAN',d.isp+'/24','WAN','','0B:AB');
  d.ip=d.rows.map(r=>k2host(r[2]));
  K2_SITES.forEach((name,i)=>row(name,i===1&&!f.dm?'loopback.1':'lo1',lo[i]+'/32','Loopback'));
  if(f.bgp){
    const base=64512+(n%330)*3;
    d.as=f.rr?[base,base,base]:[base,base+1,...(f.dual?[base+2]:[])];
    d.peers=f.dual?[0,2]:[0];
  }
  if(f.under||f.gre||f.dm)d.area='0.0.0.0';
  if(f.bfdO||f.bfdB)d.bfd={ms:300+100*(n%4),mult:3+n%3};
  if(f.gre||f.l2||f.dm){
    const net='10.'+((f.l2?112:f.dm?128:96)+a)+'.'+c+'.';
    d.overlay=[net+'1',net+'2',...(f.dm?[net+'3']:[])];
    d.overlay.forEach((v,i)=>row((f.dm?['PE','HQ','BR']:['HQ','BR'])[i],f.l2?'bridge 20':'gre1',v+(f.dm?'/29':'/30'),f.l2?'L2TPv3':f.dm?'mGRE':'GRE'));
  }
  if(f.gre)d.greKey=1000+n;
  if(f.l2){d.sid=[100+n,5100+n];d.port=519;d.qos={out:5000+n%5*1000,in:3000+n%4*500,dscp:46,queue:8}}
  if(f.vti){
    d.vti=[1,2].map(i=>'10.'+(144+a)+'.'+c+'.'+i);
    d.vti.forEach((v,i)=>row(i?'BR':'HQ','vti1',v+'/30','VTI'));
  }
  if(f.dm)d.nhrp={hub:lo[1],hold:300+60*(n%4),auth:'N'+String(seed).padStart(4,'0')+'LAB'};
  if(f.vti||f.policy||f.dm)d.crypto={psk:'Lab'+ticket+'Seed'+seed+'Demo',dh:14,hash:'sha2-256',cipher:'aes256'};
  for(const [, ,ip,segment] of d.rows){
    const net=networkOf(ip);
    if(!d.segments.some(r=>r[1]===net))d.segments.push([segment,net]);
  }
  const ips=d.rows.map(r=>k2host(r[2]));
  if(new Set(ips).size!==ips.length||d.rows.some(([, ,ip,,gw])=>!cidrOK(ip)||gw&&(!inSubnet(gw,ip)||!ips.includes(gw)))||
    d.segments.some(([,x],i)=>d.segments.slice(i+1).some(([,y])=>inSubnet(k2host(x),y)||inSubnet(k2host(y),x))))throw Error('Конфликт сетей набора');
  return d;
}
function k2Module(d){
  const nodes=K2_NODES.map(n=>n[0]==='PE'&&d.f.dm?['PE','router','vESR · Hub',2,2]:n);
  const links=d.rows.slice(0,10).map(([name,p,,seg])=>[name,p,seg,'L2']);
  links.push(['ISP','INTERNET','INTERNET','L2']);
  const ids=nodes.map(n=>n[0]);
  const devices=['PC-HQ','PC-BR',...K2_SITES].map(n=>{
    const pc=n.startsWith('PC'),eco=n==='PE'&&!d.f.dm;
    return workstation(n,pc?'ALT Linux':eco?'EcoRouter':'Eltex vESR','',pc?['hostnamectl set-hostname '+n,nm('IP/префикс','шлюз'),'nmcli con up static']:[],[],'',{free:true});
  });
  const m={kr2:true,source:d,ticket:d.ticket,id:'source',title:krTitle(),free:true,devices,links,rows:d.rows,ge:[],features:{},
    diagram:{nodes,edges:links.map(([u,,v])=>[ids.indexOf(u),ids.indexOf(v),''])},grammar:{},plans:{}};
  for(const device of devices){
    const plan=m.plans[device.name]=k2Build(d,device);
    (m.grammar[device.os]||=[]).push(...parseTree(plan.tree));
  }
  if(store.view==='source'&&store.krCourse===2)k2Drill(m);
  return m;
}

function k2Build(s,d){
  const {f,rows,ip,lo,lan,overlay:o,bfd,crypto:sec}=s,n=d.name,pe=n==='PE',eco=d.os==='EcoRouter';
  const i=K2_SITES.indexOf(n),side=i===0?0:1,far=1-side,local=ip[3+2*side],remote=ip[3+2*far],via=ip[6+side];
  const groups=[],checks=[],tree=[];
  function part(key,title,why,verify,...commands){
    const block=commands.filter(Boolean);
    groups.push({key,title,why,verify,block,entries:parseTree(block)});
    tree.push(...block);
    if(verify&&!checks.includes(verify))checks.push(verify);
  }
  if(i<0){
    const j=n==='PC-HQ'?0:1;
    part('addr','Профиль '+n+' · ens19','Из строки '+(j+1)+' возьми адрес с префиксом. Шлюз — LAN-порт своего маршрутизатора. Активация профиля устанавливает локальный маршрут.','nmcli device show ens19',
      'hostnamectl set-hostname '+n,nm(rows[j][2],rows[j][4]),'nmcli con up static');
    checks.push('ip route','ping -c 4 '+rows[j][4],'ping -c 4 '+ip[1-j]);
    return {tree,groups,checks};
  }
  const zone=s.zones.includes(n),proto=(id,p,...rest)=>rule(id,'match protocol '+p,...rest,'action permit');
  const port=(j,role,...more)=>gi('1/0/'+j,'ip address '+rows[role][2],...more);
  part('addr','Имя, Loopback и физические порты',eco?
    'На PE геометрия схемы определяет сторону. ge0 смотрит на HQ, ge1 на BR, ge2 на ISP. Untagged service-instance связывает физический порт с e0, e1 или e2. Адрес живёт на логическом интерфейсе.':
    pe?'Порты 1, 2 и 3 ведут к HQ, BR и ISP. Loopback PE даёт единый адрес Hub, доступный с обеих сторон.':
    'gi1/0/1 смотрит в LAN, gi1/0/2 — на PE. На /30 есть ровно два хоста. Не назначай себе адрес соседа. Loopback /32 идентифицирует узел независимо от состояния LAN.',
    'show running-config','hostname '+n,b(eco?'interface loopback.1':'interface loopback 1','ip address '+lo[i]+'/32'),
    ...(eco?[0,1,2].flatMap(j=>[b('interface e'+j,'ip address '+rows[j+6][2]),
      b('port ge'+j,b('service-instance ge'+j+'/e'+j,'encapsulation untagged','connect ip interface e'+j))]):
      pe?[1,2,3].map(j=>port(j,j+5,'ip firewall disable')):
      [port(1,2+2*side,...(zone?[]:['ip firewall disable'])),port(2,3+2*side,...(zone?[]:['ip firewall disable']))]));
  if(zone){
    const ctrl=[proto(10,'icmp')];
    if(f.under||f.gre)ctrl.push(proto(20,'ospf'));
    if(f.under)ctrl.push(proto(30,'tcp'));
    if(f.gre)ctrl.push(proto(40,'gre'));
    if(f.vti)ctrl.push(proto(50,'esp'));
    if(f.bfdO||f.bfdB||f.vti)ctrl.push(proto(60,'udp','match destination-port object-group CTRL'));
    part('zones','Зоны LAN и WAN, доступ к self','Зона self обозначает сам '+n+'. Разреши ему отвечать на ICMP и принимать служебный трафик. Входящий транзит через маршрутизатор оценивается другой парой зон.','show running-config',
      z('LAN'),z('WAN'),...(f.bfdO||f.bfdB||f.vti?[b('object-group service CTRL',...(f.vti?['port-range 500','port-range 4500']:['port-range '+(f.bfdO?3784:4784)]))]:[]),
      zonePort(1,'LAN'),zonePort(2,'WAN'),zp('LAN','self',proto(10,'icmp')),zp('WAN','self',...ctrl));
    part('fw',f.fw?'Фильтрация ICMP по источнику':'Проход между зонами',
      'Разреши пинг между площадками. Для LAN → WAN источник — локальная подсеть, для обратного направления — сеть второй площадки. '+(f.fw?'Остальное не разрешай.':'Правила активируются после применения.'),
      'show running-config',zp('LAN','WAN',proto(10,'icmp',...(f.fw?['match source-address prefix '+lan[side]]:[]))),
      zp('WAN','LAN',proto(10,'icmp',...(f.fw?['match source-address prefix '+lan[far]]:[]))));
  }
  function zonePort(j,name){return gi('1/0/'+j,'security-zone '+name,'no ip firewall disable')}
  const routes=[];
  if(pe)routes.push('ip route 0.0.0.0/0 '+s.isp);
  else if(!f.under){
    routes.push('ip route '+remote+'/32 '+via);
    if(f.dm||side===0&&f.bgp)routes.push('ip route '+lo[1]+'/32 '+via);
    if(f.policy)routes.push('ip route '+lan[far]+' '+via);
  }else if(!f.dual&&side===1)routes.push('ip route 0.0.0.0/0 '+via);
  if(pe&&!f.under&&f.bgp)routes.push('ip route '+lo[0]+'/32 '+ip[3]);
  if(routes.length)part('static','Статические маршруты',pe?'ISP находится в сети WAN. Для связи с самим ISP хватает подключённой сети. Для остальных направлений без более точного маршрута нужен default через ISP.'+
    (!f.under&&f.bgp?' Отдельный маршрут до /32 HQ обеспечивает обратный путь для BGP.':''):
    f.under?'BR получает маршрут по умолчанию через соседний адрес PE на участке PE-BR. Сеть LAN-BR объявляется в OSPF для обратного пути.':
    'Транспорт должен работать ещё до появления туннеля. Для удалённой точки выбери физического соседа PE на том же /30. Никогда не направляй внешний адрес туннеля внутрь него.','show ip route',...routes);
  const ospfIf=['ip ospf instance 1','ip ospf area '+s.area,'ip ospf'];
  if(f.under||f.dm||!pe&&f.gre){
    const ospf=eco?[b('router ospf 1','ospf router-id '+lo[i],...[6,7,11].map(j=>'network '+networkOf(rows[j][2])+' area '+s.area))]:
      [b('router ospf 1','router-id '+lo[i],b('area '+s.area,'enable'),'enable'),
        ...(f.under?[gi('1/0/2',...ospfIf),b('interface loopback 1',...ospfIf)]:[]),
        ...(!pe&&(!f.under||!f.dual&&side===1)?[gi('1/0/1',...ospfIf)]:[])];
    part('ospf','OSPF 1 · '+(f.under?'транспорт':'внутри туннеля'),f.under?
      'В общей области объяви транзиты и loopback. У каждого узла собственный Router ID. Без маршрутов до /32 BGP не сможет установить TCP-сеанс.':
      'Сначала создай процесс и область, затем присоедини туннель. Сосед появится только после настройки второго конца. Внутренние сети распространяются внутри туннеля.',
      eco?'show ip ospf neighbor':'show ip ospf neighbors',...ospf);
  }
  if(f.bfdO)part('bfd','BFD для OSPF','Одна сессия на каждый соседний транзит, UDP 3784. На PE включи привязку к OSPF, на краю включи BFD на порту к PE.',''+(eco?'show bfd session detail':'show bfd neighbors'),
    ...(eco?[0,1].map(j=>b('interface e'+j,'bfd interval '+bfd.ms+' minrx '+bfd.ms+' multiplier '+bfd.mult)).concat(b('router ospf 1','bfd all-interfaces')):
      [gi('1/0/2','ip bfd min-tx-interval '+bfd.ms,'ip bfd min-rx-interval '+bfd.ms,'ip bfd multiplier '+bfd.mult,'ip ospf bfd-enable')]));
  if(f.bgp&&(pe||s.peers.includes(i))){
    if(f.bfdB&&!eco)part('bfdTimers','Таймеры BFD для BGP',
      'В этом задании заданы явные интервалы для multihop между loopback. Установи их глобально на vESR. Значения по умолчанию зависят от модели. На PE параметры задаются для конкретного соседа.',
      'show bfd neighbors','ip bfd min-tx-interval '+bfd.ms,'ip bfd min-rx-interval '+bfd.ms,'ip bfd multiplier '+bfd.mult);
    const af='address-family ipv4 unicast',as=s.as;
    const neighbors=f.rr?['neighbor CLIENTS peer-group','neighbor CLIENTS remote-as '+as[1],'neighbor CLIENTS update-source loopback.1',
      'bgp cluster-id 1','bgp client-to-client reflection','neighbor CLIENTS route-reflector-client',
      ...s.peers.map(j=>'neighbor '+lo[j]+' peer-group CLIENTS'),
      ...(f.bfdB?s.peers.map(j=>'neighbor '+lo[j]+' fall-over bfd multihop'):[])]:
      s.peers.flatMap(j=>['remote-as '+as[j],'update-source loopback.1','ebgp-multihop 2',...(f.bfdB?['fall-over bfd multihop']:[])].map(x=>'neighbor '+lo[j]+' '+x));
    part('bgp',f.rr?'iBGP · '+(pe?'RR и группа CLIENTS':'клиент RR'):'eBGP через Loopback',
      (f.rr?'Одна AS для всех. PE отражает маршруты между клиентами, а не требует полного графа сессий.':'Разные AS. Источник TCP — loopback. Увеличь TTL до 2 для соседства через /32.')+
      ' Сначала проверь достижимость /32 соседа, затем Established и отдельно изученные префиксы.',eco?'show ip bgp summary':'show bgp neighbors',
      ...(eco?[...(f.bfdB?s.peers.map(j=>'bfd multihop-peer '+lo[j]+' interval '+bfd.ms+' minrx '+bfd.ms+' multiplier '+bfd.mult):[]),
        b('router bgp '+as[1],'bgp router-id '+lo[1],...neighbors,b(af,...s.peers.map(j=>'neighbor '+lo[j]+' activate'),...(!f.dual?['network 10.10.10.0/24']:[])))]:
        [b('router bgp '+as[i],'router-id '+lo[i],b(af,'network '+lan[side]),b('neighbor '+lo[1],'remote-as '+as[1],'update-source loopback 1',
          ...(!f.rr?['ebgp-multihop 2']:[]),...(f.bfdB?['fall-over bfd']:[]),b(af,'enable'),'enable'),'enable')]));
    checks.push(eco?'show ip bgp':'show bgp ipv4 unicast');
    if(f.bfdB&&eco)checks.push('show bfd session detail');
  }
  if(f.l2&&!pe){
    part('l2','Мост 20 и L2TPv3','Мост завершает виртуальную Ethernet-линию. IP ставится на bridge. Local session-id одного конца должен стать remote session-id другого. Шлюз удалённой LAN — сосед по мосту.','show tunnels status l2tpv3 1',
      b('bridge 20','mac-address 02:00:00:0'+(side+1)+':00:20','ip address '+o[side]+'/30','ip firewall disable','enable'),
      b('tunnel l2tpv3 1','local address '+local,'remote address '+remote,'protocol udp','local port '+s.port,'remote port '+s.port,
        'local session-id '+s.sid[side],'remote session-id '+s.sid[far],'bridge-group 20','enable'),'ip route '+lan[far]+' '+o[far]);
    if(!side)part('qos','QoS на HQ','DSCP 46 отправь в очередь 8. С точки зрения WAN traffic-shape ограничивает исходящую скорость, rate-limit — входящую. Значения в кбит/с.','show running-config',
      'qos trust dscp','qos map dscp-queue 46 to 8','priority-queue out num-of-queues 1',gi('1/0/1','qos enable'),
      gi('1/0/2','qos enable','traffic-shape '+s.qos.out,'rate-limit '+s.qos.in));
  }
  if(s.qos&&n==='HQ')checks.push('show qos map dscp-queue','show qos interface shapers gigabitethernet 1/0/2');
  if(f.vti&&!pe)part('vti','Маршрутный интерфейс VTI','Внешние адреса лежат на физических портах. Внутри — отдельный /30 для пары концов GRE.','show tunnels status vti 1',
    b('tunnel vti 1','local address '+local,'remote address '+remote,'ip address '+s.vti[side]+'/30','ip firewall disable','enable'));
  if(sec&&(!pe||f.dm)){
    const outer=pe?lo[1]:local;
    const bind=f.vti?['mode route-based','mobike disable','bind-interface vti 1']:
      ['local address '+outer,'local network '+(f.dm?outer+'/32 protocol gre':lan[side]),
       'remote address '+(f.dm?pe?'any':lo[1]:remote),'remote network '+(f.dm?pe?'any':lo[1]+'/32 protocol gre':lan[far]),'mode policy-based'];
    part('ike','IKEv2 · согласование ключей','На концах должны совпадать алгоритмы и учебный PSK. '+(f.vti?'Привяжи шлюз к VTI.':f.dm?'Hub принимает динамические адреса, Spoke указывает NBMA хаба.':'Локальная сеть HQ становится удалённой сетью BR. Селекторы должны быть зеркальными.'),'show security ike gateway',
      b('security ike proposal IKE','authentication algorithm '+sec.hash,'encryption algorithm '+sec.cipher,'dh-group '+sec.dh),
      b('security ike policy AUTH','pre-shared-key ascii-text '+sec.psk,'proposal IKE'),
      b('security ike gateway PEER','ike-policy AUTH','version v2-only',...bind));
    part('esp','IPsec · ESP','Предложение определяет защиту данных. Политика связывает его с VPN. '+(f.dm?'Защищай GRE транспортным режимом.':'Туннельный режим защищает внутренний IP-пакет.'),'show security ipsec vpn status',
      b('security ipsec proposal ESP','protocol esp','authentication algorithm '+sec.hash,'encryption algorithm '+sec.cipher),
      b('security ipsec policy DATA','proposal ESP'),
      b('security ipsec vpn VPN','mode ike','type '+(f.dm?'transport':'tunnel'),'ike establish-tunnel route','ike gateway PEER','ike ipsec-policy DATA','enable'));
  }
  if(f.gre&&!pe)part('gre','GRE L3 и OSPF','Внешний заголовок использует '+(f.vti?'адреса VTI':'транзитные адреса')+'. Внутренний /30 служит для OSPF. Одинаковый GRE key отличает поток, но не шифрует его.','show tunnels status gre 1',
    b('tunnel gre 1','mode ip','local address '+(f.vti?s.vti[side]:local),'remote address '+(f.vti?s.vti[far]:remote),
      'ip address '+o[side]+'/30','key '+s.greKey,'security-zone WAN','no ip firewall disable',...ospfIf,'enable'));
  if(f.dm)part('dm','mGRE и NHRP · '+(pe?'Hub':'Spoke'),'Узел '+(pe?'PE принимает регистрации и рассылает multicast.':'сопоставляет внутренний адрес PE с внешним и регистрируется на NHS.')+' OSPF выбирает PE как DR.','show ip nhrp peers',
    b('tunnel gre 1','multipoint','local address '+(pe?lo[1]:local),'ip address '+o[pe?0:side+1]+'/29','ip firewall disable',
      'ip ospf instance 1','ip ospf area '+s.area,'ip ospf network broadcast','ip ospf priority '+(pe?255:0),'ip ospf',
      'ip nhrp authentication '+s.nhrp.auth,...(pe?['ip nhrp multicast dynamic','ip nhrp redirect']:['ip nhrp holding-time '+s.nhrp.hold,
        'ip nhrp map '+o[0]+' '+lo[1],'ip nhrp nhs '+o[0],'ip nhrp multicast nhs','ip nhrp shortcut']),
      'ip nhrp enable','ip nhrp ipsec VPN '+(pe?'dynamic':'static'),'enable'));
  if(f.dm&&!pe)part('shortcut','IPsec · прямой путь между Spoke',
    'Статическая привязка ведёт на Hub. Для неизвестного заранее Spoke нужен второй профиль с динамическим адресом. Наличие профиля не доказывает, что прямая SA уже создана.','show security ipsec vpn status',
    b('security ike gateway DIRECT','ike-policy AUTH','version v2-only','local address '+local,
      'local network '+local+'/32 protocol gre','remote address any','remote network any','mode policy-based'),
    b('security ipsec vpn SPOKES','mode ike','type transport','ike establish-tunnel route','ike gateway DIRECT','ike ipsec-policy DATA','enable'),
    b('tunnel gre 1','ip nhrp ipsec SPOKES dynamic'));
  if(f.under||f.bgp&&n!=='BR'||f.dm&&!pe)checks.push('ping '+lo[pe?0:1]);
  if(o&&(!pe||f.dm))checks.push('ping '+o[f.dm?(pe?1:0):far]);
  if(!checks.includes('show ip route'))checks.push('show ip route');
  checks.push('ping '+(pe?s.isp:via));
  return {tree,groups,checks};
}

function k2Actual(m,n,p){
  if(n==='ISP')return p==='WAN'?m.source.isp+'/24':'';
  const dev=m.devices.find(d=>d.name===n);
  if(!dev)return '';
  const running=devstate(dev).running;
  const iface=p==='lo1'?'loopback 1':p;
  const ip=freeAddresses(dev).find(a=>a.port===iface)?.ip;
  if(ip)return ip;
  const key=p.replace(/^(gre|vti)1$/,'tunnel $1 1');
  if(running[key+'|shutdown'])return '';
  return Object.keys(running).find(x=>x.startsWith(key+'|ip address '))?.split(' ').at(-1)||'';
}
// Сравниваем ссылки на объекты, а не произвольное локальное имя.
function k2Comparable(m,d,cfg){
  let keys=Object.keys(krComparable(cfg));
  const canonical=[
    [/^router bgp \d+\|neighbor (\S+) peer-group$/,'CLIENTS'],
    [/^object-group service (\S+)$/,'CTRL'],
    [/^security ike proposal (\S+)$/,'IKE'],
    [/^security ike policy (\S+)$/,'AUTH'],
    [/^security ike gateway (\S+)$/,'PEER'],
    [/^security ipsec proposal (\S+)$/,'ESP'],
    [/^security ipsec policy (\S+)$/,'DATA'],
    [/^security ipsec vpn (\S+)$/,'VPN']
  ];
  for(const [pattern,name] of canonical){
    const matches=keys.map(k=>k.match(pattern)?.[1]).filter(Boolean);
    if(matches.length!==1||matches[0]===name)continue;
    const alias=matches[0];
    if(keys.some(k=>k.split(/[ |]/).includes(name)))continue;
    keys=keys.map(k=>k.split(/([ |])/).map(word=>word===alias?name:word).join(''));
  }
  // Прежние сохранения задавали BFD на группе. Учитываем её только у членов этой группы.
  if(d.name==='PE'&&m.source.f.bfdB&&m.source.f.rr){
    const base='router bgp '+m.source.as[1]+'|neighbor ';
    if(keys.includes(base+'CLIENTS fall-over bfd multihop')){
      for(const j of m.source.peers){
        const peer=base+m.source.lo[j];
        if(keys.includes(peer+' peer-group CLIENTS'))keys.push(peer+' fall-over bfd multihop');
      }
    }
  }
  const lo=m.source.lo[K2_SITES.indexOf(d.name)];
  return Object.fromEntries(keys.map(k=>{
    if(k.endsWith('update-source '+lo))k=k.slice(0,-lo.length)+(d.os==='EcoRouter'?'loopback.1':'loopback 1');
    return [k.replace('|ip ospf area 0|','|ip ospf area 0.0.0.0|').replace(/\|ip ospf area 0$/,'|ip ospf area 0.0.0.0'),true];
  }));
}
function k2Satisfied(g,run){
  const rules=new Map();
  for(const e of g.entries){
    const rule=e.key.match(/^(security zone-pair [^|]+\|rule )\d+/);
    if(rule){
      if(rules.has(rule[0]))continue;
      const needs=g.entries.filter(a=>a.key.startsWith(rule[0]+'|')).map(a=>a.key.slice(rule[0].length));
      const match=Object.keys(run).find(key=>key.startsWith(rule[1])&&/\d+$/.test(key.slice(rule[1].length))&&!key.slice(rule[1].length).includes('|')&&
        needs.every(v=>run[key+v])&&Object.keys(run).filter(k=>k.startsWith(key+'|')).length===needs.length);
      if(!match)return false;
      rules.set(rule[0],match);
    }else if(!run[e.key]||run[e.key+'|shutdown'])return false;
  }
  return true;
}
function k2State(m){
  const {f,rows,ip}=m.source,local={},steps={},cfg={};
  const addr=rows.map(([n,p,c])=>k2Actual(m,n,p)===c);
  for(const d of m.devices){
    const n=d.name,s=devstate(d),pc=d.os==='ALT Linux',j=n==='PC-HQ'?0:1;
    const run=cfg[n]=k2Comparable(m,d,s.running);
    const groups=local[n]={},list=steps[n]=[];
    for(const g of m.plans[n].groups){
      const ok=pc?addr[j]&&s.hostName?.toLowerCase()===n.toLowerCase()&&s.pcOptions?.gw4===rows[j][4]:
        k2Satisfied(g,run)&&
        (g.key!=='addr'||rows.every(([u,,,seg],i)=>n!==u||i>=13||addr[i]));
      groups[g.key]=ok;
      list.push({name:g.title,origin:'',ok,why:g.why+' Проверка — '+g.verify});
    }
    if(!pc)list.push({name:'Сохранить применённые настройки',origin:'',ok:!!Object.keys(run).length&&!s.pending&&krSameConfig(s.saved,s.running)&&krSameConfig(s.running,s.candidate),why:'Сравни рабочую и сохранённую конфигурацию.'});
  }
  const both=['HQ','BR'],ok=(n,k)=>local[n][k]!==false,all=k=>K2_SITES.every(n=>ok(n,k));
  const links=both.map((n,j)=>addr[3+2*j]&&addr[6+j]);
  // Для ping своего шлюза проверяем LAN → self независимо от политики WAN.
  const localLans=both.map((n,j)=>{
    if(!addr[j]||!addr[2+2*j])return false;
    const zones=m.plans[n].groups.find(g=>g.key==='zones');
    return !zones||k2Satisfied({entries:zones.entries.filter(e=>
      /^(security zone LAN$|interface gigabitethernet 1\/0\/1(?:\||$)|security zone-pair LAN self(?:\||$))/.test(e.key))},cfg[n]);
  });
  const lans=localLans.map((up,j)=>up&&devstate(m.devices[j]).pcOptions?.gw4===ip[2+2*j]);
  // У каждого транзита своё соседство. Наличие сессии ещё не означает обмен префиксами.
  const s=m.source;
  const transit=links.every(Boolean)&&both.every(n=>ok(n,'zones'));
  const ospfLinks=both.map((n,j)=>!!(f.under&&links[j]&&ok(n,'zones')&&
    m.plans[n].groups.find(g=>g.key==='ospf').entries.every(({key})=>
      key.startsWith('interface loopback')||key.startsWith('interface gigabitethernet 1/0/1')||cfg[n][key])&&
    cfg.PE['router ospf 1']&&cfg.PE['router ospf 1|ospf router-id '+s.lo[1]]&&
    cfg.PE['router ospf 1|network '+networkOf(rows[6+j][2])+' area '+s.area]));
  const ospf=ospfLinks.every(Boolean);
  const transport=f.under?ospf:transit&&both.every((n,j)=>cfg[n]['ip route '+ip[5-2*j]+'/32 '+ip[6+j]]);
  const loAdvertised=K2_SITES.map((n,i)=>!!(f.under&&addr[10+i]&&(n==='PE'?
    cfg.PE['router ospf 1|network '+s.lo[1]+'/32 area '+s.area]:
    m.plans[n].groups.find(g=>g.key==='ospf').entries.filter(e=>e.key.startsWith('interface loopback')).every(e=>cfg[n][e.key]))));
  const ospfPath=(a,b)=>ospfLinks.slice(Math.min(a,b),Math.max(a,b)).every(Boolean);
  const session=(n,j)=>m.plans[n].groups.find(g=>g.key==='bgp').entries.every(({key})=>{
    if(/bfd |fall-over bfd|\|network |route-reflector-client|client-to-client/.test(key))return true;
    const remote=key.match(/\|neighbor ([\d.]+)(?: |\|)/)?.[1];
    if(n==='PE'&&remote&&remote!==s.lo[j])return true;
    return !!cfg[n][key];
  });
  const bgpLinks=both.map((n,j)=>!!(s.peers?.includes(2*j)&&links[j]&&addr[10+2*j]&&addr[11]&&
    ok(n,'zones')&&session(n,2*j)&&session('PE',2*j)&&
    (f.under?ospfLinks[j]&&loAdvertised[j*2]&&loAdvertised[1]:
      cfg[n]['ip route '+s.lo[1]+'/32 '+ip[6+j]]&&cfg.PE['ip route '+s.lo[j*2]+'/32 '+ip[3+j*2]])));
  const bgp=f.bgp&&s.peers.every(j=>bgpLinks[j/2]);
  const network=(i,prefix)=>!!cfg[K2_SITES[i]]['router bgp '+s.as[i]+'|address-family ipv4 unicast|network '+prefix];
  const reflect=!f.rr||['bgp client-to-client reflection','neighbor CLIENTS route-reflector-client'].every(x=>cfg.PE['router bgp '+s.as[1]+'|'+x]);
  const lanOrigin=s.lan.map((v,j)=>!!(s.peers?.includes(2*j)&&addr[2+2*j]&&network(2*j,v)));
  const wanOrigin=!!(f.bgp&&!f.dual&&addr[8]&&network(1,networkOf(s.wan)));
  const learnsLan=(i,j)=>lanOrigin[j]&&bgpLinks[j]&&(i===1||i!==2*j&&reflect&&bgpLinks[i/2]);
  const announced=bgp&&reflect&&s.peers.every(j=>lanOrigin[j/2]);
  const bfdLinks=both.map((n,j)=>{
    if(f.bfdO)return !!(ospfLinks[j]&&ok(n,'bfd')&&cfg.PE['router ospf 1|bfd all-interfaces']&&
      m.plans.PE.groups.find(g=>g.key==='bfd').entries.filter(e=>e.key.startsWith('interface e'+j+'|')).every(e=>cfg.PE[e.key]));
    if(!f.bfdB||!bgpLinks[j])return false;
    return [n,'PE'].every(u=>m.plans[u].groups.find(g=>g.key==='bgp').entries
      .filter(e=>u==='PE'?e.key.includes('|neighbor '+s.lo[2*j]+' fall-over bfd')||e.key.startsWith('bfd multihop-peer '+s.lo[2*j]+' '):e.key.endsWith('|fall-over bfd')).every(e=>cfg[u][e.key]));
  });
  const bfd=f.bfdO?bfdLinks.every(Boolean):f.bfdB&&s.peers.every(j=>bfdLinks[j/2]);
  const ike=!!m.source.crypto&&transport&&all('ike')&&all('vti')&&(!f.dm||addr[11]&&both.every(n=>ok(n,'static')));
  const esp=ike&&all('esp');
  // OSPF использует готовый туннель. Отсутствие Hello не отключает связность его концов.
  const key=f.dm?'dm':'gre';
  const tunnelReady=(f.gre||f.dm)&&K2_SITES.every(n=>{
    if(ok(n,key))return true;
    const g=m.plans[n].groups.find(g=>g.key===key);
    return k2Satisfied({entries:g.entries.filter(e=>!e.key.includes('|ip ospf'))},cfg[n]);
  });
  const overlay=transport&&(f.l2?all('l2'):tunnelReady&&(!(f.vti||f.dm)||esp));
  const adj=ospf||!f.l2&&overlay&&all(key)&&all('ospf');
  const across=transport&&all('fw')&&(f.under?adj&&announced&&(f.dual||ok('BR','static')&&ok('BR','ospf')):f.l2?overlay:f.policy?esp&&both.every(n=>ok(n,'static')):adj);
  return {local,steps,addr,localLans,lans,links,bfdLinks,transport,adj,ospfLinks,ospfPath,loAdvertised,bgpLinks,lanOrigin,wanOrigin,learnsLan,bgp,announced,bfd,ike,esp,overlay,across,end:across&&lans.every(Boolean)};
}
function k2Report(m){
  const k=k2State(m),f=m.source.f,out=[];
  const add=(what,ok,why)=>out.push([what,ok?'✓':'—',ok?'Выполнено':why]);
  for(const [name,list] of Object.entries(k.steps))for(const s of list)add(name+' · '+s.name,s.ok,s.why);
  // Default проверяет группа static на PE. Непосредственному соседу он не нужен.
  add('PE ↔ ISP',k.addr[8],'Сверь порт WAN и адрес PE с префиксом. ISP находится в этой же сети.');
  add('HQ ↔ PE ↔ BR',k.transport,'Проверь оба /30, доступ к self и обратный маршрут.');
  if(f.bgp)add(f.rr?'iBGP и отражение префиксов':'eBGP по loopback',k.bgp,'Проверь /32 в обе стороны, AS, источник и активацию IPv4.');
  if(f.bgp)add(f.dual?'Обмен префиксами LAN':'Обмен префиксами LAN-HQ и WAN',k.announced&&(f.dual||k.wanOrigin),'Сессия может быть установлена без анонсов. Проверь локальный маршрут, network и отражение на RR.');
  if(f.bfdO||f.bfdB)add('BFD и клиент',k.bfd,'Проверь оба конца и привязку протокола к BFD.');
  if(m.source.crypto){
    add('IKE · готовность',k.ike,'Проверь транспорт, адреса сторон, PSK и набор алгоритмов.');
    add('IPsec · готовность',k.esp,'Сверь ESP, режим и связь VPN с политикой.');
  }
  if(f.dm)add('Профили Spoke ↔ Spoke',k.overlay&&k.local.HQ.shortcut&&k.local.BR.shortcut,'Сверь второй IKE-шлюз и динамическую привязку. Фактическое создание прямой SA модель не измеряет.');
  if(m.source.overlay)add(f.l2?'L2TPv3 и мост':f.dm?'NHRP и mGRE':'GRE',k.overlay,'Проверь транспорт и симметрию параметров туннеля.');
  if(m.source.area)add('OSPF · соседство',k.adj,'Проверь область и интерфейс, по которому идут Hello.');
  add('PC-HQ ↔ PC-BR',k.end,'Начни с локальных шлюзов. Проверь маршруты обратно и межзонные правила.');
  return out;
}
// Внешняя сеть PE переносит инкапсулированные пакеты. Внутренние адреса
// принадлежат концам конкретной логической линии, в DMVPN сюда входит и Hub.
function k2TunnelProbe(m,k,name,index){
  const seg=m.rows[index]?.[3];
  if(!['VTI','GRE','mGRE','L2TPv3'].includes(seg))return null;
  const member=m.rows.some(row=>row[0]===name&&row[3]===seg);
  return {seg,member,ready:member&&(seg==='VTI'?k.esp:k.overlay)};
}
function k2Ping(m,d,ip,record){
  const k=k2State(m),s=m.source,n=d.name,r=m.rows.findIndex(([u,p])=>k2host(k2Actual(m,u,p))===ip);
  const to=m.rows[r]?.[0],line=['PC-HQ','HQ','PE','BR','PC-BR'];
  const tunnel=k2TunnelProbe(m,k,n,r);
  let a=line.indexOf(n),b=line.indexOf(to),nodes=[n],ok=false;
  if(n===to)ok=true;
  else if(to==='ISP'){ok=n==='PE'&&k.addr[8];nodes.push('ISP')}
  else if(b>=0){
    nodes=line.slice(Math.min(a,b),Math.max(a,b)+1);
    if(a>b)nodes.reverse();
    const l=Math.min(a,b),h=Math.max(a,b);
    // В своей подсети ПК обращается к соседу напрямую, даже при неверном шлюзе.
    const lan=(l===0&&h===1&&(r===0||r===2))||(l===3&&h===4&&(r===1||r===4))?k.localLans:k.lans;
    ok=[lan[0],k.links[0],k.links[1],lan[1]].slice(l,h).every(Boolean);
    if(tunnel)ok=ok&&tunnel.ready;
    else if(s.f.under&&r>=10&&r<13&&a>=1&&a<=3)ok=ok&&k.ospfPath(a-1,b-1)&&k.loAdvertised[b-1];
    else if(l<2&&h>2)ok=ok&&([3,5].includes(r)?k.transport:k.across);
    else if(r>=10)ok=ok&&(s.f.under?k.adj:
      s.f.dm?to==='PE'&&k.local[n].static:k.local[n].static&&k.local[to].static);
    else if(h-l>1)ok=false;
    else if((n==='PE'&&![3,5].includes(r))||(to==='PE'&&r!==(a===1?6:7)))ok=false;
  }
  if(record){
    if(krTimed())packetRecord(nodes,!!ok,'Нет ответа',ip,{destination:to});
    else k2RecordPath(m,d,ip,k,r,nodes,!!ok);
  }
  return !!ok;
}
function k2Show(m,d,x,msg){
  const n=d.name,s=m.source;
  if(!x.startsWith('show ')||x==='show running-config'||!m.plans[n].checks.includes(x))return false;
  const k=k2State(m),status=(b,yes)=>b?yes:'Down',i=K2_SITES.indexOf(n);
  const neighbors=(links,yes,ospf=false)=>(ospf?[0,2]:s.peers).filter(j=>i===1||i===j)
    .map(j=>{
      const peer=ospf&&yes==='Up'?s.ip[i===1?3+j:6+j/2]:s.lo[i===1?j:1];
      return K2_SITES[j]+' ↔ PE · '+peer+' · '+status(links[j/2],yes);
    }).join('\n');
  const wan=networkOf(s.wan),learnsWan=i===0&&k.bgpLinks[0]&&k.wanOrigin;
  const cfg=Object.keys(devstate(d).running);
  let result='';
  if(x==='show ip route'){
    const routes=freeAddresses(d).map(a=>'C '+networkOf(a.ip)+' '+a.port).concat(cfg.filter(c=>c.startsWith('ip route ')).map(c=>'S '+c.slice(9)));
    if(learnsWan)routes.push('B '+wan+' via '+s.lo[1]);
    for(const [u,p,c] of m.rows.slice(13))if(n===u&&k2Actual(m,n,p)===c&&(p==='vti1'?k.esp:k.overlay))routes.push('C '+networkOf(c)+' '+p);
    if(s.f.under)s.lo.forEach((v,j)=>{
      if(i!==j&&k.loAdvertised[j]&&k.ospfPath(i,j))routes.push('O '+v+'/32');
    });
    s.lan.forEach((v,j)=>{
      if(i===2*j||!k.addr[j*2+2])return;
      if(k.learnsLan(i,j))routes.push('B '+v+' via '+(n==='PE'||s.f.rr?s.lo[j*2]:s.lo[1]));
      if(s.f.under?!s.f.dual&&j&&k.local.BR.ospf&&k.ospfPath(i,2):k.adj&&(s.f.dm||n!=='PE'))routes.push('O '+v);
    });
    result=routes.join('\n')||'Нет маршрутов';
  }else if(x.includes('ospf'))result='Area '+s.area+' · '+(s.f.under?neighbors(k.ospfLinks,'Full',true):status(k.adj,'Full'));
  else if(x.includes('bfd')){
    result='BFD · '+(s.f.bfdO?'OSPF':'BGP')+' · '+neighbors(k.bfdLinks,'Up',s.f.bfdO);
    if(k.local[n].bfdTimers!==undefined){
      const timer=key=>cfg.find(v=>v.startsWith('ip bfd '+key+' '))?.split(' ').at(-1)||'по умолчанию';
      result+='\nГлобальные настройки · Tx (мс) '+timer('min-tx-interval')+' · Rx (мс) '+timer('min-rx-interval')+' · множитель '+timer('multiplier');
    }
  }
  else if(x==='show ip bgp'||x==='show bgp ipv4 unicast'){
    const prefixes=s.lan.filter((v,j)=>i===j*2?k.lanOrigin[j]:k.learnsLan(i,j));
    if(learnsWan||i===1&&k.wanOrigin)prefixes.push(wan);
    result=prefixes.join('\n')||'Обмен префиксами не подтверждён';
  }else if(x.includes('bgp'))result='BGP · '+neighbors(k.bgpLinks,'Established');
  else if(x.includes('ike')||x.includes('ipsec')){
    const ike=x.includes('ike');
    result=(ike?'IKE':'IPsec')+' · '+((ike?k.ike:k.esp)?'условия выполнены':'проверь настройки')+
      '\nАктивация по трафику. Фактическое создание SA модель не измеряет.';
  }
  else if(x.includes('qos'))result=k.local.HQ.qos?'DSCP 46 → 8 · TX '+s.qos.out+' · RX '+s.qos.in:'Карта или лимит не настроены';
  else result=x.slice(5)+' · '+status(x.includes('vti')?k.esp:k.overlay,x.includes('nhrp')?'Registered':'Up');
  return msg('Модель · '+result);
}


function k2Table(s,m){
  const rows=s.rows.map(([n,p,c,seg,gw,tag],i)=>{
    if(!m)return [n,p,seg,c,gw||'—',tag||'—'];
    const d=m.devices.find(a=>a.name===n),st=d&&devstate(d);
    const via=st?.active?st.pcOptions?.gw4:Object.keys(st?.running||{}).filter(x=>x.startsWith('ip route ')&&inSubnet(x.split(' ').at(-1),k2Actual(m,n,p)||'0.0.0.0/32')).map(x=>x.split(' ').at(-1)).join(', ');
    return [n,p,seg,k2Actual(m,n,p)||'—',via||'—'];
  });
  return tableGrid(['Узел','Порт модели','Участок',m?'Активный IP':'Дано · IP','Шлюз / сосед',...(m?[]:['Метка фото'])],rows);
}
function k2Map(m){
  const model=atlasModel(m,[m],false),s=m.source,k=k2State(m);
  model.photo=true;model.kr2=true;
  for(const node of model.nodes){
    node.at=m.diagram.nodes.find(a=>a[0]===node.id).slice(3);
    node.ports=s.rows.filter(([name])=>name===node.id).map(([name,p,c])=>[p,k2Actual(m,name,p)||(!krTimed()?'· '+c:'—')]);
    const gateway={'LAN-HQ':0,'LAN-BR':1,WAN:8}[node.id];
    if(gateway!==undefined){
      const d=m.devices.find(a=>a.name===s.rows[gateway][0]),st=devstate(d);
      const actual=gateway===8?Object.keys(st.running).find(key=>key.startsWith('ip route 0.0.0.0/0 '))?.split(' ').at(-1):st.active&&st.pcOptions?.gw4;
      node.ports.push(['Шлюз',actual||(!krTimed()?'· '+s.rows[gateway][4]:'—')]);
    }
    const idx=['HQ-PE','PE-BR'].indexOf(node.id);
    if(idx!==-1){
      node.ports.push(['Линия',k.links[idx]?'IP ✓':'IP —']);
      if(s.f.under)node.ports.push(['OSPF',k.ospfLinks[idx]?'Full':'Down']);
      if(s.peers?.includes(idx*2))node.ports.push(['BGP',k.bgpLinks[idx]?'Established':'Down']);
    }
    if(node.id==='ISP')node.ports.push(['INTERNET','—']);
  }
  if(s.overlay){
    const type=s.f.dm?'mGRE':s.f.l2?'L2TPv3':s.f.vti?'GRE / VTI':'GRE';
    for(const [u,v] of s.f.dm?[['HQ','PE'],['PE','BR']]:[['HQ','BR']])
      model.edges.push({u,v,overlay:true,active:true,name:type+' · '+(k.overlay?'Up':'Down')});
  }
  return model;
}
function k2Paper(s){
  const {f,lo,lan,crypto:c}=s;
  const items=[];
  const add=(name,body,check)=>items.push('<p><b>Задание '+(items.length+1)+'. '+name+'</b></p><p>'+body+'</p><p><b>Контроль.</b> '+check+'</p>');
  add('Подготовка оборудования','Оставьте имена и номера интерфейсов по схеме стенда. Присвойте имена пяти управляемым узлам. На обоих ПК создайте и активируйте статические профили. Адреса, префиксы, шлюзы и loopback возьмите из исходной таблицы. PE подключите к ISP через WAN с адресом 10.10.10.2/24, маршрут по умолчанию направьте на 10.10.10.1. ISP уже настроен.',
    'С каждого ПК доступен свой шлюз. С PE отвечает ISP. Отведите на адресацию первые 15–20 минут.');
  if(!f.under)add('Статическая маршрутизация','Обеспечьте с HQ и BR взаимную доступность внешних адресов через ближайший порт PE.'+(f.dm?' Обеим площадкам нужен маршрут до /32 узла Hub.':f.bgp?' Дополнительно обеспечьте двустороннюю связь loopback HQ и PE.':'')+(f.policy?' Удалённую LAN направьте через PE для отбора трафика по политике.':''),'Внешние адреса достижимы независимо от состояния туннеля.');
  if(s.zones.length)add('Разграничение трафика','На '+s.zones.join(' и ')+' назначьте LAN внутреннему порту, WAN внешнему'+(f.gre?' и GRE':'')+'. Разрешите ICMP к самому устройству и между площадками в обе стороны. Разрешите в WAN → self служебный трафик технологий варианта.'+(f.fw?' Ограничьте источники ICMP в транзитных правилах соответствующей сетью отправителя. Остальной транзит запретите.':''),'Отдельно проверьте доступность собственного адреса и пересылку через маршрутизатор.');
  if(f.l2)add('L2TPv3','Между внешними адресами HQ и BR создайте L2TPv3 поверх UDP, порт '+s.port+' с обеих сторон. Номера локальных сессий HQ и BR — '+s.sid.join(' и ')+'. Включите концы в мосты 20 с разными локальными MAC. Направьте удалённые LAN через IP противоположного моста.','Оба моста находятся в одной IP-подсети. Идентификаторы сессий согласованы перекрёстно.');
  if(c)add('Защита трафика', (f.dm?'В транспортном режиме защитите GRE между PE и динамическими участниками.':f.vti?'Свяжите VPN в туннельном режиме с VTI 1 на HQ и BR. Внешние точки — порты к PE.':'Согласуйте зеркальные селекторы '+lan.join(' ↔ ')+' на HQ и BR. Используйте туннельный режим по политике.')+
    ' IKEv2, DH '+c.dh+', AES-256 и SHA2-256 для IKE и ESP. Учебный PSK — '+c.psk+'.','Проверьте отдельно согласование IKE и состояние IPsec SA.');
  if(f.gre)add('GRE L3','Между HQ и BR создайте GRE 1 с ключом '+s.greKey+'. Источники и назначения — '+(f.vti?'внутренние адреса VTI.':'физические адреса в сторону PE.'),'Проверьте доступность соседнего адреса GRE до запуска динамической маршрутизации.');
  if(f.dm)add('DMVPN','PE выполняет роль Hub, HQ и BR — Spoke. Используйте mGRE 1, NHRP, NHS '+s.overlay[0]+', NBMA Hub '+lo[1]+', строку '+s.nhrp.auth+' и время регистрации '+s.nhrp.hold+' с. Предусмотрите multicast, redirect и shortcut. На Spoke разделите статическую защиту связи с Hub и динамический профиль для других Spoke.','На Hub видны регистрации обеих площадок. Проверьте соответствие туннельного адреса и NBMA.');
  if(s.area)add('OSPF','Создайте процесс 1 в области '+s.area+'. Router ID равен собственному loopback. '+(f.under?'Установите соседство HQ–PE и PE–BR по транзитам. Обеспечьте достижимость всех loopback.'+(!f.dual?' Объявите LAN-BR и назначьте на BR маршрут по умолчанию к PE.':''):'Установите соседство по туннелю и распространите обе LAN.'+(f.dm?' Используйте широковещательный тип сети. Только PE может стать DR.':'')),'Состояние смежностей — Full. Убедитесь, что получены нужные префиксы.');
  if(f.bgp)add(f.rr?'Внутренний BGP':'Внешний BGP',s.as.map((a,i)=>K2_SITES[i]+' — AS '+a).join(', ')+'. Настройте IPv4-соседства '+s.peers.map(i=>K2_SITES[i]+' ↔ PE').join(', ')+' между loopback. Используйте их также как идентификаторы. '+(f.rr?'На PE объедините клиентов в peer-group, включите отражение между ними, кластер 1.':'Учтите число переходов между адресами источника и назначения.')+' Объявите '+(f.dual?'локальные сети HQ и BR.':'LAN-HQ с HQ и сеть WAN с PE.'),'Проверьте Established и полученные маршруты отдельно.');
  if(s.bfd)add('BFD','Привяжите BFD к '+(f.bfdO?'OSPF на обоих транзитах.':'BGP между loopback с учётом нескольких переходов.')+' Явно задайте на обоих концах интервалы передачи и приёма '+s.bfd.ms+' мс, множитель '+s.bfd.mult+'.','Сессия Up. Проверьте, какой протокол получает сигнал об отказе.');
  if(s.qos)add('QoS','На HQ включите доверие DSCP и обработку на обоих интерфейсах. DSCP 46 сопоставьте очереди 8, выделите одну приоритетную очередь. На выходе к PE задайте '+s.qos.out+' кбит/с, на входе '+s.qos.in+' кбит/с.','Сверьте направления ограничений и карту очередей.');
  add('Завершение','Примените и сохраните настройки каждого узла. Оставьте время на проверку обратного пути и соседств.','С PC-HQ проверьте PC-BR и повторите в обратную сторону.');
  return '<h3>КР № 2 · вариант '+s.ticket+' · '+K2_TOPICS[s.ticket]+'</h3><p>180 минут. Учебное задание по объявленным темам. С фото взяты соединения, адрес PE и шлюз. Остальные параметры, CLI-порты и роли оборудования заданы моделью. Метки фото не являются именами CLI. HQ и BR — vESR 1.34, PE — '+(f.dm?'vESR 1.34':'EcoRouter, версия не подтверждена')+', ПК — ALT Linux 10.4.</p>'+items.join('');
}
function k2Panel(task,m){
  const paper=task.querySelector('.notepaper');
  paper.innerHTML='<p><b>Быстрый симулятор.</b> На схеме точка перед IP означает план. Состояния протоколов вычислены, реальных пакетов нет.</p>'+krPaper(m.source,m.ticket);
  if(!krTimed())paper.insertAdjacentHTML('beforeend','<p>Сверка команд · <a target="_blank" rel="noopener" href="https://docs.eltex-co.ru/pages/viewpage.action?pageId=593367246">BGP</a> · <a target="_blank" rel="noopener" href="https://docs.eltex-co.ru/pages/viewpage.action?pageId=593367236">Туннели</a> · <a target="_blank" rel="noopener" href="https://docs.ecorouter.ru/">EcoRouter</a> · <a target="_blank" rel="noopener" href="https://networkmanager.dev/docs/api/1.34/nmcli-examples.html">nmcli</a></p>');
  const controls=document.createElement('span');
  document.querySelector('.workspaceHeader .actions').prepend(controls);
  krControls(task,m,controls);
  courseSeries(controls);
  if(m.drill){
    const {title,why,supplied,mode,focus}=m.drill;
    paper.insertAdjacentHTML('afterbegin','<h3>'+title+' · '+(focus==='all'?'все стороны':focus)+'</h3><p>'+(mode==='fault'?'Найди пропущенную настройку и восстанови связь. ':'Заверши настройку выбранной темы. ')+why+'</p><details><summary>Преднастройка стенда</summary>'+supplied.map(x=>'<p>'+esc(x)+'</p>').join('')+'<p>Для сверки открой show running-config или nmcli device show ens19.</p></details>');
    button(controls,'Темы',()=>navigate('practice'));
  }
}
function k2Origin(m,cmd){
  const values=cmd.match(/\b(?:\d+\.){3}\d+\b/g)||[];
  return [...new Set(values)].map(ip=>{
    if(ip==='0.0.0.0')return cmd.includes('/0')?'Маршрут по умолчанию используется, если нет более точного.':'Идентификатор магистральной области OSPF.';
    const i=m.rows.findIndex(r=>k2host(r[2])===ip||k2host(networkOf(r[2]))===ip);
    if(i<0)return '';
    const [n,p,c,seg]=m.rows[i];
    return ip+' — '+(ip===k2host(c)?'адрес':'сеть после обнуления битов хоста')+' из строки '+(i+1)+' · '+n+' '+p+' · '+seg+' '+c+'.';
  }).join(' ');
}
function k2Explain(m,d,cmd,context,info,reason){
  const p=m.plans[d.name],g=p.groups.find(g=>g.entries.some(e=>e.key===path(context,cmd)))||p.groups.find(g=>g.verify===cmd);
  if(!reason||cmd.startsWith('ip route '))info.push(k2Origin(m,cmd));
  const port=context.concat(cmd).find(x=>/^(interface |port ge|tunnel |bridge )/.test(x));
  if(port&&!reason){
    const p=port.replace(/^(interface |port )/,'').replace('gigabitethernet ','gi').replace(/^e(\d)$/,'ge$1').replace(/^loopback 1$/,'lo1').replace(/^tunnel (\w+) (\d+)$/,'$1$2');
    const r=m.rows.find(a=>a[0]===d.name&&a[1]===p);
    if(r)info.push(p+' · '+r[3]+' · '+r[2]+(r[4]?' · сосед '+r[4]:'')+'. '+({'24':'В этой LAN или WAN первые 24 бита задают сеть.','30':'Пара на /30 использует два адреса между адресом сети и broadcast.','32':'/32 описывает ровно один узел.','29':'Три участника mGRE требуют больше двух доступных адресов.'})[r[2].split('/')[1]]);
  }
  if(g)info.push(g.why,'После применения проверь '+g.verify+'.');
  if(cmd.startsWith('ip route '))info.push('Последний аргумент — адрес соседа на подключённой сети. Если перепутать его со своим, пакет не уйдёт с устройства.');
  if(cmd.includes('remote-as'))info.push('Номер берётся из задания для противоположной стороны. Несовпадение AS прервёт согласование BGP.');
  if(cmd.includes('bfd')&&m.source.bfd)info.push('Интервалы указаны в мс. При симметричных таймерах ориентир обнаружения отказа — '+m.source.bfd.ms*m.source.bfd.mult+' мс. Модель не измеряет время.');
  return info.filter(Boolean).join('\n');
}
function k2Exercise(m,i,inline){
  const s=m.source;
  if(krTimed())return dial('Адресный план',k2Table(s),[['Закрыть']]);
  const [q,a,why]=[
    ['Как называется участок между HQ и PE?','HQ-PE','Сравни графу «Участок» в строках 4 и 7.'],
    ['Сколько минут выделено на вариант?','180','Первые 15–20 минут выдели на адресацию.'],
    ['Какой адрес сети у интерфейса HQ в сторону PE? Укажи с префиксом.',networkOf(s.rows[3][2]),'У /30 два бита под узлы. Обнули их и оставь длину префикса.'],['Какой шлюз выберет PC-BR?',s.ip[4],'Это порт BR в LAN-BR, он находится в одной подсети с ПК.'],
    ['На какой IP соседа PE отправляет пакеты, если более точного маршрута нет?',s.isp,'Сравни шлюз в строке 9 с адресом ISP в строке 10. Укажи только IP без /24.'],
    s.f.bgp?['Какой IP использовать как источник BGP на HQ?',s.lo[0],'Используй постоянный адрес loopback HQ.']:['Какой адрес у соседа HQ внутри туннеля?',s.overlay[s.f.dm?0:1],'Используй внутренний адрес второго конца, у Spoke это Hub.'],
    ['Какой адрес с PC-HQ проверить до удалённой LAN?',s.ip[2],'Пинг собственного шлюза отделяет проблему LAN от проблемы транзита.']
  ][i];
  const html='<label>'+esc(q)+' <input autocomplete="off"></label><button>Проверить</button><p role="status"></p>';
  if(inline)inline.innerHTML=html;
  else dial(krSections[i],html,[['К терминалу']]);
  const area=inline||$('dialogBody'),input=area.querySelector('input');
  const check=area.querySelector('button');
  check.onclick=()=>{
    const ok=input.value.trim().toUpperCase()===a;
    input.setAttribute('aria-invalid',String(!ok));
    area.querySelector('[role=status]').textContent=(ok?'Верно. ':'Проверь ещё раз. ')+why;
  };
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();check.click()}};

}


// Тематические упражнения работают с тем же состоянием CLI и тем же отчётом.
const K2_DRILLS=[
 ['Адресация и шлюзы',1,'addr','PC-HQ','Проверь свой префикс. Адрес из другой сети требует шлюз, а для адресата в своей сети ПК запрашивает MAC самого адресата.'],
 ['Статические маршруты',6,'static','HQ','Пакет к внешнему адресу туннеля должен уйти физическому соседу. Сначала найди подходящий маршрут с самой длинной маской.'],
 ['OSPF · транзиты',2,'ospf','BR','Общие область и сеть позволяют обменяться Hello. Сопоставь ID из вывода соседей с /32, а не с адресом транзита.'],
 ['eBGP · loopback',2,'bgp','HQ','Различай адрес, с которого приходит TCP, и точку выхода в транзит. У соседа должен быть обратный путь к источнику.'],
 ['iBGP · RR и peer-group',3,'bgp','PE','Проверь, получит ли BR сеть HQ без прямой сессии. Группа наследует параметры, отражатель распространяет маршруты между клиентами.'],
 ['Зоны LAN/WAN и self',3,'zones','HQ','Сравни пинг своего шлюза и удалённого ПК. Только первый пакет адресован самому маршрутизатору.'],
 ['Фильтрация ICMP',4,'fw','HQ','Определи зону входа по интерфейсу. При смене отправителя меняются направление и допустимая сеть источника.'],
 ['BFD для OSPF',4,'bfd','PE','При сохранении физического линка Hello может ещё не истечь. Проверь, что OSPF подписан на результат BFD.'],
 ['BFD для BGP',5,'bgp bfdTimers','PE','Сосед по loopback требует многопереходной проверки. Простая проверка физического соседа не подтверждает доступность /32.'],
 ['GRE L3 и OSPF',6,'gre','BR','Снаружи пакет идёт от физического порта к порту, внутри — между адресами GRE. Сравни эти две пары до запуска OSPF.'],
 ['L2TPv3 и мост',7,'l2','HQ','Принимающая сторона ищет локальный ID сессии. Сверь его с удалённым ID отправителя. IP принадлежит мосту.'],
 ['QoS · DSCP и очередь',7,'qos','HQ','Пометка описывает класс трафика. Карта выбирает очередь. Выходной шейпер задерживает избыток, входной ограничитель может отбросить пакет.'],
 ['VTI и GRE поверх IPsec',8,'vti ike esp','BR','Установленная IKE SA ещё не подтверждает перенос данных. Проверь ESP и маршрут через VTI перед настройкой GRE.'],
 ['IPsec по политике',9,'ike esp','HQ','Сравни пары локальная сеть — удалённая сеть на обоих концах. Пинг внешнего порта не проверяет совпадение селекторов LAN.'],
 ['DMVPN · mGRE и NHRP',10,'dm shortcut','PE','У одного mGRE несколько адресатов. Найди соответствие внутреннего адреса и транспорта NBMA. Предскажи, кого выберут DR при нулевом приоритете Spoke.']
];
function k2Drill(m){
  if(!store.krDrill||krTimed())return;
  const [index,mode,focus]=store.krDrill.split(':');
  const [title,,keys,,why]=K2_DRILLS[index];
  const session=stage(m),init=!session.preset;
  const supplied=[];
  for(const d of m.devices){
    const st=devstate(d,m),pc=d.os==='ALT Linux',load=[];
    for(const g of m.plans[d.name].groups){
      const target=keys.split(' ').includes(g.key)&&(focus==='all'||focus===d.name);
      const subset=target?(mode==='fault'?g.entries.filter(e=>e!==g.entries.at(-1)):[]):g.entries;
      if(!target)load.push(g.title);
      if(init&&subset.length){
        if(pc){
          const row=m.rows.find(r=>r[0]===d.name);
          st.hostName=d.name;st.profileName='static';st.active=!target;
          st.pcOptions={'con-name':'static',ifname:'ens19',type:'ethernet',ip4:row[2],gw4:row[4]};
        }
        for(const e of subset)st.saved[e.key]=st.running[e.key]=st.candidate[e.key]=true;
      }
    }
    if(load.length)supplied.push(d.name+' — '+load.join(', '));
  }
  if(init){session.device=focus==='all'?K2_DRILLS[index][3]:focus;session.preset=true;save()}
  m.drill={title,why,supplied,mode,focus};
}
function k2Chooser(full){
  const options=full?K2_TOPICS.slice(1):K2_DRILLS.map(x=>x[0]);
  const select=(id,items)=>'<select id="'+id+'">'+items.map((item,i)=>'<option value="'+i+'">'+esc(item)+'</option>').join('')+'</select>';
  dial(full?'Программа полной тренировки':'Практикум КР № 2',
    '<p><label>'+(full?'Сочетание тем ':'Тема ')+select('k2Topic',options)+'</label></p>'+
    (full?'<p>Каждый набор охватывает совместимые темы одного варианта. Для общего курса пройди последовательно все десять наборов и «Все темы» КР № 1.</p>':
     '<p id="k2Theory"></p><p><label>Задача '+select('k2Mode',['Настроить','Найти и устранить ошибку','Настроить все стороны','Самостоятельно без подсказок'])+'</label> <label>Узел <select id="k2Focus"></select></label></p>')+
    '<p><label>Учебный набор <input type="number" min="1" max="4096" id="k2Seed" value="'+(store.k2Choice||1)+'"></label> <button id="k2Change">Другой набор</button></p><button id="k2Go">Открыть стенд</button>',[['Закрыть']]);
  const update=()=>{
    if(full)return;
    const [,t,keys,focus,why]=K2_DRILLS[$('k2Topic').value];
    $('k2Theory').textContent=why;
    const m=k2Module(k2Data(1,t));
    $('k2Focus').replaceChildren(...m.devices.filter(d=>m.plans[d.name].groups.some(g=>keys.split(' ').includes(g.key))).map(d=>new Option(d.name,d.name)));
    $('k2Focus').value=focus;
    $('k2Focus').disabled=$('k2Mode').value==='2';
  };
  $('k2Topic').onchange=update;
  if(!full)$('k2Mode').onchange=update;else courseBuilder($('dialogBody'));
  $('k2Change').onclick=()=>{$('k2Seed').value=1+Math.floor(Math.random()*4096)};
  $('k2Go').onclick=()=>{
    const input=$('k2Seed');input.required=true;if(!input.reportValidity())return;
    const i=+$('k2Topic').value,mode=full?'':['setup','fault','both','solo'][$('k2Mode').value];
    $('dialog').close();
    krStart(+input.value,false,180,full?i+1:K2_DRILLS[i][1],2,full?'':[i,mode,mode==='both'?'all':$('k2Focus').value].join(':'));
  };
  update();
}
function k2Practice(m){
  const controls=document.querySelector('.workspaceHeader .actions');
  const item=button(controls,m.unified?'КР № 2 / программа':'Темы КР № 2',()=>k2Chooser(m.unified));
  item.id='k2Practice';controls.prepend(item);
  if(m.unified){
    courseSeries(controls);
    const menu=document.querySelector('.workspaceTools menu');
    button(menu,'Случайный набор КР № 1 или № 2',()=>{
      const t=1+Math.floor(Math.random()*10);
      if(Math.random()<.5)krStart(1+Math.floor(Math.random()*4096),false,180,t,2);
      else{slot().ticket=t;save();render()}
    });
  }
}

// Смешанная программа — последовательность совместимых стендов с раздельными сохранениями.
function courseSeries(host){
  const course=store.courseSeries;
  if(!course||krTimed())return;
  const {order,index,seed}=course,t=order[index];
  if(t===0?!(unifiedMode()&&slot().ticket==='all'):!(store.view==='source'&&store.krCourse===2&&!store.krDrill&&store.krTicket===t&&store.krSeed===seed))return;
  const show=()=>dial('Моя программа · '+(index+1)+' / '+order.length,
    '<ol>'+order.map((n,i)=>'<li>'+(i===index?'▶ ':'')+(n?'КР № 2 · '+n+'. '+K2_TOPICS[n]:'КР № 1 · все темы')+'</li>').join('')+'</ol><p>Переход между стендами сохраняет введённые команды. Оценку выставляет чекер каждого стенда.</p>',
    [...(index>0?[['Назад',()=>courseStep(index-1)]]:[]),...(index+1<order.length?[['Дальше',()=>courseStep(index+1)]]:[]),['К терминалу']]);
  button(host,'Программа '+(index+1)+'/'+order.length,show).id='courseSteps';
}
function courseStep(index){
  if(store.krExam&&!store.krExam.finished)return krStart(1,true);
  const c=store.courseSeries;
  c.index=index;
  if(c.order[index])return krStart(c.seed,false,180,c.order[index],2);
  (store.full||={...fresh()}).ticket='all';
  navigate('full');
}
function courseBuilder(host){
  const group=deskSection(host,'Все темы или своя программа');
  group.insertAdjacentHTML('beforeend','<p>Каждый пункт запускает отдельный совместимый стенд.</p>'+
    ['КР № 1 · все темы',...K2_TOPICS.slice(1)].map((t,i)=>'<label><input type="checkbox" checked value="'+i+'"> '+(i?'КР № 2 · '+i+'. ':'')+esc(t)+'</label><br>').join(''));
  const all=[...group.querySelectorAll('input')];
  button(group,'Снять отметки',()=>all.forEach(a=>a.checked=false));
  button(group,'Начать программу',()=>{
    const order=all.filter(a=>a.checked).map(a=>+a.value),field=$('k2Seed');
    field.required=true;if(!field.reportValidity())return;
    if(!order.length){all[0].focus();return}
    store.courseSeries={order,seed:+field.value,index:0};
    $('dialog').close();courseStep(0);
  });
  if(store.courseSeries)button(group,'Продолжить программу',()=>{$('dialog').close();courseStep(store.courseSeries.index)});
}

// Объясняем только проверки, которые выполняет вычисленная модель. Сегменты нужны для отрисовки реальных рёбер схемы.
function k2RecordPath(m,d,ip,k,r,route,ok){
  const s=m.source,f=s.f,steps=[],nodes=[d.name],destination=m.rows[r]?.[0];
  const check=(pass,where,note,repair='',kind='route')=>{
    steps.push({pass:!!pass,where,note,repair,kind});
    return !!pass;
  };
  const path=['PC-HQ','HQ','PE','BR','PC-BR'];
  const segments=['LAN-HQ','HQ-PE','PE-BR','LAN-BR'];
  const across=route.includes('HQ')&&route.includes('BR');
  let failedEdge;
  function cross(){
    if(!check(r>=0,d.name,r>=0?'Цель '+ip+' · '+destination+' '+m.rows[r][1]:'Адрес '+ip+' не найден на активных портах модели.',
      'Сверь «Факт», префикс, состояние порта и применение конфигурации.','address'))return;
    if(d.name===destination)return;
    const tunnel=k2TunnelProbe(m,k,d.name,r);
    if(tunnel&&!tunnel.member){
      check(false,d.name,'В таблице модели нет пути от '+d.name+' во внутреннюю сеть '+tunnel.seg+'.',
        'Сверь show ip route. Проверь внутренний адрес с узла, на котором заканчивается туннель.','route');
      return;
    }
    for(let i=1;i<route.length;i++){
      const u=route[i-1],v=route[i],j=Math.min(path.indexOf(u),path.indexOf(v));
      const seg=v==='ISP'?'WAN':segments[j];
      const row=name=>m.rows.findIndex(a=>a[0]===name&&a[3]===seg);
      const a=row(u),b=row(v);
      if(a<0||b<0)return;
      const link=u+' → '+v+' · '+seg;
      const port=l=>m.rows[l][1]+' '+(k2Actual(m,m.rows[l][0],m.rows[l][1])||'без адреса');
      if(!check(k.addr[a],u,port(a),'Проверь IP и префикс исходящего порта по строке '+(a+1)+'.','address'))return;
      if(u.startsWith('PC-')&&r!==b){
        const gw=devstate(d).pcOptions?.gw4;
        if(!check(gw===s.ip[b],u,'Для удалённой цели выбран шлюз '+(gw||'—')+'.','Сверь ip route с адресом LAN-порта '+v+'.','gateway'))return;
      }
      nodes.push(seg);
      if(!check(k.addr[b],link,port(b),'Сравни строку '+(b+1)+' с активным адресом на принимающем порту.','port')){
        failedEdge=edgeKey(seg,v);return;
      }
      nodes.push(v);
      if(v==='ISP')continue;
      if(j===0||j===3){
        const side=j===0?0:1,router=side?'BR':'HQ';
        if(!check(k.localLans[side],router,'Проверка локальной сети и зон.','Проверь LAN, привязку зоны и доступ ICMP к self.','firewall'))return;
        if(v.startsWith('PC-')&&i>1&&!check(k.lans[side],v,'Обратный шлюз получателя.','Проверь ip route на принимающем ПК.','back'))return;
        continue;
      }
      if(!across||[3,5].includes(r))continue;
      const side=j-1,edge=side?'BR':'HQ';
      if(!tunnel&&k.local[edge].fw===false&&!check(false,edge,'Не выполнены условия пропуска ICMP между зонами.','Сверь направление и источник в паре зон. Разрешение к self не открывает транзит.','firewall'))return;
      if(f.under){
        if(!check(k.ospfLinks[side],link,'Соседство OSPF на транзите.','Сверь область, активацию OSPF и разрешение служебного трафика.','ospf'))return;
        if(r>=10)continue;
        if(s.peers.includes(side*2)){
          if(!check(k.bgpLinks[side],edge+' ↔ PE','Сессия BGP по loopback.','Проверь достижимость обоих /32, AS и источник сессии.','bgp'))return;
          if(!check(k.lanOrigin[side],edge,'Анонс '+s.lan[side]+' для двусторонней связи.','Сравни активную LAN и network в IPv4. Состояние Established само по себе этого не гарантирует.','announce'))return;
        }else if(!check(k.local.BR.static&&k.local.BR.ospf,edge,'Объявление LAN-BR и маршрут по умолчанию.','Сверь таблицу маршрутов BR и включение LAN в OSPF.','back'))return;
      }
    }
    if(across&&!f.under&&![3,5].includes(r)){
      if(!check(k.transport,'HQ ↔ BR','Доступность внешних адресов.','Сверь маршруты через PE до запуска туннеля.','route'))return;
      if(s.crypto){
        if(!check(k.ike,'IKE',f.vti?'Параметры IKE и привязка VTI.':f.dm?'Профили Hub и Spoke.':'Зеркальные селекторы обеих площадок.',
           f.vti?'Сверь адреса концов VTI, режим route-based и привязку шлюза.':f.dm?'Сверь NBMA, профиль и селектор GRE.':'Сравни local network на HQ с remote network на BR и наоборот. Сверь параметры IKE.','tunnel'))return;
        if(!check(k.esp,'IPsec','Условия защиты ESP в модели.','Сравни предложение ESP, политику и привязки VPN на обоих концах.','tunnel'))return;
        if(tunnel?.seg==='VTI'){
          check(true,'VTI','Адрес назначения принадлежит VTI. Проверка этого участка не требует GRE или OSPF.');
          return;
        }
      }
      if(s.overlay&&!check(k.overlay,f.dm?'mGRE':f.l2?'L2TPv3':'GRE','Связность через туннель.','Сверь удалённую точку и привязки туннеля с обеих сторон.','tunnel'))return;
      if(s.area&&r<10)check(k.adj,'OSPF','Соседство внутри туннеля.','Проверь включение OSPF на логическом интерфейсе.','ospf');
    }
  }
  cross();
  // Для нестандартной цели модель может допускать более короткий путь.
  if(ok&&steps.some(x=>!x.pass)){
    steps.length=1;
    nodes.splice(1);
    for(let i=1;i<route.length;i++){
      const j=Math.min(path.indexOf(route[i-1]),path.indexOf(route[i]));
      nodes.push(route[i]==='ISP'?'WAN':segments[j],route[i]);
    }
  }
  if(!ok&&!steps.some(x=>!x.pass))
    check(false,nodes.at(-1),'Двусторонняя связь для этой цели моделью не подтверждена.',
      'Проверь маршрут к источнику, доступ к целевой сети и условия варианта. Попробуй ping по одному участку.','back');
  if(ok)check(true,destination,'Модель подтверждает доступность. Обратный путь учтён в условиях проверки, отдельно пакеты не передавались.');
  const failed=steps.find(x=>!x.pass);
  packetRecord(nodes,ok,failed?failed.where+' · '+failed.note:'Ответ получен в модели',ip,{destination,steps,failedEdge});
}
