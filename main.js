/**
 * KunKun ASCII 字符动画播放器 - 核心逻辑
 * 功能：帧播放、音画同步、14 种主题、调色盘、变速、缩放、
 *       镜像、倒放、派对、故障、弹幕、5 种字符集（含预缓存）
 */

// ========================================
// 状态管理
// ========================================
const state = {
    frames: [],
    totalFrames: 1772,
    currentFrame: 0,
    isPlaying: false,
    isLoaded: false,
    currentTheme: 'classic-green',
    audio: null,
    lastFrameTime: 0,
    animationId: null,
    loop: true,
    speed: 1,
    zoom: 1,
    mirror: false,
    reverse: false,
    partyMode: false,
    partyInterval: null,
    glitchMode: false,
    charset: 'normal',
    helpOpen: false,
    danmakuOn: true,
    // 帧缓存：{ charset: [转换后的帧数组] }
    frameCache: {},
    getDelay(frameIndex) {
        const base = (frameIndex % 30 === 0) ? 43 : 33;
        return base / this.speed;
    }
};

// ========================================
// 字符映射表
// ========================================
const charMaps = {
    normal: null,
    blocks: (() => {
        const map = {};
        const light = ' .,:;';
        const medium = "'-_+~";
        const dense = '=!#@%';
        for (let i = 32; i < 127; i++) {
            const c = String.fromCharCode(i);
            if (c === ' ') { map[c] = ' '; continue; }
            if (light.includes(c)) map[c] = '░';
            else if (medium.includes(c)) map[c] = '▒';
            else if (dense.includes(c)) map[c] = '█';
            else map[c] = '▓';
        }
        return map;
    })(),
    braille: (() => {
        const map = {};
        const bc = ' ⠁⠂⠃⠄⠅⠆⠇⠈⠉⠊⠋⠌⠍⠎⠏⠐⠑⠒⠓⠔⠕⠖⠗⠘⠙⠚⠛⠜⠝⠞⠟⠠⠡⠢⠣⠤⠥⠦⠧⠨⠩⠪⠫⠬⠭⠮⠯⠰⠱⠲⠳⠴⠵⠶⠷⠸⠹⠺⠻⠼⠽⠾⠿';
        for (let i = 32; i < 127; i++) {
            const idx = Math.floor(((i - 32) / 94) * (bc.length - 1));
            map[String.fromCharCode(i)] = bc[idx] || bc[0];
        }
        map[' '] = ' ';
        return map;
    })(),
    dots: (() => {
        const map = {};
        const d = ' ·∙•●';
        for (let i = 32; i < 127; i++) {
            const c = String.fromCharCode(i);
            if (c === ' ') { map[c] = ' '; continue; }
            const density = (i - 32) / 94;
            map[c] = d[Math.min(Math.floor(density * (d.length - 1)) + 1, d.length - 1)];
        }
        return map;
    })(),
    emoji: (() => {
        // 简单版 emoji 映射 — 使用单个字符宽度的符号提高性能
        const map = {};
        map[' '] = ' ';
        // 按密度分 4 级，每级用固定字符避免随机导致的抖动
        const levels = ['·', '○', '◆', '★'];
        for (let i = 33; i < 127; i++) {
            const c = String.fromCharCode(i);
            const density = (i - 33) / 93;
            if (density < 0.25) map[c] = levels[0];
            else if (density < 0.5) map[c] = levels[1];
            else if (density < 0.75) map[c] = levels[2];
            else map[c] = levels[3];
        }
        return map;
    })(),
};

// 故障字符
const glitchChars = '!@#$%^&*<>?|/\\░▒▓█▄▀▐▌╔╗╚╝═║';

function remapText(text, charset) {
    if (charset === 'normal') return text;
    const map = charMaps[charset];
    if (!map) return text;
    let result = '';
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        result += (c === '\n' || c === '\r') ? c : (map[c] || c);
    }
    return result;
}

// 预缓存某字符集的所有帧
function buildCharsetCache(charset) {
    if (charset === 'normal' || state.frameCache[charset]) return;
    showToast(`⏳ 正在转换字符集...`);
    // 用 setTimeout 让 toast 先显示
    setTimeout(() => {
        const cached = new Array(state.frames.length);
        for (let i = 0; i < state.frames.length; i++) {
            cached[i] = remapText(state.frames[i], charset);
        }
        state.frameCache[charset] = cached;
        showToast(`✅ 字符集缓存完成！`);
        // 立即刷新当前帧
        renderFrame(state.currentFrame);
    }, 50);
}

