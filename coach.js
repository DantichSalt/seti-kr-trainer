'use strict';

// Один снимок учебного задания для обеих панелей. Вводом управляет только терминал.
function coachingAllowed(){
  return store.view==='practice'||store.view==='labs'||store.view==='source'&&!krTimed()&&!store.krDrill?.includes(':solo:');
}
// После объединения задач интерфейс может встретиться раньше объявления его зоны.
// Переставляем только объявления, сохраняя порядок правил и исходное дерево.
function teachingTree(m,d){
  const tree=m.source?krPlan(m,d):d.tree;
  if(d.os!=='Eltex vESR')return tree;
  const declarations=[],rest=[];
  for(const node of tree){
    const text=typeof node==='string'?node:node.name;
    (/^(hostname |security zone |object-group )/.test(text)?declarations:rest).push(node);
  }
  return declarations.concat(rest);
}
function coachDiagnostics(m,d){
  if(m.kr2)return [...m.plans[d.name].checks];
  const checks=m.source?krDiagnostics(d):practiceDiagnostics(d);
  if(m.source){
    const target=d.os==='ALT Linux'?'-c 4 '+m.source.rows[0][3]:
      d.name==='R2'?m.source.dns:m.source.rows[d.name==='R1'?3:4][5];
    checks.push('ping '+target);
  }
  return checks;
}
function commandPlan(m,d){
  const tree=teachingTree(m,d);
  const lines=solution(d,tree).split('\n');
  const checks=coachDiagnostics(m,d);
  return {m,d,lines,checks,entries:parseTree(tree),summary:m.source?krIntro(m,d):d.hint};
}
function pendingCommand(plan){
  const {m,d,entries,lines,checks}=plan,s=devstate(d);
  const pc=d.os==='ALT Linux',eco=d.os==='EcoRouter';
  const cfg=m.kr2?k2Comparable(m,d,s.candidate):m.source?krComparable(s.candidate):s.candidate;
  const diag=()=>m.source?checks.find(c=>!s.seen[c]):d.checks.find(c=>!s.seen[c.cmd])?.cmd;
  if(pc){
    if(!s.hostName||m.source&&s.hostName.toLowerCase()!==d.name.toLowerCase())return lines[0];
    if(!s.profileName)return lines[1];
    const p=s.pcOptions||{},want=lines[1],name=s.profileName;
    if(want&&/nmcli con add/.test(want)){
      const changes=[];
      for(const field of ['ip4','gw4','ipv4.dns','ipv4.method']){
        const tokens=words(want),i=tokens.indexOf(field);
        if(i>=0&&tokens[i+1]!==p[field])changes.push(field,tokens[i+1]);
      }
      if(changes.length){
        if(p['ipv4.method']==='auto'&&!want.includes('method auto'))changes.unshift('ipv4.method','manual');
        return 'nmcli con mod '+name+' '+changes.join(' ');
      }
    }
    return !s.active?'nmcli con up '+name:diag();
  }
  // Имя правила, пула или экземпляра может отличаться от образца.
  // Сопоставляем ветку целиком, не смешивая параметры разных правил.
  const resolved=new Map(),unmet=[],aliases=new Map();
  const keys=Object.keys(cfg).filter(k=>cfg[k]);
  for(const entry of entries){
    const ctx=entry.ctx.map((v,i)=>resolved.get(entry.ctx.slice(0,i+1).join('|'))||v);
    const name=entry.name.replace(/\S+$/,token=>aliases.get(token)||token);
    const key=path(ctx,name);
    if(cfg[key])continue;
    if(m.source&&entry.branch){
      const kind=entry.name.match(/^(rule|ruleset|service-instance|pool|ip dhcp-server pool|object-group (?:network|service|application)) /)?.[0];
      if(kind){
        const prefix=path(ctx,kind);
        const children=entries.filter(a=>a.key.startsWith(entry.key+'|')&&!a.branch);
        const match=keys.find(k=>k.startsWith(prefix)&&!k.slice(prefix.length).includes('|')&&children.length&&
          children.every(a=>cfg[k+a.key.slice(entry.key.length)]));
        if(match){
          const actual=match.split('|').at(-1);
          resolved.set(entry.key,actual);
          if(kind.startsWith('object-group')||kind==='pool ')aliases.set(words(entry.name).at(-1),words(actual).at(-1));
          continue;
        }
      }
    }
    unmet.push({...entry,name,ctx,key});
  }
  const dirty=!krSameConfig(s.candidate,s.running);
  // Имена и номера могут отличаться. После применения ориентируемся на оценку модели.
  const whole=m.source&&!dirty&&deviceSteps(m,d).filter(a=>!a.name.startsWith('Сохранить')).every(a=>a.ok);
  const missing=!whole&&(unmet.find(a=>s.stack.length&&a.key.startsWith(s.stack.join('|')+'|'))||unmet[0]);
  if(s.mode==='cfg'){
    if(!missing)return 'end';
    if(s.stack.some((name,i)=>name!==missing.ctx[i]))return 'exit';
    return missing.ctx[s.stack.length]||missing.name;
  }
  if(s.pending&&!dirty)return 'confirm';
  if(missing)return eco?'configure terminal':'configure';
  if(!eco&&dirty)return 'commit';
  if(eco&&!krSameConfig(s.saved,s.running))return 'write';
  return diag();
}

