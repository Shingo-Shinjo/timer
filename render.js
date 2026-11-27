let fs, path, url, ipcRenderer;
const isElectron = typeof process !== 'undefined' && process.versions && process.versions.electron;

if (isElectron) {
    fs = require('fs');
    path = require('path');
    url = require('url');
    ipcRenderer = require('electron').ipcRenderer;
}

// UI要素の取得
const timeText = document.querySelector('.time-text');
const setIndicator = document.getElementById('set-indicator');
const circle = document.querySelector('.progress-ring__circle');
const workTimeInput = document.getElementById('work-time');
const restTimeInput = document.getElementById('rest-time');
const setsInput = document.getElementById('sets');
const startBtn = document.getElementById('start-btn');
const pauseBtn = document.getElementById('pause-btn');

// 背景レイヤー
const bgLayer = document.getElementById('bg-layer');

// 設定用UI要素
const settingsOpenBtn = document.getElementById('settings-open-btn');
const settingsModal = document.getElementById('settings-modal');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const bgUploadBtn = document.getElementById('bg-upload-btn');
const bgUploadInput = document.getElementById('bg-upload-input');
const bgOpacitySlider = document.getElementById('bg-opacity-slider');
const titleColorPicker = document.getElementById('title-color-picker');
const workColorPicker = document.getElementById('work-color-picker');
const restColorPicker = document.getElementById('rest-color-picker');
const resetSettingsBtn = document.getElementById('reset-settings-btn');

// 成長システムUI要素
const levelText = document.getElementById('level-text');
const bonusText = document.getElementById('bonus-text');
const expBarFill = document.getElementById('exp-bar-fill');
const currentExpText = document.getElementById('current-exp-text');
const nextExpText = document.getElementById('next-exp-text');

// スニップ画像UI要素
const taskImageContainer = document.getElementById('task-image-container');
const startTaskImg = document.getElementById('start-task-img');

// タイマーの状態管理
let intervalId = null;
let timeLeft = 0;
let totalTime = 0;
let currentPhase = 'work'; // 'work' = 作業, 'rest' = 休憩
let currentSet = 1;
let totalSets = 1;
let isRunning = false;
let isPaused = false;

// 成長システムの状態管理
let userLevel = 1;
let totalExp = 0;
let consecutiveWorkSeconds = 0;
let currentMultiplier = 1.0;

// デザイン設定の管理
let workColor = '#e94560';
let restColor = '#4facfe';
let titleColor = '#00f2fe';
let bgImagePath = '';
let bgOpacity = 1.0;
let startSnipDataUrl = null;

// 保存先のパス
let userDataPath = '';
let settingsFilePath = '';

// 円形プログレスバーの初期設定
const radius = circle.r.baseVal.value;
const circumference = radius * 2 * Math.PI;
circle.style.strokeDasharray = `${circumference} ${circumference}`;
circle.style.strokeDashoffset = 0;

// ========================
// 成長システムのロジック
// ========================

function getExpForLevel(level) {
    return 600 + (level - 1) * 300;
}

function updateGrowthUI() {
    levelText.textContent = `Lv. ${userLevel}`;
    const expNeeded = getExpForLevel(userLevel);
    currentExpText.textContent = Math.floor(totalExp);
    nextExpText.textContent = expNeeded;
    
    const percentage = Math.min((totalExp / expNeeded) * 100, 100);
    expBarFill.style.width = `${percentage}%`;
    
    if (currentMultiplier > 1.0) {
        bonusText.textContent = `🔥 連続ボーナス x${currentMultiplier.toFixed(1)}`;
        bonusText.classList.remove('hidden');
    } else {
        bonusText.classList.add('hidden');
    }
}

function checkLevelUp() {
    let expNeeded = getExpForLevel(userLevel);
    let leveledUp = false;
    
    while (totalExp >= expNeeded) {
        totalExp -= expNeeded;
        userLevel++;
        expNeeded = getExpForLevel(userLevel);
        leveledUp = true;
    }
    
    if (leveledUp) {
        levelText.style.transition = 'transform 0.3s';
        levelText.style.transform = 'scale(1.5)';
        levelText.style.color = '#ff9f43';
        setTimeout(() => {
            levelText.style.transform = 'scale(1)';
            levelText.style.color = '#ffd32a';
        }, 500);
    }
}