// 应用故障效果（只在渲染时随机替换几个字符）
function applyGlitch(text) {
    if (!state.glitchMode) return text;
    const chars = text.split('');
    const count = Math.floor(chars.length * 0.02);
    for (let i = 0; i < count; i++) {
        const pos = Math.floor(Math.random() * chars.length);
        if (chars[pos] !== '\n' && chars[pos] !== '\r') {
            chars[pos] = glitchChars[Math.floor(Math.random() * glitchChars.length)];
        }
    }
    return chars.join('');
}

// ========================================
// DOM 元素
// ========================================
const dom = {
    bootScreen: document.getElementById('boot-screen'),
    bootLoading: document.getElementById('boot-loading'),
    bootPrompt: document.getElementById('boot-prompt'),
    bootThemeBar: document.getElementById('boot-theme-bar'),
    loadingBar: document.getElementById('loading-bar'),
    loadingText: document.getElementById('loading-text'),
    player: document.getElementById('player'),
    asciiDisplay: document.getElementById('ascii-display'),
    btnPlay: document.getElementById('btn-play'),
    btnRestart: document.getElementById('btn-restart'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    progressContainer: document.getElementById('progress-container'),
    progressBar: document.getElementById('progress-bar'),
    timeDisplay: document.getElementById('time-display'),
    frameDisplay: document.getElementById('frame-display'),
    themeToggle: document.getElementById('theme-toggle'),
    themeDropdown: document.getElementById('theme-dropdown'),
    customColor: document.getElementById('custom-color'),
    speedSlider: document.getElementById('speed-slider'),
    speedValue: document.getElementById('speed-value'),
    zoomSlider: document.getElementById('zoom-slider'),
    zoomValue: document.getElementById('zoom-value'),
    btnMirror: document.getElementById('btn-mirror'),
    btnReverse: document.getElementById('btn-reverse'),
    btnParty: document.getElementById('btn-party'),
    btnGlitch: document.getElementById('btn-glitch'),
    btnCopy: document.getElementById('btn-copy'),
    btnHelp: document.getElementById('btn-help'),
    helpPanel: document.getElementById('help-panel'),
    partyParticles: document.getElementById('party-particles'),
    toast: document.getElementById('toast'),
    // 弹幕
    danmakuLayer: document.getElementById('danmaku-layer'),
    danmakuInput: document.getElementById('danmaku-input'),
    btnDanmakuSend: document.getElementById('btn-danmaku-send'),
    btnDanmakuToggle: document.getElementById('btn-danmaku-toggle'),
    // 分享
    shareModal: document.getElementById('share-modal'),
    shareMessage: document.getElementById('share-message'),
    sharePreview: document.getElementById('share-preview'),
    btnShareCopy: document.getElementById('btn-share-copy'),
    btnShareClose: document.getElementById('btn-share-close'),
    welcomeBanner: document.getElementById('welcome-banner'),
    welcomeText: document.getElementById('welcome-text'),
};

// ========================================
// Toast 通知
// ========================================
let toastTimer = null;
function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 1800);
}

// ========================================
// 主题系统
// ========================================
function setTheme(themeName) {
    state.currentTheme = themeName;
    document.body.setAttribute('data-theme', themeName);
    document.querySelectorAll('.theme-option').forEach(btn =>
        btn.classList.toggle('active', btn.dataset.theme === themeName));
    document.querySelectorAll('.boot-theme-btn').forEach(btn =>
        btn.classList.toggle('active', btn.dataset.theme === themeName));
}

function applyCustomColor(color) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    document.body.setAttribute('data-theme', 'custom');
    const s = document.body.style;
    s.setProperty('--text-primary', color);
    s.setProperty('--text-glow', `rgba(${r},${g},${b},0.6)`);
    s.setProperty('--text-dim', color);
    s.setProperty('--accent', color);
    s.setProperty('--accent-glow', `0 0 10px rgba(${r},${g},${b},0.5), 0 0 20px rgba(${r},${g},${b},0.2)`);
    s.setProperty('--controls-border', `rgba(${r},${g},${b},0.15)`);
    s.setProperty('--progress-fill', color);
    document.querySelectorAll('.theme-option,.boot-theme-btn').forEach(b => b.classList.remove('active'));
    state.currentTheme = 'custom';
    showToast(`🎨 自定义颜色: ${color}`);
}

