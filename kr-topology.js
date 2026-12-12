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
function sourceLauncher(parent,after=()=>krStart(0)){
  const launch=button(parent,'КР №1 · вариант 3',()=>{
    if(sourceData)return after();
    dial('Схема по фотографиям','<p>Выбери локальную таблицу materials/context/KR3.json. Данные останутся в этом браузере.</p><input type="file" id="sourceFile" accept=".json"><p id="fileStatus" role="status"></p>',[['Закрыть']]);
    $('sourceFile').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      try{
        readSource(await file.text());
        if(!$('sourceFile'))return;
        $('dialog').close();
        after();
      }catch(error){if($('fileStatus'))$('fileStatus').textContent='Не удалось прочитать KR3.json. '+error.message}
    };
  });
  launch.title='Тренировка по исходной таблице без таймера';
}
const photoNodes=[
  ['PC1','pc','Клиент DHCP',0,0],['Srv-DMZ','pc','Сервер',2,0],
  ['LAN','switch','Общий L2',1,0],
  ['R3','router','Eltex vESR',0,1],['R1','router','Eltex vESR',2,1],
  ['R2','eco','EcoRouter',1,2],['ISP','provider','Преднастроен',2,2],
  ['Интернет','external','DNS',3,2]
];
function photoModule(){
  if(sourceModel)return sourceModel;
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
  const source=krData(store.krSeed||0),r=source.rows;
  const rows=[
    ['PC1','ens19',r[1][5]],['Srv-DMZ','ens19',r[2][3]],
    ['R1','gi1/0/1',r[0][5]],['R1','gi1/0/2',r[3][3]],
    ['R3','gi1/0/1',r[1][3]],['R3','gi1/0/2',r[4][3]],
    ['R2',ge[0],r[3][5]],['R2',ge[1],r[4][5]],['R2',ge[2],r[8][5]],
    ['ISP','—',r[8][3]]
  ];
  const ids=photoNodes.map(n=>n[0]);
  sourceModel={source,id:'source',free:true,title:krTitle(),devices,links,rows,ge,
    diagram:{nodes:photoNodes,edges:links.map(([a,,b])=>[ids.indexOf(a),ids.indexOf(b),''])}};
  sourceModel.grammar={};
  for(const d of devices){
    (sourceModel.grammar[d.os]||=[]).push(...parseTree(krPlan(sourceModel,d)));
  }
  return sourceModel;
}
function sourceAddress(name,port){
  const m=photoModule();
  if(name==='ISP')return m.source.rows[8][3]+'/'+m.source.rows[8][1].split('/')[1];
  if(name==='Интернет')return m.source.dns;
  if(name==='LAN')return 'L2';
  return actualIP(m,name,port);
}
function photoMap(m){
  const model=atlasModel(m,[m],false);
  model.photo=true;
  for(const node of model.nodes){
    node.at=photoNodes.find(row=>row[0]===node.id).slice(3);
    const name=node.id;
    node.ports=m.rows.filter(r=>r[0]===name).map(([,p])=>[
      name==='R2'?'e'+(1+m.ge.indexOf(p))+' → '+p+'?':p,sourceAddress(name,p)
    ]);
    if(name==='LAN')node.ports=[['VIP',m.source.rows[0][3]]];
    if(name==='Интернет')node.ports=[['DNS',m.source.dns]];
  }
  return model;
}
function sourceTable(m){
  const data=m.rows.map(([name,port,val],i)=>{
    const d=m.devices.find(x=>x.name===name);
    const st=d&&devstate(d);
    const routes=Object.keys(st?.running||{}).filter(k=>k.startsWith('ip route ')).map(k=>k.split(' ').at(-1));
    const binding=Object.keys(st?.running||{}).find(k=>k.startsWith('port '+port+'|')&&k.includes('|connect ip interface '));
    const label=name==='R2'?'e'+(m.ge.indexOf(port)+1)+(binding?' → '+binding.split(' ').at(-1):'')+' / '+port+'?':port;
    const next=st?.active&&st.pcOptions?.gw4||routes.join(', ');
    const cidr=sourceAddress(name,port);
    const draft=slot().calculations||{};
    const peer=i<2?draft.gw:i===8?draft.hop:'';
    const bits=m.source.rows[krRefs[i]][1].split('/')[1];
    return [name,label,val+' · /'+bits,(draft['ip'+i]||'—')+(peer?' → '+peer:''),cidr,next||'—',cidr==='—'?'—':networkOf(cidr)];
  });
  return tableGrid(['Узел','Схема / порт','Дано','Расчёт','Факт','Шлюз / next-hop','Сеть по факту'],data);
}
function sourcePanel(task,m){
  const paper=task.querySelector('.notepaper');
  const r=m.source.rows;
  paper.innerHTML='<b>'+esc(krTitle())+'</b><p>ISP настроен. Интернет и DNS '+esc(m.source.dns)+' доступны со стороны ISP.</p>'+
    '<ol>'+m.source.requirements.map(text=>'<li>'+esc(text)+'</li>').join('')+'</ol>'+
    '<p>Быстрый симулятор. Допущения стенда — синхронизация по LAN, TCP 873 и UDP 3333, статическая маршрутизация к ISP. Предварительное чтение пула PAT '+esc(m.source.patDraft||'не подтверждено')+'. Адреса пула не оцениваются как официальный ответ. ens19 — имя в учебной модели. Знак ? отмечает условные порты.</p>';
  if(!krTimed())paper.insertAdjacentHTML('beforeend','<p>Проверить синтаксис · <a target="_blank" rel="noopener" href="https://docs.eltex-co.ru/pages/viewpage.action?pageId=593367255">Track</a> · <a target="_blank" rel="noopener" href="https://docs.eltex-co.ru/pages/viewpage.action?pageId=593367257">Резервирование</a> · <a target="_blank" rel="noopener" href="https://docs.ecorouter.ru/Руководство/12-VRRP/04-Пример-конфигурации">EcoRouter</a> · <a target="_blank" rel="noopener" href="https://www.networkmanager.dev/docs/api/1.34/nmcli-examples.html">nmcli</a></p>');
  const bar=document.querySelector('.workspaceHeader .actions');
  const controls=document.createElement('span');bar.prepend(controls);
  button(controls,'Таблица КР',()=>dial('Таблица адресации',tableGrid(['Участок','Префикс','Узел','Его адрес','Узел','Его адрес'],r)+
    '<p>Пустые поля продолжают LAN первой строки. Прочерк означает отсутствие второго узла в строке. PC1 получает адрес по DHCP. DNS — '+esc(m.source.dns)+'.</p><p>'+esc(m.source.source)+'</p>',[['Закрыть']]));
  button(controls,'Порты R2',()=>{
    dial('Привязка R2 в модели','<p>На снимке видны обозначения связей. Номера ge и имена внутри CLI требуется проверить на стенде. Выбор меняет соединения и сохраняет введённую конфигурацию.</p>'+
      ['R1','R3','ISP'].map((peer,i)=>'<p><label>e'+(i+1)+' ↔ '+peer+' · физический порт <select class="portChoice">'+['ge0','ge1','ge2','ge3'].map(p=>'<option '+(p===m.ge[i]?'selected':'')+'>'+p+'</option>').join('')+'</select></label></p>').join('')+
      '<p id="portError" role="status"></p>',[['Закрыть']]);
    button($('dialogBody').lastChild,'Применить',()=>{
      const ports=Array.from(document.querySelectorAll('.portChoice'),x=>x.value);
      if(new Set(ports).size!==3){$('portError').textContent='Для каждой связи нужен свой порт.';return}
      slot().ports=ports;sourceModel=null;packetTrace=null;save();$('dialog').close();render();
    });
  });
  button(controls,'Мои расчёты',()=>{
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
      field.removeAttribute('aria-invalid');$('calcResult').textContent='Расчёты сохранены';save();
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


// Условия варианта остаются в приватном источнике. Код знает только роли строк.
function krTimed(){return store.view==='source'&&store.krMode==='exam'}
function krTitle(){
  return 'КР №1 · '+(store.krSeed?'учебный набор '+store.krSeed:'вариант 3 по фото')+(krTimed()?' · экзамен':'');
}
function krSlot(){
  if(krTimed())return store.krExam;
  if(!store.krSeed)return store.source||={...fresh(),sel:'source'};
  return (store.krTraining||={})[store.krSeed]||={...fresh(),sel:'source'};
}
function krReset(){
  if(krTimed())return;
  Object.assign(krSlot(),fresh(),{sel:'source',calculations:{},ports:null});
  sourceModel=null;packetTrace=null;
}
const krRefs=[0,0,0,3,0,4,3,4,8,8];
function krIP(m,i){return m.rows[i][2]+'/'+m.source.rows[krRefs[i]][1].split('/')[1]}
function krData(seed){
  if(!sourceData)throw Error('Для этой схемы нужна таблица KR3.json');
  const base=sourceData.rows[0][3].split('.').slice(0,3).join('.');
  const data={pool:[base+'.100',base+'.200'],...sourceData};
  const prefix=base.split('.').slice(0,2).join('.')+'.';
  const d=seed?JSON.parse(JSON.stringify(data).replaceAll(prefix,'10.'+(20+seed)+'.')):data;
  const r=d.rows,ips=new Set(),nets=[];
  for(const [i,row] of r.entries()){
    if(row[1]){
      const [net,n]=row[1].split('/'),lo=ipNumber(net),size=2**(32-n),hi=lo+size-1;
      if(lo%size||nets.some(([a,b])=>lo<=b&&hi>=a))throw Error('Конфликт сетей в строке '+(i+1));
      nets.push([lo,hi]);
    }
    const [a,b]=nets.at(-1);
    for(const ip of [row[3],row[5]].filter(ipOK)){
      const val=ipNumber(ip);
      if(ips.has(val)||(a===b?val!==a:val<=a||val>=b))throw Error('Проверь адреса строки '+(i+1));
      ips.add(val);
    }
  }
  const [a,b]=d.pool.map(ipNumber),client=ipNumber(r[1][5]);
  if(!(nets[0][0]<a&&a<=client&&client<=b&&b<nets[0][1])||[...ips].some(i=>i!==client&&i>=a&&i<=b))throw Error('Конфликт DHCP');
  if(seed)d.source='Учебная адресация на схеме варианта 3. Номер набора '+seed+'.';
  return d;
}
function krPlan(m,d){
  const {rows:r,dns,pool,patDraft}=m.source,name=d.name;
  if(d.os==='ALT Linux'){
    const client=name==='PC1',profile=client?'dhcp':'static';
    return ['hostnamectl set-hostname '+name,
      client?'nmcli con add type ethernet con-name dhcp ifname ens19 ipv4.method auto':nm(krIP(m,1),r[0][3])+' ipv4.dns '+dns,
      'nmcli con up '+profile];
  }
  const host='hostname '+name;
  if(name==='R2')return [host,b('interface loopback.1','ip address '+r[6][1]),
    ...m.ge.flatMap((port,i)=>[b('interface e'+i,'ip address '+krIP(m,i+6)),
      b('port '+port,b('service-instance '+port+'/e'+i,'encapsulation untagged','connect ip interface e'+i))]),
    'ip route 0.0.0.0/0 '+r[8][3],
    ...(patDraft?['ip route '+patDraft+' '+r[3][3]]:[])];
  const main=name==='R1',i=main?2:4,lan=r[0][1],vip=r[0][3];
  const permit=(num,proto,...conditions)=>rule(num,'match protocol '+proto,...conditions,'action permit');
  const start=[host,b('interface loopback 1','ip address '+r[main?5:7][1]),z('LAN'),z('WAN'),
    gi('1/0/2','ip address '+krIP(m,i+1),'security-zone WAN','no ip firewall disable'),
    'ip route 0.0.0.0/0 '+r[main?3:4][5],
    ...(main?[b('track 1','track interface gigabitethernet 1/0/2 state down','enable')]:[]),
    gi('1/0/1','ip address '+krIP(m,i),'security-zone LAN','no ip firewall disable',
      b('vrrp 3','ip address '+vip+'/'+lan.split('/')[1],'group 3','priority '+(main?150:100),
        ...(main?['priority track 1 decrement 100']:[]),'enable')),
    og('DHCP_SYNC',873),og('FW_SYNC',3333),og('DHCP_PORT',67),
    zp('LAN','self',permit(10,'vrrp'),permit(20,'tcp','match destination-port object-group DHCP_SYNC'),
      permit(30,'udp','match destination-port object-group FW_SYNC'),permit(40,'udp','match destination-port object-group DHCP_PORT'),permit(50,'icmp')),
    zp('WAN','self',permit(10,'icmp'))];
  if(main){
    const from='match source-address object-group network LAN_NET';
    start.push(b('object-group network LAN_NET','ip prefix '+lan),b('object-group network SERVER','ip prefix '+r[2][3]+'/32'),
      zp('LAN','WAN',permit(10,'icmp',from),permit(20,'89',from)),zp('WAN','LAN',permit(10,'icmp')));
    if(patDraft){
      const net=patDraft.split('/')[0].split('.').slice(0,3).join('.');
      start.push(b('nat source',b('pool PAT','ip address-range '+net+'.1-'+net+'.2'),
        b('ruleset OUT','to zone WAN',rule(10,'match source-address prefix '+lan,'action source-nat pool PAT'))));
    }
  }
  return [...start,b('ip failover','local-address '+m.rows[i][2],'remote-address '+m.rows[main?4:2][2],'vrrp-group 3'),
    b('ip dhcp-server pool LAN_POOL','network '+lan,'address-range '+pool.join('-'),'default-router '+vip,'dns-server '+dns),
    'ip dhcp-server',b('ip dhcp-server failover','mode active-standby','enable'),
    b('ip firewall failover','sync-type unicast','port 3333','enable')];
}
function krSyntax(cmd){
  return cmd.replace(/(?:\d+\.){3}\d+(?:\/\d+)?/g,'<IPv4>').replace(/\b(?:ge\d+|e\d+|ens\d+|\d+\/\d+\/\d+)\b/g,'<порт>').replace(/\b\d+\b/g,'<число>').replace(/\b[A-Z][A-Z_\d]*\b/g,'<имя>');
}
function krDiagnostics(d){
  if(d.os==='ALT Linux')return ['nmcli device show ens19','ip route'];
  return ['show running-config','show ip route',...(d.os==='EcoRouter'?[]:['show vrrp',...(d.name==='R1'?['show tracks']:[]),'show ip dhcp server failover','show ip firewall failover'])];
}
function krCommands(m,d){
  const body=indentTree(krPlan(m,d));
  if(d.os==='ALT Linux')return body;
  return d.os==='EcoRouter'?['configure terminal',...body,'end','write']:['configure',...body,'end','commit','confirm'];
}

// Проверяем применённую конфигурацию. Имена профилей, номера правил и имена пулов произвольны.
function krState(m,loss=false){
  const r=m.source.rows,dev=Object.fromEntries(m.devices.map(d=>[d.name,d]));
  const st=n=>devstate(dev[n],m),cfg=n=>st(n).running;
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
      return (!protocol||protocol===proto||({ospf:'89','112':'vrrp'})[protocol]===proto)&&
        (!group||port&&has(n,'object-group service '+group+'|port-range '+port));
    });
    return !!rule&&has(n,rule+'|action permit')&&(!from||has(n,rule+'|match source-address object-group network LAN_NET'));
  }
  const both=fn=>['R1','R3'].every(fn);
  const local=(n,p,port)=>permit(n,'LAN self',p,port);
  const v=lan+'vrrp 3|';
  const priority=n=>Number(keys(n,v+'priority ').find(k=>/priority \d+$/.test(k))?.split(' ').at(-1)||100);
  const ready=n=>addr[n==='R1'?2:4]&&has(n,v+'enable')&&has(n,v+'group 3')&&
    has(n,v+'ip address '+r[0][3]+'/'+r[0][1].split('/')[1])&&local(n,'vrrp');
  const track=keys('R1',v+'priority track ').map(k=>k.match(/track (\d+) decrement (\d+)$/)).find(a=>a&&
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
  const sync=ha&&both(n=>local(n,'udp',3333)&&['sync-type unicast','port 3333','enable'].every(x=>has(n,'ip firewall failover|'+x)));
  const policy=zones('R1')&&has('R1','object-group network LAN_NET|ip prefix '+r[0][1])&&
    keys('R1','object-group network ').some(k=>k.endsWith('|ip prefix '+r[2][3]+'/32'))&&
    permit('R1','LAN WAN','icmp',null,true)&&permit('R1','LAN WAN','89',null,true)&&permit('R1','WAN LAN','icmp')&&
    !['LAN WAN','WAN LAN'].some(pair=>['tcp','udp','gre',...(pair==='WAN LAN'?['89']:[])].some(p=>permit('R1',pair,p)));
  const ranges=[];
  for(const set of keys('R1','nat source|ruleset ').filter(k=>has('R1',k+'|to zone WAN'))){
    for(const rule of rules('R1',set)){
      if(!has('R1',rule+'|match source-address prefix '+r[0][1]))continue;
      const name=keys('R1',rule+'|action source-nat pool ')[0]?.split(' ').at(-1);
      for(const row of keys('R1','nat source|pool '+name+'|ip address-range ')){
        const [a,b=a]=row.split(' ').at(-1).split('-');
        if(ipOK(a)&&ipOK(b)&&ipNumber(a)<=ipNumber(b)&&![a,b].some(ip=>r.some(row=>row[1]&&inSubnet(ip,row[1]))))ranges.push([a,b]);
      }
    }
  }
  const route=(n,ip)=>keys(n,'ip route ').map(k=>k.split(' ')).filter(a=>inSubnet(ip,a[2])).sort((a,b)=>+b[2].split('/')[1]-a[2].split('/')[1])[0]?.[3];
  const returnPath=ranges.some(range=>range.every(ip=>route('R2',ip)===r[3][3]));
  const internet=addr[8]&&has('R2','ip route 0.0.0.0/0 '+r[8][3])&&route('R2',m.source.dns)===r[8][3];
  const transit=addr[3]&&addr[6]&&route('R1',m.source.dns)===r[3][5]&&!down;
  const selfIcmp=(n,zone)=>!zones(n)||permit(n,zone+' self','icmp');
  return {addr,st,has,master,prio,down,track,vrrp,dhcp,sync,policy,selfIcmp,nat:!!ranges.length,returnPath,internet,transit,
    dns:internet&&transit&&master==='R1'&&returnPath&&policy,lease:master!=='—'&&pool(master)};
}
function krLease(m){
  const k=krState(m),st=k.st('PC1'),p=st.pcOptions;
  if(!st.active||p?.['ipv4.method']!=='auto')return;
  if(k.lease)Object.assign(p,{ip4:krIP(m,0),gw4:m.source.rows[0][3],'ipv4.dns':m.source.dns});
  else for(const key of ['ip4','gw4','ipv4.dns'])delete p[key];
}
function krShow(m,d,x,msg){
  if(d.os==='EcoRouter')return false;
  if(d.os==='ALT Linux'){
    const st=devstate(d),p=st.pcOptions;
    if(x==='ip route')return msg(st.active&&p?.ip4?[(p.gw4?'default via '+p.gw4+' dev ens19':''),
      networkOf(p.ip4)+' dev ens19 src '+p.ip4.split('/')[0]].filter(Boolean).join('\n'):'Маршрутов нет.');
    if(x==='ip address')return msg('ens19 · '+(st.active&&p?.ip4?'inet '+p.ip4:'нет IPv4'));
    return false;
  }
  const k=krState(m),ok=v=>v?'Running':'Not ready';
  const answers={'show vrrp':'VIP · Master '+k.master+' · приоритет R1 '+k.prio,
    'show tracks':k.track?'R1 → R2 · '+(k.down?'down':'up'):'Нет активной привязки к VRRP',
    'show ip dhcp server failover':ok(k.dhcp),'show ip firewall failover':ok(k.sync)};
  if(!Object.hasOwn(answers,x))return false;
  return msg('Модель · '+answers[x]);
}
function krReport(m){
  const k=krState(m),r=m.source.rows,rows=[];
  const add=(name,ok,why)=>rows.push([name,ok?'✓':'—',ok?'Выполнено':why]);
  m.rows.slice(0,9).forEach(([name,p],i)=>add(name+' · '+p,k.addr[i],'Проверь активный IPv4, длину префикса и привязку порта.'));
  for(const [i,n] of ['R1','R2','R3'].entries()){
    const s=k.st(n);
    add(n+' · имя и loopback',k.has(n,'hostname '+n)&&freeAddresses(m.devices.find(d=>d.name===n)).some(a=>a.port.startsWith('loopback')&&a.ip===r[5+i][1]),'Проверь hostname и адрес /32.');
    add(n+' · сохранение',Object.keys(s.saved).length&&!s.pending&&JSON.stringify(s.saved)===JSON.stringify(s.running)&&JSON.stringify(s.candidate)===JSON.stringify(s.running),'Есть несохранённые изменения или пустая конфигурация.');
  }
  for(const n of ['PC1','Srv-DMZ']){
    const p=k.st(n).pcOptions;
    add(n+' · шлюз и DNS',k.st(n).active&&p?.gw4===r[0][3]&&p['ipv4.dns']===m.source.dns&&
      (n==='PC1'?p['ipv4.method']==='auto'&&k.lease:p['ipv4.method']!=='auto'),'Проверь способ получения адреса, шлюз и DNS активного профиля.');
  }
  const reaches=(name,ip)=>packetWalk(m,m.devices.find(d=>d.name===name),ip,false);
  for(const [name,peer,ip] of [['R1','R2',r[3][5]],['R3','R2',r[4][5]],['R1','Srv-DMZ',r[2][3]]]){
    add(name+' → '+peer,reaches(name,ip),'Пройди линию в обоих направлениях. Проверь порт и маску соседа.');
  }
  add('PC1 → VIP',k.vrrp&&reaches('PC1',r[0][3]),'Проверь аренду, выбор Master и разрешение к самому маршрутизатору.');
  add('R2 → ISP → DNS',k.internet&&reaches('R2',m.source.dns),'Проверь маршрут по умолчанию и WAN.');
  add('VRRP',k.vrrp&&k.master==='R1','Сверь VIP, группу, приоритеты, разрешения к self.');
  add('Отказ R1 → R2',k.vrrp&&k.track&&!k.down&&krState(m,true).master==='R3','Проверь наблюдаемый интерфейс и достаточность снижения приоритета.');
  add('DHCP HA',k.dhcp,'Сверь пулы и параметры пары, проверь доступность сервиса между узлами.');
  add('Синхронизация МЭ',k.sync,'Проверь настройки обоих узлов и служебный UDP.');
  add('МЭ R1',k.policy,'Сверь зоны, объекты сети и сервера, направления, протоколы и порядок правил.');
  add('PAT R1',k.nat,'Проверь пул, направление и источник включённого правила.');
  add('Из LAN до DNS по IP',k.dns&&k.addr[0]&&k.st('PC1').pcOptions?.gw4===r[0][3]&&reaches('PC1',m.source.dns),'Проверь путь через Master, PAT и обратный маршрут к пулу.');
  return rows;
}

function krStart(seed=0,timed=false,minutes=80){
  if(!sourceData)return krPrep();
  const active=store.krExam&&!store.krExam.finished;
  if(active&&!timed)return dial('Идёт экзамен','До сдачи доступен только текущий стенд КР №1.',[['Продолжить',()=>krStart(0,true)]]);
  try{krData(seed)}catch(e){return dial('Таблица не загружена',esc(e.message),[['Закрыть']])}
  store.krMode=timed?'exam':'practice';store.krSeed=timed?0:seed;
  if(timed&&!active)store.krExam={...fresh(),sel:'source',end:Date.now()+minutes*60000};
  sourceModel=null;packetTrace=null;
  navigate('source');
}
function krTick(){
  const exam=store.krExam;
  if(!exam||exam.finished)return false;
  if($('krClock'))$('krClock').textContent=timerString(exam.end-Date.now());
  if(Date.now()<exam.end)return false;
  exam.finished=true;exam.timeout=true;save();
  if(!krTimed())return false;
  $('dialog').close();render();return true;
}
function krResults(){
  const exam=store.krExam;
  const rows=exam.result||=krReport(photoModule());
  const total=rows.filter(a=>a[1]==='✓').length;
  if(!exam.logged){
    (store.examHistory||=[]).unshift({ticket:'КР №1 / 3',timeout:!!exam.timeout,result:total+' / '+rows.length});
    store.examCount=(store.examCount||0)+1;exam.logged=true;save();
  }
  $('main').innerHTML='<section class="win krResult"><div class="bar">'+(exam.timeout?'Время истекло':'Работа сдана')+
    ' · КР №1 · '+total+' / '+rows.length+'</div><div class="actions"></div>'+krReportHtml(rows)+'</section>';
  const bar=$('main').querySelector('.actions');
  button(bar,'Новая попытка',krPrep);button(bar,'К вариантам',()=>navigate('exam'));
  button(bar,'Разобрать в тренировке',()=>krStart(0));
}
function krReportHtml(rows){
  return tableGrid(['Контроль модели','Итог','Что проверить'],rows)+
    '<p>Учебная оценка. Выбор Master и состояние сервисов вычислены по конфигурациям. Передача реальных пакетов, перенос таблиц сессий и время сходимости не измеряются.</p>';
}
function krHint(m,n){
  const d=current(),s=devstate(d);
  const links=freeLinksFor(d).map(([port,peer,other])=>port+' ↔ '+peer+' '+other).join(', ');
  const intros={
    PC1:'Адрес из строки PC1 — ожидаемая аренда. Сначала активируй автоматический профиль. Аренда появится после настройки DHCP и VIP.',
    'Srv-DMZ':'Сервер находится в общем LAN. Префикс возьми из первой строки таблицы, шлюзом служит VIP пары, DNS дан в условии.',
    R1:'Сверь строки LAN и транзита к R2. Уменьшение приоритета при отказе должно сделать R3 старше. Разрешение OSPF в МЭ не запускает OSPF.',
    R3:'Нужны свой адрес LAN, общий VIP и меньший приоритет. Пул должен совпасть с R1. Адреса партнёров синхронизации зеркальны.',
    R2:'На каждую линию создай логический интерфейс и свяжи его через service-instance с физическим портом. Шлюз по умолчанию ищи в строке ISP. Для ответов на PAT нужен путь к пулу.'
  };
  if(!n)return d.name+' · '+d.os+'\n'+links+'\nСопоставь оба конца каждой линии с таблицей КР.';
  const origins=m.rows.slice(0,9).flatMap(([name,p],i)=>name===d.name?
    [p+' · адрес из строки '+([2,3,1,4,2,5,4,5,9][i])+', префикс из строки '+(krRefs[i]+1)]:[]).join('\n');
  if(n===1)return intros[d.name]+'\n'+origins;
  const pc=d.os==='ALT Linux',plan=krPlan(m,d),commands=krCommands(m,d);
  let next;
  if(pc)next=!s.hostName?plan[0]:!s.profileName?plan[1]:!s.active?'nmcli con up '+s.profileName:krDiagnostics(d)[0];
  else{
    const row=parseTree(plan).find(a=>!s.candidate[a.key]);
    if(s.mode==='exec')next=row?commands[0]:s.pending?'confirm':JSON.stringify(s.saved)!==JSON.stringify(s.candidate)?commands.at(d.os==='EcoRouter'?-1:-2):'show running-config';
    else next=!row?'end':s.stack.some((v,i)=>v!==row.ctx[i])?'exit':row.ctx[s.stack.length]||row.name;
  }
  if(n===2)return 'Синтаксис · '+d.os+'\n'+krSyntax(next);
  if(n===3)return prompt$(d)+' '+next+'\n'+(explanation(d,next,s.stack)||intros[d.name])+
    '\nОдин из путей по образцу. Если использовал другие имена, сначала сверь фактическую конфигурацию.';
  return d.name+' · '+intros[d.name]+'\n'+origins+'\nПример с чистой конфигурации модели. Имена портов и пул PAT условные.\n\n'+commands.join('\n')+
    '\n\nПроверка после настройки сети\n'+krDiagnostics(d).join('\n')+'\n'+(pc?'ping -c 4 '+m.source.rows[0][3]:d.name==='R2'?'ping '+m.source.dns:'ping '+m.source.rows[d.name==='R1'?3:4][5]);
}
function krControls(task,m,bar){
  bar.className='krActions';
  button(bar,'Адресный план',()=>krExercise(m,2));
  if(krTimed()){
    $('resetFree')?.remove();
    const clock=document.createElement('b');clock.id='krClock';clock.textContent=timerString(slot().end-Date.now());bar.append(clock);
    button(bar,'Сдать КР',()=>dial('Завершить попытку?','Проверка оценит текущую конфигурацию.',[['Продолжить'],['Сдать',()=>{slot().finished=true;save();render()}]]));
    return;
  }
  const help=manualHelp(bar,n=>krHint(m,n));
  bar.prepend(help.launch);task.querySelector('.stage2-titlebar').after(help.panel);
  help.launch.addEventListener('click',()=>{task.scrollTop=0});
  button(bar,'Упражнения',()=>krExercise(m,slot().lesson||0));
  button(bar,'Чекер',()=>dial('Проверки · '+krTitle(),krReportHtml(krReport(m)),[['Закрыть']]));
  button(bar,'Отказ R1 → R2',()=>{
    const k=krState(m),after=krState(m,true);
    dial('Сценарий отказа без изменения CLI',tableGrid(['Событие','Приоритет R1','Master'],[['Сейчас',k.prio,k.master],['Потеря транзита',after.prio,after.master],['Возврат',k.prio,k.master]])+
      '<p>VRRP отвечает за шлюз. Сохранение аренд и сессий требует отдельной синхронизации. Перехват VIP сам по себе не подтверждает доступ к Интернету.</p>',[['Закрыть']]);
  });
}
const krSections=['Схема и порты','Чтение условия','Адресация','Конечные узлы','Маршрутизаторы','Технологии','Диагностика','Полная тренировка','Экзамен'];
function krPrep(){
  if(!sourceData){
    dial('Подготовка к контрольной работе №1','<p>Для исходной схемы загрузи локальный KR3.json или открой сайт через preview.py.</p>',[['Закрыть']]);
    return sourceLauncher($('dialogBody').lastChild,krPrep);
  }
  krTick();
  const active=store.krExam&&!store.krExam.finished;
  const prior=store.krExam?.finished;
  dial('Подготовка к контрольной работе №1','<p>Вариант 3 по фотографиям · ALT Linux, Eltex vESR 1.34 и EcoRouter. Пять терминалов и одна общая схема. ISP преднастроен.</p>'+
    '<div id="krLessons" class="krLessons"></div>'+
    (active?'<p>Идёт попытка. Таймер продолжается при переходе между разделами.</p>':
    '<p><label>Длительность в минутах <select id="krMinutes"><option value="80">80 · по заданию</option><option value="45">45 · тренировка</option><option value="120">120 · тренировка</option></select></label></p>'+
    '<p><label>Тренировочная адресация <select id="krNumber"><option value="0">Исходная таблица</option>'+
      Array.from({length:20},(_,i)=>'<option value="'+(i+1)+'">Учебный набор '+(i+1)+'</option>').join('')+'</select></label> Каждый набор сохраняется отдельно. Экзамен использует исходную таблицу.</p>')+
    '<details><summary>Темы десяти вариантов КР №1</summary><p>Полное условие по фото есть для №3. Остальные строки — перечень тем. Учебные билеты в соседнем разделе имеют собственные схемы.</p>'+
    tableGrid(['№','Темы'],['МЭ, NAT, OSPF, VRRP','DPI, NSSA / virtual-link, BFD','МЭ, NAT, VRRP, Track, DHCP HA, сессии','МЭ, NAT, OSPF, QoS','DPI, OSPF, QoS, class-map','МЭ, NAT, OSPF, NSSA / virtual-link, VRRP','OSPF, BFD, VRRP','МЭ, NAT, DHCP HA, МЭ HA, QoS','DPI, BFD, Track','МЭ, NAT, OSPF, BFD, VRRP'].map((x,i)=>[i+1,x]))+'</details>',[['Закрыть']]);
  if(prior)button($('krLessons'),'Итоги прошлой попытки',()=>{$('dialog').close();store.krMode='exam';store.krSeed=0;sourceModel=null;navigate('source')});
  if(active)return button($('krLessons'),'Продолжить экзамен',()=>{$('dialog').close();krStart(0,true)});
  krSections.forEach((v,i)=>button($('krLessons'),(i+1)+'. '+v,()=>{
    const seed=+$('krNumber').value,minutes=+$('krMinutes').value;
    $('dialog').close();krStart(seed,i===8,minutes);
    if(i<7&&store.view==='source')krExercise(photoModule(),i);
  }));
}

function krExercise(m,i){
  const r=m.source.rows,draft=slot().calculations||={},exam=krTimed();
  const topics=[
    ['Найди общий сегмент PC1 и сервера, затем проследи обе линии через R2 к ISP. Условное обозначение e на схеме и физический ge в модели могут различаться.',
      ['Какой узел соединяет оба vESR с ISP?', 'R2','Проследи обе сети /30.'],['Какой физический порт R2 сейчас ведёт к R3?',m.ge[1],'Проверь e2 в привязках R2.']],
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
  const [intro,...questions]=topics[i];
  const fields=i===2?m.rows.slice(0,9).map(([name,p],j)=>[name+' · '+p,krIP(m,j),'Проверь строку узла и префикс сети.','ip'+j]).concat([
    ['Шлюз PC1 и сервера',r[0][3],'Найди общий шлюз пары.','gw'],['Следующий узел R2 → ISP',r[8][3],'Сосед на внешней линии.','hop']]):questions;
  const control=(name,j)=>'<label>'+esc(name)+' <input autocomplete="off" data-kr-answer="'+j+'" value="'+esc(draft[fields[j][3]||'q'+i+j]||'')+'"></label>';
  dial(krSections[i]+' · '+krTitle(),'<p>'+intro+'</p>'+
    (i===1?'<ol>'+m.source.requirements.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>':'')+
    (i===2?tableGrid(['Сеть','Узел','Адрес','Узел','Адрес'],r.map(row=>row.slice(1))):'')+
    '<div class="krFields">'+fields.map(([name],j)=>control(name,j)).join('')+'</div><p id="krFeedback" role="status">Черновик сохраняется локально.</p>',[['К стенду']]);
  const inputs=[...document.querySelectorAll('[data-kr-answer]')];
  inputs.forEach((v,j)=>v.oninput=()=>{draft[fields[j][3]||'q'+i+j]=v.value;v.removeAttribute('aria-invalid');save();refreshParameters(m)});
  if(exam)return;
  slot().lesson=i;save();
  const bar=$('dialogBody').lastChild;
  button(bar,'Сверить',()=>{
    const faults=[];
    inputs.forEach((v,j)=>{
      const ok=v.value.trim().toLowerCase()===fields[j][1].toLowerCase();
      v.setAttribute('aria-invalid',String(!ok));if(!ok)faults.push(fields[j][2]);
    });
    $('krFeedback').textContent=faults.length?'Верно '+(fields.length-faults.length)+' из '+fields.length+'. '+faults[0]:'Верно. Теперь проверь это на стенде.';
  });
  for(const name of ([[],[],[],['Srv-DMZ','PC1'],['R1','R3','R2'],['R1','R3'],['R2','PC1']][i]))
    button(bar,'Настроить '+name,()=>{$('dialog').close();pickDevice(name)});
  if(i<6)button(bar,'Далее → '+krSections[i+1],()=>{$('dialog').close();krExercise(m,i+1)});
}
