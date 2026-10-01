// The first platform player is the authority. Guests send inputs, never damage.
const Net = {
  active:false, host:true, connected:false, suspended:false, ids:[], myId:null,
  choices:{}, round:1, tick:0, seen:0, remoteKeys:new Set(), remoteSeq:0,
  inputSeq:0, pending:[], lastPeer:0, lastState:0, lastCheckpoint:0, reported:false,
  init(config) {
    if (!window.Usion) return;
    this.myId=Usion.user.getId(); this.ids=(config.playerIds || []).slice(0,2);
    this.active=Usion.getLaunchParams().mode==='multiplayer'; this.host=this.ids[0]===this.myId;
    this.roomId=config.roomId;
    const reconcile=d=>{
      if(!this.active)return;
      const ids=d.player_ids || this.ids;
      if(!this.ids.length)this.ids=ids.slice(0,2);
      else for(const id of ids)if(!this.ids.includes(id)&&this.ids.length<2)this.ids.push(id);
      this.host=this.ids[0]===this.myId;
      this.connected=true; this.lastPeer=performance.now(); this.lastState=performance.now();
      const saved=d.game_state||Usion.game.loadState();if(saved)this.restore(saved);
      if(mode==='select')renderSelection();
    };
    Usion.game.onRoomAssigned(d=>{
      this.active=true;this.host=true;this.roomId=d.roomId;this.ids=[this.myId];
      this.choices={};this.round++;this.tick=0;this.seen=0;showSelection();
    });
    Usion.game.onJoined(reconcile);
    Usion.game.onPlayerJoined(reconcile);
    Usion.game.onAction(m=>{
      if(!this.active || !this.host || !this.ids.includes(m.player_id))return;
      const d=m.action_data;
      if(m.action_type==='fighter' && mode==='select' && d?.round===this.round && (d.character===null || Object.hasOwn(ROSTER,d.character))) {
        if(d.character===null)delete this.choices[m.player_id];else this.choices[m.player_id]=d.character;
        renderSelection();this.tryStart();this.broadcast();
      }
      if(m.action_type==='reselect' && mode==='over' && d?.round===this.round) {
        this.round++;this.choices={};this.reported=false;this.pending=[];this.remoteKeys.clear();showSelection();this.broadcast();
      }
    });
    Usion.game.onRealtime(m=>{
      if(!this.active || !this.ids.includes(m.player_id) || m.player_id===this.myId)return;
      if(m.action_type==='state' && !this.host && m.player_id===this.ids[0])this.restore(m.action_data);
      if(m.action_type==='input' && this.host) {
        const d=m.action_data;
        if(d?.round!==this.round || !Array.isArray(d.keys) || !Array.isArray(d.events))return;
        this.lastPeer=performance.now();this.suspended=document.hidden;
        this.remoteKeys=new Set(d.keys.filter(k=>['KeyA','KeyD','KeyW','KeyS'].includes(k)));
        for(const event of d.events.slice(0,12)) {
          if(!Number.isSafeInteger(event.seq)||event.seq<=this.remoteSeq||!['KeyJ','KeyK','KeyL','ShiftLeft','ShiftRight'].includes(event.key))continue;
          this.remoteSeq=event.seq; if(mode==='fight'&&!this.suspended)performAction(enemy,event.key);
        }
      }
    });
    Usion.game.onDisconnect(()=>{if(this.active){this.connected=false;this.suspended=true;this.pending=[];clearInputs();this.remoteKeys.clear();this.status();}});
    Usion.game.onReconnected(()=>{if(this.active){this.connected=true;this.lastPeer=performance.now();this.lastState=performance.now();this.suspended=false;Usion.game.requestSync();this.status();}});
    Usion.game.onPlayerConnection(d=>{
      if(!this.active || d.player_id===this.myId)return;
      if(d.state==='reconnecting'){this.suspended=true;clearInputs();this.remoteKeys.clear();this.status();}
      if(d.state==='connected'){this.suspended=false;this.lastPeer=performance.now();this.status();}
      if(d.state==='gone')this.left(d.player_id);
    });
    Usion.game.onPlayerLeft(d=>this.left(d.player_id));
    Usion.game.onSync(d=>{if(this.active&&d.game_state)this.restore(d.game_state);});
    Usion.game.onError(d=>{if(this.active)$('connection').textContent=tr('Холболтын алдаа: ','Connection error: ')+(d.code||d.message);});
    if(this.active) {
      showSelection();
      Usion.game.connect().then(()=>Usion.game.join(this.roomId)).catch(()=>{
        this.connected=false;$('connection').textContent=tr('Холбогдсонгүй. Usion-оос дахин нээнэ үү.','Could not connect. Reopen from Usion.');
      });
    }
    // Runs independently of rendering, including the waiting screen.
    setInterval(()=>this.pulse(),50);
  },
  choose(character) {
    if(!this.connected)return;
    Usion.game.action('fighter',{character,round:this.round}).catch(()=>{
      confirmed=false;renderSelection();$('rival-status').textContent=tr('Сонголт илгээгдсэнгүй. Дахин оролдоно уу.','Selection failed. Please retry.');
    });
  },
  tryStart() {
    if(!this.host||mode!=='select'||this.ids.length!==2||!this.ids.every(id=>this.choices[id]))return;
    selectedPlayer=this.choices[this.ids[0]];selectedEnemy=this.choices[this.ids[1]];
    this.reported=false;this.pending=[];this.remoteSeq=0;this.inputSeq=0;this.remoteKeys.clear();
    this.lastPeer=performance.now();start();
  },
  input(key) { if(['KeyJ','KeyK','KeyL','ShiftLeft','ShiftRight'].includes(key)&&this.connected&&!this.suspended&&mode==='fight'&&this.pending.length<12)this.pending.push({seq:++this.inputSeq,key}); },
  snapshot() {
    return {version:1,roomId:this.roomId,round:this.round,tick:++this.tick,ids:this.ids,choices:this.choices,mode,time,
      player:{...player},enemy:{...enemy},waves:waves.map(w=>({...w,owner:w.owner.side})),
      particles:particles.slice(-32),ack:this.remoteSeq,reported:this.reported,suspended:this.suspended};
  },
  broadcast() {if(this.active&&this.host&&this.connected)Usion.game.realtime('state',this.snapshot());},
  restore(s) {
    if(!s||s.version!==1||s.roomId!==this.roomId||s.round<this.round||!Array.isArray(s.ids)||s.ids[0]!==this.ids[0])return;
    if(s.round===this.round&&s.tick<=this.seen)return;
    if(this.host&&s.round===this.round&&s.tick<=this.tick)return;
    if(!['select','fight','over'].includes(s.mode)||!ROSTER[s.player?.character]||!ROSTER[s.enemy?.character])return;
    const changedRound=s.round!==this.round, oldMode=mode;
    this.round=s.round;this.seen=s.tick;this.tick=Math.max(this.tick,s.tick);this.ids=s.ids.slice(0,2);this.choices=s.choices;
    this.lastState=performance.now();this.suspended=!!s.suspended;this.reported=!!s.reported;
    this.pending=this.pending.filter(e=>e.seq>s.ack);
    if(changedRound){this.inputSeq=0;this.pending=[];this.remoteSeq=0;}
    selectedPlayer=s.player.character;selectedEnemy=s.enemy.character;
    player={...s.player};enemy={...s.enemy};time=s.time;waves=s.waves.map(w=>({...w,owner:w.owner===1?player:enemy}));particles=s.particles||[];
    if(s.mode==='select') {
      if(oldMode!=='select'||changedRound)showSelection();
      confirmed=!!this.choices[this.myId];renderSelection();
    } else {
      mode=s.mode;$('selection').hidden=true;$('game-shell').hidden=false;
      if(mode==='fight')$('overlay').hidden=true;
      if(mode==='over'&&oldMode!=='over')finish();
      refreshFighterLabels();updateHUD();this.status();
    }
  },
  pulse() {
    if(!this.active||!this.connected)return;
    const now=performance.now();
    if(this.host){
      if(mode==='fight'){this.suspended=document.hidden||now-this.lastPeer>1200;if(this.suspended)this.remoteKeys.clear();}
      this.broadcast();
      if(now-this.lastCheckpoint>2000){this.lastCheckpoint=now;const s=this.snapshot();Usion.game.saveState(s);Usion.game.setState(s).then(r=>{if(r?.code==='STALE_STATE')Usion.game.requestSync();}).catch(()=>{});}
    } else {
      if(mode==='fight'&&now-this.lastState>1500){this.suspended=true;this.pending=[];clearInputs();}
      Usion.game.realtime('input',{round:this.round,keys:Array.from(keys).filter(k=>['KeyA','KeyD','KeyW','KeyS'].includes(k)),events:this.pending});
    }
    this.status();
  },
  status(){
    if(!this.active)return;
    $('network-banner').hidden=mode==='select'||mode==='over'||(this.connected&&!this.suspended);
    $('network-banner').textContent=tr('Холболт сэргэхийг хүлээж байна…','Waiting for connection to recover…');
  },
  left(id){
    if(!this.active||!this.ids.includes(id)||id===this.myId)return;
    if(mode==='fight'&&this.host){enemy.hp=0;finish();this.broadcast();}
    else if(!this.host){mode='over';overlay(tr('ХОЛБОЛТ ДУУСЛАА','SESSION ENDED'),tr('Өрсөлдөгч гарлаа.','Your rival left.'),tr('Usion-оос шинэ тулаан нээнэ үү.','Open a new duel from Usion.'),tr('Хаах','Close'));$('play').onclick=()=>Usion.exit();}
    delete this.choices[id];this.suspended=true;this.ids=this.ids.filter(p=>p!==id);
    if(mode==='select')renderSelection();
  },
  rematch(){if(this.connected&&mode==='over')Usion.game.action('reselect',{round:this.round}).catch(()=>{});},
  report(){
    if(!this.active||!this.host||this.reported)return;
    this.reported=true;
    const scores={[this.ids[0]]:Math.ceil(player.hp),[this.ids[1]]:Math.ceil(enemy.hp)};
    const result=player.hp===enemy.hp?{draw:true,scores}:{winnerId:this.ids[player.hp>enemy.hp?0:1],scores};
    Usion.game.reportResult({...result,displayScore:`${Math.ceil(player.hp)} : ${Math.ceil(enemy.hp)}`}).catch(()=>{$('tip').textContent=tr('Тулаан дууссан. Үр дүнг хадгалж чадсангүй.','Match finished. Result could not be saved.');});
    this.broadcast();
  }
};