// ========================================
// 数据加载
// ========================================
async function loadFrames() {
    try {
        const response = await fetch('frames/frames.json.gz');
        const contentLength = +response.headers.get('Content-Length') || 2900000;
        // 读取压缩数据并显示下载进度
        const reader = response.body.getReader();
        let receivedLength = 0;
        const compressedChunks = [];
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            compressedChunks.push(value);
            receivedLength += value.length;
            const progress = Math.min((receivedLength / contentLength) * 100, 95);
            dom.loadingBar.style.width = progress + '%';
            dom.loadingText.textContent = `正在加载帧数据... ${Math.round(progress)}%`;
        }
        dom.loadingBar.style.width = '96%';
        dom.loadingText.textContent = '正在解压帧数据...';
        // 将下载的块合并为一个完整的压缩数据流
        const compressedBlob = new Blob(compressedChunks);
        // 使用浏览器原生 DecompressionStream 解压 gzip
        const decompressedStream = compressedBlob.stream().pipeThrough(new DecompressionStream('gzip'));
        const decompressedText = await new Response(decompressedStream).text();
        dom.loadingBar.style.width = '100%';
        dom.loadingText.textContent = '正在解析帧数据...';
        state.frames = JSON.parse(decompressedText);
        state.totalFrames = state.frames.length;
        state.isLoaded = true;
        dom.loadingText.textContent = `加载完成! ${state.totalFrames} 帧`;
        state.audio = new Audio('audio/chicken_music.mp3');
        state.audio.preload = 'auto';
        setTimeout(() => {
            dom.bootLoading.style.display = 'none';
            dom.bootPrompt.style.display = 'block';
            dom.bootThemeBar.style.display = 'grid';
        }, 500);
    } catch (err) {
        dom.loadingText.textContent = `加载失败: ${err.message}`;
    }
}

// ========================================
// 帧渲染（从缓存取或直接用原始帧）
// ========================================
function renderFrame(index) {
    if (index < 0 || index >= state.frames.length) return;
    let text;
    if (state.charset !== 'normal' && state.frameCache[state.charset]) {
        text = state.frameCache[state.charset][index];
    } else if (state.charset !== 'normal') {
        text = remapText(state.frames[index], state.charset);
    } else {
        text = state.frames[index];
    }
    text = applyGlitch(text);
    dom.asciiDisplay.textContent = text;
    // 弹幕预设检查
    checkPresetDanmaku(index);
}

// ========================================
// 播放控制
// ========================================
function play() {
    if (!state.isLoaded || state.isPlaying) return;
    if (state.currentFrame >= state.totalFrames) state.currentFrame = 0;
    if (state.reverse && state.currentFrame <= 0) state.currentFrame = state.totalFrames - 1;
    state.isPlaying = true;
    dom.btnPlay.textContent = '⏸';
    if (state.audio && !state.reverse) {
        state.audio.playbackRate = state.speed;
        state.audio.currentTime = getAudioTimeForFrame(state.currentFrame);
        state.audio.play().catch(() => { });
    }
    state.lastFrameTime = performance.now();
    state.animationId = requestAnimationFrame(gameLoop);
}

function pause() {
    state.isPlaying = false;
    dom.btnPlay.textContent = '▶';
    if (state.audio) state.audio.pause();
    if (state.animationId) { cancelAnimationFrame(state.animationId); state.animationId = null; }
}

function restart() {
    pause();
    state.currentFrame = state.reverse ? state.totalFrames - 1 : 0;
    if (state.audio) state.audio.currentTime = 0;
    presetDanmakuIdx = 0;
    renderFrame(state.currentFrame);
    updateUI();
    play();
}

function togglePlay() { state.isPlaying ? pause() : play(); }

