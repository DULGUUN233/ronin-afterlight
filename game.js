'use strict';
const canvas = document.querySelector('#arena'), ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const keys = new Set(), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const floor = 484, W = 1200, H = 600;
const spriteImages = Object.fromEntries(Object.keys(ROSTER).map(name => [name, new Image()]));
const localFighter = () => Net.active && !Net.host ? enemy : player;
let spritesReady = false;
function loadSprites() {
  $('play').disabled = true; $('restart').disabled = true;
  $('play').textContent = 'Loading fighters…';
  return Promise.all(Object.entries(spriteImages).map(([name, image]) => new Promise((resolve, reject) => {
    image.onload = resolve; image.onerror = () => reject(new Error(name));
    image.src = assetURL(name + '.png');
  }))).then(() => {
    spritesReady = true; $('play').disabled = false; $('restart').disabled = false;
    $('play').innerHTML = 'Enter the duel <span>↗</span>';
    $('tip').textContent = tr('6 дүр бэлэн.', 'Six fighters ready.'); renderSelection();
  }).catch(() => {
    $('overlay-title').textContent = 'Fighters could not load.';
    $('overlay-copy').textContent = 'Keep the assets folder beside index.html, then reload the page.';
    $('play').textContent = 'Reload to retry'; $('play').disabled = false;
    $('play').onclick = () => location.reload();
    $('enter-hint').textContent = 'SPRITE ASSET LOAD FAILED';
  });
}
let mode = 'ready', time = 90, elapsed = 0, last = 0, shake = 0, particles = [], waves = [], player, enemy, aiClock = 0, muted = true, audio;
let music, musicPlaying = false;
function soundLabel() {
  $('sound').innerHTML = (muted ? 'Sound off' : 'Sound on') + ' <span>♪</span>';
  $('sound').setAttribute('aria-pressed', String(!muted));
}
function syncMusic() {
  if (!music) return;
  const playing = !muted && mode !== 'paused' && !document.hidden;
  if (playing === musicPlaying) return;
  musicPlaying = playing;
  if (playing) music.play().catch(error => { if (error.name === 'AbortError') return; muted = true; musicPlaying = false; soundLabel(); });
  else music.pause();
}
function initMusic() {
  if (music) return;
  music = new Audio(assetURL('blue-bird.mp3'));
  music.loop = true; music.volume = .3;
  muted = false; soundLabel(); syncMusic();
}
// A real tap/key press unlocks audio on mobile and in embedded browsers.
addEventListener('pointerdown', e => { if (!e.target.closest('#sound')) initMusic(); }, { once: true });
addEventListener('keydown', e => { if (!e.target.closest('#sound')) initMusic(); }, { once: true });
const attacks = { slash: { duration: .34, windup: .11, range: 116, damage: 9, stun: .18 }, heavy: { duration: .72, windup: .32, range: 151, damage: 19, stun: .36 }, wave: { duration: .55, windup: .22, range: 0, damage: 16, stun: .25 } };
function fighter(x, side) { return { character: side === 1 ? selectedPlayer : selectedEnemy, x, y: floor, vy: 0, hp: 100, energy: 60, face: side, side, attack: null, cooldown: 0, stun: 0, dash: 0, dashCooldown: 0, guard: false, walk: 0, combo: 0, comboTimer: 0 }; }
function reset() { player = fighter(340, 1); enemy = fighter(860, -1); time = 90; particles = []; waves = []; shake = 0; aiClock = .8; updateHUD(); }
function tone(freq = 200, duration = .1, type = 'triangle', volume = .07) {
  if (muted) return;
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, audio.currentTime); osc.frequency.exponentialRampToValueAtTime(freq / 3, audio.currentTime + duration);
  gain.gain.setValueAtTime(volume, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + duration);
  osc.connect(gain); gain.connect(audio.destination); osc.start(); osc.stop(audio.currentTime + duration);
}
function start() { if (!spritesReady) return; reset(); clearInputs(); $('selection').hidden=true; $('game-shell').hidden=false; mode = 'fight'; $('overlay').hidden = true; $('pause').disabled = false; $('pause').innerHTML = 'Pause <kbd>Esc</kbd>'; $('match-state').textContent = 'DUEL IN PROGRESS'; $('tip').textContent = tr('Цохилтоор chakra цуглуул. Jutsu: ', 'Land hits to build chakra. Jutsu: ') + ROSTER[localFighter().character].jutsu; refreshFighterLabels(); canvas.focus(); tone(520, .3); }
function overlay(tag, title, copy, button) { $('overlay-tag').textContent = tag; $('overlay-title').textContent = title; $('overlay-copy').textContent = copy; $('play').innerHTML = button + ' <span>↗</span>'; $('enter-hint').textContent = 'PRESS ENTER TO CONTINUE'; $('overlay').hidden = false; $('play').focus(); }
function pause() {
  if(Net.active)return;
  if (mode === 'fight') { mode = 'paused'; keys.clear(); overlay('TAKE A BREATH', 'A moment of stillness.', 'Your duel will be here when you return.', 'Resume duel'); $('pause').innerHTML = 'Resume <kbd>Esc</kbd>'; $('match-state').textContent = 'DUEL PAUSED'; }
  else if (mode === 'paused') { mode = 'fight'; $('overlay').hidden = true; $('pause').innerHTML = 'Pause <kbd>Esc</kbd>'; $('match-state').textContent = 'DUEL IN PROGRESS'; canvas.focus(); }
}
function finish() {
  mode='over';clearInputs();const draw=player.hp===enemy.hp, winner=player.hp>enemy.hp?player:enemy;
  overlay(tr('ТУЛААН ДУУСЛАА','DUEL COMPLETE'),draw?tr('Тэнцлээ.','An equal match.'):ROSTER[winner.character].name+tr(' яллаа!',' wins!'),tr('Дахин дүрээ сонгоод тулалдаарай.','Choose your next fighter and duel again.'),tr('Дүр сонгох','Choose fighter'));
  $('match-state').textContent=draw?'DRAW':ROSTER[winner.character].name.toUpperCase()+' WINS';
  $('pause').disabled=true;$('restart').disabled=false;Net.report();
}
function moveFighter(f, held, dt) {
  f.guard=held.has('KeyS')&&!f.attack&&f.dash<=0&&f.stun<=0&&f.y===floor;
  if(!f.attack&&f.stun<=0&&f.dash<=0){
    const move=(held.has('KeyD')?1:0)-(held.has('KeyA')?1:0);
    f.x+=move*(f.guard?80:ROSTER[f.character].speed)*dt;f.walk=move?f.walk+dt*12:0;
    if(held.has('KeyW'))jump(f);
  }
}
function performAction(f, code) {
  if(code==='KeyJ')attack(f,'slash');if(code==='KeyK')attack(f,'heavy');if(code==='KeyL')attack(f,'wave');if(code.startsWith('Shift'))dash(f);
}

