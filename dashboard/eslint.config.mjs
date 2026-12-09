// #1479 (9-dic-2026): el lint del dashboard, como el de la app de FarOS (#1361): reglas recomendadas, sin estilo (el
// estilo es de prettier). Al ser TypeScript, las recomendadas de typescript-eslint (sin las que necesitan tipos).
// Los parámetros y errores sin usar se permiten con «_» delante.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'dist/**', 'dist-electron/**', 'release/**', 'build/**', 'Reports/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  // Las dos reglas clásicas de los hooks de React: el código ya nombraba exhaustive-deps en dos comentarios.
  // rules-of-hooks es un error de verdad (un hook condicional rompe React); exhaustive-deps avisa.
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' },
  },
  // La interfaz y el script de tema que va en <head>: el navegador.
  { files: ['src/**/*.{ts,tsx}', 'public/**/*.js'], languageOptions: { globals: { ...globals.browser } } },
  // El proceso principal de Electron y la configuración de las herramientas: Node.
  {
    files: ['src/main.ts', 'src/preload.ts', 'src/secure-store.ts', '*.{js,mjs,cjs,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
);
