const MODIFIERS = {
  control: ["ctrl", "control", "ctl"],
  command: ["cmd", "command", "meta", "super", "win"],
  alt: ["alt", "option", "opt"],
  shift: ["shift"],
};

const NUMPAD_KEYS = {
  0: "num0",
  1: "num1",
  2: "num2",
  3: "num3",
  4: "num4",
  5: "num5",
  6: "num6",
  7: "num7",
  8: "num8",
  9: "num9",
  "/": "numdiv",
  "*": "nummult",
  "-": "numsub",
  "+": "numadd",
  ".": "numdec",
  "=": "numdec",
};

const NAMED_KEYS = {
  SPACE: "Space",
  RETURN: "Return",
  ENTER: "Return",
  TAB: "Tab",
  ESCAPE: "Escape",
  ESC: "Escape",
  ".": ".",
  PERIOD: ".",
  DOT: ".",
  DELETE: "Backspace",
  BACKSPACE: "Backspace",
  F1: "F1",
  F2: "F2",
  F3: "F3",
  F4: "F4",
  F5: "F5",
  F6: "F6",
  F7: "F7",
  F8: "F8",
  F9: "F9",
  F10: "F10",
  F11: "F11",
  F12: "F12",
};

const PERIOD_KEYS = new Set([".", "numdec"]);
const SLASH_KEYS = new Set(["/", "numdiv"]);

const CONTROL_FLAG = 0x00040000;
const SHIFT_FLAG = 0x00020000;
const COMMAND_FLAG = 0x00100000;
const ALTERNATE_FLAG = 0x00080000;
const MODIFIER_FLAG_MASK =
  CONTROL_FLAG | SHIFT_FLAG | COMMAND_FLAG | ALTERNATE_FLAG;

const KEY_CODES = {
  num0: [82],
  num1: [83],
  num2: [84],
  num3: [85],
  num4: [86],
  num5: [87],
  num6: [88],
  num7: [89],
  num8: [91],
  num9: [92],
  numdiv: [75],
  nummult: [67],
  numsub: [78],
  numadd: [69],
  numdec: [65, 47, 95, 117],
  numenter: [76],
  numclear: [71],
  ".": [47, 65, 95, 117],
  "/": [44, 75],
  "*": [67],
  "-": [27, 78],
  "+": [69],
  "=": [24, 81],
  0: [29],
  1: [18],
  2: [19],
  3: [20],
  4: [21],
  5: [23],
  6: [22],
  7: [26],
  8: [28],
  9: [25],
  A: [0],
  B: [11],
  C: [8],
  D: [2],
  E: [14],
  F: [3],
  G: [5],
  H: [4],
  I: [34],
  J: [38],
  K: [40],
  L: [37],
  M: [46],
  N: [45],
  O: [31],
  P: [35],
  Q: [12],
  R: [15],
  S: [1],
  T: [17],
  U: [32],
  V: [9],
  W: [13],
  X: [7],
  Y: [16],
  Z: [6],
  Space: [49],
  Return: [36],
  Tab: [48],
  Escape: [53],
  Backspace: [51],
};

function parseModifier(token) {
  const normalized = token.toLowerCase();
  for (const [name, aliases] of Object.entries(MODIFIERS)) {
    if (aliases.includes(normalized)) {
      return name;
    }
  }
  return null;
}

function parseNumpadKey(normalized) {
  if (!normalized.startsWith("NUM")) {
    return null;
  }

  const rest = normalized.slice(3).trim();
  if (!rest) {
    return null;
  }

  if (rest === "ENTER" || rest === "RETURN") {
    return "numenter";
  }
  if (rest === "CLEAR") {
    return "numclear";
  }
  if (rest.length === 1 && rest in NUMPAD_KEYS) {
    return NUMPAD_KEYS[rest];
  }
  return null;
}

function parseKey(token) {
  const normalized = token.trim().toUpperCase();
  const numpad = parseNumpadKey(normalized);
  if (numpad) {
    return numpad;
  }

  if (normalized.length === 1) {
    const ch = normalized;
    if (/[0-9]/.test(ch) || /[A-Z]/.test(ch)) {
      return ch;
    }
    if ("./=\\,;'[]`*+".includes(ch) || ch === "-") {
      return ch;
    }
  }

  if (normalized in NAMED_KEYS) {
    return NAMED_KEYS[normalized];
  }

  throw new Error(`Unknown key: ${token}`);
}

function parseHotkey(raw) {
  const trimmed = raw.trim();
  const parts = trimmed
    .split("+")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  let keyToken;
  if (
    parts.length >= 2 &&
    parts[parts.length - 1].toUpperCase() === "NUM" &&
    trimmed.endsWith("+")
  ) {
    parts.pop();
    keyToken = "NUM +";
  } else {
    keyToken = parts.pop();
  }

  if (!keyToken) {
    throw new Error(`Missing key in hotkey: ${raw}`);
  }

  const modifiers = {
    control: false,
    command: false,
    alt: false,
    shift: false,
  };

  for (const part of parts) {
    const modifier = parseModifier(part);
    if (!modifier) {
      throw new Error(`Unknown modifier in hotkey: ${raw}`);
    }
    modifiers[modifier] = true;
  }

  return {
    modifiers,
    key: parseKey(keyToken),
    raw: trimmed,
  };
}

function equivalentKeys(key) {
  if (PERIOD_KEYS.has(key)) {
    return [".", "numdec"];
  }
  if (SLASH_KEYS.has(key)) {
    return ["/", "numdiv"];
  }
  return [key];
}

function modifierBits(modifiers) {
  let bits = 0;
  if (modifiers.control) bits |= CONTROL_FLAG;
  if (modifiers.shift) bits |= SHIFT_FLAG;
  if (modifiers.alt) bits |= ALTERNATE_FLAG;
  if (modifiers.command) bits |= COMMAND_FLAG;
  return bits;
}

