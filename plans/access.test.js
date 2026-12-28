import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {createPitchlingsServer} from '../server.js';
import {defaultState} from '../src/core/storage.js';
const server=createPitchlingsServer(resolve('dist'));
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({args:['--disable-webgl','--mute-audio']});
test.after(async()=>{await browser.close();server.close()});
async function ready(t){
 const ctx=await browser.newContext({viewport:{width:360,height:720},reducedMotion:'reduce'});
 t.after(()=>ctx.close());
 const p=await ctx.newPage();p.setDefaultTimeout(10000);
 const initial=defaultState();initial.seenIntro=true;initial.world.greeted=true;initial.settings.readAloud=true;
 await p.addInitScript(s=>{
  localStorage.setItem('pitchlings.save.v1',JSON.stringify(s));
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{throw Error('disabled')}}});
  Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},speak(){}}});
 },initial);
 await p.goto(url);await p.waitForSelector('#btn-start:not([disabled])');
 await p.evaluate(()=>{
  const {ui,engine}=__pitchlings;
  ui.ctx.createMicTracker=()=>window.fake={active:false,async start(){this.active=true;return true},stop(){this.active=false},isActive(){return this.active},isHealthy(){return this.active},onPitch(){}};
  engine.start=async()=>true;engine.stopAll=()=>{};engine.playNote=()=>0;
  engine.ctx={state:'running',currentTime:0};engine.perfTimeFor=x=>performance.now()+x*1000;
  window.clicks=0;engine.playTick=({when})=>{window.clicks++;return when};
  document.querySelector('#title-screen').classList.add('hidden');
 });
 return p;
}
test('meter geometry agrees with a +40 cent in-tune reading',async t=>{
 const p=await ready(t);
 const result=await p.evaluate(async()=>{
  Object.assign(__pitchlings.state.settings,{micCalibrated:true,vocalRange:{low:60,high:60}});
  __pitchlings.launch('sing-memory');
  await document.querySelector('#ch-body .ch-btn.primary').onclick();
  window.fake.onPitch({nameBoth:'C4',midi:60,cents:40,rawFreq:440*2**((60.4-69)/12)});
  const needle=document.querySelector('.meter-needle'),zone=document.querySelector('.meter-target');
  const style=getComputedStyle(zone);
  return {label:document.querySelector('.meter-label').textContent,needle:parseFloat(needle.style.left),
   hi:(parseFloat(style.left)+parseFloat(style.width))/zone.parentElement.clientWidth*100,
   role:document.querySelector('.hold-bar').getAttribute('role')};
 });
 t.diagnostic(JSON.stringify(result));assert.match(result.label,/in tune/);assert.ok(result.needle<=result.hi);
});
test('opening a nested range dialog then Escape returns focus to its trigger',async t=>{
 const p=await ready(t);
 await p.evaluate(()=>{
  Object.assign(__pitchlings.state.settings,{micCalibrated:true,vocalRange:{low:65,high:65}});
  __pitchlings.launch('vocal-technique','tech-slide',{start:'practice'});
 });
 const trigger=p.getByRole('button',{name:/Change my range/});await trigger.focus();await p.keyboard.press('Enter');
 await p.waitForSelector('#mic-overlay:not(.hidden)');await p.keyboard.press('Escape');
 await p.waitForSelector('#mic-overlay.hidden',{state:'attached'});
 const text=await p.evaluate(()=>document.activeElement.id||document.activeElement.textContent);t.diagnostic(text.slice(0,100));
 assert.match(text,/Change my range/);
});
test('replacing settings controls cancels tap calibration before a new run',async t=>{
 const p=await ready(t);
 const result=await p.evaluate(async()=>{
  const click=id=>document.querySelector(id).click();
  click('#btn-settings');click('#set-lat');await new Promise(r=>setTimeout(r,50));
  const before=window.clicks;click('[data-mode="unaided"]');await new Promise(r=>setTimeout(r,300));
  const oldPad=!!document.querySelector('.lat-pad'),ready=!document.querySelector('#set-lat').disabled;
  click('#set-lat');await new Promise(r=>setTimeout(r,50));return {before,after:window.clicks,oldPad,ready};
 });
 t.diagnostic(JSON.stringify(result));assert.equal(result.before,20);assert.equal(result.after,40);
});
test('muted calibration should not schedule beat trials against a muted master',async t=>{
 const p=await ready(t);const clicks=await p.evaluate(async()=>{
  __pitchlings.engine.muted=true;__pitchlings.state.settings.muted=true;
  document.querySelector('#btn-settings').click();document.querySelector('#set-lat').click();
  await new Promise(r=>setTimeout(r,100));return window.clicks;
 });assert.equal(clicks,0);
});
test('a stalled Note Names clock cannot bank a checked answer',async t=>{
 const p=await ready(t);const rounds=await p.evaluate(()=>{
  __pitchlings.state.settings.noteIdMode='unaided';__pitchlings.launch('note-names');
  for(const sel of ['.note-btn','.octave-btn','.check-btn'])document.querySelector(sel).click();
  return __pitchlings.state.stats.noteId.rounds;
 });assert.equal(rounds,0);
});
test('a changed range rebuilds the park target without scoring',async t=>{
 const p=await ready(t);
 await p.evaluate(()=>{
  Object.assign(__pitchlings.state.settings,{micCalibrated:true,vocalRange:{low:65,high:65}});
  __pitchlings.launch('vocal-technique','tech-slide',{start:'practice'});
 });
 await p.getByRole('button',{name:/Change my range/}).click();
 await p.evaluate(()=>{
  __pitchlings.state.settings.vocalRange={low:61,high:66};
  __pitchlings.ui.closeMicDialog();
 });
 assert.equal(await p.locator('#game-body .play-btn').count(),1);
 assert.equal(await p.evaluate(()=>__pitchlings.state.games['tech-slide']?.practiceRounds??0),0);
});
test('keyboard starter fallback leaves focus inside active game',async t=>{
 const p=await ready(t);
 await p.evaluate(()=>{
  Object.assign(__pitchlings.state.settings,{micCalibrated:true,vocalRange:{low:65,high:65}});
  __pitchlings.launch('vocal-technique','tech-slide',{start:'practice'});
 });
 await p.getByRole('button',{name:/Use the starter notes/}).focus();await p.keyboard.press('Enter');
 await p.waitForSelector('#game-body .play-btn');
 const active=await p.evaluate(()=>[document.activeElement.tagName,!!document.activeElement.closest('#game-overlay')]);
 t.diagnostic(JSON.stringify(active));assert.equal(active[1],true);
});