// ========================================
// 动画循环
// ========================================
function gameLoop(timestamp) {
    if (!state.isPlaying) return;
    const delay = state.getDelay(state.currentFrame);
    const elapsed = timestamp - state.lastFrameTime;
    if (elapsed >= delay) {
        renderFrame(state.currentFrame);
        updateUI();
        if (state.reverse) {
            state.currentFrame--;
            if (state.currentFrame < 0) {
                if (state.loop) { state.currentFrame = state.totalFrames - 1; }
                else { pause(); return; }
            }
        } else {
            state.currentFrame++;
            if (state.currentFrame >= state.totalFrames) {
                if (state.loop) {
                    state.currentFrame = 0;
                    presetDanmakuIdx = 0;
                    if (state.audio) { state.audio.currentTime = 0; state.audio.play().catch(() => { }); }
                } else { pause(); return; }
            }
        }
        state.lastFrameTime = timestamp - (elapsed % delay);
    }
    state.animationId = requestAnimationFrame(gameLoop);
}

// ========================================
// UI 更新
// ========================================
function updateUI() {
    const progress = (state.currentFrame / state.totalFrames) * 100;
    dom.progressBar.style.width = progress + '%';
    dom.frameDisplay.textContent = `帧: ${state.currentFrame}/${state.totalFrames}`;
    const ct = getAudioTimeForFrame(state.currentFrame);
    const tt = getAudioTimeForFrame(state.totalFrames);
    dom.timeDisplay.textContent = `${formatTime(ct)} / ${formatTime(tt)}`;
}

function getAudioTimeForFrame(fi) {
    if (fi <= 0) return 0;
    if (fi >= 1772) return 59.3;
    const f30 = Math.floor(fi / 30);
    const rem = fi % 30;
    return (f30 * 1000 + (rem === 0 ? 0 : 43 + (rem - 1) * 33)) / 1000;
}

function formatTime(s) {
    return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
}

function seekToPosition(e) {
    const rect = dom.progressContainer.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    state.currentFrame = Math.floor(ratio * state.totalFrames);
    renderFrame(state.currentFrame);
    updateUI();
    if (state.audio) state.audio.currentTime = getAudioTimeForFrame(state.currentFrame);
}

// ========================================
// 趣味功能
// ========================================
function setSpeed(speed) {
    state.speed = speed;
    dom.speedValue.textContent = speed + 'x';
    dom.speedSlider.value = speed;
    if (state.audio && state.isPlaying && !state.reverse) state.audio.playbackRate = speed;
}

function setZoom(zoom) {
    state.zoom = zoom;
    dom.zoomValue.textContent = zoom.toFixed(1) + 'x';
    dom.zoomSlider.value = zoom;
    dom.asciiDisplay.style.fontSize = (0.95 * zoom) + 'vw';
}

function toggleMirror() {
    state.mirror = !state.mirror;
    dom.player.classList.toggle('mirror-mode', state.mirror);
    dom.btnMirror.classList.toggle('active', state.mirror);
    showToast(state.mirror ? '🪞 镜像 ON' : '🪞 镜像 OFF');
}

function toggleReverse() {
    state.reverse = !state.reverse;
    dom.btnReverse.classList.toggle('active', state.reverse);
    if (state.reverse && state.audio) state.audio.pause();
    else if (!state.reverse && state.isPlaying && state.audio) {
        state.audio.currentTime = getAudioTimeForFrame(state.currentFrame);
        state.audio.playbackRate = state.speed;
        state.audio.play().catch(() => { });
    }
    showToast(state.reverse ? '⏪ 倒放 ON' : '⏩ 正常播放');
}

function toggleGlitch() {
    state.glitchMode = !state.glitchMode;
    dom.player.classList.toggle('glitch-mode', state.glitchMode);
    dom.btnGlitch.classList.toggle('active', state.glitchMode);
    showToast(state.glitchMode ? '👾 故障 ON' : '👾 故障 OFF');
}

// 派对模式
const partyEmojis = ['🎉', '🎊', '✨', '🌟', '💫', '🔥', '🎵', '🎶', '💃', '🕺', '🐔', '🐤'];
const themeList = ['classic-green', 'amber', 'ice-blue', 'matrix-purple', 'rainbow', 'neon-random',
    'lava', 'cyberpunk', 'hacker', 'ocean', 'sakura', 'thunder', 'frost', 'vaporwave'];
let partyThemeIdx = 0;

function toggleParty() {
    state.partyMode = !state.partyMode;
    dom.player.classList.toggle('party-mode', state.partyMode);
    dom.btnParty.classList.toggle('active', state.partyMode);
    if (state.partyMode) {
        showToast('🎉 派对模式！！！');
        state.partyInterval = setInterval(() => {
            partyThemeIdx = (partyThemeIdx + 1) % themeList.length;
            setTheme(themeList[partyThemeIdx]);
        }, 500);
        spawnParticles();
    } else {
        showToast('🎉 派对结束');
        clearInterval(state.partyInterval);
        state.partyInterval = null;
        dom.partyParticles.innerHTML = '';
    }
}

