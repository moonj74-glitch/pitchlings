// Run from any built tree. PITCHLINGS_OLD_DIST points at a separate build of the pinned commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { createPitchlingsServer } from '../server.js';
import { defaultState, SAVE_KEY } from '../src/core/storage.js';
const browser = await chromium.launch({args:['--disable-webgl','--mute-audio']});
test.after(()=>browser.close());
const root=resolve('dist');
async function setup(t, first=root){
  const ctx=await browser.newContext({serviceWorkers:'allow'});
  let server, port;
  const serve=async path=>{
    if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
    server=createPitchlingsServer(path);
    await new Promise(r=>server.listen(port||0,'127.0.0.1',r));
    port=server.address().port;
  };
  await serve(first);
  const origin='http://127.0.0.1:'+port+'/';
  const errors=[];
  t.after(async()=>{ await ctx.close(); server.closeAllConnections();server.close();assert.deepEqual(errors,[]); });
  const seed=defaultState();
  seed.resources.notes=42;seed.resources.shards=701;seed.world.greeted=true;seed.seenIntro=true;
  seed.stats.noteId.correct=3;seed.stats.noteId.rounds=5;
  seed.settings.noteIdMode='unaided';seed.world.node='st-note-names';
  await ctx.addInitScript(({seed,key})=>{
    window.key=key;
    if(!localStorage.getItem('fixture-ready')) {
      localStorage.setItem(key,JSON.stringify(seed));
      localStorage.setItem('fixture-ready','1');
    }
    Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia(){throw Error('No input permitted')}}});
    window.saved=()=>JSON.parse(localStorage.getItem(key));
    window.flush=async()=>await window.__pitchlings.ui.ctx.persist();
  },{seed,key:SAVE_KEY});
  async function open(init){
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    if(init) await page.addInitScript(init);
    await page.goto(origin);
    await page.waitForFunction(()=>window.__pitchlings && !document.querySelector('#btn-start').disabled);
    return page;
  }
  return {open,serve,ctx,origin};
}
test('actual localStorage quota preserves old bytes and permits retry after capacity returns',async t=>{
  const {open}=await setup(t);const p=await open();
  const result=await p.evaluate(async()=>{
    await flush();
    const before=localStorage.getItem(key);
    let quota=false;
    for(let n=524288;n>=1;n=Math.floor(n/2)){
      for(let i=0;i<32;i++){
        try {localStorage.setItem('scratch'+n+'-'+i,'x'.repeat(n));}
        catch(e){if(e.name!=='QuotaExceededError')throw e;quota=true;break;}
      }
    }
    const g=__pitchlings;
    g.state.resources.notes=1234567;
    const refused=await flush();
    const preserved=before===localStorage.getItem(key);
    // Shrink just one generated filler. Do not remove or clear anything.
    localStorage.setItem('scratch524288-0','x');
    const recovered=await flush();
    return {quota,refused,preserved,recovered,notes:saved().resources.notes};
  });
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual(result,{quota:true,refused:false,preserved:true,recovered:true,notes:1234567});
});
test('first read outage recovers the existing learner, not a default game',async t=>{
  const {open}=await setup(t);
  const p=await open(()=>{
    const get=Storage.prototype.getItem;
    let failed=false;
    Storage.prototype.getItem=function(k){
      if(k==='pitchlings.save.v1' && !failed && get.call(this,k)){
        failed=true;window.fault=true;throw Error('one synthetic read outage');
      }
      return get.call(this,k);
    };
  });
  const r=await p.evaluate(async()=>{
    await flush();
    return [window.fault,saved().resources.notes,__pitchlings.state.resources.notes];
  });
  t.diagnostic(JSON.stringify(r));assert.deepEqual(r,[true,42,42]);
});
test('post-write read outage can recover without freezing subsequent progress',async t=>{
  const {open}=await setup(t);const p=await open();
  const r=await p.evaluate(async()=>{
    await flush();
    const get=Storage.prototype.getItem,put=Storage.prototype.setItem;
    let armed=false;
    Storage.prototype.setItem=function(k,v){put.call(this,k,v);if(k===key)armed=true};
    Storage.prototype.getItem=function(k){
      if(armed&&k===key){armed=false;Storage.prototype.getItem=get;throw Error('verification unavailable')}
      return get.call(this,k);
    };
    __pitchlings.state.resources.notes=43;
    await flush();
    __pitchlings.state.resources.notes=44;
    return [await flush(),saved().resources.notes];
  });
  t.diagnostic(JSON.stringify(r));assert.deepEqual(r,[true,44]);
});
test('two browser tabs: synchronized read/check/write admits one winner only',async t=>{
  const {open}=await setup(t);
  const a=await open();await a.evaluate(()=>flush());
  const b=await open();await b.evaluate(()=>flush());
  const start=Date.now()+600;
  const attempts=await Promise.all([a,b].map((p,i)=>p.evaluate(async({start,i})=>{
    const original=Storage.prototype.getItem;
    const g=__pitchlings;
    g.state.resources.notes=101+i;
    let read=null;
    // Widen only the first read-to-write gap. No value is fabricated.
    Storage.prototype.getItem=function(k){
      const value=original.call(this,k);
      if(k===key&&read===null){
        read={at:Date.now(),notes:JSON.parse(value).resources.notes};
        while(Date.now()<start+240) {} // bounded forced overlap across separate renderers
      }
      return value;
    };
    await new Promise(r=>setTimeout(r,Math.max(0,start-Date.now())));
    const ok=await flush();
    Storage.prototype.getItem=original;
    return {ok,read,notes:g.state.resources.notes};
  },{start,i})));
  const actual=await a.evaluate(()=>saved().resources.notes);
  t.diagnostic(JSON.stringify({attempts,actual}));
  assert.equal(attempts.filter(x=>x.ok).length,1);
  assert.equal(attempts.find(x=>x.ok).notes,actual);
  assert.deepEqual(attempts.map(x=>x.notes),[101,102]);
});
for(const competing of [false,true]) test('close while locked: '+(competing?'preserve intervening save':'recover pending edit'),async t=>{
  const {open}=await setup(t);
  const holder=await open();
  await holder.evaluate(()=>flush());
  const editor=await open();
  await editor.evaluate(()=>flush());
  await holder.evaluate(()=>new Promise(ready=>{
    window.held=navigator.locks.request(key,()=>new Promise(release=>{window.release=release;ready()}));
  }));
  await editor.evaluate(()=>{__pitchlings.state.resources.notes=91;__pitchlings.ui.ctx.save()});
  await editor.close({runBeforeUnload:true});
  await holder.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith(key+'.pending.')));
  await holder.evaluate(async competing=>{
    if(competing) localStorage.setItem(key,JSON.stringify({...saved(),resources:{notes:83,shards:701}}));
    window.release();await window.held;
  },competing);
  const reader=await open();
  const expected=competing?83:91;
  assert.deepEqual(await reader.evaluate(()=>[saved().resources.notes,__pitchlings.state.resources.notes]),[expected,expected]);
});