function keyCodesFor(key) {
  const codes = new Set();
  for (const alias of equivalentKeys(key)) {
    for (const code of KEY_CODES[alias] || []) {
      codes.add(code);
    }
  }
  return [...codes];
}

function matcherFor(raw) {
  const parsed = parseHotkey(raw);
  const keyCodes = keyCodesFor(parsed.key);
  if (keyCodes.length === 0) {
    throw new Error(`Unknown key: ${parsed.key}`);
  }
  return {
    flags: modifierBits(parsed.modifiers),
    keyCodes,
    raw: parsed.raw,
  };
}

function formatAccelerator(modifiers, key) {
  const parts = [];
  if (modifiers.control) parts.push("Control");
  if (modifiers.command) parts.push("Command");
  if (modifiers.alt) parts.push("Alt");
  if (modifiers.shift) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

function acceleratorsFor(raw) {
  const parsed = parseHotkey(raw);
  return equivalentKeys(parsed.key).map((key) =>
    formatAccelerator(parsed.modifiers, key)
  );
}

function displayHotkey(raw) {
  try {
    const parsed = parseHotkey(raw);
    const parts = [];
    if (parsed.modifiers.control) parts.push("Ctrl");
    if (parsed.modifiers.command) parts.push("Cmd");
    if (parsed.modifiers.alt) parts.push("Alt");
    if (parsed.modifiers.shift) parts.push("Shift");
    parts.push(keyLabel(parsed.key));
    return parts.join(" + ");
  } catch {
    return raw;
  }
}

function keyLabel(key) {
  const labels = {
    num0: "Num 0",
    num1: "Num 1",
    num2: "Num 2",
    num3: "Num 3",
    num4: "Num 4",
    num5: "Num 5",
    num6: "Num 6",
    num7: "Num 7",
    num8: "Num 8",
    num9: "Num 9",
    numdiv: "Num /",
    nummult: "Num *",
    numsub: "Num -",
    numadd: "Num +",
    numdec: "Num .",
    numer: "Num Enter",
    numenter: "Num Enter",
    numclear: "Num Clear",
    Space: "Space",
    Return: "Return",
    Tab: "Tab",
    Escape: "Esc",
    Backspace: "Delete",
  };
  if (key in labels) {
    return labels[key];
  }
  if (key.length === 1) {
    return key.toUpperCase();
  }
  return key;
}

const CODE_TO_KEY = {
  Space: "Space",
  Enter: "Return",
  Tab: "Tab",
  Escape: "Esc",
  Backspace: "Delete",
  Delete: "Delete",
  Period: ".",
  Comma: ",",
  Slash: "/",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  BracketLeft: "[",
  BracketRight: "]",
  NumpadDecimal: "Num .",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadEqual: "Num =",
  NumpadEnter: "Num Enter",
};

const MODIFIER_KEYS = new Set([
  "Control",
  "Shift",
  "Alt",
  "Meta",
  "AltGraph",
  "CapsLock",
]);

function keyFromCode(code, key, location) {
  const numpad = location === 3 || String(code || "").startsWith("Numpad");
  if (numpad) {
    if (/^Numpad[0-9]$/.test(code)) {
      return `Num ${code.slice(-1)}`;
    }
    if (/^[0-9]$/.test(key)) {
      return `Num ${key}`;
    }
    if (code === "NumpadDivide" || key === "/" || key === "÷" || key === "⁄") {
      return "Num /";
    }
    if (code === "NumpadMultiply" || key === "*") {
      return "Num *";
    }
    if (code === "NumpadSubtract" || key === "-") {
      return "Num -";
    }
    if (code === "NumpadAdd" || key === "+") {
      return "Num +";
    }
    if (code === "NumpadDecimal" || key === "." || key === ",") {
      return "Num .";
    }
    if (code === "NumpadEnter" || key === "Enter") {
      return "Num Enter";
    }
  }

  if (/^Numpad[0-9]$/.test(code)) {
    return `Num ${code.slice(-1)}`;
  }
  if (/^Digit[0-9]$/.test(code)) {
    return code.slice(-1);
  }
  if (/^Key[A-Z]$/.test(code)) {
    return code.slice(-1);
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }
  if (code in CODE_TO_KEY) {
    return CODE_TO_KEY[code];
  }
  if (key === "÷" || key === "⁄") {
    return "/";
  }
  if (typeof key === "string" && key.length === 1 && key !== " ") {
    if (/^[a-z]$/i.test(key)) {
      return key.toUpperCase();
    }
    if ("0123456789./\\,;'[]`*=+-".includes(key)) {
      return key;
    }
  }
  return null;
}

function hotkeyFromKeyboardEvent(event) {
  const keyName = event.key || "";
  if (MODIFIER_KEYS.has(keyName)) {
    return null;
  }

  const key = keyFromCode(event.code || "", keyName, event.location);
  if (!key) {
    return null;
  }

  const parts = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.metaKey) parts.push("Cmd");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join(" + ");
}

function hotkeyFromElectronInput(input) {
  if (!input || input.type !== "keyDown" || input.isAutoRepeat) {
    return null;
  }
  return hotkeyFromKeyboardEvent({
    key: input.key,
    code: input.code,
    location: input.location,
    ctrlKey: Boolean(input.control),
    metaKey: Boolean(input.meta),
    altKey: Boolean(input.alt),
    shiftKey: Boolean(input.shift),
  });
}

module.exports = {
  parseHotkey,
  acceleratorsFor,
  displayHotkey,
  matcherFor,
  MODIFIER_FLAG_MASK,
  hotkeyFromKeyboardEvent,
  hotkeyFromElectronInput,
};