function spawnParticles() {
    if (!state.partyMode) return;
    for (let i = 0; i < 3; i++) {
        const el = document.createElement('div');
        el.className = 'party-particle';
        el.textContent = partyEmojis[Math.floor(Math.random() * partyEmojis.length)];
        el.style.left = Math.random() * 100 + 'vw';
        el.style.animationDuration = (2 + Math.random() * 3) + 's';
        el.style.fontSize = (14 + Math.random() * 20) + 'px';
        dom.partyParticles.appendChild(el);
        el.addEventListener('animationend', () => el.remove());
    }
    setTimeout(spawnParticles, 300);
}

// 字符集（带预缓存）
function setCharset(charset) {
    state.charset = charset;
    document.querySelectorAll('.charset-btn').forEach(btn =>
        btn.classList.toggle('active', btn.dataset.charset === charset));
    if (charset !== 'normal' && state.isLoaded) {
        buildCharsetCache(charset);
    } else if (state.isLoaded) {
        renderFrame(state.currentFrame);
    }
    const names = { normal: '默认', blocks: '方块', braille: '盲文', dots: '点阵', emoji: '符号' };
    showToast(`字符集: ${names[charset]}`);
}

async function copyCurrentFrame() {
    if (!state.isLoaded) return;
    try {
        await navigator.clipboard.writeText(state.frames[state.currentFrame]);
        showToast('📋 已复制！');
    } catch {
        const ta = document.createElement('textarea');
        ta.value = state.frames[state.currentFrame];
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
        showToast('📋 已复制！');
    }
}

function toggleHelp() {
    state.helpOpen = !state.helpOpen;
    dom.helpPanel.classList.toggle('open', state.helpOpen);
}

// ========================================
// 弹幕系统（B 站风格）
// ========================================
const danmakuColors = [
    '#fff', '#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff',
    '#ff6fff', '#00ffcc', '#ffaa00', '#ff3864', '#a8d8ea'
];

// 预设弹幕 — 这些会以高亮样式突出显示
const presetDanmaku = [
    { frame: 20, text: '来了来了来了！！！' },
    { frame: 50, text: '前方高能预警 ⚠️' },
    { frame: 100, text: '开始了开始了！' },
    { frame: 150, text: '这动作太帅了吧 ✨' },
    { frame: 200, text: '哈哈哈哈哈哈哈' },
    { frame: 260, text: '太强了太强了' },
    { frame: 320, text: '这也太丝滑了' },
    { frame: 400, text: 'full combo！💯' },
    { frame: 480, text: '已👍已投币已收藏' },
    { frame: 550, text: '暴风吸入！！！' },
    { frame: 620, text: '哈哈哈哈停不下来' },
    { frame: 700, text: '这段绝了 🔥🔥🔥' },
    { frame: 780, text: '我已经看了 10 遍了' },
    { frame: 850, text: '太有才了吧' },
    { frame: 930, text: '请问哪里可以学？' },
    { frame: 1000, text: '🎉 1000 帧达成！' },
    { frame: 1080, text: '一帧都不想错过' },
    { frame: 1160, text: '这就是艺术的力量' },
    { frame: 1240, text: '前方核能 ☢️' },
    { frame: 1320, text: '太顶了！！！' },
    { frame: 1400, text: '快要结束了不要啊' },
    { frame: 1500, text: '还有还有！别走！' },
    { frame: 1600, text: '开启下一轮！🔁' },
    { frame: 1700, text: '经典永不过时' },
    { frame: 1750, text: '循环播放の快乐' },
];

// 路人/氛围弹幕池 — 随机发射营造 B 站氛围
const atmosphereDanmaku = [
    '哈哈哈哈哈', '6666666', '太强了', '笑死',
    'awsl', '好家伙', '绝了', '什么水平',
    '爷青回', '泪目', '草', 'hhhhh',
    '太真实了', '我裂开了', '可以可以',
    '顶', '卧槽', '妙啊', '秀',
    '确实', '离谱', '太离谱了', '这谁顶得住',
    '蚌埠住了', '绷不住了', '真的假的',
    '啊这', '？？？', '冲冲冲', '加油',
    '有内味了', '整挺好', '好活', '你会玩',
    '不是吧', '下次一定', '标记一下', 'doge',
    '哈哈哈绝了', '太可以了', '建议循环',
    '前排', '来晚了', '我来了', 'nice',
    '优雅', '心疼我的手机', '开始加速了',
    '合 理', '太搞了', '笑不活了',
];

