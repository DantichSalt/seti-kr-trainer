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
  const rows=(m.kr2?m.rows.filter(r=>r[0]!=='ISP'):m.rows.slice(0,9)).map(([name,port],i)=>{
    const route=m.kr2?'next'+i:i<2?'gw':i===8?'hop':'next'+i;
    return '<tr><td>'+esc(name)+'</td><td>'+esc(port)+'</td><td>'+field('ip'+i,name+' '+port+' адрес с префиксом')+'</td><td>'+
      field(route,name+' '+port+' шлюз или next-hop')+'</td></tr>';
  });
  return '<div class="tabler"><table><thead><tr><th>Узел</th><th>Порт</th><th>Мой IP / префикс</th><th>Мой шлюз / next-hop</th></tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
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
    (slot().calculations||={})[key]=e.target.value;
    for(const field of host.querySelectorAll('[data-draft]'))if(field!==e.target&&field.dataset.draft===key)field.value=e.target.value;
    save();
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
  const who=current().name,ctx=portContext(current());
  const rows=[...host.querySelectorAll('tbody tr')];
  for(const row of rows){
    row.classList.toggle('currentRow',sheet!=='source'&&row.cells[0].textContent===who);
    row.querySelectorAll('td').forEach(cell=>cell.classList.remove('givenCell','relatedCell'));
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
