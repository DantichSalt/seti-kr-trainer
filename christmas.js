// Сцена главной. Координаты в условных пикселях 300 × 290.
(()=>{
  const figure=document.querySelector('#home .oldfigure');
  const canvas=document.createElement('canvas');
  canvas.id='christmas';
  canvas.width=600;canvas.height=580;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Вращающаяся ASCII-ёлка. Merry Christmas 2027');
  figure.append(canvas);
  const c=canvas.getContext('2d');
  c.scale(2,2);
  c.textAlign='center';
  const random=Math.random, tau=Math.PI*2;
  const snow=Array.from({length:105},()=>[300*random(),290*random(),random()*6]);
  const points=Array.from({length:1600},(_,i)=>{
    const y=Math.sqrt(random());
    return {y,r:y*(60+random()*14+10*Math.sin(y*31)),a:i*2.4,char:'*+%#@/\\'[i%7]};
  });
  const colors=['#ff4755','#68c9ff','#ffc857','#e78aff','#4cffa2'];
  function glyph(text,x,y,color,size=7){
    c.fillStyle=color;c.font='bold '+size+'px monospace';c.fillText(text,x,y);
  }
  function frame(t){
    c.fillStyle='#030918';c.fillRect(0,0,300,290);
    c.fillStyle='#464f62';
    for(let i=0;i<15;i++){
      const gap=4+i*.62;
      for(let x=150%gap;x<300;x+=gap)c.fillRect(x,140+i*4+i*i*.34,1,1);
    }
    for(const [x,y,a] of snow){
      c.globalAlpha=.6+.4*Math.sin(a+t*3);
      glyph(a>5?'*':'.',x,(y+t*(3+a))%290,'white',a+4);
    }
    c.globalAlpha=1;
    const front=1-t/7,spin=t*.62;
    c.fillStyle='#924e28';c.fillRect(144,186,12,36);
    for(const {a,r,y,char} of points){
      if(y<front)continue;
      const z=Math.cos(a+spin);
      const color=y<front+.055?'white':z>.75?'#60ff90':z>0?'#08cc63':'#047839';
      glyph(char,150+r*Math.sin(a+spin),33+y*170+r*z*.12,color);
    }
    for(let i=0;i<Math.min(190,(t-7)*65);i++){
      const y=1-i/205,a=y*27+spin,z=Math.cos(a);
      if(z<-.25)continue;
      glyph(i%8?'*':'o',150+y*82*Math.sin(a),32+y*170+z*13*y,i%8?Math.sin(i+t*5)>.8?'white':'#ffd13a':colors[i%5],i%8?8:12);
    }
    for(let i=0;i<Math.min(9,Math.floor((t-10)*5));i++){
      const a=i*tau/9+spin,z=Math.cos(a);
      if(z<-.35)continue;
      const x=150+97*Math.sin(a),y=210+22*z;
      glyph('><',x,y-8,'#ffec99',10);
      glyph('[#]',x,y,colors[i%5],12);
      glyph('[#]',x,y+8,colors[i%5],12);
    }
    if(t>12.5)glyph('★',150,37,'#ffdb4b',24+2*Math.sin(t*5));
    if(t>14)glyph('M E R R Y   C H R I S T M A S'.slice(0,Math.floor((t-14)*16)),150,263,'#fff6b8',12);
    if(t>16)glyph('2 0 2 7',150,282,'#ffce57',15);
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let last=0,id=0,seconds=0;
  function loop(now){
    if(now-last>48){
      seconds=(seconds+Math.min(100,now-last)/1000)%21;
      last=now;frame(seconds);
    }
    id=requestAnimationFrame(loop);
  }
  function sync(){
    cancelAnimationFrame(id);
    if(document.hidden||document.getElementById('home').hidden)return;
    if(motion.matches)frame(18);
    else {frame(seconds);last=performance.now();id=requestAnimationFrame(loop)}
  }
  new MutationObserver(sync).observe(document.getElementById('home'),{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',sync);
  motion.addEventListener('change',sync);
  sync();
})();