let presetDanmakuIdx = 0;
let danmakuTrack = 0;
const DANMAKU_TRACKS = 12;
let atmosphereTimer = null;

/**
 * 发射弹幕
 * @param {string} text 弹幕文本
 * @param {string} color 颜色
 * @param {string} type 类型: 'normal' | 'highlight' | 'atmosphere' | 'top-fixed'
 */
function fireDanmaku(text, color, type = 'normal') {
    if (!state.danmakuOn || !dom.danmakuLayer) return;
    const el = document.createElement('div');
    el.className = 'danmaku-item';
    if (type !== 'normal') el.classList.add(type);
    el.textContent = text;

    if (type === 'top-fixed') {
        // 顶部固定弹幕
        const topPos = 40 + Math.random() * 60;
        el.style.top = topPos + 'px';
        el.style.color = color || '#ffd700';
        dom.danmakuLayer.appendChild(el);
        el.addEventListener('animationend', () => el.remove());
        return;
    }

    el.style.color = color || danmakuColors[Math.floor(Math.random() * danmakuColors.length)];

    // 分配轨道
    const layerH = dom.danmakuLayer.clientHeight || 500;
    const trackH = layerH / DANMAKU_TRACKS;
    el.style.top = (danmakuTrack * trackH + 4) + 'px';
    danmakuTrack = (danmakuTrack + 1) % DANMAKU_TRACKS;

    el.style.right = '-400px';

    // 不同类型不同速度
    if (type === 'highlight') {
        el.style.animationDuration = (8 + Math.random() * 2) + 's'; // 慢一点，让人看清
    } else if (type === 'atmosphere') {
        el.style.animationDuration = (4 + Math.random() * 4) + 's'; // 变化大
    } else {
        el.style.animationDuration = (5 + Math.random() * 3) + 's';
    }

    dom.danmakuLayer.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
}

function sendUserDanmaku() {
    const text = dom.danmakuInput.value.trim();
    if (!text) return;
    fireDanmaku(text, '#fff', 'normal');
    dom.danmakuInput.value = '';
    dom.danmakuInput.blur();
    showToast('💬 弹幕已发送！');
}

function toggleDanmaku() {
    state.danmakuOn = !state.danmakuOn;
    dom.player.classList.toggle('danmaku-hidden', !state.danmakuOn);
    if (dom.btnDanmakuToggle) dom.btnDanmakuToggle.classList.toggle('active', state.danmakuOn);

    if (state.danmakuOn) {
        startAtmosphereDanmaku();
        showToast('💬 弹幕 ON');
    } else {
        stopAtmosphereDanmaku();
        showToast('💬 弹幕 OFF');
    }
}

// 预设弹幕检查 — 以高亮形式发射
function checkPresetDanmaku(frameIndex) {
    while (presetDanmakuIdx < presetDanmaku.length && presetDanmaku[presetDanmakuIdx].frame <= frameIndex) {
        fireDanmaku(presetDanmaku[presetDanmakuIdx].text, '#ffd700', 'highlight');
        presetDanmakuIdx++;
    }
    if (frameIndex < 10) presetDanmakuIdx = 0;
}

// 路人氛围弹幕 — 定时随机发射
function startAtmosphereDanmaku() {
    if (atmosphereTimer) return;
    atmosphereTimer = setInterval(() => {
        if (!state.isPlaying || !state.danmakuOn) return;
        // 每 0.6 秒发 1~2 条路人弹幕
        const count = Math.random() > 0.5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
            const text = atmosphereDanmaku[Math.floor(Math.random() * atmosphereDanmaku.length)];
            const color = danmakuColors[Math.floor(Math.random() * danmakuColors.length)];
            fireDanmaku(text, color, 'atmosphere');
        }
    }, 600);
}

function stopAtmosphereDanmaku() {
    clearInterval(atmosphereTimer);
    atmosphereTimer = null;
}

