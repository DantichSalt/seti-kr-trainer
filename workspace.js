'use strict';
// Доли рабочей области заменяют старые абсолютные координаты окон.
// Сохраняются только три числа. Содержимое сессий к раскладке не относится.
const deskDefaults={height:40,map:39,term:54};
const deskKey='seti.desk.ratios.1';
function arrangeDesk(bench,dock,address,terminal,task){
  let values;
  try{values=JSON.parse(localStorage.getItem(deskKey))}catch{}
  const state={...deskDefaults};
  function pair(first,last,key,label){
    const row=document.createElement('div');
    row.className='deskRow '+key+'Row';
    row.append(first,divider(row,key,label),last);
    return row;
  }
  function divider(parent,key,label){
    const control=document.createElement('div'),horizontal=key==='height';
    const min=horizontal?30:key==='map'?30:40,max=horizontal?55:key==='map'?56:68;
    const clamp=n=>Math.min(max,Math.max(min,n));
    control.className='splitter';
    control.tabIndex=0;
    control.setAttribute('role','separator');
    control.setAttribute('aria-orientation',horizontal?'horizontal':'vertical');
    control.setAttribute('aria-label',label);
    control.setAttribute('aria-valuemin',min);
    control.setAttribute('aria-valuemax',max);
    function apply(n){
      state[key]=clamp(n);
      control.setAttribute('aria-valuenow',Math.round(state[key]));
      parent.style.setProperty('--first',state[key]+'%');
    }
    const saveLayout=()=>{try{localStorage.setItem(deskKey,JSON.stringify(state))}catch{}};
    apply(Number.isFinite(values?.[key])?values[key]:deskDefaults[key]);
    control.onkeydown=e=>{
      const arrows=horizontal?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
      if(!arrows.includes(e.key))return;
      e.preventDefault();apply(state[key]+(e.key===arrows[0]?-2:2));saveLayout();
    };
    control.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();
      control.setPointerCapture(e.pointerId);
      const rect=parent.getBoundingClientRect();
      control.onpointermove=p=>apply(100*(horizontal?(p.clientY-rect.y)/rect.height:(p.clientX-rect.x)/rect.width));
      control.onlostpointercapture=()=>{control.onpointermove=null;saveLayout()};
    };
    control.reset=()=>apply(deskDefaults[key]);
    return control;
  }
  bench.classList.add('desk');
  bench.replaceChildren(pair(dock,address,'map','Ширина схемы'),divider(bench,'height','Высота верхнего ряда'),pair(terminal,task,'term','Ширина терминала'));
  bench.reset=()=>{
    bench.querySelectorAll('.splitter').forEach(el=>el.reset());
    document.querySelector('.consoleLarge')?.classList.remove('consoleLarge');
    $('consoleSize').textContent='Развернуть консоль';
    try{localStorage.removeItem(deskKey)}catch{}
  };
}
function deskSection(parent,label,open=false){
  const block=document.createElement('details');
  const head=document.createElement('summary');head.textContent=label;
  block.append(head);block.open=open;parent.append(block);
  return block;
}
function resetDesktop(){document.querySelector('.desk')?.reset()}
function enhanceWorkspace(m){
  const bench=document.querySelector('.workbench'),task=bench.querySelector('.taskColumn');
  const terminal=bench.querySelector('.terminalColumn'),dock=bench.querySelector('.mapPanel');
  const address=$('workspaceAddresses'),menu=document.querySelector('.workspaceTools menu');
  const checks=task.querySelector('.checkPanel'),access=document.querySelector('.workspaceHeader .actions');
  dock.classList.add('networkDock','win');
  address.classList.add('win');
  address.open=true;
  task.classList.add('win');
  task.firstElementChild.classList.add('notepaper');
  task.insertAdjacentHTML('afterbegin','<div class="stage2-titlebar">Условие задания</div>');
  arrangeDesk(bench,dock,address,terminal,task);
  createTheatre(terminal);
  if(m.source){krAddressViews(m,address);sourcePanel(task,m)}
  if(store.view==='practice'){
    const toggle=$('hint');
    access.insertBefore(toggle,access.querySelector('.workspaceTools'));
    if(!m.unified){
      button(menu,'План повторения',revisionPlan);
      button(menu,'Мои ошибки',()=>mistakes((store.practice.faults||[]).filter(f=>titles[f.topic])));
    }
    if($('labMap'))menu.append($('labMap'));
  }
  if(checks){
    checks.querySelector('h2').hidden=true;
    const area=deskSection(task,'Проверки');
    area.append(checks);
    task.querySelector('.stage2-titlebar').after(area);
    area.className='quickChecks';
  }
  studyPanel(task,m);
  if(store.view==='practice')k2Practice(m);
  workspaceCoach(m,task,terminal);
  if($('devicePlan')){
    const control=button(menu,'',()=>{
      store.studyMode=store.studyMode==='solo'?'guided':'solo';
      $('devicePlan').open=store.studyMode==='guided';
      if($('addressGuide'))$('addressGuide').open=$('devicePlan').open;
      save();label();
    });
    function label(){control.textContent=store.studyMode==='solo'?'Режим с объяснениями':'Самостоятельный режим'}
    label();
  }
  if(!krTimed()&&store.view!=='exam')installStatus(bench);
  reportCompletion(m);
  if(store.view==='free'){
    button(menu,'Справка CLI',()=>{
      const d=current(),raw=$('commandLine').value.trim();
      dial('Справка · '+prompt$(d),'<pre>'+esc(helpFor(d,raw))+'</pre>',[['Закрыть']]);
    });
    task.querySelector('.stage2-titlebar').textContent='Черновик стенда';
    const note=document.createElement('textarea');
    note.className='benchNotes';note.setAttribute('aria-label','Черновик стенда');
    note.placeholder='Адреса, команды и заметки для этой схемы';
    const session=slot();
    note.value=session.scratch||'';
    note.oninput=()=>{session.scratch=note.value;save()};
    task.querySelector('.notepaper').after(note);
  }else button(menu,'Черновик',openDraft);
  button(menu,'Восстановить расположение',resetDesktop);
  menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.parentElement.open=false});
  delete address.dataset.device;
  refreshParameters(m);
  if(store.view==='exam')examToolbar();
}