function coachPort(plan,cmd,ctx){
  const {m,d,entries}=plan;
  const zone=cmd.match(/^security[- ]zone (\S+)$/)?.[1];
  const binding=zone&&entries.find(e=>e.name==='security-zone '+zone);
  const port=[...ctx,cmd,binding?.ctx[0]].find(c=>/^(interface |port ge)/.test(c));
  if(!port)return '';
  const label=port.replace(/^(interface |port )/,'').replace('gigabitethernet ','gi');
  let where=label;
  if(m.source&&d.name==='R2'&&/^e\d+$/.test(label))where=m.ge[+label.slice(1)]||label;
  const same=v=>v===where||v.split(/ → |\/(?=e\d)/).includes(label);
  const peer=plan.links?.find(([p])=>same(p));
  const row=m.rows.find(([n,p])=>n.split(' ·')[0]===d.name&&same(p));
  const text=d.name+' · '+label+(where!==label?' → '+where:'')+(peer?' ↔ '+peer.slice(1).join(' · '):'')+
    (row?' ('+row[0]+', '+row[2]+')':'');
  if(zone){
    const uses=entries.filter(e=>e.name.startsWith('security zone-pair ')&&words(e.name).slice(2).includes(zone)).map(e=>words(e.name).slice(2).join(' → '));
    const nat=entries.some(e=>e.name==='to zone '+zone);
    return text+'. '+(zone==='WAN'?'Это внешний сегмент задания. ':'')+
      (binding?'Назначь этому порту зону '+zone+'. ':'')+
      (uses.length?'Она задаёт направление фильтрации '+uses.join(', ')+'. ':'')+
      (nat?'При выходе в '+zone+' правило NAT меняет адрес источника.':'');
  }
  return text+'. '+(port.startsWith('port ge')?'Проверь привязку к логическому интерфейсу.':'Назначай параметры со стороны '+d.name+', адрес соседа оставь соседу.');
}
function attachLinks(plan){
  const {m,d}=plan;
  if(plan.lab)return;
  plan.links=physicalLinks(m).flatMap(([a,p,b,q])=>a===d.name?[[p,b,q]]:b===d.name?[[q,a,p]]:[]);
}
function portAndAddress(plan,cmd,ctx){
  if(plan.m.kr2)return k2Origin(plan.m,cmd);
  const {m,d}=plan;
  const port=coachPort(plan,cmd,ctx);
  const ips=cmd.match(/\b(?:\d+\.){3}\d+\b/g)||[];
  const data=[];
  for(const ip of new Set(ips)){
    const index=m.rows.findIndex(row=>String(row[2]).split('/')[0]===ip);
    if(index>=0){
      const [node,p,v]=m.rows[index];
      const origin=m.source&&index<9?krOrigin(m,'ip'+index)[1].split(' даёт')[0]:'Строка '+(index+1)+' · '+node+' · '+p;
      data.push(origin+' — '+(m.source&&index<9?krIP(m,index):v)+'.');
    }else if(m.source&&ip===m.source.dns)data.push(ip+' — DNS из условия.');
    else if(m.source&&ip===m.source.rows[0][3])data.push(krOrigin(m,'gw')[1]);
    else if(/prefix|network/.test(cmd)){
      const net=m.rows.find(row=>cidrOK(row[2])&&networkOf(row[2]).split('/')[0]===ip);
      if(net)data.push(ip+' — адрес сети из '+net[0]+' · '+net[2]+' после обнуления битов хоста.');
    }
  }
  return [port,...data].filter(Boolean).join(' ');
}
function coachText(plan,cmd,ctx){
  const {m,d,summary}=plan;
  if(m.source&&cmd)return commandLesson(m,d,cmd,ctx);
  if(!cmd){
    const pending=!plan.lab&&deviceSteps(m,d).find(a=>!a.ok);
    return pending?'Следующая проверка — '+pending.name+'. Сверь рабочую конфигурацию и состояние соседнего устройства.':
      plan.lab?'Блок принят. Переходи к следующей части работы.':'Шаги устройства пройдены. Сверь итоговые проверки задания.';
  }
  const why=explanation(d,cmd,ctx);
  let detail=krAddressInCommand(m,d,cmd)||portAndAddress(plan,cmd,ctx);
  if(/^configure/.test(cmd)){
    const first=plan.entries.find(o=>!plan.lab&&!devstate(d).candidate[o.key]);
    const goal=first?.name.replace(/^security zone /,'создать зону ').replace(/^interface /,'выбрать порт ');
    detail=(first?'Первый шаг — '+goal+'. '+coachPort(plan,first.name,first.ctx):'')+' '+(summary||m.desc||'');
  }else if(cmd==='exit')detail='Заверши раздел «'+(ctx.at(-1)||'настройка')+'». Следующие параметры задаются на уровень выше.';
  else if(/^(commit|confirm|write|end)$/.test(cmd))detail=cmd==='end'?'Вернись к приглашению '+d.name+'# для применения и сохранения.':cmd==='commit'?'Проверь изменения перед подтверждением.':'Сверь сохранённую конфигурацию с заданием.';
  else if(/^nmcli con (add|mod)/.test(cmd))detail+=' '+(summary||d.goal||'');
  else if(/^show ip (?:nat translations|firewall counters)/.test(cmd))
    detail=(!plan.lab&&m.act?'Сначала выполни действие «'+m.act+'» в проверках. ':'')+'Сравни счётчики или записи до и после тестового пакета.';
  else if(!detail&&ctx.length)detail='Раздел «'+ctx.join(' → ')+'» на '+d.name+'. '+commandCheck(plan,cmd,ctx);
  else if(!detail)detail=summary||d.goal||m.desc;
  return [...new Set([why,detail].filter(Boolean))].join(' ');
}