// ========================================
// 分享系统
// ========================================
function openShareModal() {
    dom.shareModal.classList.add('open');
    dom.shareMessage.value = '';
    dom.sharePreview.textContent = '';
    dom.shareMessage.focus();
}

function closeShareModal() {
    dom.shareModal.classList.remove('open');
}

function generateShareUrl() {
    const msg = dom.shareMessage.value.trim();
    if (!msg) {
        dom.sharePreview.textContent = '请先输入一句话~';
        return null;
    }
    const encoded = btoa(unescape(encodeURIComponent(msg)));
    const base = window.location.origin + window.location.pathname;
    return `${base}?msg=${encoded}`;
}

async function copyShareUrl() {
    const url = generateShareUrl();
    if (!url) return;
    try {
        await navigator.clipboard.writeText(url);
        showToast('🔗 分享链接已复制！');
        closeShareModal();
    } catch {
        dom.sharePreview.textContent = url;
        showToast('请手动复制上方链接');
    }
}

// 检查 URL 参数中的分享消息
function checkShareMessage() {
    const params = new URLSearchParams(window.location.search);
    const msgParam = params.get('msg');
    if (msgParam) {
        try {
            const decoded = decodeURIComponent(escape(atob(msgParam)));
            state.shareMessage = decoded;
            return decoded;
        } catch { return null; }
    }
    return null;
}

// 显示欢迎弹幕
function showWelcomeBanner(msg) {
    if (!msg || !dom.welcomeBanner) return;
    dom.welcomeText.textContent = `💬 ${msg}`;
    dom.welcomeBanner.style.display = 'block';
    // 10 秒后淡出
    setTimeout(() => {
        dom.welcomeBanner.style.transition = 'opacity 1s';
        dom.welcomeBanner.style.opacity = '0';
        setTimeout(() => { dom.welcomeBanner.style.display = 'none'; }, 1000);
    }, 10000);
    // 同时以弹幕形式多次发射
    setTimeout(() => fireDanmaku(msg, '#ffd700'), 1000);
    setTimeout(() => fireDanmaku(msg, '#ffd700'), 4000);
    setTimeout(() => fireDanmaku(msg, '#ffd700'), 8000);
}