function resetBonus() {
    consecutiveWorkSeconds = 0;
    currentMultiplier = 1.0;
    updateGrowthUI();
}

// ========================
// タイマー・UI更新ロジック
// ========================

function setProgress(percent) {
    const offset = circumference - (percent / 100) * circumference;
    circle.style.strokeDashoffset = offset;
}

function updateTimeText() {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    timeText.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function updateCircleColor() {
    if (currentPhase === 'work') {
        circle.style.stroke = workColor;
        timeText.style.color = workColor;
        timeText.style.textShadow = `0 2px 10px ${workColor}4d`;
    } else {
        circle.style.stroke = restColor;
        timeText.style.color = restColor;
        timeText.style.textShadow = `0 2px 10px ${restColor}4d`;
    }
}

function applyParsedSettings(settings) {
    if (settings.workColor) workColor = settings.workColor;
    if (settings.restColor) restColor = settings.restColor;
    if (settings.titleColor) titleColor = settings.titleColor;
    if (settings.userLevel) userLevel = settings.userLevel;
    if (settings.totalExp) totalExp = settings.totalExp;
    if (settings.bgImagePath) {
        if (isElectron) {
            bgImagePath = path.basename(settings.bgImagePath);
        } else {
            bgImagePath = settings.bgImagePath;
        }
    }
    if (settings.bgOpacity !== undefined) {
        bgOpacity = settings.bgOpacity;
    }
}

// 設定のロード
function loadSettings() {
    if (isElectron) {
        try {
            if (fs.existsSync(settingsFilePath)) {
                const data = fs.readFileSync(settingsFilePath, 'utf8');
                const settings = JSON.parse(data);
                applyParsedSettings(settings);
            }
        } catch (err) {
            console.error('設定の読み込みに失敗しました:', err);
        }
    } else {
        const data = localStorage.getItem('timer_settings');
        if (data) {
            try {
                const settings = JSON.parse(data);
                applyParsedSettings(settings);
            } catch (err) {
                console.error('設定の読み込みに失敗しました:', err);
            }
        }
    }
    
    workColorPicker.value = workColor;
    restColorPicker.value = restColor;
    titleColorPicker.value = titleColor;
    bgOpacitySlider.value = bgOpacity;
    
    document.documentElement.style.setProperty('--title-color', titleColor);
    
    applyBackgroundImage();
    updateCircleColor();
    updateGrowthUI();
}

// 設定の保存
function saveSettings() {
    const settings = {
        workColor: workColor,
        restColor: restColor,
        titleColor: titleColor,
        bgImagePath: bgImagePath,
        bgOpacity: bgOpacity,
        userLevel: userLevel,
        totalExp: totalExp
    };

    if (isElectron && settingsFilePath) {
        try {
            fs.writeFileSync(settingsFilePath, JSON.stringify(settings, null, 2), 'utf8');
        } catch (err) {
            console.error('設定の保存に失敗しました:', err);
        }
    } else {
        localStorage.setItem('timer_settings', JSON.stringify(settings));
    }
}

// 背景画像の適用
function applyBackgroundImage() {
    if (isElectron) {
        if (!bgImagePath || !userDataPath) {
            bgLayer.style.backgroundImage = 'none';
            return;
        }
        try {
            const absolutePath = path.join(userDataPath, path.basename(bgImagePath));
            if (!fs.existsSync(absolutePath)) {
                bgLayer.style.backgroundImage = 'none';
                return;
            }
            const ext = path.extname(absolutePath).slice(1).toLowerCase() || 'png';
            const mimeType = ext === 'jpg' ? 'jpeg' : ext;
            const base64Data = fs.readFileSync(absolutePath).toString('base64');
            bgLayer.style.backgroundImage = `url("data:image/${mimeType};base64,${base64Data}")`;
            bgLayer.style.opacity = bgOpacity;
        } catch (err) {
            console.error("画像の適用に失敗しました:", err);
            bgLayer.style.backgroundImage = 'none';
        }
    } else {
        const base64Data = localStorage.getItem('bgImageData');
        if (base64Data && bgImagePath === 'local_base64') {
            bgLayer.style.backgroundImage = `url("${base64Data}")`;
            bgLayer.style.opacity = bgOpacity;
        } else {
            bgLayer.style.backgroundImage = 'none';
        }
    }
}

// スニップ画像の保存ユーティリティ
function saveSnip(dataUrl, prefix) {
    if (!isElectron) return;
    
    const snipsDir = path.join(__dirname, 'snips');
    if (!fs.existsSync(snipsDir)) {
        fs.mkdirSync(snipsDir);
    }
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, "");
    // YYYYMMDD_HHMMSS 形式のタイムスタンプを作成
    const now = new Date();
    const ts = now.getFullYear() +
               String(now.getMonth() + 1).padStart(2, '0') +
               String(now.getDate()).padStart(2, '0') + "_" +
               String(now.getHours()).padStart(2, '0') +
               String(now.getMinutes()).padStart(2, '0') +
               String(now.getSeconds()).padStart(2, '0');
               
    const filePath = path.join(snipsDir, `${prefix}_${ts}.png`);
    try {
        fs.writeFileSync(filePath, base64Data, 'base64');
    } catch (err) {
        console.error("スニップ画像の保存に失敗しました:", err);
    }
}