function commandRows(plan,lines){
  let stack=[];
  return lines.map(raw=>{
    const cmd=raw.trim(),ctx=stack.slice();
    const entry=plan.entries.find(o=>o.key===path(ctx,cmd));
    if(cmd==='exit'||cmd==='exit-address-family'||cmd==='exit-vpws-neighbor')stack.pop();
    else if(cmd==='end')stack=[];
    else if(entry?.branch)stack.push(cmd);
    else if(plan.lab&&/^(ip failover$|ip (?:dhcp-server|firewall) failover$|wan load-balance rule \d+$|class [^ ]+$|ip access-list |ip sla-profile |ip vrf [^ ]+$|bridge \d+$|security (?:ike|ipsec) (?:gateway|proposal|policy|vpn|keyring) |neighbor [\d.]+$|area [\d.]+$|l2vpn-vpws |interface |port ge|router |security zone(?:-pair)? |rule |nat source$|ruleset |service-instance |object-group |vrrp |policy-map |class-map |route-map |tunnel |address-family |ip dhcp-server pool )/.test(cmd))stack.push(cmd);
    return {cmd,ctx};
  });
}
function breakdown(plan,lines){
  const {m,d}=plan;
  return commandRows(plan,lines).map(({cmd,ctx},i)=>{
    const mode=d.os==='Wireshark'?'фильтр отображения':!d.os?'проверь платформу по условию':d.os==='Linux'||d.os==='ALT Linux'?'оболочка Linux':ctx.join(' → ')||(/^(?:show|configure|commit|confirm|write|ping)/.test(cmd)?'исполнительный режим':'глобальная конфигурация');
    const notes=m.source?'':portAndAddress(plan,cmd,ctx);
    const reason=m.source?commandLesson(m,d,cmd,ctx):explanation(d,cmd,ctx);
    const more=plan.lab?(reason||notes?'':plan.summary):!m.source&&/^(?:ip address|match|rule |security zone-pair|network |nmcli|bfd|vrrp |ip route)/.test(cmd)?parameterGuide(d,cmd):'';
    const page=docLink(d,cmd,ctx,plan.lab);
    const compare=!plan.lab&&!m.source&&!m.unified&&i===0&&lines===plan.lines?comparison(m.id):'';
    const next=lines[i+1]?.trim();
    const test=commandCheck(plan,cmd,ctx,next);
    return '<div class="cmdcard"><code>'+esc(cmd)+'</code>'+
      (m.source?'':'<small>'+esc(d.name+' · '+d.os+' · '+mode)+'</small>')+
      [...new Set([reason,notes,more,commandCondition(plan,cmd,ctx),test].filter(Boolean))].map(s=>'<p>'+esc(s)+'</p>').join('')+page+compare+'</div>';
  }).join('');
}
function commandCheck(plan,cmd,ctx,next){
  if(cmd==='exit')return 'Выход из «'+(ctx.at(-1)||'текущего раздела')+'»'+(next?'. Далее — '+next:'')+'.';
  if(cmd==='end')return 'После выхода проверь приглашение '+plan.d.name+'#'+(next?' и выполни '+next:'')+'.';
  if(/^security zone /.test(cmd))return 'Проверь, что у порта и в политике одно и то же имя зоны. Пустая зона трафик не обработает.';
  if(/^security zone-pair /.test(cmd))return 'Первой указывается зона входа. Для пакета самому маршрутизатору получатель — self.';
  if(/^rule /.test(cmd))return 'Номер '+words(cmd)[1]+' задаёт место правила в «'+(ctx.at(-1)||'текущем списке')+'». Бери его из условия, а при свободном выборе сохрани порядок. Более раннее совпадение может перехватить пакет.';
  if(cmd.startsWith('match '))return 'Сверь направление и условие с пакетом до трансляции. Проверь счётчик нужного правила после трафика.';
  if(/^ip address /.test(cmd)&&!plan.m.source)return 'Сравни адрес с таблицей, длину префикса — с сетью на другом конце. Проверь связь с соседом после применения.';
  if(/^interface /.test(cmd))return 'Сверь номер порта перед вводом'+(next?' «'+next+'»':' параметров')+'. Настройка другого порта не поднимет эту линию.';
  if(/^nmcli con up /.test(cmd))return 'Имя профиля должно совпасть с con-name. Проверь активный профиль через nmcli con show --active.';
  if(/^ping /.test(cmd))return 'При потере ответов сначала проверь свой адрес и шлюз, затем обратный маршрут и фильтрацию.';
  if(/^show ip nat|^show ip firewall/.test(cmd))return 'Сначала отправь тестовый трафик из задания, затем повтори проверку.';
  if(!plan.m.source&&/ospf|vrrp|bfd/i.test(ctx.concat(cmd).join(' '))&&!cmd.startsWith('show')){
    const test=plan.checks.find(c=>/ospf|vrrp|bfd/i.test(c));
    if(test)return 'После настройки обоих концов выполни '+test+'. Сверь параметры соседей.';
  }
  return '';
}
function selectConfig(text,root){
  let area=root.querySelector('.copyFallback');
  if(!area){
    area=document.createElement('textarea');
    area.readOnly=true;area.className='copyFallback';
    area.setAttribute('aria-label','Команды для ручного копирования');
    root.querySelector('.commandTools').after(area);
  }
  area.value=text;area.focus();area.select();
  return area;
}
async function copyConfig(text,status,root){
  status.textContent='Копирование…';
  try{
    await navigator.clipboard.writeText(text);
    status.textContent='Скопировано';
  }catch{
    // Пользователь мог закрыть окно или уже перейти к другому устройству.
    if(!status.isConnected||!$('dialog').open)return;
    const area=selectConfig(text,root);
    let ok=false;
    try{ok=document.execCommand('copy')}catch{}
    if(ok)area.remove();
    status.textContent=ok?'Скопировано':'Текст выделен. Нажми ⌘C или Ctrl+C.';
  }
}
function commandWindow(plan){
  if(!coachingAllowed())return;
  const {d,lines,checks}=plan;
  if(!plan.lab){
    const s=stage();s.helped=true;(s.answersViewed||={})[d.name]=true;save();
  }
  const text=(lines.length?lines:checks).join('\n');
  dial('Команды · '+d.name,'<div class="commandTools"></div><div class="commandPage"></div>',[['Закрыть']]);
  const root=$('dialogBody'),tools=root.querySelector('.commandTools'),body=root.querySelector('.commandPage');
  const status=document.createElement('span');status.setAttribute('role','status');
  button(tools,lines.length?'Копировать блок команд':'Копировать проверки',()=>copyConfig(text,status,root));
  let expanded=false;
  const toggle=button(tools,'Объяснить команды',()=>{expanded=!expanded;paint();$('dialog').scrollTop=0});
  if(!plan.lab&&$('commandLine')){
    const editor=$('commandLine');
    const insert=button(tools,'Вставить в терминал',()=>{
      if(!editor.isConnected||!coachingAllowed()||current().name!==d.name)return;
      if(editor.value&&editor.value!==text){
        status.textContent='В терминале уже есть ввод. Сохрани его или очисти строку перед вставкой.';
        return;
      }
      $('dialog').close();
      editor.value=text;
      editor.setSelectionRange(text.length,text.length);
      editor.dispatchEvent(new Event('input',{bubbles:true}));
      editor.focus();
    });
    insert.id='insertConfig';
    insert.title='Поместить текст в строку ввода без выполнения. Для запуска нажми Enter.';
  }
  button(tools,'Выделить текст',()=>{
    selectConfig(text,root);status.textContent='Нажми ⌘C или Ctrl+C.';
  });
  tools.append(status);
  button(tools,'×',()=>$('dialog').close()).setAttribute('aria-label','Закрыть окно команд');
  function paint(){
    toggle.textContent=expanded?'Скрыть объяснения':'Объяснить команды';
    toggle.setAttribute('aria-expanded',String(expanded));
    const section=(title,rows,cls)=>'<h3>'+esc(title)+'</h3>'+(expanded?breakdown(plan,rows):'<pre class="'+cls+'">'+esc(rows.join('\n'))+'</pre>');
    body.innerHTML='<p>'+esc(plan.summary||'')+'</p>'+
      (plan.lab?'':'<p>Пример с начала задания. Для текущего состояния смотри следующий шаг в панели команды.</p>')+
      (lines.length?section(plan.lab?plan.part:'Настройка · '+d.os,lines,'cmdSolution'):'')+
      (checks.length?section(plan.lab?'Проверка':'Проверка после настройки соседей',checks,'cmdChecks'):'');
  }
  paint();
}

