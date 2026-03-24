// ---- DOM Elements ----
const btnMinimize = document.getElementById('btn-minimize');
const btnPin = document.getElementById('btn-pin');
const btnClose = document.getElementById('btn-close');
const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const btnMini = document.getElementById('btn-mini');
const btnRestoreMini = document.getElementById('btn-restore-mini');
const btnHistory = document.getElementById('btn-history');
const btnCloseHistory = document.getElementById('btn-close-history');
const historyOverlay = document.getElementById('history-overlay');
const historyList = document.getElementById('history-list');
const modeBtns = document.querySelectorAll('.mode-btn');
const timeLeftEl = document.getElementById('time-left');
const sessionStatusEl = document.getElementById('session-status');
const progressCircle = document.querySelector('.progress-ring__circle');
const todayFocusCountEl = document.getElementById('today-focus-count');
const todayFocusMinsEl = document.getElementById('today-focus-mins');
const todayBreakCountEl = document.getElementById('today-break-count');
const todayBreakMinsEl = document.getElementById('today-break-mins');

// ---- State Variables ----
const MODES = {
    'work': { time: 25 * 60, colorClass: '', text: 'Stay Focused', label: 'Focus Session' },
    'short-break': { time: 5 * 60, colorClass: 'theme-short-break', text: 'Take a Breath', label: 'Short Break' },
    'long-break': { time: 15 * 60, colorClass: 'theme-long-break', text: 'Time to Relax', label: 'Long Break' }
};

let currentMode = 'work';
let timeLeft = MODES[currentMode].time;
let isRunning = false;
let timerId = null;
let isMiniMode = false;
let isPinned = JSON.parse(localStorage.getItem('tomato-pinned') || 'false');
let startTime = null;
let initialTimeLeft = null;

// History state
let history = JSON.parse(localStorage.getItem('tomato-history') || '[]');

// ---- Initialization ----
function init() {
    updateTimerDisplay();
    setProgress(100);
    renderHistory();
    updateTodayStats();

    // Window controls
    if (window.electronAPI) {
        btnMinimize.addEventListener('click', () => window.electronAPI.windowControl('minimize'));
        btnClose.addEventListener('click', () => window.electronAPI.windowControl('close'));
    }

    // Pin button control
    if (btnPin && window.electronAPI) {
        // Apply initial persisted state
        btnPin.classList.toggle('active', isPinned);
        window.electronAPI.setAlwaysOnTop(isPinned);

        btnPin.addEventListener('click', () => {
            isPinned = !isPinned;
            btnPin.classList.toggle('active', isPinned);
            window.electronAPI.setAlwaysOnTop(isPinned);
            localStorage.setItem('tomato-pinned', JSON.stringify(isPinned));
        });
    }

    // Mini mode toggle
    btnMini.addEventListener('click', toggleMiniMode);
    btnRestoreMini.addEventListener('click', toggleMiniMode);

    // History Toggle
    if (btnHistory) btnHistory.addEventListener('click', () => toggleHistory(true));
    if (btnCloseHistory) btnCloseHistory.addEventListener('click', () => toggleHistory(false));

    // Timer controls
    btnStart.addEventListener('click', toggleTimer);
    btnReset.addEventListener('click', resetTimer);

    // Click on time text to toggle timer (useful in mini mode)
    timeLeftEl.addEventListener('click', () => {
        if (isMiniMode) toggleTimer();
    });

    // Mode selection
    modeBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            if (isRunning) {
                if (!confirm('Timer is running. Are you sure you want to switch modes?')) return;
                stopTimer();
            }
            setMode(e.target.dataset.mode);
        });
    });
}

// ---- Logic Functions ----
function setMode(mode) {
    currentMode = mode;
    timeLeft = MODES[mode].time;

    // UI Updates
    modeBtns.forEach(btn => btn.classList.remove('active'));
    document.querySelector(`[data-mode="${mode}"]`).classList.add('active');

    // Update Theme
    document.body.className = '';
    if (MODES[mode].colorClass) document.body.classList.add(MODES[mode].colorClass);
    if (isMiniMode) document.body.classList.add('mini-mode');

    sessionStatusEl.textContent = MODES[mode].text;

    updateTimerDisplay();
    setProgress(100);

    // Auto start if we are switching dynamically after a session
    if (isRunning) {
        startTimer();
    }
}

function toggleTimer() {
    if (isRunning) {
        stopTimer();
    } else {
        startTimer();
    }
}

function startTimer() {
    if (timeLeft <= 0) setMode(currentMode); // restart
    isRunning = true;
    btnStart.textContent = 'PAUSE';

    startTime = Date.now();
    initialTimeLeft = timeLeft;

    timerId = setInterval(() => {
        const elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
        timeLeft = initialTimeLeft - elapsedSeconds;

        if (timeLeft < 0) timeLeft = 0;

        updateTimerDisplay();

        // Update SVG Progress
        const totalTime = MODES[currentMode].time;
        const percent = (timeLeft / totalTime) * 100;
        setProgress(percent);

        if (timeLeft <= 0) {
            completeSession();
        }
    }, 200); // Check more frequently to keep UI snappy, but logic is timestamp-based
}

function stopTimer() {
    isRunning = false;
    btnStart.textContent = 'START';
    if (timerId) clearInterval(timerId);
}

function resetTimer() {
    stopTimer();
    timeLeft = MODES[currentMode].time;
    updateTimerDisplay();
    setProgress(100);
}