async function startTimer() {
    if (intervalId) {
        clearInterval(intervalId);
    }

    // 新規スタート時のみスニッピングツールを起動 (PC版のみ)
    if (!isRunning && currentSet === 1) {
        if (isElectron) {
            // 少しUIが落ち着くのを待ってから（非同期で）スニップ画面を開く
            const croppedDataUrl = await ipcRenderer.invoke('start-snip');
            if (croppedDataUrl) {
                startSnipDataUrl = croppedDataUrl;
                startTaskImg.src = croppedDataUrl;
                taskImageContainer.classList.remove('hidden');
            } else {
                taskImageContainer.classList.add('hidden');
                startSnipDataUrl = null;
            }
        }
    }

    const workMinutes = parseInt(workTimeInput.value) || 25;
    const restMinutes = parseInt(restTimeInput.value) || 5;
    totalSets = parseInt(setsInput.value) || 4;

    currentSet = 1;
    setIndicator.textContent = `1 / ${totalSets} セット`;
    currentPhase = 'work';
    totalTime = workMinutes * 60;
    timeLeft = totalTime;
    
    isRunning = true;
    isPaused = false;
    pauseBtn.textContent = '一時停止';
    timeText.style.fontSize = '48px';
    
    resetBonus();
    updateCircleColor();
    updateTimeText();
    setProgress(100);

    intervalId = setInterval(tick, 1000);
}

function tick() {
    if (isPaused) return;

    timeLeft--;

    if (currentPhase === 'work') {
        consecutiveWorkSeconds++;
        currentMultiplier = 1.0 + Math.floor(consecutiveWorkSeconds / 300) * 0.1;
        totalExp += 1 * currentMultiplier;
        checkLevelUp();
        updateGrowthUI();
    }

    if (timeLeft < 0) {
        if (currentPhase === 'work') {
            currentPhase = 'rest';
            const restMinutes = parseInt(restTimeInput.value) || 5;
            totalTime = restMinutes * 60;
            timeLeft = totalTime;
            resetBonus();
        } else {
            currentSet++;
            if (currentSet > totalSets) {
                finishTimer();
                return;
            } else {
                currentPhase = 'work';
                const workMinutes = parseInt(workTimeInput.value) || 25;
                totalTime = workMinutes * 60;
                timeLeft = totalTime;
                setIndicator.textContent = `${currentSet} / ${totalSets} セット`;
            }
        }
        updateCircleColor();
    }

    updateTimeText();
    const percent = (timeLeft / totalTime) * 100;
    setProgress(percent);
}

