// Each pointer owns its held key; joystick + attack work simultaneously.
const touchKeys = new Map();
function refreshTouchKeys() {
  for (const key of ['KeyA','KeyD','KeyW','KeyS']) keys.delete(key);
  for (const values of touchKeys.values()) for (const key of values) keys.add(key);
}
function clearInputs() { keys.clear(); touchKeys.clear(); if ($('stick-knob')) $('stick-knob').style.transform = ''; }
function initMobile() {
  const stick = $('joystick'), knob = $('stick-knob'); let pointer = null;
  function move(e) {
    if (pointer !== e.pointerId) return;
    const box = stick.getBoundingClientRect(), radius = box.width * .34;
    let x = (e.clientX - box.left - box.width / 2) / radius, y = (e.clientY - box.top - box.height / 2) / radius;
    const length = Math.max(1,Math.hypot(x,y)); x /= length; y /= length;
    knob.style.transform = `translate(${x*radius}px,${y*radius}px)`;
    const held = []; if(x < -.25) held.push('KeyA'); if(x > .25) held.push('KeyD');
    if(y < -.5) held.push('KeyW'); if(y > .5) held.push('KeyS');
    touchKeys.set(e.pointerId,held); refreshTouchKeys();
  }
  stick.onpointerdown = e => { if(pointer !== null) return; e.preventDefault(); pointer=e.pointerId; stick.setPointerCapture(pointer);move(e); };
  stick.onpointermove=move;
  const release = e => { if(e.pointerId !== pointer)return;touchKeys.delete(pointer);pointer=null;knob.style.transform='';refreshTouchKeys(); };
  for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,release);
  document.querySelectorAll('[data-key]').forEach(button => {
    button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);touchKeys.set(e.pointerId,[button.dataset.key]);press(button.dataset.key);};
    const up=e=>{touchKeys.delete(e.pointerId);keys.delete(button.dataset.key);refreshTouchKeys();};
    for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,up);
  });
}
