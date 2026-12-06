// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.preview/*', 'ios/*', 'android/*', 'node_modules/*'],
  },
  {
    // Scripts de linha de comando rodam no Node.
    files: ['scripts/**/*.cjs', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    // O motor de enquadramento fica como está (importa tipos e valores do mesmo arquivo em duas linhas).
    files: ['src/engine/**'],
    rules: { 'import/no-duplicates': 'off' },
  },
]);
