const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

// ../shared holds the types and rules used by the website, the backend and this app.
module.exports = mergeConfig(getDefaultConfig(__dirname), {
  watchFolders: [path.resolve(__dirname, '../shared')],
});
