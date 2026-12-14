(()=>{
  const check=(ok,name)=>{if(!ok)throw Error(name)};
  try{
    navigate('home');
    const ask=q=>{$('auquery').value=q;$('auform').requestSubmit();return $('auresult').textContent};
    for(const text of humor.searchPrompts){
      const k=text.split('«')[1].split('»')[0],first=ask(' '+k.toUpperCase()+' '),second=ask(k);
      check(!first.includes('Ошибка 404')&&first!==second&&$('auresult').querySelector('pre'),'Поиск '+k);
    }
    ask('OSPF');$('auresult').querySelector('a').click();
    check(store.view==='labs'&&store.labNo===3&&$('labtitle').textContent.includes('OSPF'),'Переход из поиска');
    let last=document.title;
    for(const b of $('nav').children){
      b.click();
      check(document.title!==last&&$('sectionNote').innerText,'Ротация '+b.id);
      last=document.title;render();check(last===document.title,'Перерисовка '+b.id);
    }
    navigate('home');
    const banner=$('banner1');
    for(const [a,b] of humor.banners){
      banner.style.fontSize=Math.min(10,Math.floor(108/Math.max(a.length,b.length)))+'px';
      banner.replaceChildren(a,document.createElement('br'),b);
      check(banner.scrollWidth<=banner.clientWidth+1&&banner.scrollHeight<=banner.clientHeight+1,'Баннер '+a+' '+b);
    }
    const c=document.createElement('canvas');
    c.style.cssText='position:fixed;pointer-events:none;z-index:2147483646';
    document.body.append(c);
    const started=performance.now();
    for(let i=0;i<80;i++)flightFrame(c,i/5,12,'РЕЙС 67');
    const elapsed=performance.now()-started;
    const rect=c.getBoundingClientRect();
    check(Math.abs(rect.bottom-innerHeight)<=1&&document.documentElement.scrollWidth<=innerWidth,'Граница холста');
    check(document.elementFromPoint(8,innerHeight-8)!==c,'Клики');
    check(!c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(Boolean),'Очистка кадра');
    c.remove();
    return 'OK · '+humor.searchPrompts.length+' запросов, '+humor.banners.length+' баннеров, 9 вкладок, 80 кадров за '+Math.round(elapsed)+' мс';
  }catch(e){return String(e)+' '+e.stack}
})()
