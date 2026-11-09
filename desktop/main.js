// Kassa Pro - Windows ish stoli ilovasi (Electron).
//
// Bu "onlayn" o'rovchi: dastur o'z oynasida prod saytni ochadi, shuning
// uchun ma'lumotlar veb va telefon bilan bir xil (bitta server). Server
// manzili KASSA_PRO_URL muhit o'zgaruvchisi bilan almashtirilishi mumkin
// (masalan lokal sinov uchun http://localhost:3000/).
const { app, BrowserWindow, shell, Menu, session } = require('electron');
const path = require('path');

const APP_URL = process.env.KASSA_PRO_URL || 'https://kassapro.duckdns.org/';
const APP_ORIGIN = new URL(APP_URL).origin;

let mainWindow = null;

// Bir vaqtda faqat bitta oyna - ikkinchi marta ochilsa, mavjudi oldinga chiqadi.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(createWindow);
}

function showOffline() {
  if (!mainWindow) return;
  mainWindow.loadFile(path.join(__dirname, 'offline.html'), { query: { url: APP_URL } });
}

function createWindow() {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: 'Kassa Pro',
    backgroundColor: '#eef3f5',
    icon: path.join(__dirname, 'build', 'icon.png'),
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Sayt ochilmasa (internet yo'q, server ishlamayapti) - oq ekran o'rniga
  // "Ulanish yo'q" sahifasi. -3 (ABORTED) - oddiy navigatsiya bekor qilinishi.
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _desc, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && validatedURL.startsWith('file:')) return;
    showOffline();
  });

  // Boshqa saytga havolalar tizim brauzerida ochiladi, ilova ichida emas.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(APP_ORIGIN)) return { action: 'allow' };
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(APP_ORIGIN) || url.startsWith('file:')) return;
    event.preventDefault();
    if (/^https?:/i.test(url)) shell.openExternal(url);
  });

  // F5 / Ctrl+R - yangilash, Ctrl+Shift+I - dasturchi oynasi, F11 - to'liq ekran,
  // Ctrl +/-/0 - masshtab (menyu yashirilgani uchun qo'lda ulanadi).
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const wc = mainWindow.webContents;
    const ctrl = input.control || input.meta;
    if (input.key === 'F5' || (ctrl && input.key.toLowerCase() === 'r')) {
      event.preventDefault();
      if (wc.getURL().startsWith('file:')) mainWindow.loadURL(APP_URL);
      else wc.reload();
    } else if (input.key === 'F11') {
      event.preventDefault();
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    } else if (ctrl && input.shift && input.key.toLowerCase() === 'i') {
      event.preventDefault();
      wc.toggleDevTools();
    } else if (ctrl && (input.key === '=' || input.key === '+')) {
      event.preventDefault();
      wc.setZoomLevel(wc.getZoomLevel() + 0.5);
    } else if (ctrl && input.key === '-') {
      event.preventDefault();
      wc.setZoomLevel(wc.getZoomLevel() - 0.5);
    } else if (ctrl && input.key === '0') {
      event.preventDefault();
      wc.setZoomLevel(0);
    }
  });

  // Kamera/mikrofon kabi ruxsatlar so'ralmaydi - dasturga kerak emas.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(APP_URL);
}

app.on('window-all-closed', () => {
  app.quit();
});
