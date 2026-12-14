'use strict';
// Один короткоживущий холст. Время t задано в секундах от начала пролёта.
const flightArt=[
 '      ▄██               ▄██',
 '       ███▄           ▄████',
 '   ▄███████████████████████',
 ' ▄█░░██ ░ ░ ░ ░ ░ ░ ░ ██████',
 '▐████████████████████████▀',
 '  ▀▀▀▀▀▀▀██████▀▀▀▀▀▀▀',
 '           ▀█████▄',
 '              ▀████'
];
const rackArt=['╔══════╗','║▓▓▓ ░•║','║▓▓▓ ░•║','║▓▓▓ ░•║','║▓▓▓ ░•║','╚══════╝'];
function flightFrame(canvas,t,duration,message){
  const w=Math.round(visualViewport?.width||innerWidth),h=114,dpr=Math.min(3,devicePixelRatio||1);
  const x0=visualViewport?.offsetLeft||0,y0=innerHeight-(visualViewport?.height||innerHeight)-(visualViewport?.offsetTop||0);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
  }
  canvas.style.left=x0+'px';canvas.style.bottom=y0+'px';
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const p=Math.min(1,t/duration),end=t-duration;
  const scale=Math.min(1,(w-5)/(262+8*(message.length+4)));
  ctx.translate(0,h-2);ctx.scale(scale,scale);
  const x=86+(w/scale-86)*(1-p);
  let index=0;
  function glyph(ch,x,y,col,size,cell){
    const id=++index;if(ch===' ')return;
    const age=(end-1.04-((id*71)%113)/95)*4;
    if(age>=5)return;
    if(age>0){
      ch='█▓▒░·'[Math.floor(age)];
      if(id%3===0)y+=age*age*1.6;
    }
    ctx.font='bold '+size+'px Menlo, monospace';
    ctx.fillStyle=age>0?'#394453':col;
    ctx.fillText(ch,x,y,cell+.25);
  }
  function art(rows,x,y,rack){
    rows.forEach((row,j)=>[...row].forEach((ch,i)=>{
      const col=rack?(ch==='•'?(j===2?'#e59d05':'#0aaf50'):'#353b49'):ch==='░'?'#ffcd49':j<2||j>5?'#902815':'#061751';
      glyph(ch,x+i*4,y+j*5,col,6.8,4);
    }));
  }
  if(p>.72){
    ctx.globalAlpha=Math.min(1,(p-.72)*9);
    art(rackArt,5,-30,true);art(rackArt,40,-30,true);
    ctx.globalAlpha=1;
  }
  ctx.shadowColor='#fff';ctx.shadowBlur=1;
  art(flightArt,x,-39+Math.sin(t*2)*2,false);
  for(let i=0;i<9;i++)glyph('─',x+111+6*i,-24+Math.sin(i*.4+t)*2,'#303a43',11,6);
  const bx=x+164,frame='─'.repeat(message.length+2);
  if(end<1.6){
    ctx.globalAlpha=Math.min(1,(1.6-end)*2);
    ctx.fillStyle='#ffefa9';ctx.fillRect(bx+4,-39,(message.length+3)*8,28);
    ctx.globalAlpha=1;
  }
  ['┌'+frame+'┐','│ '+message+' │','└'+frame+'┘'].forEach((line,j)=>[...line].forEach((ch,i)=>
    glyph(ch,bx+i*8,-35+j*13,j===1?'#64161b':'#362c18',13,8)));
  if(end>=0&&end<1.6){
    ctx.shadowBlur=0;
    for(let i=0;i<56;i++){
      const a=i*2.4,u=(end-(i%3)*.17)/1.18;if(u<0||u>1)continue;
      const r=(28+i%17)*(1-(1-u)**3);
      ctx.fillStyle=['#e30b25','#ff7500','#ffe317','#fff','#00c2ed','#931ac8','#009551'][i%7];
      ctx.globalAlpha=1-u*u;
      ctx.fillText('✦✧*+.:·░▒▓█'[i%11],49+r*Math.cos(a),-56+r*Math.sin(a)+u*u*24);
    }
    ctx.globalAlpha=1;
  }
}
function scheduleFlight(){
  let timer=0,frame=0,canvas;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function reset(){
    clearTimeout(timer);cancelAnimationFrame(frame);canvas?.remove();canvas=null;
    if(!document.hidden&&!reduce.matches)timer=setTimeout(start,60000+Math.random()*60000);
  }
  function start(){
    if(document.hidden||reduce.matches)return reset();
    const width=window.visualViewport?.width||innerWidth;
    const limit=Math.max(9,Math.floor((width/.8-300)/8));
    const text=portal.pick(humor.airplane.filter(s=>s.length<=limit),'flight-'+Math.min(40,limit));
    canvas=document.createElement('canvas');
    canvas.id='flight';canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;margin:0;padding:0;border:0;background:transparent;overflow:hidden';
    document.body.append(canvas);
    const begin=performance.now(),duration=Math.max(12,Math.min(20,innerWidth/85));
    let last=-100;
    function draw(now){
      const t=(now-begin)/1000;
      if(t>duration+3.6)return reset();
      if(now-last>30){flightFrame(canvas,t,duration,text);last=now}
      frame=requestAnimationFrame(draw);
    }
    draw(begin);
  }
  document.addEventListener('visibilitychange',reset);
  reduce.addEventListener('change',reset);
  reset();
}


scheduleFlight();
