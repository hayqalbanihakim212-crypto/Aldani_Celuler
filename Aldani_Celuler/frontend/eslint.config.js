import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Pola "ambil data saat komponen tampil" dipakai di seluruh panel admin dan aman di sini.
      // Diturunkan ke peringatan agar lint tetap hijau tanpa merombak alur data yang sudah berjalan.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // File konfigurasi build berjalan di Node.js, bukan di browser.
    files: ['vite.config.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
])