// Панорамирование меняет только viewBox. При перерисовке CLI сохраняем центр и масштаб.
function mapControls(pane,bar){
  const svg=pane.querySelector('svg');
  if(!svg)return;
  const box=svg.viewBox.baseVal;
  const original=svg.getAttribute('viewBox');
  const w=box.width,h=box.height;
  if(pane.id==='map'){
    // В масштабе общего вида подпись под курсором читается в отдельной строке.
    const tip=pane.parentElement.querySelector('.mapTip')||document.createElement('div');
    tip.className='mapTip';pane.after(tip);tip.hidden=true;
    const show=e=>{
      const hit=e.target.closest('[data-node],[data-edge]');
      tip.textContent=hit?.getAttribute('aria-label')||'';
      tip.hidden=!tip.textContent;
    };
    pane.onpointerover=pane.onfocusin=show;
    pane.onpointerleave=pane.onfocusout=()=>tip.hidden=true;
  }
  const camera=pane.camera?.original===original?pane.camera:{original,x:w/2,y:h/2,z:1};
  pane.camera=camera;
  const controls=document.createElement('span');
  controls.className='mapScale';
  const old=bar.querySelector('.mapScale');
  if(old)old.replaceWith(controls);else bar.prepend(controls);
  const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
  function draw(){
    const dx=w/camera.z,dy=h/camera.z;
    camera.x=clamp(camera.x,0,w);camera.y=clamp(camera.y,0,h);
    svg.setAttribute('viewBox',[camera.x-dx/2,camera.y-dy/2,dx,dy].join(' '));
    pane.dataset.zoom=camera.z.toFixed(2);
  }
  function zoom(factor,point){
    const old=camera.z;
    camera.z=clamp(old*factor,0.65,14);
    if(point){
      const p=new DOMPoint(point.clientX,point.clientY).matrixTransform(svg.getScreenCTM().inverse());
      camera.x+=(p.x-camera.x)*(1-old/camera.z);
      camera.y+=(p.y-camera.y)*(1-old/camera.z);
    }
    draw();
  }
  function reset(){
    Object.assign(camera,{x:w/2,y:h/2,z:1});
    draw();
  }
  const action=(label,title,fn)=>{
    const b=button(controls,label,fn);b.title=title;b.setAttribute('aria-label',title);
  };
  action('−','Уменьшить',()=>zoom(1/1.35));
  action('Вписать','Вписать всё и вернуть центр',reset);
  action('1:1','Исходный размер подписей',()=>{
    const factor=1/svg.getScreenCTM().a;
    const rect=svg.querySelector('.nodeSelected rect');
    zoom(factor);
    if(rect){
      const r=rect.getBoundingClientRect();
      const p=new DOMPoint(r.x+r.width/2,r.y+r.height/2).matrixTransform(svg.getScreenCTM().inverse());
      camera.x=p.x;camera.y=p.y;draw();
    }
  });
  action('+','Увеличить',()=>zoom(1.35));
  pane.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.004,-.38,.38)),e)};
  const pointers=new Map();
  const distance=()=>{
    const [a,b]=pointers.values();
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  };
  pane.onpointerdown=e=>{
    if(e.button!==0||e.target.closest('[data-node],[data-edge],[data-port]'))return;
    e.preventDefault();pointers.set(e.pointerId,e);pane.setPointerCapture(e.pointerId);
  };
  pane.onpointermove=e=>{
    const before=pointers.get(e.pointerId);
    if(!before)return;
    const span=pointers.size===2?distance():0;
    pointers.set(e.pointerId,e);
    if(span>0){zoom(distance()/span,e);return}
    const unit=svg.getScreenCTM().a;
    camera.x-=(e.clientX-before.clientX)/unit;camera.y-=(e.clientY-before.clientY)/unit;draw();
  };
  pane.onlostpointercapture=pane.onpointercancel=pane.onpointerup=e=>pointers.delete(e.pointerId);
  draw();
}
