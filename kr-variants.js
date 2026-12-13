'use strict';
// КР №1. Номер выбирает технологии, номер сети — только учебные исходные данные.
function krFeatures(ticket){
  const has=id=>VARIANTS[ticket].includes(id);
  return Object.fromEntries(Object.keys(titles).map(name=>[name,has(name)]));
}
function krTrainingData(ticket,seed){
  if(!Number.isInteger(seed)||seed<1||seed>4096||!VARIANTS[ticket])throw Error('Набор должен быть от 1 до 4096');
  const f=krFeatures(ticket),n=seed-1,net='172.'+(16+(n>>8))+'.'+(n%256)+'.';
  const base='10.'+(64+(n>>7))+'.'+(n%128)+'.',ext='198.18.'+(n%256)+'.';
  const pair=(sub,a,ip,b,other)=>[sub,sub,a,ip,b,other];
  const vip=f.vrrp||f.ha,gw=net+(vip?254:11);
  const rows=[pair(net+'0/24',vip?'VIP':'Шлюз R1',gw,'R1',net+'11'),
    pair('','R3',net+'13','PC1',net+(f.ha?120+n%60:40+n%40)),
    pair('','Srv-DMZ',net+'25','—','—'),
    pair(base+'0/30','R1',base+'1','R2',base+'2'),pair(base+'4/30','R3',base+'5','R2',base+'6'),
    ...[1,2,3].map(i=>['lo R'+i,base+(10+i)+'/32','R'+i,base+(10+i),'—','—']),
    pair('192.0.2.0/30','ISP','192.0.2.1','R2','192.0.2.2')];
  const profile={ticket,seed,rows,dns:'203.0.113.53',pool:[net+'120',net+'199'],
    patDraft:f.fw?ext+'0/30':null,source:'Учебный набор '+seed+' на общей схеме КР №1. Адреса и уточняющие условия сгенерированы.'};
  profile.requirements=krBrief(profile);
  return profile;
}
function krBrief({ticket,rows:r,dns,pool,patDraft}){
  const f=krFeatures(ticket),out=[
    'ISP и внешний узел DNS '+dns+' уже работают. Настрой имена R1–R3, IPv4 обеих сторон каждой линии и loopback /32. На R2 свяжи каждую линию с логическим интерфейсом через отдельный нетегированный service-instance. ISP не меняй.',
    'На R2 задай маршрут по умолчанию через ISP, на R1 и R3 — через своих соседей R2. '+(f.fw?'Обеспечь на R2 возврат к пулу PAT через R1.':'Провайдер знает обратный путь в LAN через R2. Обеспечь на R2 маршрут в LAN через R1.'),
    'Srv-DMZ находится в общем LAN, задай адрес статически. PC1 '+(f.ha?'должен получить указанный адрес автоматически':'настрой статически')+'. На обоих узлах задай DNS. Шлюз — '+(f.vrrp||f.ha?'общий VIP.':'адрес LAN на R1.')
  ];
  if(f.fw)out.push('R1 · привяжи LAN и WAN, включи фильтрацию, опиши LAN_NET и объект сервера /32. Разреши от сети LAN к WAN ICMP и протокол 89, обратно только ICMP. Остальное запрещено. Преобразуй исходящие адреса LAN через оба доступных адреса пула '+patDraft+'.');
  if(f.ospf)out.push('OSPF 1 на R1, R2 и R3. Router ID по loopback. Установи два соседства Full. R2–R3 входит в backbone. '+(f.nssa?'R1–R2 входит в обычную область 1, LAN на R1 — область 2.':'R1–R2 и LAN на R1 относятся к backbone.')+' Проверь изучение LAN на R2. Разреши служебный трафик к самому устройству.');
  if(f.nssa)out.push('На R1 сделай область 2 NSSA. Соедини R1 с R2 встречным virtual-link через обычную область 1, используя Router ID. Проверь состояние виртуальной связи.');
  if(f.bfdO)out.push('Подключи к OSPF односкачковый BFD на обоих транзитах. На R2 включи его в процессе, на каждом vESR — на интерфейсе к R2. Проверь две сессии Up.');
  if(f.bfdS)out.push('Защити статический default R1 односкачковым BFD к R2. Настрой обе стороны по 500 мс на передачу и приём, множитель 5. При потере сессии маршрут должен исчезать из активных.');
  if(f.vrrp)out.push('На R1 и R3 подними VRRP 3 и группу 3 в LAN. Общий адрес из таблицы, приоритеты 150 и 100 соответственно. Разреши VRRP и ICMP к self. Проверь Master и доступность VIP.');
  if(f.track)out.push('R1 · следи за состоянием линии к R2. При её отключении понизь приоритет ниже R3. После восстановления исходная роль должна вернуться.');
  if(f.ha)out.push((!f.vrrp?'Инфраструктура VRRP уже задана, сохрани её. ':'')+'На обоих vESR задай зеркальные параметры обмена по LAN и группу 3. Согласуй пулы '+pool.join('–')+', VIP, DNS и режим active-standby. Разреши DHCP, TCP 873 и UDP 3333 к self. Включи unicast-синхронизацию состояний МЭ на 3333. Проверь выдачу аренды и оба статуса.');
  if(f.dpi)out.push('R1 · создай зоны LAN и WAN. Из сети LAN запрети youtube с журналированием по группе приложений. Прочие приложения из LAN пропускай. Проверь два пробных потока по порядку правил.');
  if(f.qos)out.push('R1 · включи QoS на LAN и WAN, доверься DSCP. Отправь 46 в очередь 8, 34 в очередь 6, одну очередь сделай приоритетной. Ограничь выход WAN до 5000 Кбит/с и вход до 3000 Кбит/с.');
  if(f.classes)out.push('R1 · классифицируй по отдельным ACL источники PC1 и Srv-DMZ. Для PC1 задай DSCP 46 и приоритет 1, для сервера police 2000 с DSCP 10 в пределах лимита и 0 сверх него. Общий shape 10000. Включи QoS и примени политику на входе LAN и выходе WAN.');
  out.push('Сохрани конфигурацию на каждом маршрутизаторе. Проверь соседей, R1 → сервер, PC1 → шлюз, R2 и PC1 → адрес DNS. ICMP проверяет достижимость узла, разрешение имён в этой модели не выполняется.');
  return out;
}
function krExtraPlan(m,d){
  const f=m.features,r=m.source.rows,eco=d.name==='R2',main=d.name==='R1',out=[];
  const id=r[main?5:eco?6:7][3],area=f.nssa&&main?1:0;
  if(f.ospf){
    if(eco)out.push(b('router ospf 1','ospf router-id '+id,
      ...[3,4].map(j=>'network '+r[j][1]+' area 0.0.0.'+(j===3&&f.nssa?1:0)),
      ...(f.nssa?['area 0.0.0.1 virtual-link '+r[5][3]]:[]),...(f.bfdO?['bfd all-interfaces']:[])));
    else{
      out.push(b('router ospf 1','router-id '+id,
        b('area 0.0.0.'+area,...(area?[b('virtual-link '+r[6][3],'enable')]:[]),'enable'),
        ...(area?[b('area 0.0.0.2','area-type nssa','enable')]:[]),'enable'),
        osif('1/0/2','0.0.0.'+area));
      if(main)out.push(osif('1/0/1','0.0.0.'+(area?2:0)));
      if(f.bfdO)out.push(gi('1/0/2','ip ospf bfd-enable'));
    }
  }
  if(f.bfdS){
    if(main)out.push(gi('1/0/2','ip bfd min-tx-interval 500','ip bfd min-rx-interval 500','ip bfd multiplier 5'),
      'ip bfd neighbor '+r[3][5]+' interface gigabitethernet 1/0/2 local-address '+r[3][3]);
    if(eco)out.push(b('interface e0','bfd interval 500 minrx 500 multiplier 5','bfd session '+r[3][5]+' '+r[3][3]));
  }
  if(!main)return out;
  if(f.dpi)out.push(b('object-group application VIDEO','application youtube'),
    zp('LAN','WAN',rule(10,'match source-address prefix '+r[0][1],'match application VIDEO','action deny log'),
      rule(20,'match source-address prefix '+r[0][1],'action permit')));
  if(f.qos)out.push('qos trust dscp','qos map dscp-queue 46 to 8','qos map dscp-queue 34 to 6','priority-queue out num-of-queues 1',
    gi('1/0/1','qos enable'),gi('1/0/2','qos enable','traffic-shape 5000','rate-limit 3000'));
  if(f.classes)out.push(...['urgent','guest'].map((name,i)=>b('ip access-list extended fl-'+name,
    rule(10,'action permit','match source-address '+(i?r[2][3]:r[1][5])+' 255.255.255.255'))),
    b('class-map URGENT','match access-group fl-urgent','set dscp 46'),b('class-map GUEST','match access-group fl-guest'),
    b('policy-map QOS-POLICY','shape average 10000',b('class URGENT','priority level 1'),b('class GUEST','police 2000 conform-action set-dscp 10 exceed-action set-dscp 0')),
    gi('1/0/1','qos enable','service-policy input QOS-POLICY'),gi('1/0/2','qos enable','service-policy output QOS-POLICY'));
  return out;
}

