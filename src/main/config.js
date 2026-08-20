const fs = require("fs");
const path = require("path");
const { app } = require("electron");

function getSettingsDir() {
  const cliDir = settingsDirFromArgs();
  if (cliDir) {
    return cliDir;
  }

  if (!app.isPackaged) {
    return path.join(app.getAppPath(), "settings");
  }

  const userDir = path.join(app.getPath("userData"), "settings");
  if (!fs.existsSync(userDir)) {
    const bundled = path.join(app.getAppPath(), "settings");
    if (fs.existsSync(bundled)) {
      copyDir(bundled, userDir);
    } else {
      fs.mkdirSync(userDir, { recursive: true });
    }
  }
  return userDir;
}

function settingsDirFromArgs() {
  const dash = process.argv.indexOf("--");
  if (dash !== -1 && process.argv[dash + 1]) {
    return path.resolve(process.argv[dash + 1]);
  }
  return null;
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copyDir(source, dest);
    } else {
      fs.copyFileSync(source, dest);
    }
  }
}

function profilePath(settingsDir, name) {
  return path.join(settingsDir, `${name}.json`);
}

function loadProfiles() {
  const settingsDir = getSettingsDir();
  if (!fs.existsSync(settingsDir)) {
    fs.mkdirSync(settingsDir, { recursive: true });
    return [];
  }

  const profiles = [];
  const names = fs
    .readdirSync(settingsDir)
    .filter((name) => name.endsWith(".json"))
    .sort((a, b) => a.localeCompare(b));

  for (const fileName of names) {
    const filePath = path.join(settingsDir, fileName);
    const contents = fs.readFileSync(filePath, "utf8");
    const entries = JSON.parse(contents);
    if (!Array.isArray(entries)) {
      throw new Error(`Invalid JSON in ${filePath}: expected an array`);
    }
    profiles.push({
      name: fileName.replace(/\.json$/i, ""),
      entries: entries.map(normalizeEntry),
    });
  }

  return profiles;
}

function normalizeEntry(entry) {
  return {
    name: String(entry.name ?? ""),
    value: String(entry.value ?? ""),
    key: String(entry.key ?? ""),
  };
}

function saveProfile(profile) {
  const settingsDir = getSettingsDir();
  fs.mkdirSync(settingsDir, { recursive: true });
  const filePath = profilePath(settingsDir, profile.name);
  const entries = (profile.entries || []).map(normalizeEntry);
  fs.writeFileSync(filePath, `${JSON.stringify(entries, null, 2)}\n`);
  return loadProfiles();
}

function createProfile(name) {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Profile name is required");
  }

  const settingsDir = getSettingsDir();
  const filePath = profilePath(settingsDir, trimmed);
  if (fs.existsSync(filePath)) {
    throw new Error(`A profile named "${trimmed}" already exists`);
  }

  saveProfile({
    name: trimmed,
    entries: defaultEntries(),
  });
  return loadProfiles();
}

function renameProfile(oldName, newName) {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new Error("Profile name is required");
  }
  if (oldName === trimmed) {
    return loadProfiles();
  }

  const settingsDir = getSettingsDir();
  const from = profilePath(settingsDir, oldName);
  const to = profilePath(settingsDir, trimmed);
  if (!fs.existsSync(from)) {
    throw new Error(`Profile "${oldName}" was not found`);
  }
  if (fs.existsSync(to)) {
    throw new Error(`A profile named "${trimmed}" already exists`);
  }

  fs.renameSync(from, to);
  return loadProfiles();
}

function deleteProfile(name) {
  const filePath = profilePath(getSettingsDir(), name);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  return loadProfiles();
}

function defaultEntries() {
  const fields = [
    "Name",
    "Email",
    "Phone",
    "Street Address",
    "LinkedIn",
    "University",
    "Github",
    "Last Company",
    "City",
    "State",
    "ZIP Code",
    "Title",
    "Password",
    "Cover Letter",
  ];
  return fields.map((name) => ({ name, value: "", key: "" }));
}

function allEntries(profiles) {
  return profiles.flatMap((profile) =>
    profile.entries.map((entry) => ({
      ...entry,
      profile: profile.name,
    }))
  );
}

module.exports = {
  getSettingsDir,
  loadProfiles,
  saveProfile,
  createProfile,
  renameProfile,
  deleteProfile,
  allEntries,
};
