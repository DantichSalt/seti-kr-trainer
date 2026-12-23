'use strict';
// Выполнение оценивается по активной конфигурации, отдельно от сохранения.
function deviceSteps(m,d){
  if(m.kr2)return k2State(m).steps[d.name];
  const n=d.name,s=devstate(d),rows=[];
  const add=(name,ok,origin='')=>rows.push({name,ok:!!ok,origin});
  if(!m.source){
    const cfg=activeCfg(d),groups=new Map();
    for(const entry of annotations(d)){
      const top=entry.ctx[0]||entry.name;
      const label=d.os==='ALT Linux'?(/hostname/.test(top)?'Имя узла':'Сетевой профиль и его активация'):
        top.startsWith('interface ')?'Интерфейс '+top.slice(10):top.startsWith('port ')?'Порт '+top.slice(5):
        top.startsWith('ip route ')?'Статические маршруты':top.startsWith('hostname ')?'Имя устройства':
        top.startsWith('router ')?'Маршрутизация · '+top.split(' ')[1].toUpperCase():
        top.startsWith('security zone-pair ')?'Политика '+top.slice(19):top.split(' ').slice(0,2).join(' ');
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(entry);
    }
    for(const [label,entries] of groups){
      const on=entries.every(o=>cfg[o.key]&&!o.ctx.some(c=>cfg[c+'|shutdown']));
      add(label,on&&(d.os!=='ALT Linux'||label==='Имя узла'||s.active));
      rows.at(-1).pending=entries.some(o=>!!s.candidate[o.key]!==!!s.running[o.key])||
        d.os==='ALT Linux'&&on&&!s.active&&label!=='Имя узла';
    }
    if(d.os!=='ALT Linux')add('Сохранить применённые настройки',savedAll(d,m)&&!s.pending&&krSameConfig(s.saved,s.running)&&krSameConfig(s.running,s.candidate));
    return rows;
  }
  const k=krState(m),r=m.source.rows,f=m.features;
  const pc=d.os==='ALT Linux',main=n==='R1',eco=n==='R2';
  add('Имя узла '+n,pc?s.hostName===n:k.has(n,'hostname '+n));
  for(let i=0;i<9;i++){
    const [name,port]=m.rows[i];if(name!==n)continue;
    const link=m.links.find(([a,p,b,q])=>a===n&&p===port||b===n&&q===port);
    const peer=link?.[link[0]===n?2:0];
    add(port+' → '+peer+' · '+(i===0&&f.ha?'адрес по DHCP':eco?'IPv4 и привязка':'IPv4 и префикс'),k.addr[i]&&
      (!pc||(i===0&&f.ha?s.pcOptions?.['ipv4.method']==='auto'&&k.lease:s.pcOptions?.['ipv4.method']!=='auto')),'ip'+i);
  }
  if(pc){
    add('Шлюз LAN',s.active&&s.pcOptions?.gw4===r[0][3],'gw');
    add('DNS из условия',s.active&&s.pcOptions?.['ipv4.dns']===m.source.dns,'dns');
    return rows;
  }
  const loop=4+Number(n[1]),via=eco?8:main?3:4;
  add('Loopback /32',freeAddresses(d).some(a=>a.port.startsWith('loopback')&&a.ip===r[loop][1]),'lo'+loop);
  add('Маршрут по умолчанию через '+(eco?'ISP':'R2'),k.has(n,'ip route 0.0.0.0/0 '+r[via][eco?3:5]+(main&&f.bfdS?' bfd':''))&&(!main||!f.bfdS||k.staticBfd),'hop'+via);
  if(eco)add(f.fw?'Обратный маршрут к пулу PAT':'Возврат в LAN',k.reverse,'back');
  if(main&&f.fw){add('Зоны, объекты и правила транзита',k.policy);add('Трансляция адресов LAN',k.nat,'pat')}
  if(!eco&&(f.vrrp||f.ha))add('VRRP · общая группа, приоритеты и выбор Master',k.vrrp&&k.master==='R1','gw');
  if(main&&f.track)add('Track · смена Master при отказе',k.track&&k.vrrp&&!k.down&&krState(m,true).master==='R3');
  if(!eco&&f.ha){add('Согласовать DHCP на обоих vESR',k.dhcp,'pool');add('Синхронизация состояний МЭ',k.sync)}
  if(f.ospf){
    add('OSPF · соседство с '+(eco?'R1 и R3':'R2'),eco?k.peers.every(Boolean):k.peers[main?0:1]);
    if(main||eco)add('Передача сети LAN на R2',k.learned);
    if(f.nssa&&main)add('Область NSSA на LAN',k.nssa);
    if(f.nssa&&(main||eco))add('Виртуальная связь через область 1',k.virtual);
  }
  if(f.bfdO)add('BFD · соседство OSPF',eco?k.bfd.every(Boolean):k.bfd[main?0:1]);
  if(f.bfdS&&(main||eco))add('BFD · доступность соседнего узла',k.staticBfd);
  if(main&&f.dpi)add('DPI · запрет и разрешение приложений',k.dpi);
  if(main&&f.qos)add('QoS · очереди и ограничения',k.qos);
  if(main&&f.classes)add('Классификация и политика QoS',k.classes);
  add('Сохранить применённую конфигурацию',Object.keys(s.saved).length&&!s.pending&&krSameConfig(s.saved,s.running)&&krSameConfig(s.running,s.candidate));
  return rows;
}
function krOrigin(m,key){
  const {rows:r,dns,pool,patDraft}=m.source,f=m.features;
  const [kind,num]=key.match(/^([a-z]+)(\d*)$/).slice(1),i=+num;
  if(kind==='ip'){
    const [a,c]=krCells[i],net=krRefs[i],[who,port]=m.rows[i],prefix=r[net][1];
    const [base,bits]=prefix.split('/');
    const count=2**(32-Number(bits));
    const mask=[24,16,8,0].map(n=>((2**32-count)>>>n)&255).join('.');
    const sample=i===0&&f.ha?'Это ожидаемый адрес аренды. Получи его автоматически после настройки DHCP.':'Соедини адрес узла с длиной префикса через /.';
    return [[a,c],who+' · '+port+'. Строка '+(a+1)+', столбец '+(c+1)+' «Его адрес» справа от имени. Префикс в строке '+(net+1)+', столбец 2. '+prefix+' даёт маску '+mask+' и '+count+' адресов (2 в степени (32 − '+bits+')). Первый адрес '+base+' обозначает сеть, последний — broadcast. '+sample+' Проверь адрес и префикс во вкладке «Факт».',port,[net,1]];
  }
  if(kind==='gw')return [[0,3],'Строка 1, столбцы 3 и 4. '+(f.vrrp||f.ha?'R1 и R3 имеют разные физические адреса. VIP общий и переходит к Master, поэтому шлюз конечных узлов при переключении остаётся тем же.':'В этом варианте VRRP не требуется. Пакеты за пределы LAN передаёт R1 через свой локальный порт.')+' Шлюз должен находиться в сети клиента. Проверь маршрут по умолчанию и ping до шлюза.',current().os==='ALT Linux'?'ens19':'gi1/0/1'];
  if(kind==='hop'||kind==='back'){
    const row=kind==='back'?3:i,col=row===8||kind==='back'?3:5;
    return [[row,col],'Строка '+(row+1)+', столбец '+(col+1)+'. Следующий узел — сосед '+r[row][col-1]+' на том же участке /30. Два доступных адреса принадлежат разным концам линии. Выбери адрес соседа, свой адрес оставь на интерфейсе. '+(kind==='back'?'Сверь путь к '+(f.fw?'пулу PAT.':f.ospf?'LAN через OSPF.':'LAN.'):'Маршрут по умолчанию используется при отсутствии более точного пути.')+' Проверь таблицу маршрутов и ping до соседа.',kind==='back'?m.ge[0]:row===8?m.ge[2]:'gi1/0/2'];
  }
  if(kind==='lo')return [[i,3],'Строка '+(i+1)+', столбцы 2 и 4. Loopback принадлежит самому маршрутизатору. Префикс /32 выделяет единственный адрес. '+(f.ospf?'По условию его значение также используется как Router ID. ':'')+'Сверь строку lo с активным адресом логического интерфейса.'];
  if(kind==='pat')return [null,'Условие задания по NAT. '+(patDraft?'Пул '+patDraft+' содержит два адреса узлов между адресом сети и broadcast. ':'Сверь выданный пул. ')+'На R2 проверь обратный маршрут к пулу.'];
  if(kind==='pool')return [[0,1],'Диапазон '+pool.join(' – ')+' указан в задании по DHCP. Оба конца должны принадлежать префиксу первой строки. Исключи адреса маршрутизаторов, VIP и сервера. Проверь аренду PC1.'];
  return [null,'Вводная часть задания указывает DNS '+dns+'. Это удалённый узел. Сравни адрес DNS в активном профиле, затем проверь достижимость по IP. Успешный ping не подтверждает разрешение имён.'];
}
function showOrigin(m,key,box){
  const [cell,description,port,net]=krOrigin(m,key);
  const guide=$('addressGuide');
  if(guide){
    const cards=krAddressCards(m);
    const i=cards.findIndex(a=>a.name===current().name&&(
      key.startsWith('ip')?a.port===port:key.startsWith('lo')?a.segment==='Loopback':
      key==='gw'?a.segment==='LAN':/^(hop|back)/.test(key)&&a.port===port));
    if(i>=0)guide.selectCard(i);
    guide.open=false;
  }
  const host=$('workspaceAddresses');
  host.querySelector('[data-sheet=source]').click();
  const rows=host.querySelectorAll('tbody tr');
  for(const [i,j] of [net,cell].filter(Boolean)){
    const target=rows[i].cells[j];
    target.classList.add('givenCell');
    const wrap=target.closest('.tabler');
    wrap.scrollTop=target.offsetTop-wrap.clientHeight/2;
    wrap.scrollLeft=target.offsetLeft-wrap.clientWidth/2;
  }
  for(const p of $('map').querySelectorAll('[data-port]'))p.classList.toggle('originPort',!!port&&p.closest('[data-node]').dataset.node===current().name&&p.dataset.port.includes(port));
  box.textContent=description;box.closest('details').scrollTop=0;
}
function refreshStudy(m){
  const plan=$('devicePlan');
  if(!plan){if(m.repair)packetLesson(m);return}
  $('addressGuide')?.sync();
  if(m.source)packetLesson(m);
  const d=current(),steps=deviceSteps(m,d);
  const s=devstate(d);
  const dirty=Object.keys({...s.running,...s.candidate}).filter(k=>!!s.running[k]!==!!s.candidate[k]);
  const status=step=>{
    if(step.pending)return 'Требуется применить';
    if(step.name.startsWith('Сохранить')&&(s.pending||dirty.length||!krSameConfig(s.saved,s.running)))return 'Требуется применить';
    if(m.source){
      const token=/^ip\d/.test(step.origin)?m.rows[+step.origin.slice(2)][1]:
        step.origin.startsWith('lo')?'loopback':step.origin.startsWith('hop')?'ip route':
        step.name.startsWith('Имя')?'hostname':step.name.match(/OSPF|BFD|VRRP|DHCP|Track|QoS|DPI/i)?.[0].toLowerCase();
      if(d.os==='ALT Linux'&&s.profileName&&!s.active&&!step.name.startsWith('Имя'))return 'Требуется применить';
      if(token&&dirty.some(k=>k.includes(token.replace(/^gi(?=\d)/,'gigabitethernet '))))return 'Требуется применить';
      if(!step.ok&&Object.keys(s.running).some(key=>/ospf|vrrp|bfd|failover|dhcp/.test(key))&&/соседство|обоих|выбор Master|синхронизация|Передача сети/i.test(step.name))return 'Требуется проверить';
    }
    return step.ok?'Настроено':'Не настроено';
  };
  const diagnostics=m.source?coachDiagnostics(m,d):d.checks.map(c=>c.cmd);
  const report=diagnostics.length&&diagnostics.some(c=>!s.seen[c])?'<small>Диагностика · Требуется проверить</small>':'';
  const html='<summary>Что необходимо настроить на '+esc(d.name)+' · '+steps.filter(x=>x.ok).length+' / '+steps.length+'</summary>'+
    '<div class="planNotes"></div><ol class="planSteps">'+steps.map(step=>{
      const {name,origin}=step,label=status(step);
      return '<li class="'+(label==='Настроено'?'done':'todo')+'">'+
        (origin?'<button type="button" class="originLink" data-origin="'+origin+'">'+esc(name)+'</button>':'<span>'+esc(name)+'</span>')+
        '<small>'+label+'</small></li>';
    }).join('')+'</ol>'+report;
  if(plan.dataset.signature===html)return;
  if(plan.dataset.node!==d.name)plan.scrollTop=0;
  plan.dataset.node=d.name;
  plan.dataset.signature=html;
  plan.innerHTML=html;
  if(!m.source){
    const text=plan.querySelector('.planNotes');
    const goals=m.unified?[...new Set(m.tasks.flatMap(t=>t.goals.filter(x=>x.startsWith(d.name+' · '))))]:[];
    const list=document.createElement('ol');
    for(const item of (goals.length?goals:(d.goal||m.desc||'').split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z])|\n/)).filter(Boolean)){
      const li=document.createElement('li');li.textContent=item;list.append(li);
    }
    if(list.childElementCount)text.append(list);
  }
  for(const b of plan.querySelectorAll('[data-origin]'))b.onclick=()=>showOrigin(m,b.dataset.origin,plan.querySelector('.planNotes'));
}
function studyPanel(task,m){
  if(store.view!=='practice'&&(!m.source||krTimed()))return;
  if(m.repair){
    installPacketLesson(m,task);
    return;
  }
  const guided=store.studyMode!=='solo';
  const plan=deskSection(task,'План',guided);plan.id='devicePlan';
  const checks=task.querySelector('.quickChecks');
  (checks||task.querySelector('.stage2-titlebar')).after(plan);
  krInstallGuide(m,plan,guided);
  if(m.source){
    krMathPanel(m,task);
    ($('addressGuide')||plan).before($('addressPractice'));
    installPacketLesson(m,task);
  }
  refreshStudy(m);
}

