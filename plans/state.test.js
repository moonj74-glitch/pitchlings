import test from 'node:test';
import assert from 'node:assert/strict';
import { UI } from '../src/ui/ui.js';
import { defaultState,memoryBackend,loadSave,loadState,saveState,migrate,SAVE_KEY } from '../src/core/storage.js';
import { comfortRange,foldToTarget } from '../src/core/comfort.js';
import { pickInRange,slidePair,fitHome,judgeSungNote,holdMsForLevel } from '../src/core/practice.js';
import { recordRound,difficultyLevel } from '../src/game/stats.js';
import { makeBackup,parseBackup,restoreBackup,readBeforeRestore } from '../src/park/backup.js';
import { recordRun,recordPractice } from '../src/park/progress.js';
import { installDom,installClock,fakeTracker } from '../tests/helpers/challengeDom.js';
const flush=async()=>{for(let n=0;n<10;n++)await Promise.resolve()};
function dialog(t,blocked=false){
 const doc=installDom(t),clock=installClock(t),store=memoryBackend(),state=loadState(store),tracker=fakeTracker();
 const results=[],messages=[];
 if(blocked)store.setItem=()=>{throw Error('synthetic failure')};
 const ui=new UI({state,engine:{playNote(){}},save(){results.push(saveState(state,store));return results.at(-1)},
  toast:s=>messages.push(s),toggleBuild(){},resetCamera(){},toggleSound(){},playCreatureDemo(){},setUIBlocked(){},createMicTracker(){return tracker}});
 ui.showMicDialog();doc.cleanups.push(()=>ui.stopMic());
 const body=doc.getElementById('mic-body'),status=()=>body.querySelector('#mic-calibration-feedback').textContent;
 const batch=async notes=>{for(const m of notes)tracker.onPitch({midi:m,nameBoth:String(m)});clock.tick(2600);await flush()};
 return {clock,store,state,tracker,results,messages,ui,body,status,batch,async run(a,b){
  const p=ui.calibrate(body);await flush();await batch(a);if(b)await batch(b);await p;
 }};
}
test('failed persistence cannot produce a durable calibration confirmation',async t=>{
 const f=dialog(t,true);await f.run([60,60,60],[65,65,65]);
 assert.deepEqual(f.results,[false]);assert.equal(f.store.getItem(SAVE_KEY),null);
 assert.doesNotMatch(f.status()+' '+f.messages.join(' '),/saved/i);
});
test('stopping during second capture replaces stale instruction',async t=>{
 const f=dialog(t);const pending=f.ui.calibrate(f.body);await flush();await f.batch([62,62,62]);
 f.ui.stopMic();await pending;assert.equal(f.tracker.active,false);assert.equal(f.results.length,0);
 assert.doesNotMatch(f.status(),/higher|hum/i);
});
test('failed second capture preserves the prior personal range and writes nothing',async t=>{
 const f=dialog(t);Object.assign(f.state.settings,{micCalibrated:true,vocalRange:{low:53,high:58}});
 await f.run([62,62,62],[65,65]);assert.deepEqual(comfortRange(f.state.settings),{personal:true,low:53,high:58});
 assert.equal(f.results.length,0);
});
test('three mutually distant frames per step should not silently establish comfort',async t=>{
 const f=dialog(t);await f.run([45,55,80],[50,75,87]);assert.equal(f.results.length,0);
});
test('starter reset while tracker is active restores any-octave mode, not an implicit capture',async t=>{
 const f=dialog(t);await f.run([60,60,60],[65,65,65]);f.body.querySelector('#mic-starter').onclick();
 assert.equal(comfortRange(loadState(f.store).settings).personal,false);assert.equal(f.tracker.active,false);
});
test('starter reset keeps old numeric endpoints in exported backup (characterization)',async t=>{
 const f=dialog(t);await f.run([53,53,53],[58,58,58]);f.body.querySelector('#mic-starter').onclick();
 const s=parseBackup(makeBackup(f.state)).state.settings;
 assert.deepEqual(s.vocalRange,{low:53,high:58});assert.equal(s.micCalibrated,false);
});
test('one missing read followed by recovery must not overwrite a prior save',()=>{
 const db=memoryBackend(),prior=defaultState();prior.resources.notes=42;saveState(prior,db);
 let first=true;const backend={...db,getItem(k){if(first){first=false;throw Error('transient')}return db.getItem(k)}};
 const result=loadSave(backend);assert.equal(result.status,'unavailable');saveState(result.state,backend);
 assert.equal(loadState(db).resources.notes,42);
});
test('two sequential writers: later stale calibration cannot overwrite newer progress',()=>{
 const store=memoryBackend();const a=loadState(store),b=loadState(store);a.resources.notes=24;b.settings.micCalibrated=true;
 assert.equal(saveState(a,store),true);assert.equal(saveState(b,store),false);assert.equal(loadState(store).resources.notes,24);
});
test('backup restore with a transient verification error must not claim unchanged if bytes changed',()=>{
 const db=memoryBackend();const old=defaultState();old.resources.notes=42;saveState(old,db);
 const next=defaultState();let count=0;
 const result=restoreBackup({...db,getItem(k){if(++count===2)throw Error('synthetic');return db.getItem(k)}},next);
 assert.ok(result||loadState(db).resources.notes===42);
});
test('post-write read failure is explicitly uncertain and preserves the recovery copy',()=>{
 const db=memoryBackend(),old=defaultState();old.resources.notes=42;saveState(old,db);
 let written=false;
 const store={...db,setItem(k,v){db.setItem(k,v);if(k===SAVE_KEY)written=true},
  getItem(k){if(written&&k===SAVE_KEY)throw Error('verify');return db.getItem(k)}};
 assert.equal(restoreBackup(store,defaultState()),'uncertain');
 assert.equal(readBeforeRestore(db).state.resources.notes,42);
});
test('progress, calibration, preferences and assisted stats survive backup, with prior copy kept',()=>{
 const db=memoryBackend(),s=defaultState();saveState(s,db);
 Object.assign(s.settings,{micCalibrated:true,vocalRange:{low:57,high:59},readAloud:true,inputLatencyMs:90});
 recordRound(s,'noteId',{correct:true,assisted:true});recordPractice(s,'tech-sustain');
 recordRun(s,{modeId:'tech-sustain',runId:'test',rounds:3,correct:2},()=>0.5);
 const p=parseBackup(makeBackup(s));assert.ok(p.ok);assert.ok(restoreBackup(db,p.state));
 const a=loadState(db);assert.deepEqual(a.settings,s.settings);assert.deepEqual(a.stats,s.stats);
 assert.deepEqual(a.games,s.games);assert.equal(readBeforeRestore(db).state.settings.micCalibrated,false);
});
test('fractional wins from damaged progress cannot select an undefined hold duration',()=>{
 const s=migrate({games:{'tech-sustain':{wins:0.5}}});const level=1+Math.min(2,s.games['tech-sustain'].wins);
 assert.ok(Number.isFinite(holdMsForLevel(level)));
});
test('first assisted-only round should not increase next-start difficulty',()=>{
 const s=defaultState();recordRound(s,'noteId',{correct:true,assisted:true});
 assert.equal(difficultyLevel(s,'noteId'),1);
});
test('first miss should not increase next-start difficulty',()=>{
 const s=defaultState();recordRound(s,'noteId',{correct:false});
 assert.equal(difficultyLevel(s,'noteId'),1);
});
test('rolling level should reflect ten recent failures after a long perfect history',()=>{
 const s=defaultState();for(let i=0;i<210;i++)recordRound(s,'noteId',{correct:i<200,responseMs:1500});
 assert.equal(difficultyLevel(s,'noteId'),1);
});
test('equally accurate singers should receive the same accuracy-only level',()=>{
 const levels=[2000,7000].map(ms=>{const s=defaultState();for(let i=0;i<4;i++)recordRound(s,'singMemory',{correct:true,responseMs:ms});return difficultyLevel(s,'singMemory')});
 assert.equal(levels[0],levels[1]);
});
test('assisted count survives migration and does not extend the streak',()=>{
 const s=defaultState();for(let i=0;i<10;i++)recordRound(s,'noteId',{correct:true,assisted:true,responseMs:500});
 const a=migrate(s);assert.equal(a.stats.noteId.assisted,10);assert.equal(a.stats.noteId.streak,0);assert.equal(difficultyLevel(a,'noteId'),1);
});
test('every supported interval: target, home and slide endpoints stay bounded',()=>{
 let n=0;
 for(let low=45;low<=89;low++)for(let high=low;high<=89;high++){
  const range=comfortRange({micCalibrated:true,vocalRange:{low,high}});assert.deepEqual(range,{low,high,personal:true});n++;
  for(const u of [0,0.499,0.999999]){
   const rng=()=>u;const x=pickInRange(range,rng);assert.ok(x>=low&&x<=high);
   for(let d=0;d<=12;d++){
    const h=fitHome(d,range,rng),p=slidePair(range,d,rng);
    assert.ok(d>high-low?h===null:h>=low&&h+d<=high);
    assert.ok(!d||d>high-low?p===null:Math.min(p.from,p.to)>=low&&Math.max(p.from,p.to)<=high&&Math.abs(p.from-p.to)===d);
   }
  }
 }
 assert.equal(n,1035);
});
test('starter pitch-class sweep across all detector MIDI labels',()=>{
 for(let m=35;m<=89;m++)for(let target=60;target<=72;target++){
  const frames=[0,50,100].map(t=>({midi:m,rawFreq:440*2**((m-69)/12),cents:0,t}));
  assert.equal(judgeSungNote(foldToTarget(frames,target).frames,target).ok,(m-target)%12===0);
 }
});
