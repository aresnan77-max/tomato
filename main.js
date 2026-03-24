const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, Notification } = require('electron');
const path = require('path');

let mainWindow;
let tray;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 400,
        height: 600,
        frame: false,
        transparent: true,
        resizable: true,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        },
        thickFrame: false,
        icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
    });

    mainWindow.loadFile('src/index.html');

    // Prevent window from closing, just hide it to tray
    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            mainWindow.hide();
        }
    });
}

function createTray() {
    // Use a simple icon for now, you would need to generate/place an icon at this path
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    let trayIcon;
    try {
        // Create icon and resize specifically for tray to be sharp
        trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    } catch (e) {
        trayIcon = nativeImage.createEmpty();
    }

    // Set the window icon again to force refresh taskbar on Windows
    if (mainWindow && process.platform === 'win32') {
        const winIconPath = path.join(__dirname, 'assets', 'icon.ico');
        mainWindow.setIcon(nativeImage.createFromPath(winIconPath));
        // Force a flash/repaint hint
        mainWindow.setOverlayIcon(null, '');
    }

    tray = new Tray(trayIcon);
    tray.setToolTip('Tomato - Pomodoro Timer');

    const contextMenu = Menu.buildFromTemplate([
        { label: 'Show App', click: () => mainWindow.show() },
        { type: 'separator' },
        {
            label: 'Quit', click: () => {
                app.isQuitting = true;
                app.quit();
            }
        }
    ]);

    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
        if (mainWindow.isVisible()) {
            mainWindow.hide();
        } else {
            mainWindow.show();
        }
    });
}

app.whenReady().then(() => {
    // Required for Windows notifications and taskbar icon to work correctly
    // This MUST match the appId in package.json
    if (process.platform === 'win32') {
        app.setAppUserModelId('com.ares.pomodoro.timer');
    }
    createWindow();
    // Try to create tray, but won't crash if icon is missing initially
    try {
        createTray();
    } catch (err) {
        console.log("Could not create tray icon yet, adding empty one if possible", err);
    }

    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', function () {
    if (process.platform !== 'darwin') app.quit();
});

// Helper to resize keeping the center fixed
function setBoundsCentered(newWidth, newHeight) {
    const bounds = mainWindow.getBounds();
    const centerX = bounds.x + Math.floor(bounds.width / 2);
    const centerY = bounds.y + Math.floor(bounds.height / 2);

    const newX = centerX - Math.floor(newWidth / 2);
    const newY = centerY - Math.floor(newHeight / 2);

    mainWindow.setResizable(true); // Must be true to resize programmatically on some OS
    mainWindow.setBounds({
        x: newX,
        y: newY,
        width: newWidth,
        height: newHeight
    });
}

// IPC Communication
ipcMain.on('window-controls', (event, action) => {
    if (action === 'minimize') {
        mainWindow.minimize();
    } else if (action === 'close') {
        mainWindow.hide();
    } else if (action === 'mini-mode') {
        // Larger window for better drag area and visibility
        setBoundsCentered(220, 100);
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
        mainWindow.setResizable(false);
    } else if (action === 'normal-mode') {
        setBoundsCentered(400, 600);
        mainWindow.setResizable(true);
    }
});

ipcMain.on('set-always-on-top', (event, isAlwaysOnTop) => {
    mainWindow.setAlwaysOnTop(isAlwaysOnTop, 'screen-saver');
});

ipcMain.on('update-progress', (event, value) => {
    mainWindow.setProgressBar(value);
});

ipcMain.on('flash-frame', (event) => {
    mainWindow.flashFrame(true);
});

ipcMain.on('show-notification', (event, { title, body }) => {
    new Notification({
        title,
        body,
        icon: path.join(__dirname, 'assets', 'icon.png')
    }).show();
});