Object.assign(purposes,{
  hostname:'Задаёт имя маршрутизатора по подписи на схеме.',
  'dns-server':'Передаёт клиенту адрес DNS из условия при выдаче аренды.',
  'show ip route':'Показывает активные маршруты. Сопоставь префикс назначения и адрес следующего узла.',
  'show ip ospf neighbors':'Проверь идентификатор соседа и состояние Full на vESR.',
  'show ip ospf neighbor':'Проверь соседей EcoRouter на обеих транзитных линиях.',
  'show ip ospf 1 virtual-links':'Проверяет состояние виртуальной связи процесса 1 на vESR.',
  'show ip ospf virtual-links':'Проверяет виртуальную связь с другой границей транзитной области на EcoRouter.',
  'show bfd neighbors':'Проверяет состояние BFD до транзитного соседа на vESR.',
  'show bfd session detail':'Показывает состояние и участников сессии BFD на EcoRouter.',
  'show vrrp':'Показывает, кто сейчас отвечает за общий адрес и какой приоритет действует.',
  'show tracks':'Проверяет наблюдаемую линию R1 и связь с изменением приоритета.',
  'show ip dhcp server failover':'Проверяет состояние пары DHCP. Сверь выдачу аренды на PC1 отдельно.',
  'show ip firewall failover':'Проверяет состояние синхронизации МЭ по конфигурациям участников.',
  'show qos policy binding':'Проверь направления привязок на входе LAN и выходе WAN.'
});
function commandLesson(m,d,cmd,context=[]){
  const pc=d.os==='ALT Linux',eco=d.os==='EcoRouter';
  const identity=pc?'ALT Linux 10.4':eco?'EcoRouterOS · версия не уточнена':'Eltex vESR 1.34';
  const mode=pc?'оболочка root':context.length?context.join(' → '):/^(configure|show|commit|confirm|write|ping)/.test(cmd)?'исполнительный режим':'глобальная конфигурация';
  const info=[d.name+' · '+identity+' · '+mode,explanation(d,cmd,context)];
  const reason=krAddressInCommand(m,d,cmd);
  if(reason)info.push(reason);
  if(m.kr2)return k2Explain(m,d,cmd,context,info,reason);
  let test=pc?'nmcli device show ens19':'show running-config',issue=pc?'Проверь имя и активацию профиля.':'Проверь уровень CLI и применение изменений.';
  const path=context.concat(cmd).join('|');
  const ips=cmd.match(/\b(?:\d+\.){3}\d+\b/g)||[];
  for(const ip of new Set(ips)){
    const row=m.source.rows.findIndex(r=>r.some(value=>value.split('/')[0]===ip));
    if(row>=0){
      if(reason&&!cmd.startsWith('ip route '))continue;
      const fields=m.source.rows[row],col=fields.findIndex((value,j)=>j>1&&value===ip);
      info.push(ip+' — строка '+(row+1)+(col>0?', столбец '+(col+1)+' ('+fields[col-1]+')':', префикс участка')+'.');
    }else if(ip===m.source.dns)info.push(ip+' — DNS из вводной части задания.');
    else if(m.source.pool.includes(ip))info.push(ip+' — граница диапазона аренды из задания DHCP.');
    else if(m.source.patDraft&&inSubnet(ip,m.source.patDraft))info.push(ip+' — пул PAT из задания по трансляции.');
    else if(ip==='0.0.0.0'&&cmd.includes('/0'))info.push('0.0.0.0/0 охватывает все адреса и применяется при отсутствии более точного маршрута.');
  }
  if(/^nmcli con add/.test(cmd))info.push('con-name — имя создаваемого профиля, ifname — порт ens19. '+(cmd.includes('method auto')?'auto запрашивает параметры у DHCP.':'ip4 — адрес с префиксом, gw4 — сосед в LAN, ipv4.dns — удалённый DNS.'));
  if(cmd==='match protocol ospf')info.push('OSPF — IP-протокол 89. Для числовой записи используй match protocol-id 89. Это не номер порта TCP или UDP.');
  if(cmd.startsWith('vrrp priority track '))info.push('На LAN-интерфейсе R1 привяжи Track 1 к VRRP. При отключении порта к R2 приоритет станет 150 − 100 = 50, ниже 100 у R3.');
  if(eco&&cmd.startsWith('network '))info.push('В процессе OSPF укажи префикс транзитной линии. После area идёт идентификатор области, он должен совпадать у соседей.');
  if(/ip route /.test(cmd)){test='show ip route';issue='Не подставляй свой адрес вместо адреса соседа. Проверь доступность next-hop.'}
  else if(/bfd/i.test(path)){test=eco?'show bfd session detail':'show bfd neighbors';issue='Сверь локальный и удалённый адреса, интервалы и множитель на обоих концах.'}
  else if(/ospf|virtual-link/.test(path)&&!path.includes('security zone-pair')){test=eco?'show ip ospf neighbor':'show ip ospf neighbors';issue='Сверь номера областей на линии и уникальность Router ID.'}
  else if(/track/.test(path)){test='show tracks';issue='Проверь, что отслеживается транзит к R2, а не LAN.'}
  else if(/vrrp/.test(path)){test='show vrrp';issue='Сверь группу и VIP на двух узлах. Их физические адреса должны различаться.'}
  else if(/dhcp/.test(path)&&!pc){test='show ip dhcp server failover';issue='Сверь границы пула и шлюз с данными LAN.'}
  else if(/ip firewall failover/.test(path)){test='show ip firewall failover';issue='Сверь параметры партнёров и направление обмена.'}
  else if(/policy-map|class-map|service-policy/.test(path)){test='show qos policy binding gi1/0/'+(path.includes('1/0/1')?'1':'2');issue='Проверь источник ACL и направление привязки политики.'}
  else if(/security zone-pair|nat source/.test(path))issue='Сверь порядок правил, направление и включение правила.';
  else if(/ip address|interface |service-instance|port ge/.test(path)){test='show ip route';issue='Сверь порт и префикс. У R2 проверь привязку логического интерфейса к порту.'}
  if(!/^(show|ping|nmcli device)/.test(cmd))info.push('Проверка после применения — '+test+'. '+issue);
  return info.filter(Boolean).join('\n');
}

