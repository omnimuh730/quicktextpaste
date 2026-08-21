const fs = require("fs");
const path = require("path");
const { app } = require("electron");
const Database = require("better-sqlite3");
const { acceleratorsFor } = require("./hotkey");

const TEMPLATE_FIELDS = [
  { label: "Name", kind: "text" },
  { label: "Email", kind: "text" },
  { label: "Phone", kind: "text" },
  { label: "Street Address", kind: "text" },
  { label: "LinkedIn", kind: "text" },
  { label: "University", kind: "text" },
  { label: "Github", kind: "text" },
  { label: "Last Company", kind: "text" },
  { label: "City", kind: "text" },
  { label: "State", kind: "text" },
  { label: "ZIP Code", kind: "text" },
  { label: "Title", kind: "text" },
  { label: "Cover Letter", kind: "multiline" },
];

let db = null;

function dbPath() {
  return path.join(app.getPath("userData"), "quicktext.sqlite");
}

function jsonSettingsDir() {
  const fromApp = path.join(app.getAppPath(), "settings");
  if (fs.existsSync(fromApp)) {
    return fromApp;
  }
  return path.join(process.cwd(), "settings");
}

function open() {
  fs.mkdirSync(app.getPath("userData"), { recursive: true });
  db = new Database(dbPath());
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate();
  maybeImportJson();
  if (getSetting("listening") == null) {
    setSetting("listening", "1");
  }
}

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS snippets (
      id INTEGER PRIMARY KEY,
      profile_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT '',
      value TEXT NOT NULL DEFAULT '',
      hotkey TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'text',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

function getSetting(key) {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
  db.prepare(
    `
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `
  ).run(key, String(value));
}

function isListening() {
  return getSetting("listening") !== "0";
}

function setListening(listening) {
  setSetting("listening", listening ? "1" : "0");
}

function mapProfile(row, snippets) {
  return {
    id: row.id,
    name: row.name,
    enabled: Boolean(row.enabled),
    sortOrder: row.sort_order,
    snippets: snippets.map(mapSnippet),
  };
}

function mapSnippet(row) {
  return {
    id: row.id,
    profileId: row.profile_id,
    label: row.label,
    value: row.value,
    hotkey: row.hotkey,
    kind: row.kind,
    sortOrder: row.sort_order,
  };
}

function listProfiles() {
  const profiles = db
    .prepare("SELECT * FROM profiles ORDER BY sort_order, name COLLATE NOCASE")
    .all();
  const snippets = db
    .prepare("SELECT * FROM snippets ORDER BY sort_order, id")
    .all();
  const byProfile = new Map(
    profiles.map((profile) => [profile.id, mapProfile(profile, [])])
  );

  for (const snippet of snippets) {
    const profile = byProfile.get(snippet.profile_id);
    if (profile) {
      profile.snippets.push(mapSnippet(snippet));
    }
  }

  return [...byProfile.values()];
}

function getSnippet(id) {
  const row = db.prepare("SELECT * FROM snippets WHERE id = ?").get(id);
  return row ? mapSnippet(row) : null;
}

function enabledSnippets() {
  return db
    .prepare(
      `
      SELECT s.*, p.name AS profile_name
      FROM snippets s
      JOIN profiles p ON p.id = s.profile_id
      WHERE p.enabled = 1
      ORDER BY p.sort_order, s.sort_order, s.id
    `
    )
    .all()
    .map((row) => ({
      ...mapSnippet(row),
      profileName: row.profile_name,
    }));
}

function snippetKind(label, value, kind) {
  if (kind === "multiline" || (value || "").includes("\n")) {
    return "multiline";
  }
  if (String(label || "").toLowerCase().includes("cover")) {
    return "multiline";
  }
  return "text";
}

function acceleratorsOf(hotkey) {
  if (!hotkey || !String(hotkey).trim()) {
    return [];
  }
  return acceleratorsFor(hotkey);
}

function assertUniqueHotkeys(snippets, { currentProfileName }) {
  const claimed = new Map();

  for (const snippet of snippets) {
    const hotkey = (snippet.hotkey || "").trim();
    if (!hotkey) {
      continue;
    }

    let accelerators;
    try {
      accelerators = acceleratorsOf(hotkey);
    } catch (error) {
      throw new Error(`Invalid hotkey for '${snippet.label}': ${error.message}`);
    }

    for (const accelerator of accelerators) {
      const existing = claimed.get(accelerator);
      if (existing) {
        throw new Error(
          `Hotkey "${hotkey}" conflicts with ${existing.label} in ${existing.profileName}`
        );
      }
      claimed.set(accelerator, {
        label: snippet.label,
        profileName: snippet.profileName || currentProfileName,
      });
    }
  }
}

function otherProfileSnippets(excludeProfileId) {
  return db
    .prepare(
      `
      SELECT s.*, p.name AS profile_name
      FROM snippets s
      JOIN profiles p ON p.id = s.profile_id
      WHERE s.profile_id != ?
    `
    )
    .all(excludeProfileId)
    .map((row) => ({
      label: row.label,
      hotkey: row.hotkey,
      profileName: row.profile_name,
    }));
}

function createProfile(name) {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Profile name is required");
  }

  const maxOrder = db
    .prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM profiles")
    .get().m;

  const create = db.transaction(() => {
    let info;
    try {
      info = db
        .prepare("INSERT INTO profiles (name, enabled, sort_order) VALUES (?, 1, ?)")
        .run(trimmed, maxOrder + 1);
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) {
        throw new Error(`A profile named "${trimmed}" already exists`);
      }
      throw error;
    }

    const profileId = Number(info.lastInsertRowid);
    const insert = db.prepare(
      `
      INSERT INTO snippets (profile_id, label, value, hotkey, kind, sort_order)
      VALUES (?, ?, '', '', ?, ?)
    `
    );
    TEMPLATE_FIELDS.forEach((field, index) => {
      insert.run(profileId, field.label, field.kind, index);
    });
    return profileId;
  });

  return { profiles: listProfiles(), createdId: create() };
}