function completeSession() {
    const durationMins = Math.round(MODES[currentMode].time / 60);
    addToHistory(currentMode, durationMins);

    stopTimer();

    if (window.electronAPI) {
        if (window.electronAPI.flashFrame) window.electronAPI.flashFrame();
        if (window.electronAPI.showNotification) {
            window.electronAPI.showNotification(
                "Session Complete",
                `Your ${MODES[currentMode].label} has ended.`
            );
        }
    } else {
        // OS Notification (Fallback)
        if (Notification.permission === "granted") {
            new Notification("Session Complete", {
                body: `Your ${MODES[currentMode].label} has ended.`
            });
        } else if (Notification.permission !== "denied") {
            Notification.requestPermission().then(permission => {
                if (permission === "granted") {
                    new Notification("Session Complete", { body: "Pomodoro finished." });
                }
            });
        }
    }

    // Auto transition logic
    if (currentMode === 'work') {
        setMode('short-break');
    } else {
        // If we just finished a break, go back to work
        setMode('work');
    }
}

// ---- History Logic ----
function addToHistory(mode, duration) {
    const session = {
        mode: mode,
        label: MODES[mode].label,
        duration: duration,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleDateString()
    };

    history.unshift(session);
    if (history.length > 50) history.pop(); // Keep last 50

    localStorage.setItem('tomato-history', JSON.stringify(history));
    renderHistory();
    updateTodayStats();
}

function updateTodayStats() {
    if (!todayFocusCountEl || !todayFocusMinsEl || !todayBreakCountEl || !todayBreakMinsEl) return;

    const todayStr = new Date().toLocaleDateString();
    const todaySessions = history.filter(item => item.date === todayStr);

    const focusSessions = todaySessions.filter(item => item.mode === 'work');
    const breakSessions = todaySessions.filter(item => item.mode !== 'work');

    todayFocusCountEl.textContent = focusSessions.length;
    todayFocusMinsEl.textContent = focusSessions.reduce((sum, item) => sum + item.duration, 0);

    todayBreakCountEl.textContent = breakSessions.length;
    todayBreakMinsEl.textContent = breakSessions.reduce((sum, item) => sum + item.duration, 0);
}

function renderHistory() {
    if (!historyList) return;

    if (history.length === 0) {
        historyList.innerHTML = '<p class="empty-msg">No sessions recorded yet.</p>';
        return;
    }

    historyList.innerHTML = history.map(item => `
        <div class="history-item">
            <div class="history-item-left">
                <span class="history-item-mode" style="color: var(--accent-main)">${item.label}</span>
                <span class="history-item-time">${item.date} ${item.timestamp}</span>
            </div>
            <span class="history-item-duration">${item.duration}m</span>
        </div>
    `).join('');
}

function toggleHistory(show) {
    if (show) historyOverlay.classList.add('active');
    else historyOverlay.classList.remove('active');
}

function toggleMiniMode() {
    isMiniMode = !isMiniMode;
    toggleHistory(false); // Close history if mini mode is toggled

    if (isMiniMode) {
        document.body.classList.add('mini-mode');
        btnMini.textContent = 'Normal Mode';
        if (window.electronAPI) window.electronAPI.windowControl('mini-mode');
    } else {
        document.body.classList.remove('mini-mode');
        btnMini.textContent = 'Mini Mode';
        if (window.electronAPI) {
            window.electronAPI.windowControl('normal-mode');
            // Force re-apply pin state when returning from mini mode
            window.electronAPI.setAlwaysOnTop(isPinned);
        }
    }

    // Re-adjust circle size depending on mode
    if (isMiniMode) {
        setProgressCircleSize(120, 55); // width/height 120, r=55
    } else {
        setProgressCircleSize(240, 110); // original
    }

    // Update progress visually right away
    const totalTime = MODES[currentMode].time;
    const percent = totalTime ? (timeLeft / totalTime) * 100 : 100;
    setProgress(percent);
}

// ---- Display Helpers ----
function updateTimerDisplay() {
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    timeLeftEl.textContent = `${m}:${s}`;
}

// Circumference depends on radius
function setProgressCircleSize(svgSize, radius) {
    progressCircle.setAttribute('cx', svgSize / 2);
    progressCircle.setAttribute('cy', svgSize / 2);
    progressCircle.setAttribute('r', radius);

    // We also need to update the track if we want it perfect, but styling handles some.
    const track = document.querySelector('.progress-ring__track');
    track.setAttribute('cx', svgSize / 2);
    track.setAttribute('cy', svgSize / 2);
    track.setAttribute('r', radius);

    const circumference = radius * 2 * Math.PI;
    progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
}

function setProgress(percent) {
    const r = parseFloat(progressCircle.getAttribute('r')) || 110;
    const circumference = r * 2 * Math.PI;
    const offset = circumference - (percent / 100) * circumference;
    progressCircle.style.strokeDashoffset = offset;

    // Update mini horizontal bar if it exists
    const miniBar = document.getElementById('mini-progress-bar');
    if (miniBar) {
        miniBar.style.width = `${percent}%`;
    }

    if (window.electronAPI && window.electronAPI.updateProgress) {
        window.electronAPI.updateProgress(percent === 100 ? -1 : 1 - (percent / 100));
    }
}

// ---- Start ----
Notification.requestPermission(); // Prompt for notifications eagerly
init();
