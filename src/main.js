/*
 * Corezzle CAN — ana süreç. Pencereyi açar, Web Serial iznini yönetir, dosya kaydeder.
 * Ekran (renderer) node'a erişemez; yalnız preload.js'teki köprüyü görür.
 */
const { app, BrowserWindow, ipcMain, Menu, nativeTheme, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

if (require('electron-squirrel-startup')) app.quit();

let pencere = null;
let seriSecimGeri = null;          // select-serial-port cevabı (ekranın seçimi gelene kadar bekler)
const kaydedilenler = new Set();
let cikiliyor = false;             // Cmd+Q / Çık: pencere kapanınca uygulama da kapanır
let kapanisBitir = null;           // ekran kartı kilitleyip portu bırakınca çağrılır

function pencereAc() {
  pencere = new BrowserWindow({
    width: 1280, height: 820, minWidth: 980, minHeight: 640,
    title: 'Corezzle CAN',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#06171e' : '#f1f4f6',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  const ses = pencere.webContents.session;

  // Web Serial: tarayıcıdaki "port seç" penceresi Electron'da yoktur; listeyi ekrana gönderir, seçimi ekrandan alırız.
  ses.on('select-serial-port', (olay, liste, _wc, geri) => {
    olay.preventDefault();
    seriSecimGeri = geri;
    const sade = liste.map(p => ({
      portId: p.portId, portName: p.portName || '', displayName: p.displayName || '',
      vendorId: p.vendorId || '', productId: p.productId || '',
    }));
    pencere.webContents.send('seri-liste', sade);
  });
  ses.setPermissionCheckHandler((_wc, izin) => izin === 'serial');
  ses.setPermissionRequestHandler((_wc, _izin, geri) => geri(false));
  ses.setDevicePermissionHandler(d => d.deviceType === 'serial');

  pencere.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  pencere.loadFile(path.join(__dirname, 'index.html'));
  // Pencere kapanmadan önce ekran kartta gönderimi kapatır (set can tx off); ekran cevap vermezse 8 sn sonra yine kapanır.
  pencere.on('close', olay => {
    if (pencere.webContents.isCrashed()) return;
    olay.preventDefault();
    if (kapanisBitir) return;
    const zaman = setTimeout(() => kapanisBitir(false), 8000);
    kapanisBitir = async uyar => {
      clearTimeout(zaman);
      if (uyar) await dialog.showMessageBox(pencere, { type: 'warning', message: 'Kart gönderimin kapandığını onaylamadı', detail: 'Kart hatta hâlâ gönderim yapabilir. Kartın USB kablosunu çekin.' });
      kapanisBitir = null;
      pencere.destroy();
      if (cikiliyor) app.quit();
    };
    pencere.webContents.send('kapaniyor');
  });
  pencere.on('closed', () => { pencere = null; });
}

ipcMain.handle('seri-sec', (_o, portId) => {
  if (seriSecimGeri) { seriSecimGeri(portId || ''); seriSecimGeri = null; }
});
ipcMain.on('kapanis-hazir', (_o, uyar) => { if (kapanisBitir) kapanisBitir(!!uyar); });
ipcMain.handle('bilgi', () => ({ surum: app.getVersion(), platform: process.platform }));

// Kayıt/dışa aktarım: kullanıcı yeri seçer (varsayılan İndirilenler).
ipcMain.handle('kaydet', async (_o, ad, veri) => {
  const { canceled, filePath } = await dialog.showSaveDialog(pencere, {
    defaultPath: path.join(app.getPath('downloads'), ad),
    filters: [{ name: 'CSV / metin', extensions: ['csv', 'log', 'txt'] }],
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, veri, 'utf8');
  kaydedilenler.add(filePath);
  return { yol: filePath, ad: path.basename(filePath) };
});
ipcMain.handle('goster', (_o, yol) => { if (kaydedilenler.has(yol)) shell.showItemInFolder(yol); });

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ]));
  pencereAc();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) pencereAc(); });
});
app.on('before-quit', () => { cikiliyor = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
