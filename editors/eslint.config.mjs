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
const web = path.join(here, 'web');

const ext = path.join(here, 'vscode');

/** Imports any part of the extension must not make. */
const NOT_UI = {
  regex: '(^|/)chat-ui(/|$)|(^|/)web(/|$)',
  message:
    'The extension uses chat-core; chat-ui is loaded into the page, not imported.',
};
const NO_VSCODE = {
  regex: '^vscode$',
  message:
    'Only platform/, language/, chat/view-provider.ts and extension.ts use VS Code: this module is tested with plain Node.',
};
const NO_HOST = {
  regex: '^\\.\\./(chat|platform|language)/',
  message: 'agents/ and services/ do not know the chat or the host.',
};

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
  // ---- web: the public chat page; chat-core and chat-ui through their index files
  {
    files: ['web/src/**/*.ts'],
    languageOptions: {
      parserOptions: {project: path.join(web, 'tsconfig.json'), tsconfigRootDir: web},
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^\\.\\./(?!\\.\\./chat-(core|ui)/src/index\\.ts$)',
              message: 'web imports chat-core and chat-ui (their index) and its own modules only.',
            },
            {
              group: ['node:*', 'vscode', 'fs', 'path', 'os', 'child_process'],
              message: 'web runs in a browser: no Node, no VS Code.',
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', 'process', 'require', 'acquireVsCodeApi'],
      '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
    },
  },
  // the gate runs on the server, in Node, next to 9router
  {
    files: ['web/gate/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: path.join(web, 'gate', 'tsconfig.json'),
        tsconfigRootDir: web,
      },
    },
  },
  {
    files: ['web/test/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: path.join(web, 'test', 'tsconfig.json'),
        tsconfigRootDir: web,
      },
    },
  },
  // ---- the extension: VS Code only at its edges (platform/, language/, the view
  // provider, the composition root); agents/ and services/ are plain Node
  {
    files: ['vscode/src/**/*.ts'],
    languageOptions: {
      parserOptions: {project: path.join(ext, 'tsconfig.json'), tsconfigRootDir: ext},
    },
    rules: {
      'no-restricted-imports': ['error', {patterns: [NOT_UI, NO_VSCODE]}],
      '@typescript-eslint/no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
    },
  },
  {
    files: ['vscode/src/agents/**/*.ts', 'vscode/src/services/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {patterns: [NOT_UI, NO_VSCODE, NO_HOST]}],
    },
  },
  {
    files: [
      'vscode/src/extension.ts',
      'vscode/src/chat/view-provider.ts',
      'vscode/src/platform/**/*.ts',
      'vscode/src/language/**/*.ts',
    ],
    rules: {'no-restricted-imports': ['error', {patterns: [NOT_UI]}]},
  },
  // the sandbox's helper, run by 9router's node
  {
    files: ['vscode/hermes/*.js'],
    languageOptions: {sourceType: 'commonjs', globals: {...globals.node}},
    rules: {'prettier/prettier': 'off', quotes: 'off', 'prefer-arrow-callback': 'off'},
  },
  // ---- tests
  {
    files: ['vscode/test/**/*.mjs'],
    languageOptions: {sourceType: 'module', globals: {...globals.node}},
    rules: {
      'n/no-unpublished-import': 'off',
      'no-unused-vars': ['error', {argsIgnorePattern: '^_'}],
      'prettier/prettier': 'off',
      quotes: 'off',
      'prefer-arrow-callback': 'off',
    },
  },
];
