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
async function settings(t){
 const ctx=await browser.newContext();t.after(()=>ctx.close());
 const p=await ctx.newPage();p.setDefaultTimeout(20000);
 await p.addInitScript(s=>{
  localStorage.setItem('pitchlings.save.v1',JSON.stringify(s));
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>{throw Error('disabled')}}});
 },defaultState());
 await p.goto(url);await p.waitForSelector('#btn-start:not([disabled])');
 await p.evaluate(()=>{
  const {engine}=__pitchlings;
  engine.start=async()=>true;engine.stopAll=()=>{};engine.ctx={state:'running',currentTime:0};
  engine.perfTimeFor=x=>x*1000;engine.playTick=({when})=>performance.now()/1000+when;
  document.querySelector('#title-screen').classList.add('hidden');
  document.querySelector('#btn-settings').click();
 });
 return p;
}
test('changing mode mid-calibration must prevent an invisible previous trial from saving',async t=>{
 const p=await settings(t);
 const result=await p.evaluate(async()=>{
  const body=document.querySelector('#settings-body'),start=performance.now();
  body.querySelector('#set-lat').click();
  const at=ms=>new Promise(ok=>setTimeout(ok,Math.max(0,start+ms-performance.now())));
  await at(150);const pad=body.querySelector('.lat-pad');
  for(let i=0;i<10;i++){
   await at(3000+i*600);
   for(const type of ['pointerdown','pointerup'])pad.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1}));
  }
  body.querySelector('[data-mode="unaided"]').click();await at(9000);
  const gone=!pad.isConnected,old=__pitchlings.state.settings.inputLatencyMs;
  await at(13200);
  return {gone,old,now:__pitchlings.state.settings.inputLatencyMs,saved:JSON.parse(localStorage.getItem('pitchlings.save.v1')).settings.inputLatencyMs};
 });
 t.diagnostic(JSON.stringify(result));assert.equal(result.gone,true);assert.equal(result.old,0);assert.equal(result.saved,0);
});
test('escape during pending audio start cannot schedule a detached timing trial',async t=>{
 const p=await settings(t);
 const result=await p.evaluate(async()=>{
  let begin,clicks=0;const e=__pitchlings.engine;
  e.start=()=>new Promise(ok=>{begin=ok});e.playTick=({when})=>{clicks++;return performance.now()/1000+when};
  document.querySelector('#set-lat').click();document.querySelector('#settings-close').click();
  begin(true);await new Promise(ok=>setTimeout(ok,25));return {clicks,hidden:document.querySelector('#settings-overlay').classList.contains('hidden')};
 });
 t.diagnostic(JSON.stringify(result));assert.equal(result.hidden,true);assert.equal(result.clicks,0);
});