function renameProfile(id, newName) {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new Error("Profile name is required");
  }

  try {
    const result = db
      .prepare(
        `
        UPDATE profiles
        SET name = ?, updated_at = datetime('now')
        WHERE id = ?
      `
      )
      .run(trimmed, id);
    if (result.changes === 0) {
      throw new Error("Profile was not found");
    }
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      throw new Error(`A profile named "${trimmed}" already exists`);
    }
    throw error;
  }

  return listProfiles();
}

function deleteProfile(id) {
  db.prepare("DELETE FROM profiles WHERE id = ?").run(id);
  return listProfiles();
}

function setEnabled(id, enabled) {
  const result = db
    .prepare(
      `
      UPDATE profiles
      SET enabled = ?, updated_at = datetime('now')
      WHERE id = ?
    `
    )
    .run(enabled ? 1 : 0, id);
  if (result.changes === 0) {
    throw new Error("Profile was not found");
  }
  return listProfiles();
}

function enableOnly(id) {
  const exists = db.prepare("SELECT id FROM profiles WHERE id = ?").get(id);
  if (!exists) {
    throw new Error("Profile was not found");
  }

  const apply = db.transaction(() => {
    db.prepare("UPDATE profiles SET enabled = 0, updated_at = datetime('now')").run();
    db.prepare(
      "UPDATE profiles SET enabled = 1, updated_at = datetime('now') WHERE id = ?"
    ).run(id);
  });
  apply();
  return listProfiles();
}

