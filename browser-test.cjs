const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const page = await (await fetch('http://127.0.0.1:9224/json/new?about:blank',{method:'PUT'})).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0; const pending=new Map(), errors=[];
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);} if(m.method==='Runtime.exceptionThrown')errors.push(m.params);});
  const call=(method,params={})=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
  await call('Runtime.enable'); await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:375,height:950,deviceScaleFactor:1,mobile:true});
  await call('Page.navigate',{url:'http://127.0.0.1:4173'});
  for(let i=0;i<40;i++){if(await evaluate('document.readyState === "complete" && !!document.querySelector("#play")'))break;await new Promise(r=>setTimeout(r,100));}
  for(let i=0;i<40;i++){if(await evaluate('spritesReady'))break;await new Promise(r=>setTimeout(r,100));}
  assert.equal(await evaluate('spritesReady && Object.values(spriteImages).every(image => image.naturalWidth === 1152)'),true,'all six sprite atlases load');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'),true,'mobile layout has no horizontal overflow');
  assert.equal(await evaluate('document.querySelectorAll("[data-character]").length'),6,'six selectable fighters');
  const shot=await call('Page.captureScreenshot');fs.writeFileSync(__dirname+'/preview-mobile.png',Buffer.from(shot.data,'base64'));
  await evaluate('document.querySelector("#confirm").click()');
  assert.equal(await evaluate('document.querySelector("#overlay").hidden'),true,'start button starts duel');
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD'});
  await new Promise(r=>setTimeout(r,300)); await call('Input.dispatchKeyEvent',{type:'keyUp',key:'d',code:'KeyD'});
  assert.equal(await evaluate('player.x > 340'),true,'keyboard moves fighter');
  await evaluate('document.querySelector("#pause").click()');
  assert.equal(await evaluate('mode'), 'paused');
  await evaluate('document.querySelector("#play").click()');assert.equal(await evaluate('mode'),'fight');
  await evaluate('document.querySelector("#restart").click()');assert.equal(await evaluate('mode'),'select');await evaluate('document.querySelector("#confirm").click()');assert.equal(await evaluate('player.hp'),100);
  await call('Emulation.setTouchEmulationEnabled',{enabled:true});
  const points=await evaluate('(()=>{const a=document.getElementById("joystick").getBoundingClientRect(),b=document.querySelector("[data-key=KeyJ]").getBoundingClientRect();return [{x:a.left+a.width*.8,y:a.top+a.height*.5,id:1},{x:b.left+b.width/2,y:b.top+b.height/2,id:2}]})()');
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[0]]});
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
  assert.equal(await evaluate('keys.has("KeyD") && player.attack?.type==="slash"'),true,'joystick and strike work simultaneously');
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await evaluate('keys.has("KeyD")'),false,'touch release clears movement');
  await evaluate('player.energy=10;updateHUD()');assert.equal(await evaluate('document.getElementById("jutsu-button").disabled'),true,'insufficient chakra disables touch jutsu');
  const mobile=await call('Page.captureScreenshot');fs.writeFileSync(__dirname+'/preview-mobile-combat.png',Buffer.from(mobile.data,'base64'));
  await call('Emulation.setDeviceMetricsOverride',{width:812,height:375,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'landscape fits viewport');
  const landscape=await call('Page.captureScreenshot');fs.writeFileSync(__dirname+'/preview-landscape.png',Buffer.from(landscape.data,'base64'));
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await evaluate("player.x=400; enemy.x=800; mode='paused'; draw()");
  const desktop=await call('Page.captureScreenshot');fs.writeFileSync(__dirname+'/preview.png',Buffer.from(desktop.data,'base64'));
  for(const id of ['naruto','sasuke','sakura','kakashi','itachi','lee']){ await evaluate(`selectedPlayer='${id}';selectedEnemy='${id}';start();mode='paused';draw()`);assert.equal(await evaluate('player.character'),id); }
  const poses = ['idle','run','jump','guard','hurt','light','heavy','special'];
  for(const pose of poses){
    const states = { idle:"", run:"f.walk=1", jump:"f.y=floor-80;f.vy=-300", guard:"f.guard=true", hurt:"f.stun=.2", light:"f.attack={type:'slash',t:.12}", heavy:"f.attack={type:'heavy',t:.34}", special:"f.attack={type:'wave',t:.3}" };
    const result=await evaluate(`reset();mode='paused';for(const f of [player,enemy]){${states[pose]}};draw();[spritePose(player).state,spritePose(enemy).state]`);
    assert.deepEqual(result,[pose,pose],`both fighters render ${pose}`);
  }
  await evaluate("selectedPlayer='kakashi';selectedEnemy='lee';reset();refreshFighterLabels();mode='paused';player.x=450;enemy.x=660;player.attack={type:'heavy',t:.34};enemy.attack={type:'wave',t:.3};draw()");
  const attacks=await call('Page.captureScreenshot');fs.writeFileSync(__dirname+'/preview-combat.png',Buffer.from(attacks.data,'base64'));
  assert.equal(errors.length,0,'no browser runtime errors');
  console.log('PASS: six fighters, animations, simultaneous joystick+attack, touch release, chakra disabling, portrait/landscape, keyboard, pause/resume, no runtime errors.');
  ws.close();
})().catch(e=>{console.error(e);process.exit(1);});
