const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
const page=await(await fetch('http://127.0.0.1:9224/json/new?about:blank',{method:'PUT'})).json(),ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const pending=new Map(),errors=[];ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)(m.result);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params)});
const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});await call('Page.navigate',{url:'http://127.0.0.1:4173'});
for(let i=0;i<60;i++){if(await ev('typeof spritesReady!=="undefined"&&spritesReady'))break;await new Promise(r=>setTimeout(r,100));}
for(const name of ['naruto','sasuke','sakura','kakashi','itachi','lee']){
for(const direction of [-1,1]) {
await ev(`selectedPlayer='${name}';start();player.face=${direction};player.attack={type:'wave',t:.15};mode='paused';draw();particles=[];impactEffect(600,350,skillColor(player),80,'hit',${direction});impactEffect(700,350,skillColor(player),48,'guard',${direction});draw()`);
assert.equal(await ev('particles.every(p=>p.direction==='+direction+')'),true,name+' directional effects');
}
await ev(`selectedPlayer='${name}';start();aiClock=99;player.x=450;enemy.x=550;attack(player,'wave');player.attack.t=.15;mode='paused';draw();mode='fight';updateFighter(player,enemy,.1);mode='paused';draw()`);
assert.equal(await ev('particles.some(p=>p.kind==="release"||p.kind==="ground")'),true,name+' release effect');
assert.equal(await ev('Net.snapshot().particles.some(p=>p.kind==="release"||p.kind==="ground")'),true,name+' release survives network particle limit');
await ev('enemy.guard=true;enemy.face=-1;hit(player,enemy,attacks.heavy);draw()');assert.equal(await ev('particles.some(p=>p.kind==="guard")'),true);
}
await ev("selectedPlayer='sakura';selectedEnemy='lee';start();player.x=460;enemy.x=620;aiClock=99;attack(player,'wave');updateFighter(player,enemy,.25);for(const p of particles)if(p.kind)p.life=.28;mode='paused';draw()");
const shot=await call('Page.captureScreenshot');fs.writeFileSync('preview-skill-effects.png',Buffer.from(shot.data,'base64'));
await ev("mode='fight';player.attack=null;enemy.attack=null;player.x=100;enemy.x=1100;for(let i=0;i<20;i++)update(.035)");assert.equal(await ev('particles.filter(p=>p.kind).length'),0,'effects expire');assert.deepEqual(errors,[]);console.log('PASS: six skill charge/release render paths, replicated release effects, guard impacts, effect expiry, no runtime errors');await call('Browser.close');ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
