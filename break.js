(() => {
  'use strict';
  // The learning flow stays the priority. Keep the prototype in the tree so it
  // can be re-enabled after the core training UI is stable.
  const ENABLE_DESTRUCTION = false;
  if (!ENABLE_DESTRUCTION) return;
  function install() {
    const header = document.querySelector('.bar');
    if (!header || document.getElementById('breakLaunch')) return;
    const launch = document.createElement('button');
    launch.id = 'breakLaunch';
    launch.type = 'button';
    launch.title = 'Разъебать эту залупу';
    launch.setAttribute('aria-label', launch.title);
    launch.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 16 6-7m0-4 5 4-2 3-5-4zM7 15l2 2-4 5-2-2zM5 8l-2-1m5-2L7 3m13 13 2 1"/></svg>';
    header.append(launch);
    let focusBeforeClick;
    launch.addEventListener('pointerdown', () => {focusBeforeClick = document.activeElement;});
    launch.addEventListener('click', () => {
      start(launch, focusBeforeClick || launch);
      focusBeforeClick = null;
    });
  }

  function start(launch, priorFocus) {
    if (document.querySelector('.break-stage')) return;
    const stage = document.createElement('dialog');
    stage.className = 'break-stage';
    stage.setAttribute('aria-label', 'Разборка стенда');
    stage.innerHTML = '<canvas aria-hidden="true"></canvas><div class="break-pad"><button data-dir="-1" aria-label="Бежать влево">←</button><button data-dir="1" aria-label="Бежать вправо">→</button><button data-jump aria-label="Прыгнуть">↑</button></div><div class="break-hud"><span></span><button type="button" class="break-close">Собрать обратно</button></div>';
    const canvas = stage.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const touch = matchMedia('(pointer:coarse),(max-width:700px)').matches;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    stage.querySelector('.break-hud span').textContent = touch ? 'Стрелки — бег и прыжок. Коснись цели.' : 'A/D или ← → · пробел — прыжок · клик или F — удар';
    const scroll = [window.scrollX, window.scrollY];
    const selection = typeof priorFocus.selectionStart === 'number' ?
      [priorFocus.selectionStart, priorFocus.selectionEnd] : null;
    // The real interaction tree remains mounted; native modality isolates input.
    document.body.append(stage);
    stage.showModal();
    stage.querySelector('.break-close').focus({preventScroll:true});
    document.documentElement.classList.add('break-playing');
    const sourceSelector = '[data-break-light], [data-node], .brand, .bar button, main button, aside button, #main button, h1, h2, summary, .prompt, .termIdentity, #screen, #commandLine, .mapPanel, .taskPanel, .terminal, .manual.panel, .checkPanel';
    const broken = new Set(), keys = new Set(), particles = [], bursts = [];
    let width, height, surfaces, raf, prev = 0, cooldown = 0, stride = 0;
    let touchDirection = 0;
    const abort = new AbortController();
    const listen = (element, type, fn, options={}) => element.addEventListener(type, fn, {...options, signal:abort.signal});
    const origin = launch.getBoundingClientRect();
    const player = {x:Math.min(innerWidth-16,origin.x+origin.width/2), y:Math.max(33,origin.top), vx:0, vy:0, face:-1, jumps:0, grounded:false, swing:0};

    function resize() {
      const area = stage.getBoundingClientRect();
      width = area.width;
      height = area.height;
      const scale = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale,0,0,scale,0,0);
      surfaces = [];
      for (const el of document.querySelectorAll(sourceSelector)) {
        if (el.closest('.break-stage, [hidden], dialog:not([open])') || broken.has(el)) continue;
        const bounds = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (bounds.width < 5 || bounds.height < 4 || style.visibility === 'hidden' || bounds.top >= height || bounds.bottom < 0 || bounds.left >= width || bounds.right <= 0) continue;
        const localClip = el.closest('#map,.atlasScroll, .termTabs, .bar nav, #menu');
        const clip = localClip ? localClip.getBoundingClientRect() : {left:0,top:0,right:width,bottom:height};
        const x = Math.max(bounds.left,clip.left,0), y = Math.max(bounds.top,clip.top,0);
        const w = Math.min(bounds.right,clip.right,width)-x, h = Math.min(bounds.bottom,clip.bottom,height)-y;
        if (w < 4 || h < 3) continue;
        surfaces.push({el,x,y,w,h,style,light:el.hasAttribute('data-break-light')});
      }
      surfaces.sort((a,b) => a.w*a.h-b.w*b.h);
      player.x = Math.min(width-10,Math.max(10,player.x));
      player.y = Math.min(height-8,player.y);
    }
    function exit() {
      cancelAnimationFrame(raf);
      abort.abort();
      for (const element of broken) element.classList.remove('break-gone');
      document.documentElement.classList.remove('break-playing');
      stage.close();
      stage.remove();
      window.scrollTo({left:scroll[0],top:scroll[1],behavior:'instant'});
      if (priorFocus.isConnected) {
        priorFocus.focus({preventScroll:true});
        if (selection) priorFocus.setSelectionRange(...selection);
      } else launch.focus({preventScroll:true});
    }
    function jump() {
      if (player.jumps >= 2) return;
      player.vy = player.jumps ? -420 : -570;
      player.jumps++;
      player.grounded = false;
    }
    function emit(x,y,vx,vy,color,size,glyph='',font='') {
      particles.push({x,y,vx,vy,color,size,glyph,font,spin:Math.random()*12-6,angle:0,life:1.6+Math.random()*.55});
    }
    function destroy(part, x, y) {
      const {el,style} = part;
      const label = (el.getAttribute('data-node') || el.value || el.innerText || el.textContent || '').trim().replace(/\s+/g,' ').slice(0,30);
      const ink = style.color;
      const chip = part.light ? '#ffca80' : style.backgroundColor==='rgba(0, 0, 0, 0)' ? '#6d9694' : style.backgroundColor;
      const fontSize = Math.max(12,Math.min(23,parseFloat(style.fontSize) || 14));
      const font = '600 '+fontSize+'px '+style.fontFamily;
      const pieceCount = reduced ? 5 : 14;
      for(let i=0;i<pieceCount;i++) {
        const px = part.x+Math.random()*part.w;
        const py = part.y+Math.random()*part.h;
        emit(px,py,(px-x)*1.5+(Math.random()-.5)*140,-80-Math.random()*210,chip,3+Math.random()*10);
      }
      for(let i=0;i<Math.min(label.length,reduced?6:22);i++) {
        if(label[i]===' ') continue;
        const px = part.x+Math.min(part.w-5,6+i*fontSize*.58);
        emit(px,part.y+Math.min(part.h*.6,26),(px-x)*1.35+(Math.random()-.5)*120,-100-Math.random()*170,ink,fontSize,label[i],font);
      }
      el.classList.add('break-gone');
      broken.add(el);
      surfaces = surfaces.filter(candidate => !el.contains(candidate.el));
    }
    function strike(x,y) {
      if (cooldown > 0) return;
      cooldown = .16;
      player.swing = 1;
      player.face = x>=player.x ? 1 : -1;
      const part = surfaces.find(p => x>=p.x-3 && x<=p.x+p.w+3 && y>=p.y-3 && y<=p.y+p.h+3);
      if (part) destroy(part,x,y);
      const color = part?.light ? '#ffcc75' : '#a9ffe4';
      bursts.push({x,y,fromX:player.x,fromY:player.y-15,life:.25,color});
      for(let i=0;i<(reduced?3:12);i++) {
        const angle = Math.random()*Math.PI*2;
        const speed = 80+Math.random()*165;
        emit(x,y,Math.cos(angle)*speed,Math.sin(angle)*speed-85,color,1+Math.random()*2);
      }
      if(particles.length>240) particles.splice(0,particles.length-240);
    }
    function keyboardHit() {
      // Prefer the nearest intact target in front; the mouse can aim anywhere.
      let nearest = null, distance = Infinity;
      for(const s of surfaces) {
        const x = Math.max(s.x+2,Math.min(s.x+s.w-2,player.x+40*player.face));
        const y = Math.max(s.y+2,Math.min(s.y+s.h-2,player.y-15));
        const d = Math.hypot(x-player.x,y-player.y)+((x-player.x)*player.face<0?90:0);
        if(d<distance) {distance=d;nearest={x,y};}
      }
      if(nearest) strike(nearest.x,nearest.y);
    }
    function line(points,color,thickness) {
      ctx.strokeStyle=color;ctx.lineWidth=thickness;ctx.lineJoin='round';ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(...points[0]);for(const pt of points.slice(1))ctx.lineTo(...pt);ctx.stroke();
    }
    function drawRunner() {
      ctx.save();
      ctx.translate(player.x,player.y);
      ctx.scale(player.face,1);
      const step=player.grounded ? Math.sin(stride)*Math.min(1,Math.abs(player.vx)/150):.75;
      const bob=Math.abs(step)*1.4;
      ctx.shadowColor='#182724';ctx.shadowBlur=2;
      line([[-1,-14+bob],[-5+4*step,-8],[-1+8*step,-1]],'#102c32',5);
      line([[1,-15+bob],[3-4*step,-8],[1-8*step,-1]],'#74b8ac',4.4);
      line([[-1,-15+bob],[0,-24+bob]],'#102c32',8.5);
      line([[0,-23+bob],[-5,-19+bob],[-7-4*step,-22+bob]],'#95d7ca',3);
      line([[1,-23+bob],[5,-18-player.swing*4+bob],[7+8*player.swing,-19-player.swing*4+bob]],'#ffcf99',3.3);
      line([[-1,-25+bob],[-6,-23+bob],[-9-Math.abs(step)*3,-25+bob]],'#ff9b67',3.1);
      ctx.beginPath();ctx.arc(1,-30+bob,5.6,0,Math.PI*2);ctx.fillStyle='#15373b';ctx.fill();ctx.strokeStyle='#c7ede4';ctx.lineWidth=1.6;ctx.stroke();
      line([[2,-31+bob],[5,-31+bob]],'#ffbd81',2.2);
      ctx.restore();
    }
    function frame(now) {
      const dt=Math.min(.034,(now-(prev||now))/1000);
      prev=now; cooldown-=dt;
      const left = keys.has('ArrowLeft')||keys.has('KeyA');
      const right = keys.has('ArrowRight')||keys.has('KeyD');
      const dir=touchDirection || Number(right)-Number(left);
      player.vx+=(dir*260-player.vx)*Math.min(1,dt*14);
      player.x=Math.max(9,Math.min(width-9,player.x+player.vx*dt));
      if(dir)player.face=dir;
      const previousY=player.y;
      player.vy+=1250*dt;
      player.y+=player.vy*dt;
      player.grounded=false;
      if(player.vy>=0) {
        let floor=height-6;
        for(const s of surfaces) {
          if(player.x>=s.x-2 && player.x<=s.x+s.w+2 && previousY<=s.y+1 && player.y>=s.y) floor=Math.min(floor,s.y);
        }
        if(player.y>=floor){player.y=floor;player.vy=0;player.jumps=0;player.grounded=true;}
      }
      player.swing=Math.max(0,player.swing-dt*4);
      stride+=Math.abs(player.vx)*dt*.075;
      ctx.clearRect(0,0,width,height);
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i];p.life-=dt;
        if(p.life<=0){particles.splice(i,1);continue;}
        p.vy+=750*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.spin*dt;
        if(p.y>height-4 && p.vy>0){p.y=height-4;p.vy*=-.29;p.vx*=.66;p.spin*=.56;}
        ctx.save();ctx.globalAlpha=Math.min(1,p.life*2);ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle=p.color;
        if(p.glyph){ctx.font=p.font;ctx.fillText(p.glyph,0,0);}else ctx.fillRect(-p.size*.5,-p.size*.3,p.size,p.size*.6);
        ctx.restore();
      }
      for(let i=bursts.length-1;i>=0;i--){
        const b=bursts[i];b.life-=dt;
        if(b.life<=0){bursts.splice(i,1);continue;}
        ctx.save();ctx.globalAlpha=b.life*3;
        if(!reduced)line([[b.fromX,b.fromY],[b.x,b.y]],b.color,1.3);
        ctx.strokeStyle=b.color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(b.x,b.y,3+(.25-b.life)*90,0,Math.PI*2);ctx.stroke();ctx.restore();
      }
      drawRunner();raf=requestAnimationFrame(frame);
    }
    listen(window,'resize',resize);
    listen(window,'blur',()=>{keys.clear();touchDirection=0;});
    listen(stage,'cancel',event=>{event.preventDefault();exit();});
    listen(stage.querySelector('.break-close'),'click',exit);
    listen(canvas,'pointerdown',event=>strike(event.clientX,event.clientY));
    listen(window,'keydown',event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','KeyA','KeyD','Space','KeyF','KeyW'].includes(event.code)) return;
      event.stopImmediatePropagation();event.preventDefault();keys.add(event.code);
      if(event.repeat)return;
      if(['ArrowUp','Space','KeyW'].includes(event.code))jump();
      if(event.code==='KeyF')keyboardHit();
    },{capture:true});
    listen(window,'keyup',event=>{
      if(keys.delete(event.code)){event.preventDefault();event.stopImmediatePropagation();}
    },{capture:true});
    for(const button of stage.querySelectorAll('[data-dir]')){
      listen(button,'pointerdown',event=>{button.setPointerCapture(event.pointerId);touchDirection=Number(button.dataset.dir);});
      listen(button,'lostpointercapture',()=>{touchDirection=0;});
    }
    listen(stage.querySelector('[data-jump]'),'pointerdown',jump);
    resize();
    raf=requestAnimationFrame(frame);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
  else install();
})();