// Раскрытие одной панели не меняет состояние другой. Сами команды не выполняются.
function mountCoach(launch,right,left,provide){
  const panel=(name,parent)=>{
    const el=document.createElement('details');
    el.className='coach '+name;el.hidden=true;
    el.innerHTML='<summary></summary><div class="coachBody"></div>';
    parent.append(el);
    return el;
  };
  const hint=panel('coachHint',right),command=panel('coachCmd',left);
  const title=el=>el.querySelector('summary'),body=el=>el.querySelector('.coachBody');
  const info=document.createElement('div'),line=document.createElement('code');
  info.className='hintText';body(hint).append(info);body(command).append(line);
  const refresh=()=>{
    if(!coachingAllowed()||hint.hidden&&command.hidden)return;
    const {plan,cmd,ctx=[],mode}=provide();
    title(hint).textContent='Подсказка · '+plan.d.name;
    title(command).textContent=mode.startsWith(plan.d.name)?mode:plan.d.name+' · '+mode;
    info.textContent=[coachText(plan,cmd,ctx),cmd&&commandCondition(plan,cmd,ctx)].filter(Boolean).join(' ');
    line.textContent=cmd||(plan.lab?'Блок выполнен':'Сверь итоговые проверки');
    showList.onclick=()=>commandWindow(plan);
  };
  const reveal=el=>{el.hidden=false;el.open=true;refresh()};
  const showCommand=button(body(hint),'Посмотреть команду',()=>{
    reveal(command);
    if(command.getBoundingClientRect().bottom>innerHeight||command.getBoundingClientRect().top<0)command.scrollIntoView({block:'nearest'});
  });
  const showList=button(body(command),'Полный список команд',()=>{});
  launch.classList.add('hintLauncher');launch.textContent='Подсказка';
  launch.onclick=()=>{
    if(!coachingAllowed())return;
    if(store.view!=='labs'){stage().helped=true;stage().hints=Math.max(stage().hints||0,1);save()}
    reveal(hint);
    const task=hint.closest('.taskColumn');
    if(task)task.scrollTop=0;
    if(hint.getBoundingClientRect().bottom>innerHeight||hint.getBoundingClientRect().top<0)hint.scrollIntoView({block:'nearest'});
  };
  hint.ontoggle=()=>launch.setAttribute('aria-expanded',String(hint.open));
  command.ontoggle=()=>showCommand.setAttribute('aria-expanded',String(command.open));
  return {hint,command,refresh};
}
function workspaceCoach(m,task,terminal){
  if(!coachingAllowed())return;
  const launch=$('hint'),aside=document.querySelector('.layout>aside');
  const left=m.source||m.unified?terminal:aside;
  const panels=mountCoach(launch,task,left,()=>{
    const d=current(),state=devstate(d),plan=commandPlan(m,d);
    attachLinks(plan);
    return {plan,cmd:pendingCommand(plan),ctx:state.stack,mode:prompt$(d)};
  });
  task.querySelector('.stage2-titlebar').after(panels.hint);
  panels.hint.id='taskHint';
  task.refreshCoach=panels.refresh;
}