// Одни и те же объяснения в разборе ЛР, тематических задач и обеих КР.
function protocolNote(cmd,ctx=[]){
  const scope=ctx.join('|');
  if(/^network /.test(cmd)&&/router bgp|address-family/.test(scope))
    return 'Объявляет указанный префикс через BGP. Сначала найди маршрут с точно такой же длиной маски в локальной таблице. Established сам по себе не создаёт анонс.';
  if(/^network .* area /.test(cmd))return 'Включает OSPF на интерфейсах, попавших в сеть до слова area. Последний аргумент — область. Сверь её с противоположной стороной.';
  if(cmd==='exit-address-family')return 'Закрывает раздел семейства адресов и возвращает к процессу BGP на EcoRouter.';
  if(cmd.includes('route-reflector-client'))return 'Помечает соседа или группу клиентами отражателя. Проверь получение префикса на другом клиенте, иначе ты проверишь только половину пути.';
  if(cmd.includes('peer-group'))return cmd.endsWith('peer-group')?'Создаёт набор общих свойств соседей. Само объявление группы ещё не привязывает соседей.':'Сосед слева наследует настройки группы справа. Проверь её AS и источник соединения.';
  if(cmd.includes('update-source'))return 'Задаёт локальный источник TCP-сессии BGP. Удалённая сторона должна ожидать именно этот адрес и иметь обратный маршрут к нему.';
  if(cmd.includes('ebgp-multihop'))return 'Задаёт допустимый TTL для внешнего соседства. При работе через loopback адрес соседа не принадлежит непосредственно подключённому транзиту.';
  if(cmd.includes('fall-over bfd'))return 'Связывает BGP с BFD. Сигнал об отказе позволяет сбросить соседство до истечения обычного таймера BGP.';
  if(cmd.includes('remote-as'))return 'Номер AS напротив. Сравни с номером процесса BGP на соседе, затем со своим, чтобы определить тип сессии.';
  if(cmd.startsWith('address-family ipv4'))return 'Открывает параметры обмена одноадресными IPv4-маршрутами. Проверь активацию семейства для каждого соседа.';
  if(cmd.startsWith('ip nhrp map '))return 'Первый адрес принадлежит туннелю, второй — транспортной сети. Чтобы добраться до второго, NHRP ещё не должен требоваться.';
  if(cmd.startsWith('ip nhrp nhs '))return 'Выбирает сервер регистрации по внутреннему адресу Hub. Проверь соответствие этому адресу в карте NHRP.';
  if(cmd.includes('session-id '))return 'Номер идентифицирует сессию L2TPv3. Сравни local на одной стороне с remote на другой, а затем наоборот.';
  if(/^(local|remote) network /.test(cmd))return 'Селектор IPsec отбирает трафик. На другой стороне направления сетей меняются местами. Уточнение protocol сужает набор пакетов.';
  if(cmd.startsWith('bind-interface vti'))return 'Связывает IKE-шлюз с виртуальным интерфейсом. Решение о передаче через такой VPN принимает таблица маршрутов.';
  if(cmd.startsWith('traffic-shape '))return 'Задаёт исходящую скорость в кбит/с. При коротком всплеске избыток ждёт в очереди, при её переполнении возможны потери.';
  if(cmd.startsWith('rate-limit '))return 'Ограничивает входящий поток на этом порту. Сверь направление относительно устройства, а не пользователя.';
  if(/^ip route \S+ \S+$/.test(cmd))return 'Первый аргумент — удалённая сеть с префиксом, второй — следующий узел. Сначала проверь путь до соседа, затем обратный маршрут из удалённой сети.';
  return '';
}

