const { ipcRenderer } = require('electron');

let gtaPath = localStorage.getItem('gtaPath') || '';
let allMods = [];

const MODS_JSON_URL = 'https://githubusercontent.com';

window.winCtrl = function(action) {
  ipcRenderer.send('window-control', action);
};

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.innerText = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3500);
}

async function initPath() {
  try {
    if (!gtaPath) {
      gtaPath = await ipcRenderer.invoke('auto-find-gta');
      if (gtaPath) localStorage.setItem('gtaPath', gtaPath);
    }
    const el = document.getElementById('gta-path-display');
    if (el) el.innerText = gtaPath || 'Не выбрана!';
  } catch (e) {
    console.error(e);
  }
}

window.choosePath = async function() {
  try {
    const selected = await ipcRenderer.invoke('select-gta-path');
    if (selected && selected.length > 0) {
      gtaPath = Array.isArray(selected) ? selected[0] : selected;
      localStorage.setItem('gtaPath', gtaPath);
      document.getElementById('gta-path-display').innerText = gtaPath;
      showToast('Путь к GTA 5 сохранен!');
    }
  } catch (e) {
    showToast('Ошибка выбора папки: ' + e.message);
  }
};

async function loadMods() {
  const demoMods = [
    {
      id: 'pink_redux_v1',
      category: 'redux',
      tag: 'RP LEGAL • 1.2 GB',
      title: 'Soft Pink Night Redux',
      desc: 'Мягкая неоновая ночь, чистая картинка без мыла и стабильный FPS на каптах.',
      image: 'https://unsplash.com',
      downloadUrl: ''
    },
    {
      id: 'sutton_gunpack',
      category: 'gunpack',
      tag: 'GUNPACK • 180 MB',
      title: 'Legit x Sutton Chrome Pack',
      desc: 'Черно-розовые скины на карабины, револьвер и сайгу со светящимися элементами.',
      image: 'https://unsplash.com',
      downloadUrl: ''
    },
    {
      id: 'clean_sounds',
      category: 'sounds',
      tag: 'SOUNDS • 95 MB',
      title: 'Crystal Hit & Gun Sounds',
      desc: 'Четкие звуки попаданий и приглушенные выстрелы, не бьющие по ушам.',
      image: 'https://unsplash.com',
      downloadUrl: ''
    }
  ];

  try {
    const res = await fetch(MODS_JSON_URL + '?t=' + Date.now());
    if (!res.ok) throw new Error();
    const data = await res.json();
    allMods = (Array.isArray(data) && data.length > 0) ? data : demoMods;
  } catch (e) {
    allMods = demoMods;
  }
  renderMods(allMods);
}

function renderMods(list) {
  const container = document.getElementById('mods-container');
  if (!container) return;
  container.innerHTML = '';
  list.forEach((mod, index) => {
    container.innerHTML += `
      <div class="mod-card" style="animation-delay: ${index * 0.08}s">
        <img src="${mod.image}" class="mod-img" alt="${mod.title}">
        <div class="mod-info">
          <span class="mod-tag">${mod.tag}</span>
          <div class="mod-title">${mod.title}</div>
          <div class="mod-desc">${mod.desc}</div>
          <div class="progress-wrap" id="prog-wrap-${mod.id}">
            <div class="progress-bar" id="prog-bar-${mod.id}"></div>
          </div>
          <div class="card-actions">
            <button class="btn-install" id="btn-${mod.id}" onclick="installMod('${mod.id}')">Установить</button>
            <button class="btn-reset" onclick="restoreMod('${mod.id}')">Откат</button>
          </div>
        </div>
      </div>
    `;
  });
}

window.filterMods = function(cat, el) {
  document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
  if (el) el.classList.add('active');
  if (cat === 'all') renderMods(allMods);
  else renderMods(allMods.filter(m => m.category === cat));
};

window.installMod = async function(id) {
  const mod = allMods.find(m => m.id === id);
  if (!mod || !mod.downloadUrl || mod.downloadUrl.includes('СЮДА_ВСТАВЬ')) {
    return showToast('Добавь прямую ссылку на .zip в mods.json!');
  }
  if (!gtaPath) return showToast('Сначала выбери папку с GTA 5 слева снизу!');

  const btn = document.getElementById(`btn-${id}`);
  const wrap = document.getElementById(`prog-wrap-${id}`);
  btn.disabled = true;
  btn.innerText = 'Загрузка...';
  wrap.style.display = 'block';

  const result = await ipcRenderer.invoke('install-mod', { mod, gtaPath });
  btn.disabled = false;
  btn.innerText = 'Установить';
  wrap.style.display = 'none';
  showToast(result.message);
};

window.restoreMod = async function(id) {
  if (!gtaPath) return showToast('Сначала выбери папку с GTA 5!');
  const result = await ipcRenderer.invoke('restore-backup', { modId: id, gtaPath });
  showToast(result.message);
};

ipcRenderer.on('download-progress', (event, { id, percent }) => {
  const bar = document.getElementById(`prog-bar-${id}`);
  if (bar) bar.style.width = percent + '%';
});

document.addEventListener('DOMContentLoaded', () => {
  initPath();
  loadMods();
});
