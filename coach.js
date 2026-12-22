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
    if(!s.hostName||m.source&&s.hostName!==d.name)return lines[0];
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
  if(m.kr2&&cmd)return commandLesson(m,d,cmd,ctx);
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
    if(cmd==='exit'||cmd==='exit-address-family')stack.pop();
    else if(cmd==='end')stack=[];
    else if(entry?.branch)stack.push(cmd);
    else if(plan.lab&&/^(interface |port ge|router |security zone(?:-pair)? |rule |nat source$|ruleset |service-instance |object-group |vrrp |policy-map |class-map |route-map |tunnel |address-family |ip dhcp-server pool )/.test(cmd))stack.push(cmd);
    return {cmd,ctx};
  });
}
function breakdown(plan,lines){
  const {m,d}=plan;
  return commandRows(plan,lines).map(({cmd,ctx},i)=>{
    const mode=d.os==='ALT Linux'?'оболочка root':ctx.join(' → ')||(/^(?:show|configure|commit|confirm|write|ping)/.test(cmd)?'исполнительный режим':'глобальная конфигурация');
    const notes=m.source?'':portAndAddress(plan,cmd,ctx);
    const reason=m.source?commandLesson(m,d,cmd,ctx):explanation(d,cmd,ctx);
    const more=plan.lab?(reason||notes?'':plan.summary):!m.source&&/^(?:ip address|match|rule |security zone-pair|network |nmcli|bfd|vrrp |ip route)/.test(cmd)?parameterGuide(d,cmd):'';
    const page=plan.lab?'':docLink(d,cmd,ctx);
    const compare=!plan.lab&&!m.source&&!m.unified&&i===0&&lines===plan.lines?comparison(m.id):'';
    const next=lines[i+1]?.trim();
    const test=commandCheck(plan,cmd,ctx,next);
    return '<div class="cmdcard"><code>'+esc(cmd)+'</code>'+
      (m.source?'':'<small>'+esc(d.name+' · '+d.os+' · '+mode)+'</small>')+
      [...new Set([reason,notes,more,test].filter(Boolean))].map(s=>'<p>'+esc(s)+'</p>').join('')+page+compare+'</div>';
  }).join('');
}
function commandCheck(plan,cmd,ctx,next){
  if(cmd==='exit')return 'Выход из «'+(ctx.at(-1)||'текущего раздела')+'»'+(next?'. Далее — '+next:'')+'.';
  if(cmd==='end')return 'После выхода проверь приглашение '+plan.d.name+'#'+(next?' и выполни '+next:'')+'.';
  if(/^security zone /.test(cmd))return 'Проверь, что у порта и в политике одно и то же имя зоны. Пустая зона трафик не обработает.';
  if(/^security zone-pair /.test(cmd))return 'Первой указывается зона входа. Для пакета самому маршрутизатору получатель — self.';
  if(/^rule /.test(cmd))return 'Номер '+words(cmd)[1]+' задаёт место правила в «'+ctx.at(-1)+'». Бери его из условия, а при свободном выборе сохрани порядок. Более раннее совпадение может перехватить пакет.';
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
    info.textContent=coachText(plan,cmd,ctx);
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
function labCoach(tools,pre,box,lines,name,part,ref,no,visibility=[]){
  const area=document.createElement('div');area.className='labHelp';
  const launch=button(tools,'Подсказка',()=>{});
  const left=document.createElement('div'),right=document.createElement('div');
  area.append(left,right);tools.append(area);
  const os=/nmcli|hostnamectl/.test(pre.textContent)?'ALT Linux':
    /EcoRouter|ECO-|configure terminal|service-instance/i.test(name+' '+pre.textContent)?'EcoRouter':
    /gigabitethernet|vESR|Eltex|^commit$/mi.test(name+' '+pre.textContent)?'Eltex vESR':'';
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