// Измеряем обе стороны каждой связи и зависимости правил по running.
function krServices(m,{has,keys,addr,wan,lan,permit,rules,down,zones}){
  const f=m.features,r=m.source.rows;
  const process='router ospf 1|',eco=cmd=>has('R2',process+cmd),on=(n,cmd)=>has(n,process+cmd);
  function neighbor(n,i,j,area){
    const row=r[i];
    return !(down&&n==='R1')&&addr[j]&&addr[i+3]&&
      eco('ospf router-id '+r[6][3])&&eco('network '+row[1]+' area 0.0.0.'+area)&&
      on(n,'router-id '+r[n==='R1'?5:7][3])&&on(n,'enable')&&on(n,'area 0.0.0.'+area+'|enable')&&
      ['ip ospf instance 1','ip ospf area 0.0.0.'+area,'ip ospf'].every(cmd=>has(n,wan+cmd))&&permit(n,'WAN self','ospf');
  }
  const peers=[neighbor('R1',3,3,f.nssa?1:0),neighbor('R3',4,5,0)];
  const virtual=peers[0]&&peers[1]&&eco('area 0.0.0.1 virtual-link '+r[5][3])&&on('R1','area 0.0.0.1|virtual-link '+r[6][3]+'|enable');
  const area='0.0.0.'+(f.nssa?2:0);
  const advertised=addr[2]&&on('R1','area '+area+'|enable')&&
    ['ip ospf instance 1','ip ospf area '+area,'ip ospf'].every(cmd=>has('R1',lan+cmd));
  const nssa=advertised&&on('R1','area 0.0.0.2|area-type nssa');
  const learned=advertised&&peers[0]&&(!f.nssa||virtual&&nssa);
  const bfd=['R1','R3'].map((n,i)=>peers[i]&&has(n,wan+'ip ospf bfd-enable')&&eco('bfd all-interfaces')&&permit(n,'WAN self','udp',3784));
  const staticBfd=!down&&addr[3]&&addr[6]&&permit('R1','WAN self','udp',3784)&&
    ['ip bfd min-tx-interval 500','ip bfd min-rx-interval 500','ip bfd multiplier 5'].every(c=>has('R1',wan+c))&&
    has('R1','ip bfd neighbor '+r[3][5]+' interface gigabitethernet 1/0/2 local-address '+r[3][3])&&
    keys('R2','interface ').some(key=>key.endsWith('|ip address '+krIP(m,6))&&
      ['bfd interval 500 minrx 500 multiplier 5','bfd session '+r[3][5]+' '+r[3][3]].every(c=>has('R2',key.split('|')[0]+'|'+c)));
  const one=key=>has('R1',key),arg=prefix=>keys('R1',prefix)[0]?.slice(prefix.length);
  const enabled=addr[2]&&addr[3]&&one(lan+'qos enable')&&one(wan+'qos enable');
  const qos=enabled&&['qos trust dscp','qos map dscp-queue 46 to 8','qos map dscp-queue 34 to 6',
    'priority-queue out num-of-queues 1',wan+'traffic-shape 5000',wan+'rate-limit 3000'].every(one);
  const policy=arg(wan+'service-policy output '),root='policy-map '+policy;
  function classify(ip){
    for(const key of keys('R1',root+'|class ').filter(k=>k.split('|').length===2)){
      const name=key.split(' ').at(-1),group='class-map '+name+'|',acl=arg(group+'match access-group ');
      for(const rule of rules('R1','ip access-list extended '+acl)){
        if(one(rule+'|match source-address '+ip+' 255.255.255.255')&&one(rule+'|action permit'))return {group,key};
      }
    }
    return {};
  }
  const a=classify(r[1][5]),b=classify(r[2][3]);
  const classes=enabled&&!!policy&&one(lan+'service-policy input '+policy)&&one(root+'|shape average 10000')&&
    a.key!==b.key&&one(a.group+'set dscp 46')&&one(a.key+'|priority level 1')&&
    one(b.key+'|police 2000 conform-action set-dscp 10 exceed-action set-dscp 0');
  function flow(app){
    if(!zones('R1')||!addr[2]||!addr[3])return 'нет пути';
    for(const rule of rules('R1','security zone-pair LAN WAN')){
      const group=arg(rule+'|match application ');
      if(group&&!one('object-group application '+group+'|application '+app))continue;
      if(!one(rule+'|match source-address prefix '+r[0][1]))continue;
      const protocol=arg(rule+'|match protocol ');
      if(protocol&&protocol!==(app==='icmp'?'icmp':'tcp'))continue;
      return arg(rule+'|action ')||'—';
    }
    return 'нет правила';
  }
  const flows=['youtube','web','icmp'].map(flow);
  return {peers,learned,nssa,virtual,bfd,staticBfd,qos,classes,flows,dpi:flows[0]==='deny log'&&flows[1]==='permit'};
}
function krServiceChecks(m,k,add){
  const f=m.features;
  if(f.ospf){
    add('OSPF · оба соседа Full',k.peers.every(Boolean),'Сверь обе области, интерфейсы, идентификаторы и разрешение к self.');
    add('OSPF · LAN на R2',k.learned,'Проверь объявление LAN на R1 и путь между областями.');
  }
  if(f.nssa){
    add('NSSA · область 2',k.nssa,'Проверь тип области и участие интерфейса LAN.');
    add('Virtual-link',k.virtual,'Сверь встречные Router ID и непрерывность транзитной области.');
  }
  if(f.bfdO)add('BFD · OSPF',k.bfd.every(Boolean),'Проверь клиента OSPF и прохождение служебного UDP с обеих сторон.');
  if(f.bfdS)add('BFD · статический маршрут',k.staticBfd&&k.has('R1','ip route 0.0.0.0/0 '+m.source.rows[3][5]+' bfd')&&!k.has('R1','ip route 0.0.0.0/0 '+m.source.rows[3][5]),'Сверь таймеры, пару адресов и привязку BFD к маршруту.');
  if(f.dpi)add('DPI · youtube / web',k.dpi,'Сверь группу приложений, источник, порядок правил, журналирование и разрешение обычного потока.');
  if(f.qos)add('QoS · DSCP и лимиты',k.qos,'Проверь доверие, очереди, приоритет и направления обоих ограничений.');
  if(f.classes)add('QoS · class-map',k.classes,'Проверь источники ACL, классы, действия политики и обе привязки.');
}
function krServiceOutput(m,d,x,msg){
  const eco=d.name==='R2',f=m.features,n=d.name,r=m.source.rows;
  if(!x.startsWith('show ')||d.os==='ALT Linux')return false;
  const k=krState(m),lines=[];
  const both=(list,action)=>list.forEach((v,i)=>{if(eco||n===(i?'R3':'R1'))lines.push(action(v,i))});
  if(x===(eco?'show ip ospf neighbor':'show ip ospf neighbors'))
    both(k.peers,(up,i)=>r[eco?(i?7:5):6][3]+' '+(up?'Full':'Down'));
  else if(x===(eco?'show ip ospf virtual-links':'show ip ospf 1 virtual-links'))lines.push(k.virtual?'Full':'Down');
  else if(x===(eco?'show bfd session detail':'show bfd neighbors'))
    both(f.bfdS?[k.staticBfd]:k.bfd,(up,i)=>r[i+3][eco?3:5]+' '+(up?'Up':'Down')+(f.bfdS?' STATIC':' OSPF'));
  else if(x==='show ip route'){
    lines.push(...freeAddresses(d).map(a=>'C  '+networkOf(a.ip)+' '+a.port));
    for(const key of Object.keys(k.st(n).running))if(key.startsWith('ip route ')&&(!key.endsWith(' bfd')||k.staticBfd))lines.push('S  '+key.slice(9));
    if(eco&&k.learned)lines.push('O  '+r[0][1]+' via '+r[3][3]);
  }else if(!eco&&n==='R1'&&/^show qos policy binding(?: gigabitethernet 1\/0\/[12])?$/.test(x)){
    const iface=x.split(' ')[5];
    for(const [port,dir] of [['1','input'],['2','output']]){
      if(iface&&iface!=='1/0/'+port)continue;
      const prefix='interface gigabitethernet 1/0/'+port+'|service-policy '+dir+' ';
      const binding=Object.keys(k.st(n).running).find(key=>key.startsWith(prefix));
      lines.push('gi1/0/'+port+' '+dir+' '+(binding?binding.slice(prefix.length):'нет привязки'));
    }
  }
  else return false;
  return msg('Модель\n'+(lines.join('\n')||'Нет записей'));
}
