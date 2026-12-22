// Сначала подсказки, затем отдельная сдача с тем же вводом. Системный буфер не используется.
(()=>{
 const q=s=>document.querySelector(s),assert=(v,s)=>{if(!v)throw Error(s)};
 let copied='',blocks=0,total=0,passed=[];
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{copied=text}},configurable:true});
 try{
 for(let course of [1,2])for(let t=1;t<=10;t++){
   const id=course+'.'+t,plans={};
   for(const exam of [false,true]){
    krStart(1,exam,180,t,course);
    const m=moduleNow();
    assert(m.ticket===t&&!!m.kr2===(course===2),id+' ticket');
    for(const d of m.devices){
     pickDevice(d.name);
     if(!exam){
      $('hint').click();q('.coachHint button').click();q('.coachCmd button').click();
      copied='';q('.commandTools button').click();assert(copied&&copied===q('.cmdSolution').textContent,id+' copy');
      plans[d.name]=[copied,q('.cmdChecks')?.textContent||''];total+=copied.split('\n').length;blocks++;
      $('insertConfig').click();
      assert($('commandLine').value===copied,id+' insert');
     }else{
      assert(!$('hint')&&!$('insertConfig')&&!q('.cmdSolution')&&!$('dialog').open,id+' exam hint');$('commandLine').value=plans[d.name][0];
     }
     $('sendCmd').click();assert(!devstate(d).draft,id+' '+d.name+' rejected');
    }
    for(const d of m.devices){
     pickDevice(d.name);$('commandLine').value=plans[d.name][1];$('sendCmd').click();
     assert(!devstate(d).draft,id+' diagnostic');
    }
    const fail=krReport(m).filter(r=>r[1]!=='✓');assert(!fail.length,id+' '+exam+' '+fail.map(r=>r[0]));
    if(exam){
     $('finish').click();[...document.querySelectorAll('#dialog button')].find(x=>x.textContent==='Сдать').click();
     assert(store.krExam.logged&&store.krExam.result.every(r=>r[1]==='✓'),id+' score');
     passed.push(id+' '+store.examHistory[0].result);
     $('repeat').click();
    }
   }
 }
 return 'OK '+location.hostname+' '+blocks+' '+total+' '+passed.join(', ');
 }catch(e){return String(e)+' '+e.stack}
})()
