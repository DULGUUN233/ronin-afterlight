const ROSTER = {
  naruto: { name: 'Naruto', title: 'UZUMAKI', style: ['Тэнцвэртэй', 'Balanced'], jutsu: 'Rasengan burst', kind: 'orb', color: '#f5a553', speed: 285, heavy: 19, special: 16 },
  sasuke: { name: 'Sasuke', title: 'UCHIHA', style: ['Хурдан ир', 'Swift blade'], jutsu: 'Chidori stream', kind: 'lightning', color: '#a8a2f3', speed: 290, heavy: 18, special: 17 },
  sakura: { name: 'Sakura', title: 'HARUNO', style: ['Хүчтэй цохилт', 'Power strikes'], jutsu: 'Cherry blossom impact', kind: 'impact', color: '#f58ca9', speed: 265, heavy: 23, special: 21 },
  kakashi: { name: 'Kakashi', title: 'HATAKE', style: ['Нарийн тооцоо', 'Precision'], jutsu: 'Lightning blade', kind: 'lightning', color: '#a9d6c1', speed: 280, heavy: 18, special: 19 },
  itachi: { name: 'Itachi', title: 'UCHIHA', style: ['Зайнаас довтлох', 'Ranged pressure'], jutsu: 'Fireball jutsu', kind: 'fire', color: '#ed7474', speed: 275, heavy: 17, special: 20 },
  lee: { name: 'Rock Lee', title: 'TAIJUTSU', style: ['Ойрын тулаан', 'Close combat'], jutsu: 'Leaf hurricane', kind: 'rush', color: '#9ad786', speed: 315, heavy: 18, special: 22 },
};
let language = navigator.language.toLowerCase().startsWith('mn') ? 'mn' : 'en';
const tr = (mn, en) => language === 'mn' ? mn : en;
let selectedPlayer = 'naruto', selectedEnemy = 'sasuke';
const assetURL = file => window.EMBEDDED_ASSETS?.[file] || 'assets/' + file;
