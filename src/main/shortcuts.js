const tap = require("./tap");

function registerShortcuts(snippets, options) {
  return tap.setBindings(snippets, options);
}

function unregisterAll() {
  tap.unregisterAll();
}

module.exports = {
  registerShortcuts,
  unregisterAll,
  tapActive: () => tap.isActive(),
  tapError: () => tap.errorMessage(),
};
