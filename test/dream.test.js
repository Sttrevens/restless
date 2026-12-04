import assert from 'node:assert/strict';
import test from 'node:test';
import {dreamOrder, newPassage, stepPassage, tabletX} from '../src/core/dream.js';

const frame=(state,x,z,extra={})=>stepPassage(state,{x,z},{dt:.1,lift:false,quiet:true,...extra});
test('a night starts gently and deals every remaining threshold once',()=>{
  const sequences=new Set();
  for(const r of [.01,.3,.5,.7,.99]){
    const order=dreamOrder(()=>r);assert.equal(order[0],'furniture');assert.equal(new Set(order).size,4);sequences.add(order.join(','));
  }
  assert.ok(sequences.size>1);
});
test('the same drawer permits a vault or a clear side lane',()=>{
  const s=newPassage('furniture');
  assert.equal(frame(s,.6,5.6).stop,true);assert.equal(frame(s,-1.5,5.6).stop,false);
  assert.equal(frame(s,.6,5.6,{lift:true}).landing,7);assert.equal(frame(s,.6,5.8).stop,false);
});
test('gravity accumulates and a deliberate lift restores headroom and speed',()=>{
  const s=newPassage('gravity');
  for(let i=0;i<35;i++)frame(s,0,9);
  const before=frame(s,0,9);
  const after=frame(s,0,9,{lift:true});
  assert.ok(s.sink<.5);assert.ok(after.speed>before.speed);
});
test('tablets crack once per contact and a clean route causes no distortion',()=>{
  const s=newPassage('tablets');assert.equal(frame(s,-1.6,5).contact,false);
  assert.equal(frame(s,tabletX[0],5).contact,true);assert.ok(s.distortion>.5);
  assert.equal(frame(s,tabletX[0],5).contact,false);assert.equal(frame(s,tabletX[1],9).contact,true);
  for(let i=0;i<70;i++)frame(s,0,15);
  assert.equal(s.distortion,0);
});
test('each wall hand releases only after all its thoughts are gone',()=>{
  const s=newPassage('thoughts');
  for(const z of [7,14]){
    assert.equal(frame(s,0,z).thought,true);assert.equal(frame(s,0,z,{quiet:false}).stop,true);
    assert.equal(frame(s,0,z).stop,false);assert.equal(frame(s,0,z).thought,false);
  }
  assert.equal(s.completed.size,2);
});
