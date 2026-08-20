const { clipboard } = require("electron");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runAppleScript(script) {
  await execFileAsync("osascript", ["-e", script], {
    timeout: 4000,
  });
}

async function simulateCmdV() {
  await runAppleScript(`
tell application "System Events"
  key up control
  key up option
  key up shift
end tell
`);
  await sleep(15);
  await runAppleScript(`
tell application "System Events"
  key code 9 using command down
end tell
`);
}

async function pasteText(text) {
  const original = clipboard.readText();
  clipboard.writeText(text);
  await sleep(20);
  await simulateCmdV();
  await sleep(80);
  clipboard.writeText(original);
}

function pasteTextAsync(text) {
  pasteText(text).catch((error) => {
    console.error("Paste failed:", error);
  });
}

module.exports = {
  pasteText,
  pasteTextAsync,
};
