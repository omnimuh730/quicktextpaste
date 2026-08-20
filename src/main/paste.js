const { clipboard } = require("electron");
const { releaseHeldModifiers, sendCmdV } = require("./cg-keys");

const queue = [];
let pumping = false;
let savedClipboard = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function settleDelay(text) {
  return text.length > 400 ? 24 : 8;
}

async function pasteNext(text) {
  clipboard.writeText(text);
  releaseHeldModifiers();
  await sleep(6);
  sendCmdV();
  await sleep(settleDelay(text));
}

async function pump() {
  if (pumping) {
    return;
  }
  pumping = true;

  try {
    savedClipboard = clipboard.readText();
    while (queue.length > 0) {
      const text = queue.shift();
      await pasteNext(text);
    }
    await sleep(10);
    if (savedClipboard != null) {
      clipboard.writeText(savedClipboard);
    }
  } catch (error) {
    console.error("Paste failed:", error);
  } finally {
    savedClipboard = null;
    pumping = false;
    if (queue.length > 0) {
      pump();
    }
  }
}

function pasteTextAsync(text) {
  queue.push(String(text ?? ""));
  pump();
}

module.exports = {
  pasteTextAsync,
};
