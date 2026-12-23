'use strict';
// КР №1. Нумерация строк начинается с 1 в пояснениях и с 0 в модели.
const krColumns=['Участок','Префикс','Узел','Его адрес','Узел','Его адрес'];
const krCells=[[1,5],[2,3],[0,5],[3,3],[1,3],[4,3],[3,5],[4,5],[8,5],[8,3]];
function krOriginal(data){
  if(data.kr2)return k2Table(data);
  return tableGrid(krColumns,data.rows)+
    '<div class="paperNote">Строки 1–3 — общая LAN. Адрес справа от узла. Прочерк — нет пары. DNS — '+esc(data.dns)+'.</div>';
}
function krPaper(d,ticket){
  if(d.kr2)return k2Paper(d);
  const f=krFeatures(ticket),generated=!!d.ticket;
  const check={
    fw:'Сопоставь правила в обоих направлениях и проверь доступность DNS по IP из LAN с трансляцией адреса.',
    ospf:'Проверь соседей на двух транзитах и маршрут к LAN на R2.',
    nssa:'Проверь тип области и состояние виртуального соединения на обоих концах.',
    vrrp:'Сравни роли R1 и R3. Проверь доступность общего адреса с PC1.',
    track:'Сравни роли до отказа транзита, при отказе и после восстановления.',
    ha:'Проверь выдачу адреса PC1, статусы DHCP и синхронизации МЭ на обоих маршрутизаторах.',
    bfdO:'Проверь обе сессии и привязку к OSPF.',bfdS:'Сравни наличие маршрута при рабочей и недоступной сессии.',
    dpi:'Сопоставь действие на запрещённое приложение и обычный веб-трафик.',
    qos:'Проверь распределение по очередям и лимиты входящего и исходящего трафика.',
    classes:'Сопоставь классы клиента и сервера с действиями политики.'
  };
  const features=VARIANTS[ticket].slice(1);
  let html='<b>Контрольная работа № 1 · Вариант '+ticket+'</b><p class="paperOrigin">'+
    (generated?'Учебный набор № '+d.seed+'. Адреса и уточнения сгенерированы.':'Личная таблица · условие восстановлено по материалам варианта 3.')+'</p>'+
    '<p>ISP предварительно настроен, выход в интернет существует. DNS — '+esc(d.dns)+'. '+
    (f.ha?'PC1 получает адрес по DHCP. ':'')+(f.vrrp||f.ha?'Шлюз LAN — VIP R1/R3. ':'')+'</p>'+
    '<p>В этом варианте — '+features.map(id=>esc(titles[id])).join(', ')+'.</p>';
  const section=(i,label,steps,control)=>{
    html+='<h3>Задание '+i+'. '+esc(label)+'</h3><ol>'+steps.map(text=>'<li>'+esc(text)+'</li>').join('')+
      '</ol><p><strong>Контроль.</strong> '+esc(control)+'</p>';
  };
  const steps=generated?[
    'Назначь имена R1 и R3 на Eltex vESR, R2 на EcoRouter.',
    'Задай адреса loopback по строкам lo R1, lo R2, lo R3.',
    'Настрой IPv4 на всех интерфейсах по таблице и схеме. На R2 каждой линии соответствует отдельный логический интерфейс и нетегированный service-instance.',
    d.requirements[1],d.requirements[2],'Сохрани конфигурацию на каждом маршрутизаторе.'
  ]:d.requirements.slice(0,2);
  section(0,'Преднастройка',steps,'Проверь ping R1 → R2 и R3 → R2 на своих линиях, R1 → Srv-DMZ.');
  const order=['fw','ospf','nssa','bfdO','bfdS','vrrp','track','ha','dpi','qos','classes'].filter(id=>f[id]);
  const items=generated?Object.fromEntries(order.map((key,i)=>[key,d.requirements[3+i]])):
    Object.fromEntries(features.map((key,i)=>[key,d.requirements[2+i]]));
  features.forEach((key,i)=>{
    const text=items[key];
    if(!text)return;
    const steps=text.split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z])/);
    section(i+1,titles[key]+(courseLab[key]?' · ЛР '+courseLab[key]:''),steps,check[key]);
  });
  if(!generated&&d.requirements.length>features.length+2)html+='<p>'+esc(d.requirements.slice(2+features.length).join(' '))+'</p>';
  html+='<p><b>Итоговая проверка.</b> '+esc(generated?d.requirements.at(-1):'Проверь сохранение конфигураций и достижимость узлов.')+'</p>'+
    '<p class="small">Рекомендуемый порядок — первые 15–20 минут на адресацию, затем задания по темам. Оставь время на сохранение, проверку соседства и ping.</p>';
  return html;
}
function krWorking(m){
  const draft=slot().calculations||={};
  const field=(id,label)=>'<input data-draft="'+id+'" aria-label="'+esc(label)+'" value="'+esc(draft[id]||'')+'" autocomplete="off">';
  const rows=krAddressCards(m).filter(a=>a.name!=='ISP').map(({name,port},i)=>{
    const route=m.kr2?'next'+i:i<2?'gw':i===8?'hop':'next'+i;
    return '<tr><td>'+esc(name)+'</td><td>'+esc(port)+'</td><td>'+field('ip'+i,name+' '+port+' адрес с префиксом')+'</td><td>'+
      field(route,name+' '+port+' шлюз или next-hop')+'</td></tr>';
  });
  return '<div class="tabler"><table><thead><tr><th>Узел</th><th>Порт</th><th>Мой IP / префикс</th><th>Мой шлюз / next-hop</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
}
// В черновике, вопросах и ручной сверке используется один ответ.
function krSaveCalculation(key,source){
  (slot().calculations||={})[key]=source.value;
  for(const field of document.querySelectorAll('#workspaceAddresses [data-draft],#stepQuiz [data-answer-key],#dialog[open] [data-answer-key]')){
    if((field.dataset.draft||field.dataset.answerKey)!==key)continue;
    if(field!==source)field.value=source.value;
    field.removeAttribute('aria-invalid');
    const feedback=field.closest('.krFields')?.parentElement.querySelector('.krFeedback');
    if(feedback)feedback.textContent='Ответ изменён. Нажми «Сверить» для новой проверки.';
  }
  save();
}
function krAddressViews(m,host){
  const toolbar=host.querySelector('.paperTabs');
  for(const [id,title] of [['source','Исходная'],['draft','Мои расчёты'],['live','Факт']]){
    const b=button(toolbar,title,()=>{host.dataset.sheet=id;host.open=true;refreshPaper(m,host)});
    b.dataset.sheet=id;
  }
  host.dataset.sheet='source';
  host.addEventListener('input',e=>{
    const key=e.target.dataset.draft;if(!key)return;
    krSaveCalculation(key,e.target);
  });
  refreshPaper(m,host);
}
function refreshPaper(m,host){
  const sheet=host.dataset.sheet;
  if(!sheet)return;
  host.querySelectorAll('button[data-sheet]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sheet===sheet)));
  const html=sheet==='live'?sourceTable(m):sheet==='draft'?krWorking(m):krOriginal(m.source);
  const old=host.querySelector('.tabler');
  if(host.dataset.signature!==html&&(host.dataset.rendered!==sheet||!old.contains(document.activeElement))){
    const y=host.dataset.rendered===sheet?old.scrollTop:0,x=host.dataset.rendered===sheet?old.scrollLeft:0;
    host.querySelector('.paperNote')?.remove();
    old.outerHTML=html;host.dataset.signature=html;host.dataset.rendered=sheet;
    host.querySelector('.tabler').scrollTo(x,y);
  }
  if(sheet==='source'&&krGuideEnabled(m)){
    const table=host.querySelector('table');
    if(!table.classList.contains('guidedSource')){
      table.classList.add('guidedSource');
      const cards=krAddressCards(m);
      const link=([r,c],i)=>{
        const cell=table.tBodies[0].rows[r].cells[c],value=cell.textContent;
        const b=button(cell,value,()=>$('addressGuide')?.selectCard(i,true));
        b.className='explainIP';
        b.title='Разобрать адрес · '+cards[i].name+' · '+cards[i].port;
        cell.replaceChildren(b);
      };
      cards.forEach((card,i)=>{
        link(card.cell,i);
        if(m.kr2&&!m.source.photo&&card.via)link([i,4],i);
      });
      if(!m.kr2)link([0,3],0);
      if(!host.querySelector('.paperNote'))host.insertAdjacentHTML('beforeend','<div class="paperNote"></div>');
      host.querySelector('.paperNote').textContent='Нажми на адрес для разбора рядом с терминалом.'+(m.kr2?'':' Строки 1–3 — общая LAN. DNS — '+m.source.dns+'.');
    }
    $('addressGuide')?.mark(false);
  }
  const who=current().name,ctx=portContext(current());
  const rows=[...host.querySelectorAll('tbody tr')];
  for(const row of rows){
    row.classList.toggle('currentRow',sheet!=='source'&&row.cells[0].textContent===who);
    row.querySelectorAll('td').forEach(cell=>cell.classList.remove('givenCell','relatedCell'));
  }
  if(m.source?.photo&&sheet==='source'){
    for(const a of krAddressCards(m).filter(a=>a.name===who)){
      const [r,c]=a.cell;
      for(const col of [c-1,c])rows[r].cells[col].classList.add(ctx.match(a.port)?'givenCell':'relatedCell');
    }
    return;
  }
  if(m.kr2){for(const row of rows)row.classList.toggle('currentRow',row.cells[0].textContent===who);return}
  if(sheet==='source'){
    m.rows.forEach(([name,port],i)=>{
      if(name!==who)return;
      const [row,col]=krCells[i],cells=rows[row].cells;
      for(const j of [col-1,col])cells[j].classList.add(ctx.match(port)?'givenCell':'relatedCell');
    });
    if(/^R[123]$/.test(who))for(const j of [2,3])rows[4+Number(who[1])].cells[j].classList.add('relatedCell');
  }
}

// Координаты хранятся относительно исходной таблицы, без строки заголовка.
// Один и тот же разбор используется в таблице и в объяснениях команд.
function krAddressCards(m){
  const s=m.source;
  if(s.photo)return s.rows.map(([name,port,cidr,segment,via],i)=>{
    const cell=s.cells[i];
    return {name,port,cidr,segment,via,cell,prefix:[cell[0],1],peer:via?[cell[0],cell[1]===3?5:3]:null};
  });
  if(m.kr2)return s.rows.map(([name,port,cidr,segment,via],i)=>{
    const peer=via?s.rows.findIndex(row=>row[3]===segment&&k2host(row[2])===via):-1;
    return {name,port,cidr,segment,via,cell:[i,3],prefix:[i,3],peer:peer>=0?[peer,3]:null};
  });
  const cards=m.rows.map(([name,port],i)=>{
    const row=krRefs[i],cell=krCells[i],lan=row===0;
    const peer=lan?(i<2?[0,3]:null):[row,cell[1]===3?5:3];
    return {name,port,cell,prefix:[row,1],cidr:krIP(m,i),peer,
      segment:lan?'LAN':s.rows[row][2]+' ↔ '+s.rows[row][4],
      via:peer?s.rows[peer[0]][peer[1]]:'',lease:i===0&&m.features.ha};
  });
  for(let i=5;i<=7;i++)cards.push({name:'R'+(i-4),port:i===6?'loopback.1':'loopback 1',cidr:s.rows[i][1],cell:[i,3],prefix:[i,1],segment:'Loopback'});
  return cards;
}

function krSubnetText(cidr){
  const [addr,len]=cidr.split('/'),size=2**(32-len);
  const dotted=n=>[24,16,8,0].map(bit=>(n>>>bit)&255).join('.');
  const mask=dotted(2**32-size),net=networkOf(cidr),base=ipNumber(k2host(net));
  if(len==='32')return '/32 ('+mask+') обозначает ровно один адрес '+addr+'. У него нет второго конца линии.';
  if(len==='31')return '/31 ('+mask+') объединяет два адреса линии точка-точка.';
  return '/'+len+' = '+mask+'. Обнуляем '+(32-len)+' младших бит адреса и получаем сеть '+net+'. В блоке '+size+
    ' адресов. Крайние заняты сетью и широковещательным адресом '+dotted(base+size-1)+'. Узлам доступны '+dotted(base+1)+' – '+dotted(base+size-2)+'.';
}

function krAddressReason(m,a){
  const [row,col]=a.cell,source=m.source,own=k2host(a.cidr),prefix='/'+a.cidr.split('/')[1];
  const local=a.name+' · '+a.port,loop=a.segment==='Loopback';
  const lines=[];
  if(m.kr2&&!source.photo){
    lines.push('Строка '+(row+1)+' · '+local+' → '+a.segment+'. В графе «Дано · IP» уже записан адрес с префиксом '+a.cidr+'. '+
      (a.segment==='WAN'?'Адрес PE и его шлюз заданы в условии на фото.':'Значение взято из учебного набора № '+source.seed+'.')+
      (source.rows[row][5]?' Метка '+source.rows[row][5]+' нужна для сверки с фото. В CLI используй имя порта модели.':''));
  }else{
    const side=col===5?'правой':'левой';
    lines.push('Строка '+(row+1)+'. В '+side+' паре найди '+a.name+' и возьми '+own+' сразу справа от имени (столбец '+(col+1)+'). '+
      (a.prefix[0]!==row?'Пустая графа «Префикс» продолжает общую LAN из строки 1. ':'')+
      'Из '+(source.sheet||source.rows)[a.prefix[0]][1]+' в столбце 2 берём только '+prefix+'. '+(a.lease?'Ожидаем аренду '+a.cidr+' по DHCP. Вручную её не прописываем.':'Для '+a.port+' получается '+a.cidr+'.'));
  }
  const eco=m.kr2?a.name==='PE'&&!source.f.dm:a.name==='R2';
  if(eco&&!loop){
    const logical=m.kr2?row-6:m.ge.indexOf(a.port);
    const label=m.kr2?'':'E'+(logical+1)+' — метка линии на схеме. ';
    lines.push(label+'В учебном примере физический порт '+a.port+' связывают через service-instance с e'+logical+'. IP назначают на логический интерфейс e'+logical+'.');
  }
  if(a.name==='ISP')lines.push('Провайдер уже настроен. С этой стороны линии взят шлюз для '+(m.kr2?'PE':'R2')+' — '+own+'. Отдельно настраивать ISP не нужно.');
  else if(loop)lines.push('Это логический адрес самого '+a.name+'. Он не указывает на соседа. Для Router ID по условию берут '+own+' без /32.');
  else if(a.peer){
    const [r,c]=a.peer;
    const peer=source.photo?source.sheet[r][c-1]:m.kr2?source.rows[r][0]+' · '+source.rows[r][1]:source.rows[r][c-1];
    const pc=/^(PC|Srv)/.test(a.name);
    const isDefault=m.kr2?!source.photo&&(a.segment==='WAN'||(a.name==='BR'&&source.f.under&&!source.f.dual)):a.name!=='R2'||r===8;
    const dest=pc?'Шлюз':isDefault?'Шлюз по умолчанию':'Сосед на линии';
    lines.push(dest+' — '+a.via+' ('+peer+', строка '+(r+1)+', столбец '+(c+1)+'). '+
      (m.kr2&&!source.photo?'Сверь с графой «Шлюз / сосед» в строке '+(row+1)+'. ':'')+
      (pc?(!m.kr2&&(m.features.vrrp||m.features.ha)?'Это общий VIP. При смене активного R1 или R3 клиент продолжает отправлять пакеты на тот же адрес.':'Именно этот порт маршрутизатора доступен из локальной сети ПК и принимает пакеты в другие сети.'):
       dest==='Шлюз по умолчанию'?'Если для цели нет более точного маршрута, 0.0.0.0/0 направляет пакет соседу. Свой '+own+' оставь на порту.':
       'Это другой конец той же сети. Само наличие соседа не требует маршрута по умолчанию.')+
      ' В поле следующего узла указывают IP без префикса.');
  }else if(a.segment.startsWith('LAN')){
    lines.push('Это локальный порт маршрутизатора. '+(!m.kr2&&(m.features.vrrp||m.features.ha)?'Клиенты используют общий VIP '+source.rows[0][3]+' из строки 1. Свой IP остаётся на каждом маршрутизаторе.':'Для клиентов этой LAN он служит шлюзом.')+' Выход во внешнюю сеть ищи на другом порту.');
  }else{
    const neighbors=source.rows.filter(r=>r[3]===a.segment&&r[0]!==a.name).map(r=>r[0]+' '+r[2]);
    lines.push('Логическая сеть '+a.segment+'. В ней также находятся '+neighbors.join(', ')+'. Отличай эти адреса от внешних адресов, между которыми строится туннель.');
  }
  return lines;
}

function krGuideEnabled(m){
  return m.source&&!krTimed()&&!m.repair&&m.drill?.mode!=='solo';
}
function krInstallGuide(m,plan,guided){
  if(!krGuideEnabled(m))return;
  const panel=deskSection(plan.parentNode,'Как читать адреса',guided);
  panel.id='addressGuide';plan.before(panel);
  const cards=krAddressCards(m);
  const select=document.createElement('select');
  select.setAttribute('aria-label','Разобрать адрес устройства и порта');
  cards.forEach((a,i)=>select.add(new Option(a.name+' · '+a.port+' → '+a.segment,i)));
  const body=document.createElement('div');body.setAttribute('aria-live','polite');
  panel.append(select,body);
  const host=$('workspaceAddresses');
  function choose(index,reveal=false){
    if(index<0)return;
    const a=cards[index];
    select.value=index;
    panel.querySelector('summary').textContent='Откуда взялся адрес · '+a.name+' · '+a.cidr;
    body.innerHTML=krAddressReason(m,a).map(line=>'<p>'+esc(line)+'</p>').join('')+
      '<details><summary>Как посчитать сеть и маску '+esc(networkOf(a.cidr))+'</summary><p>'+esc(krSubnetText(a.cidr))+'</p></details>';
    if(reveal){
      panel.open=true;
      if(host.dataset.sheet!=='source')host.querySelector('[data-sheet=source]').click();
      if(matchMedia('(max-width:800px)').matches)panel.scrollIntoView({block:'nearest'});
      const parent=panel.parentElement;
      parent.scrollTop+=panel.getBoundingClientRect().top-parent.getBoundingClientRect().top-25;
    }
    panel.mark(reveal);
  }
  panel.mark=scroll=>{
    if(host.dataset.sheet!=='source')return;
    const rows=[...host.querySelectorAll('tbody tr')],a=cards[select.value];
    host.querySelectorAll('.guideCell,.guidePeer').forEach(e=>e.classList.remove('guideCell','guidePeer'));
    if(!a||!panel.open)return;
    const target=([r,c])=>rows[r].cells[c];
    target(a.cell).classList.add('guideCell');
    target(a.prefix).classList.add('guideCell');
    if(a.peer)target(a.peer).classList.add('guidePeer');
    if(m.kr2&&!m.source.photo&&a.via)rows[a.cell[0]].cells[4].classList.add('guidePeer');
    if(scroll){
      const cell=target(a.cell),wrap=cell.closest('.tabler');
      wrap.scrollTop=cell.offsetTop-wrap.clientHeight/2;
      wrap.scrollLeft=cell.offsetLeft-wrap.clientWidth/2;
    }
  };
  panel.sync=()=>{
    const d=current(),ctx=portContext(d),identity=d.name+'|'+ctx.context;
    if(panel.dataset.context===identity)return;
    panel.dataset.context=identity;
    const logical=ctx.context.match(/^interface e([0-2])$/);
    const port=logical&&(m.kr2?'ge'+logical[1]:m.ge[+logical[1]]);
    const match=cards.findIndex(a=>a.name===d.name&&(ctx.match(a.port)||a.port===port||
      a.port==='lo1'&&ctx.context==='interface loopback 1'));
    choose(match>=0?match:cards.findIndex(a=>a.name===d.name));
  };
  panel.selectCard=choose;
  select.onchange=()=>choose(+select.value,true);
  panel.ontoggle=()=>panel.mark(panel.open);
  panel.sync();
}

// В подсказке для команды различаем свой IP, префикс назначения и следующий узел.
function krAddressInCommand(m,d,cmd){
  if(!m?.source||!/(?:ip address |ip route |nmcli con |router-id |network )/.test(cmd))return '';
  const cards=krAddressCards(m),own=cards.filter(a=>a.name===d.name);
  const local=own.find(a=>cmd.includes(a.cidr)||a.lease&&cmd.includes('method auto'));
  const route=cmd.match(/^ip route (\S+) (\S+)/);
  if(route){
    const [,dest,via]=route;
    const link=own.find(a=>a.via===via);
    if(!link)return '';
    const [r,c]=link.peer;
    const target=dest==='0.0.0.0/0'?'если нет более точного маршрута':'для сети или узла '+dest;
    return 'На '+d.name+' '+target+' отправляем пакет через '+link.port+'. В сети '+networkOf(link.cidr)+' свой адрес '+k2host(link.cidr)+
      ' (строка '+(link.cell[0]+1)+'). Следующий узел — '+via+' на другом конце линии (строка '+(r+1)+', столбец '+(c+1)+'). Его указываем без маски.';
  }
  if(cmd.startsWith('network ')){
    const net=cmd.split(' ')[1],card=own.find(a=>networkOf(a.cidr)===net);
    if(card)return 'В строке '+(card.cell[0]+1)+' адрес порта '+card.port+' — '+card.cidr+'. Для объявления сети обнуляем биты узла и получаем '+net+'.';
  }
  if(local&&/^(ip address |nmcli con )/.test(cmd)){
    const why=krAddressReason(m,local);
    return [...why,krSubnetText(local.cidr)].join(' ');
  }
  if(cmd.includes('router-id ')){
    const lo=own.find(a=>a.segment==='Loopback'&&cmd.endsWith(' '+k2host(a.cidr)));
    if(lo)return 'Возьми собственный loopback '+lo.cidr+' из строки '+(lo.cell[0]+1)+'. Здесь нужен идентификатор маршрутизатора, поэтому /32 опускается.';
  }
  return '';
}

// Самостоятельный расчёт хранится отдельно от CLI, исходной таблицы и проверки КР.
function krMathFields(a){
  const [ip,len]=a.cidr.split('/'),bits=Number(len),span=2**(32-bits);
  const dotted=n=>[24,16,8,0].map(shift=>(n>>>shift)&255).join('.');
  const net=networkOf(a.cidr),base=ipNumber(k2host(net));
  const fields=[
    ['Маска в десятичной записи',dotted(2**32-span),'Поставь '+bits+' единиц слева, остальные биты обнули. Раздели на октеты.'],
    ['Сеть с префиксом',net,'Обнули '+(32-bits)+' младших бит адреса. После / оставь длину префикса.']
  ];
  if(bits<31)fields.push(
    ['Broadcast',dotted(base+span-1),'Прибавь к адресу сети размер блока минус один. Размер блока равен 2 в степени '+(32-bits)+'.'],
    ['Первый доступный IP',dotted(base+1),'Сеть занята. Прибавь к ней единицу.'],
    ['Последний доступный IP',dotted(base+span-2),'Вычти единицу из broadcast.']);
  if(bits===32)fields.push(['IP узла без маски',ip,'У /32 один адрес. Второго конца и диапазона хостов нет.']);
  if(a.peer&&a.via)fields.push([/^(PC|Srv)/.test(a.name)?'Шлюз узла':'IP соседа на линии',a.via,
    'Найди другой конец в строке '+(a.peer[0]+1)+', столбце '+(a.peer[1]+1)+'. Вводи адрес без префикса.']);
  return fields;
}
function krMathPanel(m,parent){
  if(krTimed()||!m.source)return;
  const cards=krAddressCards(m).filter(a=>cidrOK(a.cidr));
  if(!cards.length)return;
  const panel=deskSection(parent,'Рассчитать адреса самостоятельно');
  panel.id='addressPractice';
  const select=document.createElement('select'),form=document.createElement('form');
  select.setAttribute('aria-label','Линия для расчёта');
  cards.forEach((a,i)=>select.add(new Option(a.name+' · '+a.port+' · '+a.segment,i)));
  panel.append(select,form);
  const saved=slot().subnetWork||={};
  function renderCard(index){
    const a=cards[index],fields=krMathFields(a);
    select.value=index;
    const key=[a.name,a.port,a.cidr,a.via].join('|'),values=saved[key]||=[];
    form.innerHTML='<p>Дано '+esc(a.cidr)+' · строка '+(a.cell[0]+1)+', столбец '+(a.cell[1]+1)+'. Префикс ищи в строке '+(a.prefix[0]+1)+', столбце '+(a.prefix[1]+1)+'.</p>'+
      '<p>Сначала найди границы подсети. Первый свободный IP не обязательно является шлюзом.</p>';
    const feedback=document.createElement('p');feedback.setAttribute('role','status');
    const inputs=fields.map(([title],i)=>{
      const label=document.createElement('label'),input=document.createElement('input');
      input.value=values[i]||'';input.autocomplete='off';input.spellcheck=false;
      input.oninput=()=>{
        values[i]=input.value;input.removeAttribute('aria-invalid');feedback.textContent='';save();
      };
      label.append(title,input);form.append(label);
      return input;
    });
    const check=document.createElement('button');check.type='submit';check.textContent='Сверить расчёт';
    form.append(check);
    form.onsubmit=e=>{
      e.preventDefault();
      const missed=[];
      inputs.forEach((input,i)=>{
        const wrong=input.value.trim()!==fields[i][1];
        input.setAttribute('aria-invalid',String(wrong));
        if(wrong)missed.push(i);
      });
      const i=missed[0];
      feedback.textContent=!missed.length?'Верно. Теперь реши задачу для другой линии.':
        'Верно '+(fields.length-missed.length)+' из '+fields.length+'. '+fields[i][0]+'. '+fields[i][2]+
        (a.peer&&i===fields.length-1&&inputs[i].value.trim()===k2host(a.cidr)?' Ты указал свой IP. Курьеру дали адрес его же квартиры.':'');
      if(missed.length)inputs[i].focus({preventScroll:true});
    };
    const next=button(form,'Другая линия →',()=>renderCard((index+1)%cards.length));next.type='button';
    const why=button(form,'Показать разбор',()=>{
      explanation.hidden=!explanation.hidden;
      why.textContent=explanation.hidden?'Показать разбор':'Скрыть разбор';
    });why.type='button';
    const explanation=document.createElement('div');explanation.hidden=true;
    explanation.innerHTML=[krSubnetText(a.cidr),...krAddressReason(m,a)].map(x=>'<p>'+esc(x)+'</p>').join('');
    form.append(feedback,explanation);
  }
  select.onchange=()=>renderCard(+select.value);
  panel.start=()=>{
    const guide=$('addressGuide');
    if(guide)guide.open=false;
    const port=portContext(current());
    const own=a=>a.name===current().name;
    const match=cards.findIndex(a=>own(a)&&port.match(a.port));
    renderCard(match>=0?match:Math.max(0,cards.findIndex(own)));
    panel.open=true;panel.scrollIntoView({block:'nearest'});
  };
  renderCard(0);
}

// Самостоятельная работа до запуска стенда. Эталон не записывается в хранилище.
function krPlanSheet(brief,source,ticket,seed,second,saved){
  const m=second?{kr2:true,source}:{source,features:krFeatures(ticket),
    rows:krDeviceRows(source.rows,saved?.ports||['ge0','ge1','ge2'])};
  const cards=krAddressCards(m).filter(a=>a.name!=='ISP');
  const key=[second?2:1,ticket,seed||JSON.stringify(source.rows)].join('/');
  const plans=store.krWorksheets||={},draft=plans[key]||{};
  const box=document.createElement('details');
  box.id='planSheet';
  box.innerHTML='<summary>Сначала заполнить весь адресный план</summary>'+
    '<p>Открой исходную таблицу выше. Для каждого порта запиши сеть и свой IP с префиксом. В последнем столбце укажи IP второго конца линии без маски, для ПК — шлюз. ISP уже настроен. Прочерк оставь пустым.</p>'+
    '<div class="tabler"><table><thead><tr><th>Узел и порт</th><th>Участок</th><th>Сеть / длина</th><th>IP / длина</th><th>Шлюз или сосед</th></tr></thead><tbody></tbody></table></div>'+
    '<p role="status"></p><div class="actions"></div>';
  if(source.photo)box.querySelector('p').textContent='Возьми адрес справа от имени, длину префикса из второго столбца. Укажи шлюз для каждого ПК и соседа на транзите. У маршрутизаторов default отсутствует.';
  const fields=[],status=box.querySelector('[role=status]'),actions=box.querySelector('.actions');
  function add(row,id,title,value){
    const input=document.createElement('input');
    input.type='text';input.autocomplete='off';input.size=16;input.value=draft[id]||'';
    input.setAttribute('aria-label',row.cells[0].textContent+' · '+title);
    input.oninput=()=>{
      draft[id]=input.value;plans[key]=draft;save();
      input.removeAttribute('aria-invalid');start.disabled=true;status.textContent='Изменения сохранены. Сверь план ещё раз.';
    };
    row.insertCell().append(input);
    fields.push({input,id,value,title});
  }
  cards.forEach((a,i)=>{
    const row=box.querySelector('tbody').insertRow();
    row.insertCell().textContent=a.name+' · '+a.port+(a.lease?' (аренда DHCP)':'');
    row.insertCell().textContent=a.segment;
    add(row,'net'+i,'Сеть',networkOf(a.cidr));
    add(row,'ip'+i,'Адрес',a.cidr);
    if(a.via)add(row,'peer'+i,'Шлюз или сосед',a.via);
    else row.insertCell().textContent='—';
  });
  if(!second){
    const row=box.querySelector('tbody').insertRow();
    row.insertCell().textContent='DNS';row.insertCell().textContent='ПК и сервер';
    add(row,'dns','IP сервера DNS',source.dns);
  }
  function check(){
    const errors=[];
    for(const f of fields){
      const ok=f.input.value.trim()===f.value;
      f.input.setAttribute('aria-invalid',String(!ok));
      if(!ok)errors.push(f);
    }
    start.disabled=errors.length>0;
    status.textContent='Верно '+(fields.length-errors.length)+' из '+fields.length+'. ';
    if(errors.length){
      const {input,title}=errors[0];
      status.textContent+=input.getAttribute('aria-label')+'. '+(title==='Сеть'?'Обнули биты узла, сохрани длину префикса.':
        title==='Шлюз или сосед'?'Проверь противоположный конец или общий виртуальный шлюз.':'Сверь строку узла и формат поля.');
      input.focus();
    }else status.textContent+='Можно открыть терминалы. Адреса останутся в «Моих расчётах».';
    return !errors.length;
  }
  button(actions,'Сверить весь план',check);
  const start=button(actions,'Перейти к терминалам',()=>{
    if(!check()||store.krExam&&!store.krExam.logged)return;
    const values={};
    for(const {id,input} of fields){
      const i=+id.slice(4);
      const slotKey=id.startsWith('peer')?(!second&&i<2?'gw':!second&&i===8?'hop':'next'+i):id;
      values[slotKey]=input.value.trim();
    }
    const previous=saved?.calculations||{};
    if(Object.keys(values).some(k=>previous[k]&&previous[k]!==values[k])&&!confirm('Заменить отличающиеся значения в «Моих расчётах» проверенным планом?'))return;
    $('dialog').close();
    krStart(seed,false,180,ticket,second?2:1);
    Object.assign(krSlot().calculations||={},values);save();
    document.querySelector('#workspaceAddresses button[data-sheet=draft]')?.click();
  });
  start.disabled=true;
  brief.querySelector('details').after(box);
}
