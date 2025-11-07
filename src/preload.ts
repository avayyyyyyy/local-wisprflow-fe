import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electron", {
  platform: process.platform,
  onRecordingCommand: (callback: (command: string) => void) => {
    ipcRenderer.on("recording-command", (_event, command) => callback(command));
  },
  pasteText: (text: string) => {
    ipcRenderer.send("paste-text", text);
  },
});
