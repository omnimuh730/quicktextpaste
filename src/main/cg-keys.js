const koffi = require("koffi");

const HID_TAP = 0;
const HID_SYSTEM_STATE = 1;
const COMMAND_FLAG = 0x00100000;

const PASTE_KEY = 9;
const COMMAND_KEY = 55;
const MODIFIER_KEYS = [59, 62, 56, 60, 58, 61];

let bindings = null;

function loadBindings() {
  if (bindings) {
    return bindings;
  }

  const cg = koffi.load(
    "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"
  );
  const cf = koffi.load(
    "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
  );

  bindings = {
    CGEventSourceCreate: cg.func("void* CGEventSourceCreate(int stateID)"),
    CGEventCreateKeyboardEvent: cg.func(
      "void* CGEventCreateKeyboardEvent(void* source, uint16_t virtualKey, uint8_t keyDown)"
    ),
    CGEventSetFlags: cg.func("void CGEventSetFlags(void* event, uint64_t flags)"),
    CGEventPost: cg.func("void CGEventPost(uint32_t tap, void* event)"),
    CFRelease: cf.func("void CFRelease(void* cf)"),
  };
  return bindings;
}

function postKey(api, source, keyCode, keyDown, flags) {
  const event = api.CGEventCreateKeyboardEvent(source, keyCode, keyDown);
  if (!event) {
    throw new Error("Failed to create keyboard event");
  }
  api.CGEventSetFlags(event, BigInt(flags));
  api.CGEventPost(HID_TAP, event);
  api.CFRelease(event);
}

function releaseModifiers(api, source) {
  for (const keyCode of MODIFIER_KEYS) {
    postKey(api, source, keyCode, 0, 0);
  }
}

function postCmdV(api, source) {
  postKey(api, source, COMMAND_KEY, 1, COMMAND_FLAG);
  postKey(api, source, PASTE_KEY, 1, COMMAND_FLAG);
  postKey(api, source, PASTE_KEY, 0, COMMAND_FLAG);
  postKey(api, source, COMMAND_KEY, 0, 0);
}

function withSource(fn) {
  const api = loadBindings();
  const source = api.CGEventSourceCreate(HID_SYSTEM_STATE);
  if (!source) {
    throw new Error("Failed to create event source");
  }
  try {
    fn(api, source);
  } finally {
    api.CFRelease(source);
  }
}

function simulateCmdV() {
  withSource((api, source) => {
    releaseModifiers(api, source);
    postCmdV(api, source);
  });
}

function releaseHeldModifiers() {
  withSource(releaseModifiers);
}

function sendCmdV() {
  withSource(postCmdV);
}

module.exports = {
  simulateCmdV,
  releaseHeldModifiers,
  sendCmdV,
};