test('invalid import cannot change progress during or after a queued export',async t=>{
  const {open}=await setup(t);const p=await open();
  await p.click('#btn-start');await p.click('#btn-settings');
  await p.evaluate(async()=>{
    await flush();
    await new Promise(ready=>{
      window.held=navigator.locks.request(key,()=>new Promise(release=>{window.release=release;ready()}));
    });
  });
  const before=await p.evaluate(()=>saved());
  await Promise.all([p.waitForEvent('download'),p.click('#set-export')]);
  const invalid=async()=>{
    await p.fill('#set-paste','{"app":"unrelated","save":{}}');
    await p.click('#set-import');
    assert.match(await p.textContent('#set-restore'),/unchanged/);
  };
  await invalid();
  assert.deepEqual(await p.evaluate(()=>saved()),before);
  await p.evaluate(async()=>{window.release();await window.held});
  await p.waitForFunction(()=>saved().settings.lastBackupAt===__pitchlings.state.settings.lastBackupAt && saved().settings.lastBackupAt>0);
  const after=await p.evaluate(()=>saved());
  assert.ok(after.settings.lastBackupAt>before.settings.lastBackupAt);
  const expected=structuredClone(before);
  expected.settings.lastBackupAt=after.settings.lastBackupAt;
  // Only elapsed session time may accumulate independently of export.
  assert.ok(after.playTimeMs>=before.playTimeMs);
  expected.playTimeMs=after.playTimeMs;
  assert.deepEqual(after,expected);
  t.diagnostic(JSON.stringify({timestampChanged:true,playTimeDelta:after.playTimeMs-before.playTimeMs}));
  await invalid();assert.deepEqual(await p.evaluate(()=>saved()),after);
});

test('same-origin installed update keeps old progress, new edits and offline reload',async t=>{
  assert.ok(process.env.PITCHLINGS_OLD_DIST,'provide untouched dist');
  const {open,serve,ctx}=await setup(t,resolve(process.env.PITCHLINGS_OLD_DIST));
  const old=await open();
  await old.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await old.evaluate(()=>{__pitchlings.state.resources.notes=88;dispatchEvent(new Event('pagehide'))});
  await old.waitForFunction(()=>saved().resources.notes===88);
  const before=await old.evaluate(()=>localStorage.getItem(key));
  const oldCache=await old.evaluate(()=>caches.keys());
  const previous=ctx.serviceWorkers();
  await serve(root);
  const newer=await open();
  // Registering the changed build already requests an update. Don't race it
  // with another explicit update. Resolve only for the installed worker.
  await newer.evaluate(async()=>{
    const deadline=Date.now()+30000;
    while((await navigator.serviceWorker.getRegistration())?.waiting?.state!=='installed'){
      if(Date.now()>deadline) throw Error('no installed update');
      await new Promise(r=>setTimeout(r,100));
    }
  });
  assert.equal(await newer.evaluate(()=>localStorage.getItem(key)),before);
  assert.equal(await old.evaluate(()=>saved().resources.notes),88);
  // Immediately reopening can keep the old worker alive. Observe the new
  // worker from outside the game while there are no controlled tabs.
  const worker=ctx.serviceWorkers().find(w=>!previous.includes(w));
  assert.ok(worker,'new worker did not start');
  assert.notEqual(await newer.evaluate(()=>document.documentElement.dataset.offlineReady),'true');
  await worker.evaluate(()=>{
    self.observedActivation=false;
    self.addEventListener('activate',()=>{self.observedActivation=true},{once:true});
  });
  await old.close();await newer.close();
  const end=Date.now()+30000;
  while(!await worker.evaluate(()=>self.observedActivation && self.registration.active?.state==='activated')){
    assert.ok(Date.now()<end,'the installed update never activated');
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  const next=await open();
  await next.waitForFunction(()=>document.documentElement.dataset.offlineReady==='true');
  const after=await next.evaluate(()=>caches.keys());
  t.diagnostic(JSON.stringify({oldCache,after}));
  assert.ok(after.some(k=>!oldCache.includes(k)));
  assert.equal(await next.evaluate(()=>localStorage.getItem(key)),before);
  await next.evaluate(async()=>{__pitchlings.state.resources.notes++;await flush()});
  await ctx.setOffline(true);await next.reload();
  await next.waitForFunction(()=>!!window.__pitchlings);
  const actual=await next.evaluate(()=>__pitchlings.state);
  const expected=JSON.parse(before);expected.resources.notes++;
  assert.deepEqual(actual,expected);
});
