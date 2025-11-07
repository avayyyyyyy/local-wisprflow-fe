import { app, BrowserWindow, screen, ipcMain, clipboard } from "electron";
import path from "path";
import { GlobalKeyboardListener } from "node-global-key-listener";
import robot from "robotjs";

let mainWindow: BrowserWindow | null = null;
let fixedWindowPosition: { x: number; y: number } | null = null;
let isControlDown = false;
let isSpaceDown = false;
let keyboardListener: GlobalKeyboardListener;

function createWindow(): void {
  const windowWidth = 180;
  const windowHeight = 45;

  const primaryDisplay = screen.getPrimaryDisplay();
  const { x, y, width, height } = primaryDisplay.workArea;

  const distanceFromBottom = 35;
  fixedWindowPosition = {
    x: Math.round(x + (width - windowWidth) / 2),
    y: Math.round(y + height - windowHeight - distanceFromBottom),
  };

  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: fixedWindowPosition.x,
    y: fixedWindowPosition.y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    hasShadow: false,
    focusable: false, // Don't steal focus from other apps
    roundedCorners: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setAlwaysOnTop(true, "screen-saver", 1); // Max priority - stays above everything
  mainWindow.loadFile("renderer/index.html");

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function showWindow() {
  if (!mainWindow || mainWindow.isVisible()) return;

  if (fixedWindowPosition) {
    mainWindow.setPosition(fixedWindowPosition.x, fixedWindowPosition.y);
  }
  mainWindow.showInactive();
}
function hideWindow() {
  if (!mainWindow || !mainWindow.isVisible()) return;
  mainWindow.hide();
}

app.whenReady().then(() => {
  if (process.platform === "darwin" && app.dock) {
    app.dock.hide();
  }

  createWindow();

  try {
    keyboardListener = new GlobalKeyboardListener();

    keyboardListener.addListener((event, down) => {
      if (event.name === "LEFT CTRL" || event.name === "RIGHT CTRL") {
        isControlDown = down[event.name] || false;
        if (down[event.name] && isSpaceDown) {
          showWindow();
          if (mainWindow) {
            mainWindow.webContents.send("recording-command", "start");
          }
        } else if (!down[event.name]) {
          if (mainWindow) {
            mainWindow.webContents.send("recording-command", "stop");
          }
          hideWindow();
        }
      }

      if (event.name === "SPACE") {
        isSpaceDown = down[event.name] || false;
        if (down[event.name] && isControlDown) {
          showWindow();
          if (mainWindow) {
            mainWindow.webContents.send("recording-command", "start");
          }
        } else if (!down[event.name]) {
          if (mainWindow) {
            mainWindow.webContents.send("recording-command", "stop");
          }
          hideWindow();
        }
      }
    });
  } catch (error) {
    console.error("Failed to initialize GlobalKeyboardListener:", error);
  }
});

app.on("will-quit", () => {
  if (keyboardListener) {
    keyboardListener.kill();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

ipcMain.on("paste-text", (_event, text: string) => {
  const previousClipboard = clipboard.readText();
  clipboard.writeText(text);

  setTimeout(() => {
    robot.keyTap("v", ["command"]);
    setTimeout(() => {
      if (previousClipboard) {
        clipboard.writeText(previousClipboard);
      }
    }, 100);
  }, 100);
});
