const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The benchmark imports ../shared and the domain package by relative path.
config.watchFolders = [path.resolve(__dirname, '../shared'), path.resolve(__dirname, '../../../domain')];
module.exports = config;
