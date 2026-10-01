const assert=require('node:assert/strict');
(async()=>{
const page=await(await fetch('http://127.0.0.1:9224/json/new?about:blank',{method:'PUT'})).json();
const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));let id=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)(m.result);pending.delete(m.id)}});
const call=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
await call('Page.enable');
for(const path of ['/','/dist/usion/index.html']){
await call('Page.navigate',{url:'http://127.0.0.1:4173'+path});
for(let i=0;i<60;i++){if(await ev('typeof spritesReady!=="undefined"&&spritesReady'))break;await new Promise(r=>setTimeout(r,100));}
await ev('initMusic();document.querySelector("#confirm").click()');
await new Promise(r=>setTimeout(r,1200));
assert.equal(await ev('!!music && !music.paused && music.currentTime>0 && music.loop && music.volume===.3'),true,'music plays '+path);
await ev('document.querySelector("#sound").click()');assert.equal(await ev('music.paused && muted'),true);
await ev('document.querySelector("#sound").click()');await new Promise(r=>setTimeout(r,150));assert.equal(await ev('!music.paused && !muted'),true);
await ev('pause();syncMusic()');assert.equal(await ev('music.paused'),true);
await ev('pause();syncMusic()');await new Promise(r=>setTimeout(r,150));assert.equal(await ev('!music.paused'),true);
console.log('PASS: '+path+' MP3 decoded, loop enabled, playback advances, mute/unmute and pause/resume');
}
await call('Browser.close');ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
