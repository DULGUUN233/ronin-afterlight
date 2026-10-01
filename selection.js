let confirmed = false;
function renderSelection() {
  $('selection-title').textContent = tr('Өөрийн нинжагаа сонго.', 'Choose your shinobi.');
  $('selection-subtitle').textContent = Net.active
    ? tr('Хоёулаа сонголтоо батлахад тулаан эхэлнэ.', 'The duel begins when both fighters lock in.')
    : tr('6 дүр. Өөрийн тулааны хэв маягаа ол.', 'Six fighters. Find your fighting style.');
  $('connection').textContent = Net.active ? Net.connected ? tr('Usion · 2 тоглогч', 'Usion · 2 players') : tr('Холбогдож байна…', 'Connecting…') : tr('Дасгал · CPU өрсөлдөгч', 'Practice · CPU opponent');
  $('roster').replaceChildren();
  for (const [id, info] of Object.entries(ROSTER)) {
    const button = document.createElement('button'); button.className = 'character-card'; button.dataset.character = id;
    button.style.setProperty('--fighter-color', info.color); button.setAttribute('aria-pressed', String(selectedPlayer === id));
    button.disabled = confirmed;
    const portrait = document.createElement('img'); portrait.src = assetURL(id + '-portrait.png'); portrait.alt = ''; portrait.width = 150; portrait.height = 150;
    const name = document.createElement('strong'); name.textContent = info.name;
    const style = document.createElement('span'); style.textContent = info.style[language === 'mn' ? 0 : 1];
    button.append(portrait, name, style); button.onclick = () => { selectedPlayer = id; renderSelection(); };
    $('roster').append(button);
  }
  $('selected-name').textContent = ROSTER[selectedPlayer].name;
  $('selected-jutsu').textContent = ROSTER[selectedPlayer].jutsu + ' · 40 chakra';
  $('cpu-choice').hidden = Net.active;
  $('opponent-label').textContent = tr('CPU өрсөлдөгч', 'CPU opponent');
  $('confirm').disabled = !spritesReady || confirmed || (Net.active && !Net.connected);
  $('confirm').textContent = confirmed ? tr('Өрсөлдөгчөө хүлээж байна…', 'Waiting for your rival…') : tr('Сонголтоо батлах →', 'Lock in fighter →');
  $('change-choice').hidden = !confirmed;
  $('change-choice').textContent = tr('Сонголтоо өөрчлөх', 'Change fighter');
  if (Net.active) {
    const rival = Net.ids.find(id => id !== Net.myId), pick = rival && Net.choices[rival];
    $('rival-status').textContent = pick ? ROSTER[pick].name + ' · ' + tr('Бэлэн', 'Ready') : tr('Өрсөлдөгч сонгож байна…', 'Waiting for rival selection…');
  } else $('rival-status').textContent = tr('Usion дээр найзтайгаа тоглох боломжтой.', 'Play with a friend when opened in Usion.');
}
function showSelection() {
  mode = 'select'; clearInputs(); confirmed = false;
  $('selection').hidden = false; $('game-shell').hidden = true; $('overlay').hidden = true;
  renderSelection();
}
function confirmSelection() {
  if (!spritesReady || confirmed) return;
  if (Net.active) { confirmed = true; Net.choose(selectedPlayer); renderSelection(); }
  else { selectedEnemy = $('cpu-fighter').value; start(); }
}
function refreshFighterLabels() {
  for (const [prefix, f] of [['player',player],['enemy',enemy]]) {
    $(prefix + '-name').textContent = ROSTER[f.character].name.toUpperCase();
    $(prefix + '-title').textContent = ROSTER[f.character].title;
  }
  $('player-seat').textContent = Net.active && !Net.host ? tr('01 / ӨРСӨЛДӨГЧ', '01 / RIVAL') : tr('01 / ТА', '01 / YOU');
  $('enemy-seat').textContent = Net.active ? Net.host ? tr('02 / ӨРСӨЛДӨГЧ', '02 / RIVAL') : tr('02 / ТА', '02 / YOU') : '02 / CPU';
  $('match-kind').textContent = Net.active ? 'PLAYER VS PLAYER' : 'PLAYER VS CPU';
  $('jutsu-name').textContent = ROSTER[localFighter().character].jutsu;
  $('enemy-style').textContent = ROSTER[enemy.character].style[language === 'mn' ? 0 : 1].toUpperCase();
  $('pause').disabled = Net.active; $('restart').disabled = Net.active && mode !== 'over';
  $('restart').textContent = tr('Дүр сонгох', 'Change fighter');
}
function initSelection() {
  for (const [id, info] of Object.entries(ROSTER)) {
    const option = document.createElement('option'); option.value = id; option.textContent = info.name; $('cpu-fighter').append(option);
  }
  $('cpu-fighter').value = selectedEnemy;
  $('confirm').onclick = confirmSelection;
  $('change-choice').onclick = () => { confirmed = false; Net.choose(null); renderSelection(); };
  showSelection();
}