async function finishTimer() {
    clearInterval(intervalId);
    intervalId = null;
    isRunning = false;
    isPaused = false;
    
    timeText.textContent = '終了！';
    timeText.style.fontSize = '40px';
    timeText.style.color = '#2ed573';
    timeText.style.textShadow = '0 2px 10px rgba(46, 213, 115, 0.3)';
    setIndicator.textContent = '完了';
    setProgress(100);
    circle.style.stroke = '#2ed573';
    pauseBtn.textContent = '一時停止';
    
    resetBonus();
    saveSettings();
    
    if (isElectron) {
        // 終了時のスニップ撮影
        const endDataUrl = await ipcRenderer.invoke('start-snip');
        
        if (startSnipDataUrl && endDataUrl) {
            saveSnip(startSnipDataUrl, 'start');
            saveSnip(endDataUrl, 'end');
            alert('作業前後の画像を snips フォルダに保存しました！\nお疲れ様でした！');
        } else if (endDataUrl) {
            saveSnip(endDataUrl, 'end');
            alert('終了時の画像のみを snips フォルダに保存しました！');
        }
    } else {
        alert('お疲れ様でした！');
    }
    
    // 次回のタスクのために初期化
    startSnipDataUrl = null;
    taskImageContainer.classList.add('hidden');
}

function togglePause() {
    if (!isRunning) return;

    isPaused = !isPaused;
    if (isPaused) {
        pauseBtn.textContent = '再開';
        resetBonus();
    } else {
        pauseBtn.textContent = '一時停止';
    }
}

// ========================
// イベントリスナーの登録
// ========================

startBtn.addEventListener('click', startTimer);
pauseBtn.addEventListener('click', togglePause);

settingsOpenBtn.addEventListener('click', () => {
    settingsModal.classList.remove('hidden');
});

settingsCloseBtn.addEventListener('click', () => {
    settingsModal.classList.add('hidden');
    saveSettings();
});

bgUploadBtn.addEventListener('click', () => {
    bgUploadInput.value = '';
    bgUploadInput.click();
});

bgUploadInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) {
        const file = e.target.files[0];
        const reader = new FileReader();
        
        if (isElectron) {
            const originalName = file.name;
            const ext = path.extname(originalName) || '.png';
            const fileName = `background${ext}`;
            const targetPath = path.join(userDataPath, fileName);
            
            reader.onload = function(evt) {
                try {
                    const buffer = Buffer.from(evt.target.result);
                    fs.writeFileSync(targetPath, buffer);
                    bgImagePath = fileName;
                    applyBackgroundImage();
                } catch (err) {
                    console.error("画像の保存に失敗しました:", err);
                }
            };
            reader.readAsArrayBuffer(file);
        } else {
            reader.onload = function(evt) {
                try {
                    const base64Data = evt.target.result;
                    localStorage.setItem('bgImageData', base64Data);
                    bgImagePath = 'local_base64';
                    applyBackgroundImage();
                } catch (err) {
                    console.error("画像の保存に失敗しました:", err);
                }
            };
            reader.readAsDataURL(file);
        }
    }
});

bgOpacitySlider.addEventListener('input', (e) => {
    bgOpacity = parseFloat(e.target.value);
    bgLayer.style.opacity = bgOpacity;
});

titleColorPicker.addEventListener('input', (e) => {
    titleColor = e.target.value;
    document.documentElement.style.setProperty('--title-color', titleColor);
});

workColorPicker.addEventListener('input', (e) => {
    workColor = e.target.value;
    updateCircleColor();
});

restColorPicker.addEventListener('input', (e) => {
    restColor = e.target.value;
    updateCircleColor();
});

resetSettingsBtn.addEventListener('click', () => {
    workColor = '#e94560';
    restColor = '#4facfe';
    titleColor = '#00f2fe';
    bgImagePath = '';
    bgOpacity = 1.0;
    
    workColorPicker.value = workColor;
    restColorPicker.value = restColor;
    titleColorPicker.value = titleColor;
    bgOpacitySlider.value = bgOpacity;
    
    document.documentElement.style.setProperty('--title-color', titleColor);
    
    applyBackgroundImage();
    updateCircleColor();
});

window.addEventListener('beforeunload', () => {
    saveSettings();
});

// ========================
// アプリの初期化
// ========================
async function init() {
    if (isElectron) {
        userDataPath = await ipcRenderer.invoke('get-user-data-path');
        settingsFilePath = path.join(userDataPath, 'settings.json');
    }
    loadSettings();
}

init();
