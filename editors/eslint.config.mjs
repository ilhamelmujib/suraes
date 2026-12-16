// Lint for the chat's packages: Google's TypeScript style (gts), and the layers of
// docs/internals/chat-architecture.md, which fail the check when an import goes the
// wrong way. Run from editors/vscode: `npm run lint` (part of `npm run check`); the
// tools are that package's (editors/vscode/node_modules).

import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, 'vscode', 'package.json'));
const gts = require('gts');
const globals = require('globals');
const core = path.join(here, 'chat-core');
const ui = path.join(here, 'chat-ui');

/** Modules of the extension that do not use VS Code, so plain Node tests them. */
const NO_VSCODE = [
  'chatProcess.js',
  'hermesProcess.js',
  'hermesSetup.js',
  'images.js',
  'models.js',
  'routerModels.js',
  'runner.js',
  'sessions.js',
  'suraesBin.js',
  'hermes/*.js',
].map(f => `vscode/${f}`);

export default [
  {
    ignores: [
      'vscode/dist/**',
      '**/node_modules/**',
      'vscode/syntaxes/**',
      '**/*.vsix',
      'eslint.config.mjs',
    ],
  },
  ...gts,
  // ---- chat-core: pure; imports nothing of ours, no Node, no DOM, no VS Code
  {
    files: ['chat-core/src/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: path.join(core, 'tsconfig.json'),
        tsconfigRootDir: core,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../*', '!./*'],
              message: 'chat-core imports only its own modules.',
            },
            {
              group: ['node:*', 'vscode', 'fs', 'path', 'os', 'child_process'],
              message: 'chat-core is pure: no Node, no VS Code.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'process',
        'require',
        'acquireVsCodeApi',
      ],
    },
  },
  {
    files: ['chat-core/test/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: path.join(core, 'test', 'tsconfig.json'),
        tsconfigRootDir: core,
      },
    },
  },
  // ---- chat-ui: the view, in the browser; it imports chat-core and itself only
  {
    files: ['chat-ui/src/**/*.ts'],
    languageOptions: {
      parserOptions: {project: path.join(ui, 'tsconfig.json'), tsconfigRootDir: ui},
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // chat-core through its index only
              regex: '^\\.\\./(?!\\.\\./chat-core/src/index\\.ts$)',
              message: 'chat-ui imports chat-core (its index) and its own modules only.',
            },
            {
              group: ['node:*', 'vscode', 'fs', 'path', 'os', 'child_process'],
              message: 'chat-ui runs in a browser: no Node, no VS Code.',
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', 'process', 'require'],
      // passOver(_m: never): an argument that is only there for its type
      '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
    },
  },
  {
    // only the VS Code entry knows the webview's API
    files: ['chat-ui/src/**/*.ts'],
    ignores: ['chat-ui/src/vscode.ts'],
    rules: {
      'no-restricted-globals': ['error', 'process', 'require', 'acquireVsCodeApi'],
    },
  },
  {
    files: ['chat-ui/test/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: path.join(ui, 'test', 'tsconfig.json'),
        tsconfigRootDir: ui,
      },
    },
  },
  // ---- the extension (CommonJS JavaScript until it moves to TypeScript, step 4)
  {
    files: ['vscode/*.js', 'vscode/hermes/*.js'],
    languageOptions: {sourceType: 'commonjs', globals: {...globals.node}},
    rules: {
      // the JavaScript keeps its layout until each file becomes TypeScript
      'prettier/prettier': 'off',
      quotes: 'off',
      'prefer-arrow-callback': 'off',
      'n/no-restricted-require': [
        'error',
        [
          {
            name: ['../chat-ui', '../chat-ui/*', '../web', '../web/*'],
            message:
              'The extension uses chat-core; chat-ui is loaded into the page, not imported.',
          },
        ],
      ],
    },
  },
  {
    files: NO_VSCODE,
    rules: {
      'n/no-restricted-require': [
        'error',
        [
          {
            name: ['vscode'],
            message:
              'This module is tested with plain Node: no VS Code here (only chat.js, extension.js).',
          },
        ],
      ],
    },
  },
  {
    files: ['vscode/**/*.js', 'vscode/**/*.mjs'],
    rules: {'no-unused-vars': ['error', {argsIgnorePattern: '^_'}]},
  },
  // ---- tests
  {
    files: ['vscode/test/**/*.mjs'],
    languageOptions: {sourceType: 'module', globals: {...globals.node}},
    rules: {
      'prettier/prettier': 'off',
      quotes: 'off',
      'prefer-arrow-callback': 'off',
    },
  },
];