// В ЛР хранится позиция в блоке методички, а не конфигурация симулятора.
function labPlatform(name,text,no){
  if(no===7&&/^show ip access-list sub-fin/m.test(text))return 'Eltex vESR';
  if(no===8&&/^show (version|ip route vrf)/m.test(text))return /На R2 /.test(name)?'EcoRouter':'Eltex vESR';
  if(/wireshark|display filt/i.test(name)||/^(ip\.(addr|src|proto|dsfield)|icmp\.|tcp\.port|udp\.|(?:esp|icmp|bfd|gre)(?: &&|$))/m.test(text))return 'Wireshark';
  if(/nmcli|hostnamectl/.test(text))return 'ALT Linux';
  if(/^(ADDR=|GW=|PROFILE=|iperf3 |trace(?:path|route) |curl |nc |python3 |mkdir |echo |ping -)/m.test(text))return 'Linux';
  if(/EcoRouter|ECO-|configure terminal|service-instance/i.test(name+' '+text))return 'EcoRouter';
  if(/gigabitethernet|vESR|Eltex|^commit$|^security (ike|zone)|^ping [\d.]+ packets /mi.test(name+'\n'+text))return 'Eltex vESR';
  if(/^show (ip ospf neighbor$|ip bgp|bfd session|port$|mpls l2-circuit|subscriber-map|pppoe-profile)/m.test(text))return 'EcoRouter';
  if(/^show (ip ospf neighbors|bfd neighbors|bgp ipv4|bgp neighbors|ip sla |ip nhrp|tracks?\b|ip firewall|ip dhcp|tunnels |security (ike|ipsec))/m.test(text))return 'Eltex vESR';
  if([12,13].includes(no)&&/^show vrrp/m.test(text))return 'Eltex vESR';
  return '';
}
function labCoach(tools,pre,box,lines,name,part,ref,no,visibility=[]){
  const area=document.createElement('div');area.className='labHelp';
  const launch=button(tools,'Подсказка',()=>{});
  const left=document.createElement('div'),right=document.createElement('div');
  area.append(left,right);tools.append(area);
  const os=labPlatform(name,pre.textContent,no);
  const rows=(ref?.nodes||[]).flatMap(n=>(n.details||n.ports||[]).map(([p,v])=>[n.id,p,v]));
  const diagnostic=c=>/^(?:show |ping |traceroute |tracepath |iperf3 |curl |nc |clear |ip (?:route|addr|a)$|nmcli (?:-f \S+ )?(?:device|con(?:nection)?) (?:show|status))/.test(c);
  const checks=lines.filter(diagnostic),config=lines.filter(c=>!diagnostic(c));
  const plan={lab:true,part,m:{rows},d:{name,os,checks:[],hint:''},summary:ref?.summary||manuals[no-1].title,
    entries:[],lines:config,checks};
  // В методичке вложенность задают строки входа/выхода, даже без отступов.
  plan.entries=commandRows(plan,lines).map(({cmd,ctx})=>({name:cmd,ctx,key:path(ctx,cmd)}));
  const all=commandRows(plan,lines);
  const panels=mountCoach(launch,right,left,()=>{
    const index=Number(box.querySelector('summary').textContent.match(/(\d+) \//)?.[1]||0);
    const step=all[index];
    return {plan,...step,mode:step?.ctx.at(-1)||os||'ЛР '+no};
  });
  for(const [panel,state] of [[panels.hint,visibility[0]],[panels.command,visibility[1]]]){
    if(state){panel.hidden=state.hidden;panel.open=state.open}
  }
  panels.refresh();
  box.refreshCoach=panels.refresh;
}

// Условие применения имеет смысл вместе с командой и её родительским режимом.
function commandCondition(plan,cmd,ctx){
  const {m,d}=plan,scope=ctx.concat(cmd).join('|'),f=m.kr2?m.source.f:m.features||{};
  if(/^(end|exit|exit-address-family)$/.test(cmd)||d.os==='Wireshark')return '';
  if(d.os==='EcoRouter'&&/^(configure|configure terminal)$/.test(cmd))return 'Из режима администрирования переходи в настройку через configure terminal. В примерах MPLS также встречается сокращение configure. У vESR своя последовательность применения изменений.';
  if(/^hostnamectl set-hostname /.test(cmd))return 'Настраивается имя ПК. Оно не меняет имя профиля или адрес интерфейса. Для статического имени Linux используй строчные буквы и проверь hostnamectl.';
  if(/^(?:no )?ip firewall disable$/.test(cmd)&&d.os==='Eltex vESR'){
    const where=ctx.length?'на '+ctx.at(-1):'глобально';
    return cmd.startsWith('no ')?'Двойное отрицание включает фильтрацию '+where+'. Сначала проверь назначение зон и правила к self, затем транзит.':
      'Фильтрация отключается '+where+'. Применяй только там, где это допускает задание. На порту с обязательной проверкой зон отключение нарушит условие.';
  }
  if(/^match destination-port object-group CTRL$/.test(cmd)&&m.kr2)return f.vti?
    'Здесь разрешены UDP 500 и 4500 для IKE и NAT-T. Это не порты BFD. Для ESP без UDP проверяй отдельное правило.':
    f.bfdO?'На этом транзите BFD контролирует один переход. Для управляющих пакетов нужен UDP 3784.':
    'BFD между loopback работает в несколько переходов. Для управляющих пакетов нужен UDP 4784.';
  if(/^nmcli con add /.test(cmd))return cmd.includes('method auto')?
    'Адрес выдаёт DHCP. Не задавай одновременно статический адрес из таблицы. После активации проверь аренду.':
    'Это статический профиль. Если такой профиль уже есть, сначала проверь его имя. Для изменения существующего профиля используется modify.';
  if(/^nmcli con up /.test(cmd))return 'Активация нужна после создания или правки профиля. Одно сохранение профиля не заменяет проверку активного соединения.';
  if(/^(commit|confirm)$/.test(cmd))return cmd==='commit'?'На vESR проверь кандидата перед применением. EcoRouter применяет изменения по мере ввода.':'Подтверждай применённые изменения после проверки связности. Это не команда сохранения EcoRouter.';
  if(/^write( memory)?$/.test(cmd))return 'На EcoRouter переносит текущую конфигурацию в стартовую. Связность можно проверить и до записи.';
  if(/^(connect ip interface|encapsulation untagged|service-instance )/.test(cmd))return 'Для этого нетегированного участка EcoRouter связывает сервис порта с логическим интерфейсом. Для тегированного участка сначала проверь VLAN и условие инкапсуляции.';
  if(/^ip route 0\.0\.0\.0\/0 /.test(cmd))return 'Этот путь используется, когда нет более точного маршрута. Для доступа к соседу в своей подсети default не нужен.'+(cmd.endsWith(' bfd')?' Здесь маршрут должен зависеть от BFD. Проверь сессию на обоих концах.':'');
  if(/^ip route .*\/32 /.test(cmd))return 'Маршрут к одному удалённому адресу. Если до него уже есть рабочий путь через IGP, дополнительный статический маршрут может изменить выбор пути.';
  if(/virtual-link/.test(scope))return 'Нужен при разрыве backbone. В качестве соседа указывают Router ID другого ABR. Транзитная область не должна быть Stub или NSSA.';
  if(/^ip bfd (min-tx-interval|min-rx-interval|multiplier) /.test(cmd)){
    const purpose=cmd.includes('multiplier')?'Множитель участвует в расчёте времени обнаружения отказа.':cmd.includes('min-tx')?'Желаемый минимальный интервал отправки, в миллисекундах.':'Минимальный интервал приёма, который узел запрашивает у соседа, в миллисекундах.';
    return purpose+(ctx.length?' Сейчас меняется настройка выбранного интерфейса.':' Параметр глобальный. Не переноси его на порт только потому, что через этот порт достижим сосед.')+' Состояние Up само по себе не подтверждает, что интервалы совпали с условием.';
  }
  if(/bfd all-interfaces/.test(cmd))return 'Привязка EcoRouter к OSPF действует на интерфейсы процесса. Для статического маршрута или BGP нужна другая привязка.';
  if(/fall-over bfd|bfd multihop-peer/.test(cmd))return 'Здесь контролируется доступность BGP-соседа. Для loopback проверь путь в обе стороны. Сессия на физическом линке проверяет другую пару адресов.';
  if(/bfd session |ip bfd neighbor /.test(cmd))return 'Оба адреса относятся к одному транзиту. Проверь местную и удалённую сторону. Создание сессии само по себе не привязывает к ней маршрут.';
  if(/ebgp-multihop/.test(cmd))return 'Для eBGP между loopback в этом примере разрешены два перехода. Для прямого соседства на адресах одного линка эта настройка обычно не нужна. В iBGP её не переносят.';
  if(/update-source/.test(cmd))return 'Удалённая сторона ждёт соединение именно от этого источника. До установления BGP оба loopback должны быть достижимы независимо от анонсов этого сеанса.';
  if(/route-reflector-client|client-to-client reflection|bgp cluster-id/.test(cmd))return 'Эта настройка относится к отражателю iBGP. На клиенте и на обычном eBGP-соседе её не повторяют.';
  if(/^network /.test(cmd)&&/router bgp/.test(scope))return 'Анонс префикса и установка сессии проверяются отдельно. Сопоставь локальную сеть, маску и полученные соседом маршруты.';
  if(/^network /.test(cmd)&&/router ospf/.test(scope))return 'Здесь выбираются интерфейсы OSPF по адресу и области. Это не объявление network в BGP.';
  if(/^ip ospf/.test(cmd)&&m.kr2)return f.under?'OSPF обеспечивает транспорт между маршрутизаторами. Потеря маршрута до loopback может нарушить BGP.':'OSPF работает поверх туннеля. Путь до внешней точки должен существовать до появления соседства.';
  if(/^vrrp priority track/.test(cmd))return 'Понижение приоритета должно сделать резервный узел предпочтительнее. В варианте без Track потеря внешнего порта сама по себе может не переключить VIP.';
  if(/^security zone-pair /.test(cmd))return cmd.endsWith(' self')?'Эта пара нужна для трафика к самому маршрутизатору. Пакеты через него проверяй в паре входной и выходной зон.':'Здесь проверяется транзит. Успешный ping собственного адреса маршрутизатора не доказывает, что открыта пересылка.';
  if(/source-nat/.test(cmd))return 'Трансляция не разрешает трафик сама по себе. Для отдельного пула проверь обратный маршрут к нему на вышестоящем узле.';
  if(d.os==='Eltex vESR'){
    if(/^ip dhcp-server failover$|^show ip dhcp server failover$/.test(cmd))return 'Проверяй передачу аренд между узлами. Для работы пары нужны пул, связь узлов и включённое резервирование DHCP. Выдача одного адреса ещё не проверяет резерв.';
    if(/^ip firewall failover$|^show ip firewall failover/.test(cmd))return 'Синхронизация сессий нужна для сохранения соединений при переключении. Проверь состояние пары и продолжение уже открытого потока после отказа.';
    if(/^vrrp-group /.test(cmd)&&ctx.includes('ip failover'))return 'Сверь номер группы на обоих узлах. Она связывает смену активного маршрутизатора с резервируемыми сервисами.';
    if(/^ip policy route-map /.test(cmd))return 'Политика применяется на входе. Найди интерфейс, через который трафик выбранного клиента приходит на роутер. Проверь маршрут с самого клиента.';
    if(/^action set ip next-hop verify-availability /.test(cmd))return 'Это кандидат следующего перехода для пакетов, совпавших с правилом PBR. Сравни порядок кандидатов и проверь путь после отключения первого канала.';
    if(cmd==='failover'&&/wan load-balance rule/.test(scope))return 'Резервирование каналов MultiWAN. Проверь переход на запасного провайдера отдельно от синхронизации DHCP и сессий.';
    if(/^match application /.test(cmd))return 'Аргумент задаёт имя профиля приложений. Проверь состав группы и порядок правил. Доступность конкретной сигнатуры зависит от базы DPI на стенде.';
    if(/^police /.test(cmd))return 'Проверь класс и направление политики. '+(cmd.includes('exceed-action deny')?'Здесь превышение лимита ведёт к отбрасыванию.':'Сравни действие в пределах лимита и при превышении. Перемаркировка DSCP сама по себе пропускает пакет дальше.');
    if(/^(local|remote) network /.test(cmd)&&!m.kr2&&/security ike gateway/.test(scope))return cmd.includes('protocol gre')?
      'Селектор охватывает GRE между внешними адресами. Сверь протокол и противоположный адрес на втором узле.':
      cmd.endsWith(' any')?'Удалённая сеть заранее не фиксируется. Проверь роль динамического участника и локальный селектор.':'Сверь с противоположным селектором на второй стороне. Для VTI выбор трафика зависит от маршрута через туннель.';
  }
  if(d.os==='EcoRouter'){
    if(/^show pppoe-profile/.test(cmd))return 'Показывает параметры профиля PPPoE. Активную сессию проверяй отдельно у конкретного абонента.';
    if(/^show subscriber-map/.test(cmd))return 'Команда из ЛР. В документации найдена настройка карты абонентов. Эту форму просмотра на своей версии уточни через show ?.';
    if(/^show subscribers/.test(cmd))return 'Выбери BMI нужного абонента и сверь активную сессию. Проверь допустимые фильтры на своей версии через show subscribers ?.';
    if(/^vc-id /.test(cmd))return 'Сверь идентификатор псевдопровода у двух PE. При несовпадении проверь состояние L2-цепи, даже если обычный ping между PE проходит.';
    if(/^route-target /.test(cmd))return 'Сравни экспорт одной VRF с импортом другой. Доступность loopback PE ещё не подтверждает обмен клиентскими префиксами.';
  }
  if(/^ike establish-tunnel route$/.test(cmd))return 'В режиме IKE согласование запускается подходящим трафиком. После применения отправь пакет между защищаемыми адресами и проверь состояние VPN. Наличие конфигурации ещё не доказывает создание SA.';
  if(/^mode (?:route|policy)-based$/.test(cmd))return cmd.includes('route-based')?
    'Маршрут определяет, какой трафик попадёт в VTI. Удали из расчёта сам туннель и проверь, останется ли путь до его внешней точки.':
    'Здесь трафик выбирают селекторы. Сверь сети, направление и протокол на обеих сторонах.';
  if(m.kr2&&/^(local|remote) network /.test(cmd)&&/security ike gateway/.test(scope)){
    if(f.dm)return cmd.endsWith(' any')?'Динамический участник заранее неизвестен. Для фиксированного Hub на Spoke проверь отдельную привязку.':'Выбираем GRE между внешними адресами участников. Не подставляй сюда внутреннюю сеть mGRE или сеть ПК.';
    const own=d.name==='HQ'?0:1,local=cmd.startsWith('local');
    return 'На '+d.name+' это '+(local?'своя LAN':'LAN второй площадки')+' '+m.source.lan[local?own:1-own]+'. На другом конце эта сеть должна стоять в '+(local?'remote':'local')+' network. Адрес внешнего порта задаётся отдельно.';
  }
  if(/bind-interface vti/.test(cmd))return 'Здесь VPN привязан к VTI. При policy-based VPN трафик выбирают селекторы локальной и удалённой сетей.';
  if(/ip nhrp (nhs|shortcut|redirect)/.test(cmd))return /redirect/.test(cmd)?'На Hub перенаправление помогает Spoke найти более прямой путь.':'На Spoke проверь регистрацию на Hub. У обычного двухточечного GRE нет каталога NHRP.';
  if(/^ip nhrp ipsec /.test(cmd))return cmd.endsWith(' static')?
    'Статическая привязка нужна на Spoke для связи с известным NHRP-сервером. Сверь имя VPN и адрес Hub в карте NHRP.':
    'Динамическую привязку используют для подключения клиентов NHRP. На Spoke она дополняет статическую связь с Hub. Само наличие профиля не подтверждает прямую связь двух Spoke.';
  if(/^ip nhrp multicast dynamic/.test(cmd))return 'На Hub список получателей строится по регистрациям Spoke. На Spoke указывается NHS.';
  if(/^ip vrf forwarding /.test(cmd))return 'Порт относится к отдельной таблице маршрутизации. После привязки сверь адрес и проверяй маршруты именно в этой VRF.';
  if(/^(service-policy|traffic-shape|rate-limit)/.test(cmd))return 'Сверь направление относительно этого интерфейса. Входящий лимит и формирование очереди на выходе решают разные задачи.';
  if(/^match protocol ospf/.test(cmd)&&scope.includes('LAN WAN'))return 'Здесь протокол 89 пропускают транзитом по условию КР. Для соседства с самим маршрутизатором проверяй доступ к self.';
  if(/^ping /.test(cmd))return 'Для локальной цели шлюз не требуется. Для удалённой цели проверь прямой и обратный маршруты.';
  return '';
}

function vendorSection(os,cmd,ctx){
  const scope=ctx.concat(cmd).join('|');
  if(os==='Wireshark'){
    const protocol=cmd.match(/^(bfd|vrrp|icmp|tcp|udp|ip|esp|gre)\b/)?.[1];
    if(protocol)return ['https://www.wireshark.org/docs/dfref/'+protocol[0]+'/'+protocol+'.html','Wireshark · '+protocol];
  }
  if(os==='Linux'||os==='ALT Linux'){
    const ref=[
      [/^iperf3 /,'https://software.es.net/iperf/invoking.html','iperf3'],
      [/^curl /,'https://curl.se/docs/manpage.html','curl'],
      [/^python3 -m http\.server/,'https://docs.python.org/3/library/http.server.html','Python · http.server'],
      [/^tracepath /,'https://man7.org/linux/man-pages/man8/tracepath.8.html','tracepath'],
      [/^traceroute /,'https://man7.org/linux/man-pages/man8/traceroute.8.html','traceroute'],
      [/^nc /,'https://man.openbsd.org/nc.1','nc · проверь реализацию на ПК'],
      [/^(?:ADDR=|GW=|PROFILE=|if |fi$|echo )/,'https://www.gnu.org/software/bash/manual/bash.html','Bash'],
      [/^mkdir /,'https://www.gnu.org/software/coreutils/manual/html_node/mkdir-invocation.html','GNU mkdir'],
      [/^(ipv4\.|connection\.)/,'https://networkmanager.dev/docs/api/latest/nm-settings-nmcli.html','NetworkManager · свойства профиля']
    ].find(([re])=>re.test(cmd));
    if(ref)return ref.slice(1);
  }
  if(os==='EcoRouter'){
    const bgp='20-Маршрутизация-Unicast/05-Протокол-BGP/',ospf='20-Маршрутизация-Unicast/03-Протокол-OSPF/';
    const ref=[
      [/^(?:configure(?: terminal)?|end|exit|enable)$/,'02-CLI/05-Интерфейс-командной-строки'],
      [/ip prefix-list/,'21-Списки-доступа/02-Префиксные-списки-(prefix-list)/01-Настройка-префиксных-списков'],
      [/route-map/,'22-Карты-маршрутов/01-Настройка-карт-маршрутов'],
      [/ip sla-profile/,'13-IP-SLA/'],
      [/ip vrf |route-target /,'26-Коммутация-по-меткам-MPLS/05-MPLS-L3-VPN/03-Конфигурирование-MPLS-Layer-3-VPN'],
      [/^ping /,'02-CLI/10-Утилита-ping'],
      [/^show (?:port|interface)/,'04-Виды-портов-и-интерфейсов/10-Команды-просмотра-состояний-интерфейсов'],
      [/^show pppoe-profile/,'29-BRAS/02-Настройки-PPPoE/'],
      [/^show subscriber-map/,'29-BRAS/01-IPoE-абоненты/'],
      [/^show subscribers/,'29-BRAS/'],
      [/^show pppoe/,'29-BRAS/07-Команды-группы-show-для-BRAS/01-Команда-просмотра-состояния-PPPoE-сессии'],
      [/l2vpn-vpws|mpls l2-circuit/,'26-Коммутация-по-меткам-MPLS/03-Virtual-Private-Wire-Service/01-Настройка-VPWS'],
      [/mpls ldp|router ldp|targeted-peer|transport-address ipv4/,'26-Коммутация-по-меткам-MPLS/02-LDP/01-Настройка-LDP'],
      [/ip tunnel|tunnel gre/,'23-Настройка-туннелирования/01-GRE'],
      [/multihop-peer|fall-over bfd/,'27-BFD/03-Настройка-Multi-Hop-BFD-по-BGP'],
      [/bfd all-interfaces/,'27-BFD/02-Пример-настройки-single-hop-BFD-OSPF'],
      [/bfd/,'27-BFD/01-Протокол-BFD'],
      [/virtual-link/,'20-Маршрутизация-Unicast/03-Протокол-OSPF/09-Виртуальные-соединения-и-Multi-Area-соседства'],
      [/show ip ospf/,ospf+'10-Команды-просмотра-OSPF'],
      [/ospf/,ospf+'01-Настройка-OSPF'],
      [/show ip bgp/,bgp+'11-BGP-Команды-просмотра'],
      [/route-reflector|client-to-client/,bgp+'09-Рефлекторы-маршрутов-и-конфедерации'],
      [/bgp/,bgp+'10-Команды-конфигурирования-BGP'],
      [/^(?:no )?ip route /,'20-Маршрутизация-Unicast/01-Статическая-маршрутизация/01-Базовая-настройка-статических-маршрутов'],
      [/service-instance|connect ip interface/,'04-Виды-портов-и-интерфейсов/09-Service-Instance'],
      [/interface loopback/,'04-Виды-портов-и-интерфейсов/06-Интерфейс-loopback'],
      [/interface /,'04-Виды-портов-и-интерфейсов/03-Интерфейс'],
      [/^port /,'04-Виды-портов-и-интерфейсов/01-Порт'],
      [/write|running-config/,'02-CLI/07-Работа-с-конфигурацией'],
      [/^show /,'02-CLI/09-Команды-группы-show'],
      [/^hostname /,'02-CLI/05-Интерфейс-командной-строки']
    ].find(([re])=>re.test(scope));
    return ['https://docs.ecorouter.ru/'+(ref?'Руководство/'+ref[1]:''),'EcoRouterOS · '+(ref?ref[1].split('/').filter(Boolean).at(-1).slice(3).replaceAll('-',' '):'каталог')+' · версия стенда не указана'];
  }
  if(os==='Eltex vESR'){
    const ref=[
      [/ip firewall failover|dhcp[- ]server failover|ip failover/,257,'Failover'],
      [/wan load-balance/,254,'MultiWAN'],
      [/route-map|ip policy |action set ip next-hop/,242,'PBR'],
      [/match application/,261,'Firewall и DPI'],
      [/ip nhrp/,236,'NHRP и туннели'],
      [/security (ike|ipsec)|ipsec vpn/,237,'IPsec'],
      [/security zone|security-zone|firewall/,261,'Firewall'],
      [/nat source|ip nat/,232,'NAT'],[/track/,255,'Track'],[/sla /,276,'IP SLA'],
      [/dhcp/,275,'DHCP'],[/vrrp/,252,'VRRP'],[/bfd/,6,'Маршрутизация и BFD'],
      [/ospf/,248,'OSPF'],[/bgp/,246,'BGP'],[/ip route /,245,'Статическая маршрутизация'],
      [/policy-map|class-map|qos|traffic-shape|rate-limit|police /,265,'QoS'],
      [/tunnel|nhrp/,236,'Туннели'],[/ip address /,229,'Адресация']
    ].find(([re])=>re.test(scope));
    if(ref)return ['https://docs.eltex-co.ru/pages/viewpage.action?pageId='+(593367000+ref[1]),'Eltex ESR 1.34 · '+ref[2]];
  }
  return null;
}
