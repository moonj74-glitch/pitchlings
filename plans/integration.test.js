import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {installDom,installClock,fakeTracker,Element} from '../tests/helpers/challengeDom.js';
import {memoryBackend,loadState,saveState} from '../src/core/storage.js';
import {activityById} from '../src/park/catalog.js';
import {openGame,closeGame} from '../src/park/gameHost.js';
import {registerOffline} from '../src/offline.js';
import {midiToFreq} from '../src/core/notes.js';
function host(t,start='challenge'){
 const doc=installDom(t),clock=installClock(t),store=memoryBackend(),state=loadState(store),tracker=fakeTracker();
 for(const id of ['game-title','game-body','game-overlay','game-close']){
  const x=new Element();x.id=id;x.style.setProperty=()=>{};doc.appendChild(x);
 }
 const body=doc.getElementById('game-body'),spoken=[];
 const ctx={state,engine:{stopAll(){},playNote(){}},save:()=>saveState(state,store),speak:x=>spoken.push(x),rng:()=>0,
  async ensureMic(){tracker.active=true;return tracker},stopMic(){tracker.stop()}};
 openGame({activity:activityById('vocal-technique'),modeId:'tech-sustain',start,ctx});
 doc.cleanups.push(closeGame);
 return {doc,state,store,tracker,body,spoken,clock,async take(interrupt){
  await body.querySelector('.play-btn').click();clock.tick(2400);await body.querySelector('.ch-btn.primary').click();
  for(let i=0;i<(interrupt?4:25);i++){tracker.onPitch({midi:60,rawFreq:midiToFreq(60),cents:0,nameBoth:'C4'});clock.tick(50)}
  if(interrupt)tracker.stop();
  clock.tick(12500);
 }};
}
test('host: interrupted challenges must not become saved losses or pay participation rewards',async t=>{
 const f=host(t);
 for(let i=0;i<3;i++){
  await f.take(true);const next=f.body.querySelector('.verdict-next');if(!next)break;next.click();
 }
 const s=loadState(f.store);t.diagnostic(JSON.stringify({game:s.games['tech-sustain'],resources:s.resources}));
 assert.equal(s.games['tech-sustain']?.plays??0,0);
});
test('host: completed challenge writes exactly one win after results and survives reopen',async t=>{
 const f=host(t);
 for(let i=0;i<3;i++){await f.take(false);assert.ok(f.body.querySelector('.verdict.good'));f.body.querySelector('.verdict-next').click()}
 closeGame();const s=loadState(f.store);assert.equal(s.games['tech-sustain'].wins,1);assert.equal(s.games['tech-sustain'].correct,3);
});
test('host: practice does not change assessed totals or rewards',async t=>{
 const f=host(t,'practice');await f.take(false);closeGame();const s=loadState(f.store);
 assert.equal(s.games['tech-sustain'].practiceRounds,1);assert.equal(s.games['tech-sustain'].plays,0);assert.equal(s.resources.notes,0);
});
test('host: closing before See results leaves a completed final verdict unbanked (characterization)',async t=>{
 const f=host(t);for(let i=0;i<3;i++){await f.take(false);assert.ok(f.body.querySelector('.verdict.good'));if(i<2)f.body.querySelector('.verdict-next').click()}
 closeGame();assert.equal(loadState(f.store).games['tech-sustain']?.plays??0,0);
});
test('host: starter instruction includes any-octave accommodation in spoken text',t=>{
 const getter=Object.getOwnPropertyDescriptor(Element.prototype,'textContent').get;
 t.mock.getter(Element.prototype,'textContent',function(){return getter.call(this)||this.innerHTML.replace(/<[^>]*>/g,'')});
 const f=host(t);assert.match(f.spoken[0],/octave/i);
});
test('host: silence retry leaves no active tracker',async t=>{
 const f=host(t);await f.body.querySelector('.play-btn').click();f.clock.tick(2400);await f.body.querySelector('.ch-btn.primary').click();
 f.clock.tick(12000);assert.match(f.body.querySelector('.ch-feedback').textContent,/not scored/);assert.equal(f.tracker.active,false);
});
const sw=fs.readFileSync('dist/sw.js','utf8');
const version=sw.match(/const CACHE = '([^']+)'/)[1];
const prefix='pitchlings-'+encodeURIComponent('https://example.test/')+':';
const owned=prefix+version,old=prefix+'pitchlings-old';
const files=JSON.parse(sw.match(/const FILES = (.*);/)[1]);
function worker({network=async()=>{throw Error('offline')},hit,failInstall=false}={}){
 const on={},removed=[],added=[];let claimed=false;
 const self={registration:{scope:'https://example.test/'},location:{origin:'https://example.test'},clients:{claim(){claimed=true}},addEventListener:(n,f)=>on[n]=f};
 const caches={keys:async()=>[owned,old,'pitchlings-old','unrelated','pitchlings-other-scope'],
  delete:async k=>removed.push(k),match:async(req,opts)=>hit?.(req,opts),
  open:async name=>({addAll:async list=>{if(failInstall)throw Error('incomplete');added.push(...list)},match:async req=>hit?.(req,{cacheName:name})})};
 vm.runInNewContext(sw,{self,caches,fetch:network,URL,Response});
 return {removed,added,claimed:()=>claimed,run(n){let value;on[n]({waitUntil:p=>value=p});return value},
  request(mode='navigate',method='GET',url='https://example.test/'){let value;on.fetch({request:{url,method,mode},respondWith:p=>value=p});return value}};
}
test('built install list exactly equals shell and local distribution, excluding worker',async()=>{
 const w=worker();await w.run('install');
 const all=fs.readdirSync('dist',{recursive:true}).filter(p=>fs.statSync('dist/'+p).isFile()&&p!=='sw.js');
 assert.deepEqual(w.added.sort(),['./',...all.map(x=>'./'+x)].sort());assert.equal(files.length,all.length+1);assert.equal(new Set(files).size,files.length);
});
test('failed install rejects rather than claiming clients',async()=>{
 const w=worker({failInstall:true});await assert.rejects(w.run('install'),/incomplete/);assert.equal(w.claimed(),false);
});
test('activation must not retire an unrelated Pitchlings scope on the same origin',async()=>{
 const w=worker();await w.run('activate');assert.equal(w.claimed(),true);assert.deepEqual(w.removed,[old]);
});
test('offline lookup should select installed version, not first other cache',async()=>{
 const w=worker({hit:(req,opts)=>opts?.cacheName===owned?'current':'other'});
 assert.equal(await w.request(),'current');
});
test('offline navigation cache miss returns an explicit recoverable response',async()=>{
 const w=worker();assert.equal((await w.request())?.status,503);
});
test('cross-origin and non-GET requests are ignored; cached assets skip network',async()=>{
 let calls=0;const w=worker({network:async()=>{calls++},hit:()=>42});
 assert.equal(w.request('navigate','POST'),undefined);assert.equal(w.request('cors','GET','https://other.test/'),undefined);
 assert.equal(await w.request('cors'),42);assert.equal(calls,0);
});
test('registration failure is contained and development skips registration',async t=>{
 let called=0;
 for(const [k,value] of Object.entries({window:{isSecureContext:true},navigator:{serviceWorker:{register:async()=>{called++;throw Error('rejected')}}}})){
  const d=Object.getOwnPropertyDescriptor(globalThis,k);Object.defineProperty(globalThis,k,{configurable:true,value});
  t.after(()=>{if(d)Object.defineProperty(globalThis,k,d);else Reflect.deleteProperty(globalThis,k)});
 }
 assert.equal(await registerOffline({isBuilt:false}),false);assert.equal(called,0);
 assert.equal(await registerOffline({isBuilt:true}),false);assert.equal(called,1);
});