function attack(f, type) {
  if (mode !== 'fight' || f.attack || f.cooldown > 0 || f.stun > 0 || f.dash > 0 || (type === 'wave' && f.energy < 40)) return;
  if (type === 'wave') f.energy -= 40;
  f.guard = false; f.attack = { type, t: 0, hit: false }; tone(type === 'heavy' ? 130 : 260, .08, 'sawtooth', .018);
}
function dash(f) { if (mode !== 'fight' || f.dashCooldown > 0 || f.stun > 0 || f.attack) return; f.dash = .19; f.dashCooldown = .9; f.guard = false; tone(380, .12, 'sine'); }
function jump(f) { if (f.y === floor && f.stun <= 0 && !f.attack) { f.vy = -620; f.guard = false; } }
function burst(x, y, color, count = 16) { for (let i = 0; i < count; i++) { const a = Math.random() * Math.PI * 2, v = 70 + Math.random() * 320; particles.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .2 + Math.random() * .3, color}); } }
function skillColor(f) { return {orb:'#75dcff',lightning:f.character==='sasuke'?'#c0acff':'#a0f5ff',fire:'#ff9448',impact:'#ffaacb',rush:'#b2f28b'}[ROSTER[f.character].kind]; }
function impactEffect(x, y, color, radius, kind = 'hit', direction = 1) {
  // Effects share the existing particle snapshots, so both players see the impact.
  particles.push({x,y,vx:0,vy:0,life:.45,duration:.45,color,radius,kind,direction});
}
function hit(from, to, spec, direction = from.face) {
  if (to.dash > 0 || to.hp <= 0) return;
  const blocked = to.guard && to.y === floor && direction * to.face < 0;
  to.hp = Math.max(0, to.hp - spec.damage * (blocked ? .15 : 1));
  to.stun = blocked ? .09 : spec.stun; if (!blocked) to.attack = null;
  const impactX = to.x - direction * 25;
  to.x = Math.max(55, Math.min(W - 55, to.x + direction * (blocked ? 7 : 23)));
  from.energy = Math.min(100, from.energy + (blocked ? 3 : 11));
  burst(impactX, to.y - 85, blocked ? '#c6e9ff' : '#ffc798', blocked ? 9 : 22);
  impactEffect(impactX, to.y - 85, blocked ? '#c6e9ff' : skillColor(from), blocked ? 48 : spec.damage > 10 ? 100 : 60, blocked ? 'guard' : 'hit', direction);
  if (!reduced) shake = blocked ? 2 : spec.damage > 10 ? 9 : 5;
  tone(blocked ? 760 : 95, blocked ? .1 : .19, blocked ? 'triangle' : 'sawtooth');
  if (from === player && !blocked) { from.combo++; from.comboTimer = 1.25; $('tip').textContent = from.combo > 1 ? `${from.combo} HIT COMBO — keep the pressure on.` : 'Clean hit. Chakra restored.'; }
}
function updateFighter(f, target, dt) {
  f.cooldown = Math.max(0, f.cooldown - dt); f.stun = Math.max(0, f.stun - dt); f.dashCooldown = Math.max(0, f.dashCooldown - dt);
  f.comboTimer -= dt; if (f.comboTimer <= 0) f.combo = 0;
  f.energy = Math.min(100, f.energy + dt * 3);
  if (!f.attack && f.dash <= 0 && f.stun <= 0 && Math.abs(target.x - f.x) > 12) f.face = target.x > f.x ? 1 : -1;
  if (f.dash > 0) { f.dash -= dt; f.x += f.face * 850 * dt; }
  f.vy += 1650 * dt; f.y = Math.min(floor, f.y + f.vy * dt); if (f.y === floor) f.vy = 0;
  f.x = Math.max(55, Math.min(W - 55, f.x));
  if (f.attack) {
    const a = f.attack, spec = {...attacks[a.type], damage: a.type === 'heavy' ? ROSTER[f.character].heavy : a.type === 'wave' ? ROSTER[f.character].special : 9}; a.t += dt;
    if (a.t >= spec.windup && !a.hit) {
      a.hit = true;
      if (a.type === 'wave' && ROSTER[f.character].kind === 'rush') { f.x = Math.max(55,Math.min(W-55,f.x+f.face*120)); if(Math.abs(target.x-f.x)<155&&Math.abs(target.y-f.y)<100)hit(f,target,spec); burst(f.x,f.y-70,'#bbef99',25); }
      else if (a.type === 'wave' && ROSTER[f.character].kind === 'impact') { if(Math.abs(target.x-f.x)<220&&Math.abs(target.y-f.y)<110)hit(f,target,spec); burst(f.x+f.face*85,f.y-20,'#ffb7c8',30); }
      else if (a.type === 'wave') { waves.push({ x: f.x + f.face * 55, y: f.y - 79, vx: f.face * 650, owner: f, life: 2 }); burst(f.x + f.face * 65, f.y - 80, '#9de4ff', 10); }
      else if (Math.abs(target.x - f.x) < spec.range && Math.abs(target.y - f.y) < 105 && (target.x - f.x) * f.face > -10) hit(f, target, spec);
      if (a.type === 'wave') impactEffect(f.x + f.face * 55, f.y - (ROSTER[f.character].kind === 'impact' ? 5 : 79), skillColor(f), ROSTER[f.character].kind === 'impact' ? 180 : 85, ROSTER[f.character].kind === 'impact' ? 'ground' : 'release', f.face);
    }
    if (a.t >= spec.duration) { f.attack = null; f.cooldown = a.type === 'heavy' ? .2 : .09; }
  }
}
function update(dt) {
  if (mode !== 'fight' || (Net.active && (!Net.host || !Net.connected || Net.suspended))) return;
  time = Math.max(0, time - dt);
  moveFighter(player,keys,dt);
  if(Net.active)moveFighter(enemy,Net.remoteKeys,dt);
  else {
  aiClock -= dt; const distance = Math.abs(enemy.x - player.x);
  if (!enemy.attack && enemy.stun <= 0 && enemy.dash <= 0) {
    enemy.guard = !!player.attack && distance < 165 && player.attack.t < .27 && Math.sin(elapsed * 4) > -.15;
    if (!enemy.guard) { const move = distance > 108 ? enemy.face : distance < 66 ? -enemy.face : 0; enemy.x += move * 190 * dt; enemy.walk = move ? enemy.walk + dt * 10 : 0; }
    if (aiClock <= 0) {
      aiClock = .38 + Math.random() * .48;
      if (distance < 142 && !enemy.guard) attack(enemy, Math.random() < .28 ? 'heavy' : 'slash');
      else if (distance > 235 && enemy.energy >= 40 && Math.random() < .65) attack(enemy, 'wave');
      else if (waves.some(w => w.owner !== enemy && Math.abs(w.x - enemy.x) < 240)) jump(enemy);
    }
  }
  }
  updateFighter(player, enemy, dt); updateFighter(enemy, player, dt);
  if (Math.abs(player.x - enemy.x) < 48 && Math.abs(player.y - enemy.y) < 100 && player.dash <= 0 && enemy.dash <= 0) { const d = player.x < enemy.x ? -1 : 1, push = (48 - Math.abs(player.x - enemy.x)) / 2; player.x = Math.max(55, Math.min(W - 55, player.x + d * push)); enemy.x = Math.max(55, Math.min(W - 55, enemy.x - d * push)); }
  for (const w of waves) {
    w.x += w.vx * dt; w.life -= dt; const target = w.owner === player ? enemy : player;
    if (Math.abs(w.x - target.x) < 40 && Math.abs(w.y - (target.y - 80)) < 68) { hit(w.owner, target, {...attacks.wave,damage:ROSTER[w.owner.character].special}, Math.sign(w.vx)); w.life = 0; }
  }
  waves = waves.filter(w => w.life > 0 && w.x > -100 && w.x < W + 100);
  for (const p of particles) { if (!p.kind) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; } p.life -= dt; }
  particles = particles.filter(p => p.life > 0); shake = Math.max(0, shake - dt * 35);
  updateHUD(); if (player.hp <= 0 || enemy.hp <= 0 || time <= 0) finish();
}
function updateHUD() { $('player-health').style.width = player.hp + '%'; $('enemy-health').style.width = enemy.hp + '%'; $('player-energy').style.width = player.energy + '%'; $('enemy-energy').style.width = enemy.energy + '%'; $('spirit').textContent = Math.floor(player.energy); const jutsu=$('jutsu-button'); jutsu.disabled=mode!=='fight'||localFighter().energy<40||(Net.active&&Net.suspended); jutsu.style.setProperty('--charge',Math.min(100,localFighter().energy/40*100)+'%'); $('timer').textContent = Math.ceil(time).toString().padStart(2, '0'); }
function poly(points, fill, stroke) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); } }
function line(points, color, width = 2) { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
function ellipse(x, y, rx, ry, color) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
// Cached architecture keeps the arena detailed without rebuilding it every frame.
const background = document.createElement('canvas'); background.width = W; background.height = H;
function buildBackground() {
  const c = background.getContext('2d'); const sky = c.createLinearGradient(0, 0, 0, 600); sky.addColorStop(0, '#111c31'); sky.addColorStop(.6, '#60516a'); sky.addColorStop(1, '#c68781'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
  let seed = 52; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 95; i++) { c.fillStyle = `rgba(229,220,227,${rand() * .5})`; c.fillRect(rand() * W, rand() * 300, 1.2, 1.2); }
  const glow = c.createRadialGradient(806, 167, 20, 806, 167, 170); glow.addColorStop(0, '#ffe2c32a'); glow.addColorStop(1, '#ffe2c300'); c.fillStyle = glow; c.fillRect(620, 0, 380, 350);
  c.fillStyle = '#e5c7b8'; c.beginPath(); c.arc(806, 167, 58, 0, Math.PI * 2); c.fill(); c.fillStyle = '#c7b1b01c'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(772 + rand() * 64, 130 + rand() * 65, 4 + rand() * 12, 0, 7); c.fill(); }
  for (let layer = 0; layer < 3; layer++) { let x = -20; while (x < W) { const width = 25 + rand() * 65, height = 50 + rand() * (95 + layer * 32), base = 392 + layer * 27; c.fillStyle = ['#35354e', '#282b43', '#1d2337'][layer]; c.fillRect(x, base - height, width, height); if (rand() > .5) c.fillRect(x + width * .5, base - height - 20, 2, 20); for (let wy = base - height + 10; wy < base; wy += 13) for (let wx = x + 5; wx < x + width - 5; wx += 11) { if (rand() > .5) { c.fillStyle = rand() > .5 ? '#d0a18b42' : '#8099b12c'; c.fillRect(wx, wy, 3, 5); } } x += width + 5; } }
  // Distant temple and neon sign.
  c.fillStyle = '#20243a'; c.fillRect(192, 301, 95, 98);
  for (let i = 0; i < 3; i++) { const y = 260 + i * 35, width = 65 + i * 13; c.beginPath(); c.moveTo(240 - width, y + 20); c.quadraticCurveTo(225, y + 20, 240, y - 8); c.quadraticCurveTo(255, y + 20, 240 + width, y + 20); c.lineTo(240 + width - 12, y + 27); c.lineTo(240 - width + 12, y + 27); c.fill(); }
  c.fillStyle = '#e6819766'; c.fillRect(1062, 289, 29, 91); c.fillStyle = '#ffb7a5'; c.font = '21px serif'; c.fillText('月', 1067, 316); c.fillText('光', 1067, 343); c.fillText('区', 1067, 371);
  // Rooftop railing, perspective tiles, and foreground silhouettes.
  c.fillStyle = '#101a2d'; c.fillRect(0, 447, W, 8); c.fillRect(0, 404, W, 4); for (let x = 0; x < W; x += 80) c.fillRect(x, 404, 4, 48);
  const ground = c.createLinearGradient(0, 460, 0, H); ground.addColorStop(0, '#464152'); ground.addColorStop(1, '#161c2b'); c.fillStyle = ground; c.fillRect(0, 460, W, 140); c.fillStyle = '#9f7c7955'; c.fillRect(0, 460, W, 2); c.fillStyle = '#121c2c'; c.fillRect(0, 468, W, 12);
  c.strokeStyle = '#9c7d7f22'; c.lineWidth = 1; for (let x = -800; x < 2000; x += 135) { c.beginPath(); c.moveTo(600 + (x - 600) * .4, 481); c.lineTo(x, 600); c.stroke(); } for (const y of [491, 512, 548, 597]) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  c.fillStyle = '#151e30'; c.fillRect(10, 352, 95, 96); c.fillStyle = '#253045'; c.fillRect(14, 354, 86, 8); for (let i = 0; i < 8; i++) { c.fillStyle = '#101a2b'; c.fillRect(22, 370 + i * 8, 69, 3); }
  c.fillStyle = '#10192a'; c.fillRect(1140, 366, 60, 97); c.fillRect(1155, 350, 45, 17);
  c.strokeStyle = '#1a2032'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 164); c.bezierCurveTo(180, 227, 230, 204, 370, 152); c.stroke();
  const vignette = c.createRadialGradient(600, 300, 200, 600, 300, 730); vignette.addColorStop(0, '#080e1a00'); vignette.addColorStop(1, '#080e1a9a'); c.fillStyle = vignette; c.fillRect(0, 0, W, H);
}
function spritePose(f) {
  const name = f.character;
  let state = 'idle', index = 0;
  if (mode === 'over') state = f.hp < (f === player ? enemy.hp : player.hp) ? 'down' : 'win';
  else if (f.guard) state = 'guard';
  else if (f.stun > 0) state = 'hurt';
  else if (f.attack) state = { slash: 'light', heavy: 'heavy', wave: 'special' }[f.attack.type];
  else if (f.y < floor) state = 'jump';
  else if (f.dash > 0 || f.walk !== 0) state = 'run';
  const animation = SPRITE_FRAMES[name][state];
  if (f.attack && ['light', 'heavy', 'special'].includes(state)) {
    // The impact pose is shown on the same frame that the hit is resolved.
    const spec = attacks[f.attack.type];
    const impact = state === 'light' ? (name === 'naruto' ? 2 : 1) : state === 'heavy' ? (name === 'naruto' ? 1 : 2) : animation.count - 1;
    index = f.attack.t < spec.windup
      ? Math.floor(f.attack.t / spec.windup * impact)
      : impact + Math.floor((f.attack.t - spec.windup) / (spec.duration - spec.windup) * (animation.count - impact));
  } else if (state === 'jump') index = f.vy < -160 ? 0 : f.vy < 160 ? 2 : 3;
  else if (state === 'down') index = 2;
  else if (state === 'hurt') index = 0;
  else index = Math.floor((state === 'run' ? f.walk || elapsed * 12 : elapsed * (state === 'idle' ? 7 : 10))) % animation.count;
  return { name, state, row: animation.row, index: Math.min(animation.count - 1, index) };
}
function drawFighter(f) {
  if (!spritesReady) return;
  const pose = spritePose(f), image = spriteImages[pose.name], scale = 4;
  ellipse(f.x, floor + 7, 43, 8, '#0b101b77');
  ctx.save(); ctx.translate(Math.round(f.x), Math.round(f.y)); ctx.scale(f.face, 1);
  ctx.imageSmoothingEnabled = false;
  const paint = offset => ctx.drawImage(image, pose.index * 96, pose.row * 96, 96, 96, -48 * scale + offset, -88 * scale, 96 * scale, 96 * scale);
  if ((f.dash > 0 || (f.attack?.type === 'wave' && ROSTER[f.character].kind === 'rush')) && !reduced) {
    for (let i = 3; i > 0; i--) { ctx.globalAlpha = .2 / i; paint(-i * 35); }
    ctx.globalAlpha = 1;
  }
  paint(0);
  if (f.stun > 0 && !f.guard) { ctx.globalAlpha = Math.min(.45, f.stun); ctx.globalCompositeOperation = 'screen'; paint(0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  if (f.guard) { ctx.strokeStyle = '#b9e0ef99'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(12,-80,49,72,0,-1.25,1.25); ctx.stroke(); }
  if (f.attack && f.attack.type === 'wave') {
    drawSkillCharge(f);
  } else if (f.attack) {
    const t = f.attack.t / attacks[f.attack.type].duration;
    ctx.globalAlpha = Math.sin(t * Math.PI) * .7;
    ctx.strokeStyle = skillColor(f); ctx.lineWidth = f.attack.type === 'heavy' ? 9 : 4;
    ctx.beginPath(); ctx.ellipse(15,-75,f.attack.type === 'heavy' ? 110 : 80,60,-.5,-1.6+t,1+t); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (f === player && f.combo > 1 && f.comboTimer > 0) { ctx.fillStyle = '#ffd2a9'; ctx.font = 'italic bold 23px Arial'; ctx.textAlign = 'center'; ctx.fillText(f.combo + ' HITS', f.x, f.y - 193); }
}
function drawSkillCharge(f) {
  const kind = ROSTER[f.character].kind, color = skillColor(f), t = f.attack.t;
  const power = Math.min(1,t / attacks.wave.windup), fade = t < attacks.wave.windup ? 1 : Math.max(0,1-(t-attacks.wave.windup)/.33);
  ctx.save(); ctx.globalAlpha = fade; ctx.strokeStyle = color; ctx.shadowColor = color; ctx.shadowBlur = reduced ? 0 : 15;
  const close = kind === 'rush' || kind === 'impact';
  ctx.translate(close ? 0 : 48, close ? -65 : -82);
  for (let i=0;i<(reduced?2:7);i++) {
    const angle=i*Math.PI*2/7+(reduced?0:t*8), radius=22+(1-power)*65;
    line([[Math.cos(angle)*radius,Math.sin(angle)*radius],[Math.cos(angle)*(radius+14),Math.sin(angle)*(radius+14)]],color,2);
  }
  if (close) {
    for(let i=0;i<3;i++){ctx.lineWidth=2+i;ctx.beginPath();ctx.ellipse(0,5,35+power*22+i*12,55+i*12,-.3+i*.3,0,Math.PI*2);ctx.stroke();}
    if(kind==='rush')for(let i=0;i<6;i++)line([[-110-i*8,-55+i*20],[-30,-55+i*20]],color,2);
  } else {
    ctx.scale(.45+power*.45,.45+power*.45);
    drawJutsu({x:0,y:0,vx:1,owner:f,charging:true});
  }
  ctx.restore();
}
function drawImpact(p) {
  const t=1-p.life/p.duration, r=p.radius*(.25+t*.75);
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(p.direction || 1,1);ctx.globalAlpha=(1-t)*.85;ctx.strokeStyle=p.color;ctx.lineWidth=2+(1-t)*5;
  ctx.shadowColor=p.color;ctx.shadowBlur=reduced?0:14;
  ctx.beginPath();
  if(p.kind==='guard')ctx.ellipse(15,0,r*.45,r,0,Math.PI*.6,Math.PI*1.4);
  else if(p.kind==='release')ctx.ellipse(0,0,r*.35,r*.65,0,-Math.PI*.65,Math.PI*.65);
  else ctx.ellipse(0,0,r,p.kind==='ground'?r*.22:r,0,0,Math.PI*2);
  ctx.stroke();
  if(p.kind==='ground')for(let i=0;i<9;i++){const x=(i-4)*r/4;line([[x*.4,0],[x,-12-Math.sin(i*3)*18],[x*1.3,5]],p.color,2);}
  else if(p.kind==='hit') {
    for(let i=0;i<(reduced?4:10);i++){const a=(i/((reduced?4:10)-1)-.5)*Math.PI;line([[Math.cos(a)*r*.15,Math.sin(a)*r*.15],[Math.cos(a)*r,Math.sin(a)*r*.7]],p.color,i%2?2:5);}
    ellipse(0,0,18*(1-t),18*(1-t),'#fff4dc');
  } else if(p.kind==='guard') {line([[-10,-r*.3],[-20,0],[-10,r*.3]],'#edfbff',3);}
  ctx.restore();
}
function drawJutsu(w) {
  const kind = ROSTER[w.owner.character].kind, naruto = kind === 'orb';
  ctx.save(); ctx.translate(w.x, w.y); ctx.scale(Math.sign(w.vx), 1);
  ctx.shadowColor = skillColor(w.owner); ctx.shadowBlur = reduced ? 0 : 24;
  if(!w.charging) {
    for(let i=5;i>0;i--){ctx.globalAlpha=(1-i/6)*.3;ellipse(-i*19,Math.sin(elapsed*8+i)*4,30-i*2,25-i*3,skillColor(w.owner));}
    ctx.globalAlpha=1;
  }
  if (kind === 'fire') { for(let i=0;i<7;i++){const y=(i-3)*9;poly([[-12,y-9],[-95-Math.sin(elapsed*12+i)*20,y*1.3],[-30,y+9]],i%2?'#ef5638':'#ffac45');} ellipse(0,0,37,29,'#f78a37'); ellipse(5,0,25,20,'#ffdd77'); ellipse(10,0,14,12,'#fff4d4'); }
  else if (naruto) {
    ellipse(0, 0, 25, 25, '#5fbfe9'); ellipse(0, 0, 17, 17, '#c3f5ff');
    ctx.strokeStyle = '#efffff'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, 0, 23, 8, elapsed * 12 + i, 0, Math.PI * 2); ctx.stroke(); }
    line([[-62, -9], [-28, 0], [-47, 12]], '#9fdfff99', 3);
  } else {
    ellipse(0, 0, 16, 20, '#d0f6ff');
    for (let i = 0; i < 5; i++) { const angle = i * 1.3 + elapsed * 8; const x = Math.cos(angle) * 47, y = Math.sin(angle) * 35; line([[0,0],[x*.35,y*.2-8],[x*.55,y*.8],[x,y]], skillColor(w.owner), 3); }
    line([[-70,2],[-43,-11],[-28,7],[13,0]], '#f3ffff', 3);
  }
  ctx.restore();
}
function draw() {
  ctx.save(); if (shake > 0 && mode === 'fight') ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);
  ctx.drawImage(background,0,0);
  if (!reduced) for (let i = 0; i < 22; i++) { const x = (i * 193 + elapsed * (12 + i % 4)) % W, y = 150 + ((i * 47 + elapsed * 9) % 330); ctx.save(); ctx.translate(x,y); ctx.rotate(elapsed+i); ellipse(0,0,3,1.4,'#e3a3a362'); ctx.restore(); }
  drawFighter(player); drawFighter(enemy);
  for (const w of waves) drawJutsu(w);
  for (const p of particles) { if(p.kind){drawImpact(p);continue;} ctx.globalAlpha = Math.min(1,p.life*4); line([[p.x,p.y],[p.x-p.vx*.022,p.y-p.vy*.022]],p.color,2); } ctx.globalAlpha = 1;
  ctx.restore();
}
const gameKeys = new Set(['KeyA','KeyD','KeyW','KeyS','KeyJ','KeyK','KeyL','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
const aliases = { ArrowLeft:'KeyA', ArrowRight:'KeyD', ArrowUp:'KeyW', ArrowDown:'KeyS' };
function press(code) {
  code=aliases[code]||code;keys.add(code);if(mode!=='fight')return;
  if(Net.active&&!Net.host){Net.input(code);return;}
  if(Net.active&&(!Net.connected||Net.suspended))return;
  performAction(player,code);
}
function primaryAction(){if(mode==='paused')pause();else if(mode==='select')confirmSelection();else if(mode==='over'){if(Net.active)Net.rematch();else showSelection();}}
addEventListener('keydown', e => { if(e.ctrlKey || e.metaKey || e.altKey) return; if(gameKeys.has(e.code)) { e.preventDefault(); if(!e.repeat) press(e.code); } if(e.code==='Escape' && !e.repeat) pause(); if(e.code==='Enter' && !e.repeat && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') { e.preventDefault(); primaryAction(); } });
addEventListener('keyup', e => keys.delete(aliases[e.code] || e.code));
addEventListener('blur', () => { clearInputs(); if(mode==='fight'&&!Net.active) pause(); });
document.addEventListener('visibilitychange', () => { if(document.hidden){clearInputs();if(mode==='fight'&&!Net.active)pause();} syncMusic(); });
$('play').onclick=primaryAction; $('pause').onclick=pause; $('restart').onclick=()=>{if(Net.active)Net.rematch();else showSelection();};
$('sound').onclick = () => { if (!music) initMusic(); else muted = !muted; soundLabel(); syncMusic(); if(!muted) tone(440,.15); };
function boot(config) {
  if(window.Usion){language=Usion.getLanguage().toLowerCase().startsWith('mn')?'mn':'en';document.documentElement.dataset.theme=Usion.getTheme();}
  reset();buildBackground();initSelection();initMobile();Net.init(config||{});loadSprites();requestAnimationFrame(frame);
}
function frame(now) { const dt = Math.min((now-last)/1000 || 0, .035); last=now; syncMusic(); if(mode!=='paused') elapsed+=dt; update(dt); draw(); requestAnimationFrame(frame); }
if(window.Usion)Usion.init(boot);else boot();