// ========================================
// 初始化
// ========================================
function init() {
    setTheme('classic-green');
    loadFrames();

    // 检查分享消息
    checkShareMessage();

    // 键盘事件
    document.addEventListener('keydown', (e) => {
        if (document.activeElement === dom.danmakuInput || document.activeElement === dom.shareMessage) {
            if (e.key === 'Enter') {
                if (document.activeElement === dom.danmakuInput) sendUserDanmaku();
                e.preventDefault();
            }
            if (e.key === 'Escape') { document.activeElement.blur(); closeShareModal(); }
            return;
        }

        if (state.helpOpen) { toggleHelp(); e.preventDefault(); return; }

        // 启动界面
        if (dom.bootScreen.style.display !== 'none' && state.isLoaded) {
            if (e.key === 'y' || e.key === 'Y') enterPlayer(true);
            else if (e.key === 'n' || e.key === 'N' || e.key === 'Enter') enterPlayer(false);
            return;
        }

        // 播放器
        if (dom.player.style.display !== 'none') {
            switch (e.key) {
                case ' ': case 'k': e.preventDefault(); togglePlay(); break;
                case 'r': restart(); break;
                case 'f': toggleFullscreen(); break;
                case 'ArrowLeft':
                    e.preventDefault();
                    state.currentFrame = Math.max(0, state.currentFrame - 30);
                    renderFrame(state.currentFrame); updateUI();
                    if (state.audio) state.audio.currentTime = getAudioTimeForFrame(state.currentFrame);
                    break;
                case 'ArrowRight':
                    e.preventDefault();
                    state.currentFrame = Math.min(state.totalFrames - 1, state.currentFrame + 30);
                    renderFrame(state.currentFrame); updateUI();
                    if (state.audio) state.audio.currentTime = getAudioTimeForFrame(state.currentFrame);
                    break;
                case 'm': toggleMirror(); break;
                case 'b': toggleReverse(); break;
                case 'p': toggleParty(); break;
                case 'g': toggleGlitch(); break;
                case 'd': toggleDanmaku(); break;
                case 'c': copyCurrentFrame(); break;
                case 'h': toggleHelp(); break;
                case '[': setSpeed(Math.max(0.25, state.speed - 0.25)); showToast(`速度: ${state.speed}x`); break;
                case ']': setSpeed(Math.min(3, state.speed + 0.25)); showToast(`速度: ${state.speed}x`); break;
                case '-': setZoom(Math.max(0.3, state.zoom - 0.1)); showToast(`缩放: ${state.zoom.toFixed(1)}x`); break;
                case '=': setZoom(Math.min(2.5, state.zoom + 0.1)); showToast(`缩放: ${state.zoom.toFixed(1)}x`); break;
                case '1': setCharset('normal'); break;
                case '2': setCharset('blocks'); break;
                case '3': setCharset('braille'); break;
                case '4': setCharset('dots'); break;
                case '5': setCharset('emoji'); break;
                case 'Enter': dom.danmakuInput.focus(); e.preventDefault(); break;
            }
        }
    });

    // 播放控制
    dom.btnPlay.addEventListener('click', togglePlay);
    dom.btnRestart.addEventListener('click', restart);
    dom.btnFullscreen.addEventListener('click', toggleFullscreen);
    dom.progressContainer.addEventListener('click', seekToPosition);

    // 主题
    dom.themeToggle.addEventListener('click', (e) => {
        e.stopPropagation(); dom.themeDropdown.classList.toggle('open');
    });
    document.querySelectorAll('.theme-option').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            // 清除自定义 CSS 变量
            ['--text-primary', '--text-glow', '--text-dim', '--accent', '--accent-glow', '--controls-border', '--progress-fill']
                .forEach(p => document.body.style.removeProperty(p));
            setTheme(btn.dataset.theme);
            dom.themeDropdown.classList.remove('open');
        });
    });
    document.querySelectorAll('.boot-theme-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); setTheme(btn.dataset.theme); });
    });
    document.addEventListener('click', () => dom.themeDropdown.classList.remove('open'));
    dom.bootPrompt.addEventListener('click', () => enterPlayer(false));

    // 调色盘
    dom.customColor.addEventListener('input', (e) => applyCustomColor(e.target.value));
    dom.customColor.addEventListener('click', (e) => e.stopPropagation());

    // 趣味功能
    dom.speedSlider.addEventListener('input', (e) => setSpeed(parseFloat(e.target.value)));
    dom.zoomSlider.addEventListener('input', (e) => setZoom(parseFloat(e.target.value)));
    dom.btnMirror.addEventListener('click', toggleMirror);
    dom.btnReverse.addEventListener('click', toggleReverse);
    dom.btnParty.addEventListener('click', toggleParty);
    dom.btnGlitch.addEventListener('click', toggleGlitch);
    dom.btnCopy.addEventListener('click', copyCurrentFrame);
    dom.btnHelp.addEventListener('click', toggleHelp);
    document.querySelectorAll('.charset-btn').forEach(btn => {
        btn.addEventListener('click', () => setCharset(btn.dataset.charset));
    });

    // 弹幕
    dom.btnDanmakuSend.addEventListener('click', sendUserDanmaku);
    if (dom.btnDanmakuToggle) dom.btnDanmakuToggle.addEventListener('click', toggleDanmaku);

    // 分享
    const btnShare = document.getElementById('btn-share');
    if (btnShare) btnShare.addEventListener('click', openShareModal);
    dom.shareMessage.addEventListener('input', () => {
        const url = generateShareUrl();
        dom.sharePreview.textContent = url || '';
    });
    dom.btnShareCopy.addEventListener('click', copyShareUrl);
    dom.btnShareClose.addEventListener('click', closeShareModal);
    dom.shareModal.addEventListener('click', (e) => {
        if (e.target === dom.shareModal) closeShareModal();
    });
}

function enterPlayer(fullscreen) {
    dom.bootScreen.style.display = 'none';
    dom.player.style.display = 'flex';
    dom.player.classList.add('crt-boot');
    if (fullscreen) document.documentElement.requestFullscreen?.().catch(() => { });
    renderFrame(0);
    updateUI();
    setTimeout(() => {
        play();
        if (!state.partyMode) toggleParty();
        startAtmosphereDanmaku();
        // 显示分享消息弹幕
        if (state.shareMessage) showWelcomeBanner(state.shareMessage);
    }, 800);
}

function toggleFullscreen() {
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => { });
}

init();
