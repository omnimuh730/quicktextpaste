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
    if (ch === "." || ch === "/" || ch === "-" || ch === "=") {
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
  return [key];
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
  Period: ".",
  Slash: "/",
  Minus: "-",
  Equal: "=",
  NumpadDecimal: "Num .",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadEnter: "Num Enter",
};

function hotkeyFromKeyboardEvent(event) {
  if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) {
    return null;
  }

  const parts = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.metaKey) parts.push("Cmd");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");

  let key;
  if (/^Numpad[0-9]$/.test(event.code)) {
    key = `Num ${event.code.slice(-1)}`;
  } else if (/^Digit[0-9]$/.test(event.code)) {
    key = event.code.slice(-1);
  } else if (/^Key[A-Z]$/.test(event.code)) {
    key = event.code.slice(-1);
  } else if (/^F([1-9]|1[0-2])$/.test(event.code)) {
    key = event.code;
  } else if (event.code in CODE_TO_KEY) {
    key = CODE_TO_KEY[event.code];
  } else {
    return null;
  }

  parts.push(key);
  return parts.join(" + ");
}

module.exports = {
  parseHotkey,
  acceleratorsFor,
  displayHotkey,
  hotkeyFromKeyboardEvent,
};
