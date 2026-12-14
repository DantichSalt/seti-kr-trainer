'use strict';
// Кадр — три печатные строки. @ движется по дорожке, % моргает, * вспыхивает.
const packetScenes=[];
function scene(tags,...art){
  packetScenes.push({tags:tags.split(' '),art});
}
scene('reply external','.---.         .---.','|%_%|-@------>|^_^|','_|_|_         _|_|_');
scene('reply','    .-AIR MAIL-.',' ___| @  ICMP  |___','(___O)--------(O__)');
scene('reply','  [PC]        [R]','   |   .-@--.  |','   +---+    +--+');
scene('reply',' o          /|','/|\\  @----> |  GOAL!','/ \\_________|___');
scene('reply','   _____     _____',' / ECHO > @ < REPLY \\','  -----       -----');
scene('reply external','     __|__    *','  __/ @  /_____',' ~~~\\___/~~~~~~~');
scene('reply','   .---.    /))','  ( % % )-@<   OK','   |___|    \\))');
scene('reply','  _____  _    _',' | % % || |@ | |',' |__v__||_|  |_|');
scene('fail','  [TX]--@---->  ?','              . . .','    [RX]  ...');
scene('fail','         _____','   @    /     \\',' ------(   ?   )---');
scene('fail','    .--.     .--.','   ( %%)    ( ?? )','    /||\\     ----');
scene('fail','  +-- MAIL --+','  | @   ...  |','  +-----+----+');
scene('fail','   .   *  .   *','  /|\\     @   .',' _/ \\_  .    *');
scene('route','      /--?',' @---+---?','      \\--?');
scene('route','      ___|___','    <  ???   |','   @  ---|---');
scene('route',' .-- FIB --.',' |  @   -- |',' +---------+');
scene('hop',' [A]--@--[ ] ...','          |','         ???');
scene('hop',' ___       ___','|BUS| @   | ? |',' o-o ===== o-o ');
scene('gateway','   __  __  __','  |01||02||03|','  |__||__||__| @?');
scene('down','       _____','  @   | OFF |',' =====|_____|====');
scene('down','    z  Z    z','   [ -.- ]','  _|_____|_ @');
scene('cable','     /\\_/\\','   =( %.% )=',' --@--V V----');
scene('cable','   o\\ /o',' --- X   ---','   @/ \\');
scene('arp',' [A]  [B]  [C]','  |    |    |',' -+--@-+----+-- ?');
scene('wall','       |#|#|#|',' @---->#|#|#|#','       |#|#|#|');
scene('wall','     ___FW___',' @  /  STOP  \\','    \\________/');
scene('nat',' __IN__   __OUT__','| IP_A |@|  ???  |',' ------   -------');
scene('back','  A  ------> B','    .-------.','  ? <---@   |');
scene('ttl','  \\  *  /','   > . <    TTL','  /__@__\\    0');
scene('loop','   .--@--.','   ^     v','   +--<--+');
scene('loop',' [R]--->--[R]','  ^   @    |','  +---<----+');
scene('self','        ||',' [ %_o] || [o_% ]','   @    ||');
scene('dns',' .-- DNS --.',' | a ... z | @',' |___||____|');
scene('external','   *  .--.  *',' @-->( WAN )','      ----');
scene('again','   ___   ___','  |%_%| |2nd|','  |___|  --- @');
scene('repeat','  /--- ENTER ---\\','  |    @ AGAIN  |','  +-------------+');
scene('repeat','  .----. .----.','  | -_-| | ...|','  |____| |____|');
scene('rage','   *  !!! *','  /[ >_< ]\\','   / |_| \\   @');
scene('rage','  .--.    POW!','  |><|--o *','  +--+  [ENTER]');
scene('repair',' *   \\|/    *','  \\  -+-   /',' *   /|\\    *');
scene('repair','  \\o/    \\o/','   |  @   |','  / \\    / \\');
scene('repair','     *___*','  *  |OK!|  *','     /___\\');
scene('vrrp',' [R1]   [R3]','   \\  @  /','   [ VIP ]');
function packetFrame(index,step){
  const scene=packetScenes[index];
  const pos=step%8,shift=pos<=4?pos:8-pos;
  return scene.art.map((line,i)=>{
    const x=line.indexOf('@');
    let body=line.replaceAll('%',pos===3?'-':'o').replaceAll('*','+*x.'.at((step+i)%4));
    if(x>=0){
      body=body.replace('@',' ');
      const eligible=[x,x+1,x+2,x+3,x+4].filter(p=>!body[p]||' -.='.includes(body[p]));
      const j=eligible[Math.floor(shift*(eligible.length-1)/4)];
      body=body.padEnd(j+1);body=body.slice(0,j)+(pos<4?'>':'<')+body.slice(j+1);
    }
    return body;
  }).join('\n');
}
function packetCategory(t,ip){
  if(t.ok){
    if(t.nodes.length===1&&t.nodes[0]===t.device)return 'self';
    if(ip===t.module.source?.dns)return 'dns';
    return t.nodes.includes('ISP')?'external':'reply';
  }
  if(t.exam)return 'fail';
  const why=t.reason||'';
  if(/^Обратный путь/.test(why))return 'back';
  if(/петля маршрутизации/i.test(why))return 'loop';
  if(/ист[её]к TTL|TTL ист[её]к/i.test(why))return 'ttl';
  if(/нет ответа ARP/i.test(why))return 'arp';
  if(/кабель отключен|линк оборван/i.test(why))return 'cable';
  if(/выключен/.test(why))return 'down';
  if(/неверный шлюз/i.test(why))return 'gateway';
  if(/Нет маршрута/.test(why))return 'route';
  if((/^Нет ответа от .* через /.test(why)||/^Следующий узел /.test(why))&&t.nextHop)return 'hop';
  if(/SNAT не сработал|PAT не настроен/.test(why))return 'nat';
  if(/заблокирован правилом|отброшен МЭ|ICMP запрещён/i.test(why))return 'wall';
  return 'fail';
}
function packetSignature(m){
  return JSON.stringify([m.links,m.devices.map(d=>{
    const s=devstate(d,m);
    return [Object.keys(s.running).filter(k=>s.running[k]).sort(),s.active,s.active?s.pcOptions:null];
  }),stage(m).events]);
}
const packetAttempts=new WeakMap();
function pickPacket(key,list){
  const id='packet:'+key;
  if(!quips[id])quips[id]=list.map((_,i)=>i).join('|');
  return list[+pickQuip(id)];
}
function linkDialogue(t,ip){
  const history=pingHistory(t);
  const recent=packetAttempts.get(t.stage)||new Map();
  packetAttempts.set(t.stage,recent);
  const id=JSON.stringify([t.view,t.module.ticket,t.module.id,t.device,ip]);
  const prior=recent.get(id),signature=packetSignature(t.module);
  const master=t.module.source&&!t.module.kr2?krState(t.module).master:null;
  const changed=prior?.signature!==signature;
  const same=!t.ok&&prior&&!prior.ok&&!changed&&prior.reason===t.reason;
  const tries=same?prior.tries+1:1;
  let kind=packetCategory(t,ip);
  if(t.ok&&prior&&!prior.ok&&changed)kind='repair';
  else if(t.ok&&!t.exam&&prior?.ok&&master&&master!=='—'&&prior.master&&prior.master!=='—'&&master!==prior.master&&t.nodes.includes(master))kind='vrrp';
  else if(tries>1)kind=tries===2?'again':tries<5?'repeat':'rage';
  recent.delete(id);
  recent.set(id,{signature,master,ok:t.ok,reason:t.reason,tries});
  if(recent.size>32)recent.delete(recent.keys().next().value);
  const scenes=packetScenes.map((scene,i)=>scene.tags.includes(kind)?i:null).filter(x=>x!==null);
  const art=pickPacket('art:'+kind,scenes);
  const speech=pickPacket('words:'+kind,packetLines[kind]);
  Object.assign(t,{ip,tries,kind,art,speech,started:performance.now()});
  history.push({device:t.device,ip,ok:t.ok,kind,speech,tries,art,nodes:t.nodes.slice(),destination:t.destination});
  if(history.length>12)history.shift();
}
function createTheatre(dock){
  const panel=document.createElement('section');
  panel.className='packetTheatre win';
  panel.innerHTML='<div class="bar">PACKET THEATRE · ICMP <button type="button">История</button></div><div class="packetBody"><pre aria-hidden="true"></pre><div class="packetSpeech" aria-live="polite"></div></div>';
  panel.querySelector('button').onclick=()=>{
    const entries=pingHistory({stage:stage(),device:current().name});
    dial('Последние пинги · '+current().name,entries.slice().reverse().map(t=>'<section class="cmdcard"><b>'+esc(t.ip)+' · '+(t.ok?'Ответ':'Нет ответа')+'</b>'+
      pingVoices(t).map(([who,line])=>'<div>'+esc(who)+' — '+esc(line)+'</div>').join('')+'</section>').join('')||'Проверок пока нет.',[['Закрыть']]);
  };
  const title=panel.querySelector('.bar');
  const toggle=button(title,'Свернуть',()=>{
    const collapsed=panel.classList.toggle('collapsed');
    toggle.textContent=collapsed?'Показать':'Свернуть';
  });
  dock.append(panel);
  renderPacket(panel,null);
}
function renderPacket(panel,t){
  if(!panel||panel.dataset.serial===String(t?.serial||0))return;
  panel.dataset.serial=String(t?.serial||0);
  panel.classList.toggle('waiting',!t);
  panel.classList.toggle('hasEntries',!!pingHistory({stage:stage(),device:current().name}).length);
  if(t){panel.classList.remove('collapsed');panel.querySelector('.bar button:last-child').textContent='Свернуть'}
  const art=panel.querySelector('pre'),speech=panel.querySelector('.packetSpeech');
  speech.scrollTop=0;
  if(!t){
    art.textContent='[PC]----[R]\\n  | ICMP |\\n  +------+'.replaceAll('\\n','\n');
    speech.textContent='Ожидание ping · '+current().name;
    return;
  }
  speech.innerHTML=pingVoices(t).map(([name,line])=>'<div><b>'+esc(name)+'</b> '+esc(line)+'</div>').join('');
  const frame=i=>{
    if(!panel.isConnected||panel.dataset.serial!==String(t.serial))return;
    art.textContent=packetFrame(t.art,i);
    if(i<21&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setTimeout(()=>frame(i+1),135);
  };
  frame(0);
}
