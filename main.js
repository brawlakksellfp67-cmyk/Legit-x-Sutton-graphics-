const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const dns = require('dns');
const axios = require('axios');
const AdmZip = require('adm-zip');

dns.setServers(['1.1.1.1', '8.8.8.8']);
const agent = new https.Agent({ rejectUnauthorized: false });

app.disableHardwareAcceleration();

const logPath = path.join(path.dirname(process.execPath), 'launcher_log.txt');
function writeLog(text) {
  try {
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${text}\n`);
  } catch (e) {}
}

process.on('uncaughtException', (error) => {
  writeLog('CRASH: ' + (error.stack || error.message));
  dialog.showErrorBox('Ошибка запуска', error.stack || error.message);
});

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 760,
    frame: false,
    backgroundColor: '#0b0a0d',
    resizable: false,
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });
}

app.whenReady().then(createWindow);

ipcMain.handle('get-mods', async () => {
  try {
    const u1 = 'https://github.com';
    const u2 = 'brawlakksellfp67-cmyk/Legit-x-Sutton-graphics-/';
    const u3 = 'contents/mods.json?t=' + Date.now();
    const res = await axios.get(u1 + u2 + u3, {


      httpsAgent: agent,
      headers: { 'User-Agent': 'LegitSuttonLauncher' },
      timeout: 10000
    });
    const decoded = Buffer.from(res.data.content, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded);
    if (Array.isArray(parsed)) return { success: true, data: parsed };
    return { success: false, error: 'Неверный формат mods.json' };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.on('window-control', (event, action) => {
  if (!mainWindow) return;
  if (action === 'minimize') mainWindow.minimize();
  if (action === 'close') app.quit();
});

ipcMain.handle('select-gta-path', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Выберите корневую папку GTA 5 (где лежит GTA5.exe)'
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('auto-find-gta', () => {
  const commonPaths = [
    'C:\\Program Files\\Rockstar Games\\Grand Theft Auto V',
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Grand Theft Auto V',
    'D:\\SteamLibrary\\steamapps\\common\\Grand Theft Auto V',
    'C:\\Program Files\\Epic Games\\GTAV',
    'D:\\Epic Games\\GTAV'
  ];
  for (const p of commonPaths) {
    if (fs.existsSync(path.join(p, 'GTA5.exe'))) return p;
  }
  return '';
});

ipcMain.handle('install-mod', async (event, { mod, gtaPath }) => {
  try {
    if (!gtaPath || !fs.existsSync(gtaPath)) {
      return { success: false, message: 'Укажите правильный путь к GTA 5!' };
    }
    const tempZip = path.join(app.getPath('temp'), `${mod.id}.zip`);
    const backupDir = path.join(gtaPath, '_LegitSutton_Backup', mod.id);

    const response = await axios({
      url: mod.downloadUrl,
      method: 'GET',
      httpsAgent: agent,
      responseType: 'arraybuffer',
      onDownloadProgress: (progressEvent) => {
        const percent = Math.round((progressEvent.loaded * 100) / (progressEvent.total || 10000000));
        if (mainWindow) mainWindow.webContents.send('download-progress', { id: mod.id, percent });
      }
    });

    fs.writeFileSync(tempZip, Buffer.from(response.data));
    const zip = new AdmZip(tempZip);
    const zipEntries = zip.getEntries();

    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });

    zipEntries.forEach((entry) => {
      if (!entry.isDirectory) {
        const targetFile = path.join(gtaPath, entry.entryName);
        if (fs.existsSync(targetFile)) {
          const backupTarget = path.join(backupDir, entry.entryName);
          fs.mkdirSync(path.dirname(backupTarget), { recursive: true });
          fs.copyFileSync(targetFile, backupTarget);
        }
      }
    });

    zip.extractAllTo(gtaPath, true);
    fs.unlinkSync(tempZip);
    return { success: true, message: 'Мод успешно установлен!' };
  } catch (err) {
    return { success: false, message: 'Ошибка: ' + err.message };
  }
});

ipcMain.handle('restore-backup', async (event, { modId, gtaPath }) => {
  try {
    const backupDir = path.join(gtaPath, '_LegitSutton_Backup', modId);
    if (!fs.existsSync(backupDir)) {
      return { success: false, message: 'Бэкап не найден или мод не ставился.' };
    }
    fs.cpSync(backupDir, gtaPath, { recursive: true });
    fs.rmSync(backupDir, { recursive: true, force: true });
    return { success: true, message: 'Оригинальные файлы восстановлены!' };
  } catch (err) {
    return { success: false, message: 'Ошибка отката: ' + err.message };
  }
});
