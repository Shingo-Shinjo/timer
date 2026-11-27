const { app, BrowserWindow, ipcMain, desktopCapturer, screen } = require('electron');
const path = require('path');

ipcMain.handle('get-user-data-path', () => {
    return app.getPath('userData');
});

ipcMain.handle('start-snip', async (event) => {
    const displays = screen.getAllDisplays();
    let minX = 0, minY = 0, maxX = 0, maxY = 0;
    
    // 全モニターを含む巨大な仮想スクリーンのバウンディングボックスを計算
    displays.forEach(d => {
        if (d.bounds.x < minX) minX = d.bounds.x;
        if (d.bounds.y < minY) minY = d.bounds.y;
        if (d.bounds.x + d.bounds.width > maxX) maxX = d.bounds.x + d.bounds.width;
        if (d.bounds.y + d.bounds.height > maxY) maxY = d.bounds.y + d.bounds.height;
    });
    
    const totalWidth = maxX - minX;
    const totalHeight = maxY - minY;
    
    // 全てのモニターのスクリーンショットを取得
    const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 4096, height: 4096 } // 十分な解像度を確保
    });
    
    // モニターの配置情報と画像をマッピング
    const screenData = displays.map((d, index) => {
        let source = sources.find(s => s.display_id === d.id.toString());
        if (!source && sources[index]) source = sources[index]; // IDで探せなかった場合のフォールバック
        
        return {
            dataUrl: source ? source.thumbnail.toDataURL() : null,
            x: d.bounds.x - minX, // 仮想スクリーン内の相対X座標
            y: d.bounds.y - minY, // 仮想スクリーン内の相対Y座標
            width: d.bounds.width,
            height: d.bounds.height
        };
    });
    
    return new Promise((resolve) => {
        const snipWin = new BrowserWindow({
            x: minX,
            y: minY,
            width: totalWidth,
            height: totalHeight,
            frame: false,
            transparent: true,
            alwaysOnTop: true,
            skipTaskbar: true,
            enableLargerThanScreen: true,
            hasShadow: false,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        });
        
        // Windows等で確実にはみ出して表示させるためにsetBoundsで上書き
        snipWin.setBounds({ x: minX, y: minY, width: totalWidth, height: totalHeight });
        snipWin.loadFile('snip.html');
        
        snipWin.webContents.on('did-finish-load', () => {
            snipWin.webContents.send('init-snip', {
                width: totalWidth,
                height: totalHeight,
                screens: screenData
            });
        });
        
        const onResult = (e, dataUrl) => {
            ipcMain.removeListener('snip-cancel', onCancel);
            if (!snipWin.isDestroyed()) snipWin.close();
            resolve(dataUrl);
        };
        const onCancel = () => {
            ipcMain.removeListener('snip-result', onResult);
            if (!snipWin.isDestroyed()) snipWin.close();
            resolve(null);
        };
        
        ipcMain.once('snip-result', onResult);
        ipcMain.once('snip-cancel', onCancel);
    });
});

function createWindow() {
    const win = new BrowserWindow({
        width: 650,
        height: 850,
        resizable: false,
        title: 'Lumina Focus',
        icon: path.join(__dirname, 'icon.png'),
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            webSecurity: false
        },
    });

    win.loadFile('index.html');
    win.removeMenu();
}

app.whenReady().then(createWindow);
