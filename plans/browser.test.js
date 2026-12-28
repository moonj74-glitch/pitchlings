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
async function fresh(t,fault=''){
 const ctx=await browser.newContext({viewport:{width:360,height:720}});
 t.after(()=>ctx.close());
 const p=await ctx.newPage();p.setDefaultTimeout(15000);
 const initial=defaultState();initial.seenIntro=true;initial.world.greeted=true;initial.resources.notes=42;initial.settings.readAloud=true;
 await p.addInitScript(({initial,fault})=>{
  const k='pitchlings.save.v1';
  if(!sessionStorage.getItem('seeded')){localStorage.setItem(k,JSON.stringify(initial));sessionStorage.setItem('seeded','1')}
  window.sent=[];window.realRequests=0;
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{window.realRequests++;throw Error('disabled')}}});
  Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},speak(u){window.sent.push(u.text)}}});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text}}});
  if(fault==='read'){
   const get=Storage.prototype.getItem;let first=true;
   Storage.prototype.getItem=function(key){if(key===k&&first){first=false;throw Error('temporary')}return get.call(this,key)};
  }
  if(fault==='write'){
   const put=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,v){if(key===k)throw Error('blocked');return put.call(this,key,v)};
  }
 },{fault,initial});
 await p.goto(url);await p.waitForSelector('#btn-start:not([disabled])');
 return {p,ctx};
}
async function calibrate(p){
 await p.evaluate(async()=>{
  const u=window.__pitchlings.ui;
  let interval;
  u.ctx.createMicTracker=()=>({
   async start(){interval=setInterval(()=>this.onPitch({midi:65,nameBoth:'F4',cents:0,rawFreq:349.23}),40);return true},
   stop(){clearInterval(interval);interval=null},isActive(){return !!interval},isHealthy(){return !!interval},onPitch(){}
  });
  u.showMicDialog();await u.calibrate(document.querySelector('#mic-body'));u.stopMic();
 });
 await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>window.realRequests),0);
}
test('built app protects previously saved progress on transient first-read error',async t=>{
 const {p}=await fresh(t,'read');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('pitchlings.save.v1')).resources.notes),42);
});
test('built app reports failed write instead of calibration saved',async t=>{
 const {p}=await fresh(t,'write');await calibrate(p);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('pitchlings.save.v1')).settings.micCalibrated),false);
 assert.doesNotMatch(await p.textContent('#mic-calibration-feedback'),/saved/i);
});
test('real DOM: spoken park starter instruction includes octave choice',async t=>{
 const {p}=await fresh(t);const result=await p.evaluate(()=>{
  __pitchlings.launch('vocal-technique','tech-sustain',{start:'practice'});
  return {sent:window.sent,visible:document.querySelector('#game-body').textContent};
 });
 t.diagnostic(JSON.stringify(result.sent));assert.match(result.visible,/whichever octave/);assert.match(result.sent.join(' '),/octave/i);
});
test('offline readiness requires controlled and verified install',async t=>{
 const {p}=await fresh(t);
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 assert.equal(await p.evaluate(async()=>{
  for(let i=0;i<60 && !document.documentElement.dataset.offlineReady;i++)await new Promise(r=>setTimeout(r,50));
  return document.documentElement.dataset.offlineReady;
 }),'true');
});
test('built worker: offline calibration and practice persist after offline and online reloads',async t=>{
 const {p,ctx}=await fresh(t);
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await ctx.setOffline(true);await p.reload();await p.waitForSelector('#btn-start:not([disabled])');
 await calibrate(p);
 await p.evaluate(async()=>{
  __pitchlings.ui.closeMicDialog();
  __pitchlings.engine.playNote=()=>0;
  __pitchlings.engine.start=async()=>true;
  __pitchlings.engine.ctx={state:'running',get currentTime(){return performance.now()/1000}};
  __pitchlings.engine.stopAll=()=>{};
  __pitchlings.launch('vocal-technique','tech-sustain',{start:'practice'});
  document.querySelector('#game-body .play-btn').click();
 });
 await p.waitForSelector('#game-body .ch-btn.primary:not([disabled])');
 await p.evaluate(()=>document.querySelector('#game-body .ch-btn.primary').click());
 await p.waitForSelector('#game-body .verdict.good',{state:'attached'});
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pitchlings.save.v1')).games['tech-sustain']?.practiceRounds===1);
 assert.equal(await p.evaluate(()=>window.realRequests),0);
 for(const offline of [true,false]){
  await ctx.setOffline(offline);await p.reload();await p.waitForSelector('#btn-start:not([disabled])');
  const actual=await p.evaluate(()=>{const s=__pitchlings.state;return [navigator.onLine,s.settings.micCalibrated,s.settings.vocalRange,s.games['tech-sustain'].practiceRounds,s.resources.notes]});
  assert.deepEqual(actual,[!offline,true,{low:65,high:65},1,42]);
 }
});