// Отчёт по последнему ping. Не открывает окно и не подменяет вывод CLI.
function packetLesson(m){
  const panel=$('packetSteps'),t=packetTrace;
  if(!panel||krTimed())return;
  const valid=t&&t.stage===stage()&&t.module===m&&t.device===current().name&&t.view===store.view&&!t.exam;
  const key=valid?String(t.serial):current().name;
  if(panel.dataset.key===key)return;
  panel.dataset.key=key;
  const summary=panel.querySelector('summary');
  summary.textContent='Путь пакета'+(valid?' · '+(t.ok?'есть ответ':'разобрать сбой'):' · как проверить');
  const body=panel.lastElementChild;
  if(!valid){
    body.textContent='В терминале выполни ping с IP из своей таблицы. Начни с адреса соседа в той же сети, затем проверь удалённый узел. Здесь появится разбор последней попытки с этого устройства.';
    return;
  }
  const lines=t.steps||[],failure=lines.find(x=>!x.pass);
  body.innerHTML='<p>Последний ping · '+esc(t.ip)+' · расчёт модели</p><p>'+esc(t.nodes.join(' → '))+'</p>'+
    '<ol>'+lines.map(x=>'<li>'+(x.pass?'✓':'×')+' <b>'+esc(x.where)+'</b> · '+esc(x.note)+'</li>').join('')+'</ol>';
  if(failure){
    const jokes={
      address:['В прописке указан сосед. Пакету уже выдали чужие тапочки.','С маской /32 ты сам себе весь район.'],
      port:['Дверь есть. Ручку с той стороны ещё не прикрутили.','Свет в подъезде горит, но лифт отключили.'],
      gateway:['Спросил дорогу у собственного отражения. Оно тоже здесь впервые.','Курьер вышел из квартиры и упёрся в стену. Проверь номер подъезда.'],
      firewall:['Пропуск в здание и разрешение пройти насквозь — две разные бумажки.','Охранник прочёл первое подходящее правило и ушёл пить чай.'],
      ospf:['На двери одна область, в паспорте другая. Соседи вызвали участкового.','Hello отправили. На новоселье пока никто не пришёл.'],
      bgp:['Дипломаты созвонились бы, если бы до посольства была дорога.','У посольства два телефона. С какого ты обещал позвонить?'],
      announce:['Дипотношения установили, список товаров забыли дома.','Сосед подписался на рассылку. Рассылать пока нечего.'],
      back:['Туда — экспресс. Обратно — «маршрут не обслуживается».','Запрос уехал в отпуск. Обратный билет никто не купил.'],
      tunnel:['Метро нарисовали. До входа в метро тоже надо доехать.','Курьеру выдали матрёшку. Проверь, кто снимает каждый слой.'],
      route:['Навигатор бодро сказал «поехали» и закрылся.','Указатель на ЛАН есть. Стрелку ещё не согласовали.']
    };
    body.innerHTML+='<p><b>Что проверить</b> · '+esc(failure.repair)+'</p><p><i>'+esc(randomFrom(jokes[failure.kind]||jokes.route))+'</i></p>';
  }
}
function installPacketLesson(m,parent){
  const panel=deskSection(parent,'Путь пакета');
  panel.id='packetSteps';
  panel.append(document.createElement('div'));
  if(m.repair)parent.prepend(panel);else $('addressPractice').before(panel);
  const control=button(document.querySelector('.krActions'),'Путь пакета',()=>{
    panel.open=true;packetLesson(m);panel.scrollIntoView({block:'nearest'});
  });
  control.id='showPacket';control.setAttribute('aria-controls',panel.id);
}