function toSql(value) {
  if (value === undefined) {
    return null;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function run(stmt, ...params) {
  return stmt.run(...params.map(toSql));
}

function get(stmt, ...params) {
  return stmt.get(...params.map(toSql));
}

function all(stmt, ...params) {
  return stmt.all(...params.map(toSql));
}

function saveProfile(profile) {
  const profileId = Number(profile?.id);
  if (!Number.isInteger(profileId) || profileId <= 0) {
    throw new Error("Profile was not found");
  }

  const current = get(
    db.prepare("SELECT * FROM profiles WHERE id = ?"),
    profileId
  );
  if (!current) {
    throw new Error("Profile was not found");
  }

  const nextName = String(profile.name || "").trim() || current.name;
  const snippets = (profile.snippets || []).map((snippet, index) => {
    const rawId = snippet?.id;
    const id = rawId == null || rawId === "" ? null : Number(rawId);
    return {
      id: Number.isInteger(id) && id > 0 ? id : null,
      label: String(snippet?.label ?? ""),
      value: String(snippet?.value ?? ""),
      hotkey: String(snippet?.hotkey ?? "").trim(),
      kind: snippetKind(snippet?.label, snippet?.value, snippet?.kind),
      sortOrder: index,
      profileName: nextName,
    };
  });

  assertUniqueHotkeys([...otherProfileSnippets(profileId), ...snippets], {
    currentProfileName: nextName,
  });

  const persist = db.transaction(() => {
    try {
      run(
        db.prepare(
          `
          UPDATE profiles
          SET name = ?, updated_at = datetime('now')
          WHERE id = ?
        `
        ),
        nextName,
        profileId
      );
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) {
        throw new Error(`A profile named "${nextName}" already exists`);
      }
      throw error;
    }

    const keepIds = snippets.map((snippet) => snippet.id).filter((id) => id != null);
    const existingIds = all(
      db.prepare("SELECT id FROM snippets WHERE profile_id = ?"),
      profileId
    ).map((row) => Number(row.id));
    const keep = new Set(keepIds);
    const remove = db.prepare(
      "DELETE FROM snippets WHERE id = ? AND profile_id = ?"
    );
    for (const id of existingIds) {
      if (!keep.has(id)) {
        run(remove, id, profileId);
      }
    }

    const insert = db.prepare(
      `
      INSERT INTO snippets (profile_id, label, value, hotkey, kind, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    );
    const update = db.prepare(
      `
      UPDATE snippets
      SET label = ?, value = ?, hotkey = ?, kind = ?, sort_order = ?
      WHERE id = ? AND profile_id = ?
    `
    );

    for (const snippet of snippets) {
      if (snippet.id != null) {
        run(
          update,
          snippet.label,
          snippet.value,
          snippet.hotkey,
          snippet.kind,
          snippet.sortOrder,
          snippet.id,
          profileId
        );
      } else {
        run(
          insert,
          profileId,
          snippet.label,
          snippet.value,
          snippet.hotkey,
          snippet.kind,
          snippet.sortOrder
        );
      }
    }
  });

  persist();
  return listProfiles();
}

function maybeImportJson() {
  if (getSetting("json_imported") === "1") {
    return;
  }

  const count = db.prepare("SELECT COUNT(*) AS count FROM profiles").get().count;
  if (count > 0) {
    setSetting("json_imported", "1");
    return;
  }

  const settingsDir = jsonSettingsDir();
  if (fs.existsSync(settingsDir)) {
    const files = fs
      .readdirSync(settingsDir)
      .filter((name) => name.endsWith(".json"))
      .sort((a, b) => a.localeCompare(b));

    const importAll = db.transaction(() => {
      files.forEach((fileName, profileIndex) => {
        const filePath = path.join(settingsDir, fileName);
        const entries = JSON.parse(fs.readFileSync(filePath, "utf8"));
        if (!Array.isArray(entries)) {
          throw new Error(`Invalid JSON in ${filePath}: expected an array`);
        }

        const profileName = fileName.replace(/\.json$/i, "");
        const info = db
          .prepare(
            "INSERT INTO profiles (name, enabled, sort_order) VALUES (?, 1, ?)"
          )
          .run(profileName, profileIndex);
        const profileId = Number(info.lastInsertRowid);
        const insert = db.prepare(
          `
          INSERT INTO snippets (profile_id, label, value, hotkey, kind, sort_order)
          VALUES (?, ?, ?, ?, ?, ?)
        `
        );

        entries.forEach((entry, index) => {
          const label = String(entry.name ?? "");
          const value = String(entry.value ?? "");
          insert.run(
            profileId,
            label,
            value,
            String(entry.key ?? "").trim(),
            snippetKind(label, value, "text"),
            index
          );
        });
      });
    });

    importAll();
  }

  setSetting("json_imported", "1");
}

module.exports = {
  open,
  dbPath,
  getSetting,
  setSetting,
  isListening,
  setListening,
  listProfiles,
  getSnippet,
  enabledSnippets,
  createProfile,
  renameProfile,
  deleteProfile,
  setEnabled,
  enableOnly,
  saveProfile,
};
