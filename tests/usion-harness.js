// Test-only Usion transport double. Never included in the app or publish bundle.
(() => {
  const id=window.TEST_PLAYER, handlers={}, channel=new BroadcastChannel('ronin-test');
  let offline=false, delay=0, drop=0, count=0;
  const dispatch=(name,data)=>handlers[name]?.(data);
  const send=(name,data)=>{
    if(offline)return;
    if(name==='Realtime'&&drop&&++count%drop===0)return;
    setTimeout(()=>channel.postMessage({name,data}),delay);
  };
  channel.onmessage=e=>{if(!offline)dispatch(e.data.name,e.data.data);};
  const game={
    connect:async()=>{},join:async()=>dispatch('Joined',{player_ids:['host','guest']}),
    action:async(type,data)=>{const m={player_id:id,action_type:type,action_data:data};dispatch('Action',m);send('Action',m);},
    realtime:(type,data)=>send('Realtime',{player_id:id,action_type:type,action_data:data}),
    saveState:()=>true,setState:async()=>({success:true}),requestSync:()=>{},loadState:()=>null,
    reportResult:async r=>{window.testResults.push(r);},
    simulateNetwork:options=>{delay=options?.latencyMs||0;drop=options?.lossPct?Math.round(100/options.lossPct):0;}
  };
  for(const name of ['RoomAssigned','Joined','PlayerJoined','Action','Realtime','Disconnect','Reconnected','PlayerConnection','PlayerLeft','Sync','Error'])game['on'+name]=cb=>handlers[name]=cb;
  window.testResults=[];
  window.testDispatch=dispatch;
  window.testOffline=value=>{offline=value;dispatch(value?'Disconnect':'Reconnected',{});};
  window.Usion={game,user:{getId:()=>id},getLaunchParams:()=>({mode:'multiplayer',roomId:'test-room'}),getLanguage:()=> 'mn',getTheme:()=> 'dark',exit:()=>{},
    init:cb=>cb({playerIds:['host','guest'],roomId:'test-room',userId:id})};
})();
