(() => {
  'use strict';
  if (document.querySelector('.winter-scene')) return;
  const scene = document.createElement('div');
  scene.className = 'winter-scene';
  scene.setAttribute('aria-hidden', 'true');
  const tree = document.createElement('div');
  tree.className = 'winter-tree';
  tree.innerHTML = '<div class="tree-crown"></div><div class="tree-snow"></div><div class="garland"></div>';
  const garland = tree.querySelector('.garland');
  ['#ffbb70','#69e1cd','#ffcf88','#69e1cd','#ffbb70','#a8e7d4','#ffcf88','#69e1cd'].forEach((color, i) => {
    const bulb = document.createElement('i');
    bulb.className = 'bulb';
    bulb.style.left = `${8 + i * 12}%`;
    bulb.style.setProperty('--bulb', color);
    bulb.style.setProperty('--delay', `${-i * .42}s`);
    bulb.dataset.breakLight = '';
    garland.append(bulb);
  });
  const rack = document.createElement('div');
  rack.className = 'winter-rack';
  const cables = document.createElement('div');
  cables.className = 'rack-cables';
  for (let i = 0; i < 5; i += 1) {
    const cable = document.createElement('i');
    cable.className = 'rack-cable';
    cables.append(cable);
  }
  const leds = document.createElement('div');
  leds.className = 'rack-leds';
  for (let i = 0; i < 32; i += 1) leds.append(document.createElement('i'));
  rack.append(cables, leds);
  const shelf = document.createElement('div');
  shelf.className = 'snow-shelf';
  scene.append(tree, rack, shelf);
  document.body.prepend(scene);

  const toast = document.createElement('div');
  toast.className = 'winter-meme';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  document.body.append(toast);
  window.setWinterSignal = (good, bad) => {
    scene.classList.toggle('signal-good', Boolean(good) && !bad);
    scene.classList.toggle('signal-bad', Boolean(bad));
  };
  let toastTimer;
  const localMemes = [
    'Снег лёг ровно. Теперь бы ещё маску подсети не уронить.',
    'Гирлянда видит пакеты лучше, чем некоторые студенты видят шлюз.',
    'Порт зелёный. Это не магия, это правильный интерфейс.',
    'Серверная ночью: свет красиво переливается, OSPF всё равно требует Hello.',
    'VIP — это общий шлюз пары, а не новый адрес для фантазий.',
    'DHCP выдал адрес. Курьер поставил подпись и ушёл за мандарином.',
    'LAN, WAN и DMZ не смешиваем в один салат. У каждой зоны своя дверь.',
    'Если соседство Full, можно перестать смотреть на кабель как на врага.'
  ];
  window.showSetiMeme = (text) => {
    toast.textContent = text || localMemes[Math.floor(Math.random() * localMemes.length)];
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3600);
  };
  const announce = (label) => {
    if (label) window.showSetiMeme(label);
  };
  document.addEventListener('click', event => {
    const button = event.target.closest('button,summary');
    if (!button || button.closest('.winter-meme')) return;
    if (button.id === 'practiceNav') announce('Тренировка включена. Сначала адрес, потом шлюз, потом уже шаманство.');
    else if (button.id === 'examNav') announce('КР открыта. Топология одна, а способов запутаться — десять.');
    else if (button.id === 'labsNav') announce('Методичка на столе. Сегодня команды вводим по смыслу, не по молитве.');
    else if (button.dataset.mod) announce(`Открыта тема «${button.textContent.trim()}». ${localMemes[Math.floor(Math.random() * localMemes.length)]}`);
    else if (button.dataset.lab) announce(`ЛР ${button.dataset.lab}. Сначала разберём роли устройств, потом CLI.`);
    else if (button.dataset.ticket) announce(`Вариант ${button.dataset.ticket}. Разложим задания по этапам, без каши.`);
    else if (button.dataset.mode) announce(button.dataset.mode === 'full' ? 'Полная тренировка. Пакет идёт через несколько остановок.' : 'Режим по темам. Один протокол за раз, мозг не перегреваем.');
  });
  document.addEventListener('pointermove', event => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = (event.clientX / innerWidth - .5) * 2;
    const y = (event.clientY / innerHeight - .5) * 2;
    tree.style.transform = `translate(${x * 3}px,${y * 2}px)`;
    rack.style.transform = `perspective(550px) rotateY(${-7 - x * 1.5}deg) translate(${x * -2}px,${y * -1}px)`;
  }, {passive:true});
  const cleanTitles = () => document.querySelectorAll('#workspaceAddresses [title]').forEach(node => node.removeAttribute('title'));
  new MutationObserver(cleanTitles).observe(document.body, {subtree:true, childList:true});
  cleanTitles();
})();
