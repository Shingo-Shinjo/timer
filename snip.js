const { ipcRenderer } = require('electron');

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let isDrawing = false;
let startX = 0;
let startY = 0;
let currentX = 0;
let currentY = 0;

let screenData = [];
let loadedImagesCount = 0;

ipcRenderer.on('init-snip', (event, data) => {
    canvas.width = data.width;
    canvas.height = data.height;
    screenData = data.screens;
    
    screenData.forEach(screenInfo => {
        if (!screenInfo.dataUrl) {
            loadedImagesCount++;
            checkAllLoaded();
            return;
        }
        const img = new Image();
        img.onload = () => {
            screenInfo.img = img;
            loadedImagesCount++;
            checkAllLoaded();
        };
        img.src = screenInfo.dataUrl;
    });
});

function checkAllLoaded() {
    if (loadedImagesCount === screenData.length) {
        drawOverlay();
    }
}

function drawOverlay() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 全てのモニターの背景を描画
    screenData.forEach(s => {
        if (s.img) {
            ctx.drawImage(s.img, s.x, s.y, s.width, s.height);
        }
    });
    
    // 全体を暗くする
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // ドラッグ中なら選択範囲を明るくくり抜く
    if (isDrawing) {
        const x = Math.min(startX, currentX);
        const y = Math.min(startY, currentY);
        const w = Math.abs(currentX - startX);
        const h = Math.abs(currentY - startY);
        
        // くり抜いた領域だけクリア
        ctx.clearRect(x, y, w, h);
        
        // くり抜いた領域に元のモニター画像を再描画して明るくする
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip(); // クリップ領域を指定
        
        screenData.forEach(s => {
            if (s.img) {
                ctx.drawImage(s.img, s.x, s.y, s.width, s.height);
            }
        });
        
        ctx.restore();
        
        // 枠線
        ctx.strokeStyle = '#e94560';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
    }
}

canvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    startX = e.clientX;
    startY = e.clientY;
    currentX = e.clientX;
    currentY = e.clientY;
    drawOverlay();
});

canvas.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;
    currentX = e.clientX;
    currentY = e.clientY;
    drawOverlay();
});

canvas.addEventListener('mouseup', (e) => {
    if (!isDrawing) return;
    isDrawing = false;
    currentX = e.clientX;
    currentY = e.clientY;
    
    const x = Math.min(startX, currentX);
    const y = Math.min(startY, currentY);
    const w = Math.abs(currentX - startX);
    const h = Math.abs(currentY - startY);
    
    if (w > 10 && h > 10) {
        // 切り抜き用キャンバスを作成
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = w;
        cropCanvas.height = h;
        const cropCtx = cropCanvas.getContext('2d');
        
        // モニター画像をオフセットをつけてクロップ用キャンバスに書き込む
        screenData.forEach(s => {
            if (s.img) {
                // キャンバスの左上 (0, 0) に対して、各モニターの画像を相対的にシフトさせて描画
                cropCtx.drawImage(s.img, s.x - x, s.y - y, s.width, s.height);
            }
        });
        
        const dataUrl = cropCanvas.toDataURL('image/png');
        ipcRenderer.send('snip-result', dataUrl);
    } else {
        ipcRenderer.send('snip-cancel');
    }
});

// ESCキーでキャンセル
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        ipcRenderer.send('snip-cancel');
    }
});
