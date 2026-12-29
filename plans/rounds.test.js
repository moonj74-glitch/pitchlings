import test from 'node:test';
import assert from 'node:assert/strict';
import {installDom,installClock,fakeTracker,Element} from '../tests/helpers/challengeDom.js';
import {createChallengeScope,startChallenge} from '../src/game/challenges.js';
import {defaultState} from '../src/core/storage.js';
import {midiToFreq,midiToName} from '../src/core/notes.js';
import technique from '../src/park/games/technique.js';
import ladder from '../src/park/games/ladder.js';
import {scoreBreath,scoreSlide,judgeSungNote} from '../src/core/practice.js';
const pitch=(m,t=0)=>({midi:m,rawFreq:midiToFreq(m),cents:0,nameBoth:midiToName(m),t});
function fixture(t,variant,personal=false,stalled=false){
 const doc=installDom(t),clock=installClock(t),tracker=fakeTracker(),scope=createChallengeScope();
 doc.cleanups.push(()=>scope.cancel());
 const stage=new Element(),done=[],feedback=[],calls=[],probe={};
 const settings={micCalibrated:personal,vocalRange:{low:60,high:72}};
 const engine={ctx:{state:'running',get currentTime(){return stalled?0:clock.now()/1000}},stopAll(){},playNote(...x){calls.push(x)}};
 const r={variant,engine,scope,level:1,shared:{},settings,rng:()=>0,
   audio:async()=>true,ensureMic:async()=>{tracker.active=true;return tracker},
   probe:p=>Object.assign(probe,p),feedback:s=>feedback.push(s),done:x=>done.push(x)};
 (variant==='sing'?ladder:technique).round(stage,r);
 const hear=stage.querySelector('.play-btn'),sing=stage.querySelector('.ch-btn.primary');
 return {stage,clock,tracker,done,feedback,calls,probe,settings,hear,sing,scope,
   async start(){await hear.onclick();clock.tick(2400);assert.equal(sing.disabled,false);await sing.onclick();assert.equal(tracker.active,true)},
   feed(ms,step=50){for(const m of ms){tracker.onPitch(m==null?null:pitch(m));clock.tick(step)}}};
}
for(const mode of ['sing','sustain','slide','breath']){
 test(mode+' interrupted after partial evidence must not record a verdict',async t=>{
  const f=fixture(t,mode);await f.start();
  f.feed([60,60,60,60]);f.tracker.stop();f.clock.tick(12500);
  assert.equal(f.done.length,0,JSON.stringify(f.done));assert.match(f.feedback.at(-1),/not scored/);
 });
 test(mode+' stalled reference must not arm input',async t=>{
  const f=fixture(t,mode,false,true);await f.hear.onclick();assert.ok(f.calls.length);
  f.clock.tick(2500);assert.equal(f.sing.disabled,true);
 });
 test(mode+' silence must release tracker on retry',async t=>{
  const f=fixture(t,mode);await f.start();f.clock.tick(12500);
  assert.equal(f.done.length,0);assert.match(f.feedback.at(-1),/not scored/);
  assert.equal(f.tracker.active,false);
 });
 test(mode+' cancellation prevents late verdict',async t=>{
  const f=fixture(t,mode);await f.start();f.feed([60,60,60]);f.scope.cancel();
  f.feed(Array(50).fill(60));f.clock.tick(15000);assert.equal(f.done.length,0);
 });
}
test('clear wrong notes in breath get pitch feedback, not a missing-input retry',async t=>{
 const f=fixture(t,'breath');await f.start();f.feed(Array(44).fill(62));f.clock.tick(8000);
 assert.doesNotMatch(f.feedback.at(-1),/No clear/);assert.equal(f.done[0]?.ok,false);assert.match(f.done[0].detail,/C4/);
});
test('wrong ladder note in another octave is reported at the actual octave',async t=>{
 const f=fixture(t,'sing');await f.start();f.feed(Array(20).fill(50));f.clock.tick(9000);
 assert.match(f.done[0].detail,/D3/);
});
test('median is not necessarily the most frequent ladder note',async t=>{
 const f=fixture(t,'sing',true);await f.start();f.feed([58,58,58,58,60,62,62,62,62,62]);f.clock.tick(9000);
 assert.equal(f.done[0].ok,false);assert.match(f.done[0].detail,/D4/);
});
test('a unique mode other than the median must not be misidentified',async t=>{
 const f=fixture(t,'sing',true);await f.start();f.feed([58,58,58,58,60,60,62,62,64,64]);f.clock.tick(9000);
 assert.match(f.done[0].detail,/A♯|B♭/);
});
test('slide with correct endpoints but broken path explains gap',async t=>{
 const f=fixture(t,'slide');await f.start();f.feed([60,61]);f.clock.tick(500);f.feed([62,63]);f.clock.tick(10500);
 assert.equal(f.done[0].ok,false);assert.match(f.done[0].detail,/gap|break|continuous|pause/i);
});
test('breath does not credit repeated off-target excursions',()=>{
 const frames=Array.from({length:31},(_,i)=>pitch(i%2?67:60,i*50));
 assert.equal(scoreBreath(frames,60).ok,false);
});
test('slide with a full octave detour should not be described as smooth',()=>{
 assert.equal(scoreSlide([60,61,72,62,63].map((m,i)=>pitch(m,i*50)),60,63).ok,false);
});
test('three isolated target samples are not a steady ladder hold',()=>{
 assert.equal(judgeSungNote([0,4000,8000].map(t=>pitch(60,t)),60).ok,false);
});
function legacy(t,type='singMemory',settings={}){
 const doc=installDom(t),clock=installClock(t),state=defaultState(),tracker=fakeTracker(),spoken=[];
 t.mock.method(Math,'random',()=>0);Object.assign(state.settings,settings);
 const ctx={state,engine:{now:()=>clock.now()/1000,playNote(){},stopAll(){}},save(){},toast(){},setFrozen(){},
  speak:s=>spoken.push(s),ensureMic:async()=>{tracker.active=true;return tracker},stopMic:()=>tracker.stop()};
 const close=startChallenge({id:'test',name:'Test',challenge:{type,rounds:2}},ctx);doc.cleanups.push(close);
 const body=doc.getElementById('ch-body');
 return {body,state,clock,tracker,spoken,async start(){await body.querySelector('.ch-btn.primary').onclick()}};
}
test('memory challenge: missed target remains available until learner advances',async t=>{
 const f=legacy(t);await f.start();
 for(let i=0;i<12;i++){f.tracker.onPitch(pitch(62));f.clock.tick(50)}
 f.clock.tick(11400);assert.equal(f.state.stats.singMemory.rounds,1);
 assert.match(f.body.querySelector('.ch-feedback').textContent,/Aim/);
 f.clock.tick(1601);assert.match(f.body.querySelector('.ch-feedback').textContent,/Aim/);
});
test('memory challenge: miss is announced via read-aloud or a status region',async t=>{
 const f=legacy(t);await f.start();
 for(let i=0;i<12;i++){f.tracker.onPitch(pitch(62));f.clock.tick(50)}
 f.clock.tick(11400);const fb=f.body.querySelector('.ch-feedback');
 assert.ok(f.spoken.some(x=>/aim|miss|incorrect/i.test(x))||fb.attrs.role==='status'||fb.attrs['aria-live']==='polite');
});
test('memory challenge: interrupted partial input retries rather than scoring',async t=>{
 const f=legacy(t);await f.start();
 for(let i=0;i<6;i++){f.tracker.onPitch(pitch(62));f.clock.tick(50)}
 f.tracker.stop();f.clock.tick(12000);assert.equal(f.state.stats.singMemory.rounds,0);
 assert.match(f.body.querySelector('.ch-feedback').textContent,/not scored/);
});
test('memory challenge: interruption just before deadline must also retry',async t=>{
 const f=legacy(t);await f.start();
 for(let i=0;i<6;i++){f.tracker.onPitch(pitch(62));f.clock.tick(50)}
 f.clock.tick(11650);f.tracker.stop();f.clock.tick(50);assert.equal(f.state.stats.singMemory.rounds,0);
});
test('memory challenge: a new personal range must not score an old target after retry',async t=>{
 const f=legacy(t);await f.start();f.clock.tick(12000);
 Object.assign(f.state.settings,{micCalibrated:true,vocalRange:{low:65,high:65}});
 await f.start();for(let i=0;i<21;i++){f.tracker.onPitch(pitch(60));f.clock.tick(50)}
 assert.equal(f.state.stats.singMemory.correct,0);
});
test('a singing miss advances only once even on repeated Next',async t=>{
 const f=legacy(t);await f.start();
 for(let i=0;i<12;i++){f.tracker.onPitch(pitch(62));f.clock.tick(50)}
 f.clock.tick(11400);const next=f.body.querySelector('.verdict-next');assert.ok(next);
 next.click();next.click();assert.equal(f.state.stats.singMemory.rounds,1);
 assert.ok(f.body.querySelector('.ch-btn.primary'));assert.equal(f.body.querySelector('.verdict-next'),null);
});
test('guided miss: specific hint is available via read-aloud or status',t=>{
 const f=legacy(t,'noteId');f.body.querySelector('.note-grid').children[0].click();
 f.body.querySelector('.octave-row').children[1].click();f.body.querySelector('.check-btn').click();
 const hint=f.body.querySelector('.ch-feedback');assert.match(hint.textContent,/wrong octave/i);
 assert.ok(f.spoken.some(x=>/wrong octave/i.test(x))||hint.attrs.role==='status'||hint.attrs['aria-live']==='polite'||/wrong octave/i.test(f.body.querySelector('.answer-status').textContent));
});
test('unaided final miss: spoken verdict names target and comparison',t=>{
 const f=legacy(t,'noteId',{noteIdMode:'unaided'});f.body.querySelector('.note-grid').children[2].click();
 f.body.querySelector('.octave-row').children[0].click();f.body.querySelector('.check-btn').click();
 assert.match(f.body.querySelector('.verdict').innerHTML,/higher/);
 assert.match(f.spoken.at(-1),/C4.*higher/);
});
