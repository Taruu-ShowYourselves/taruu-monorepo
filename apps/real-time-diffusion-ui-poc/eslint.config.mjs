import tseslint from 'typescript-eslint';

/**
 * The layers, lowest first (docs/REAL_TIME_DIFFUSION_UI.md §2). A module may
 * import from its own layer and the ones below it; never from above.
 */
const LAYERS = ['tokens', 'text', 'layout', 'components', 'paint', 'pages', 'runtime'];

const above = (layer) => LAYERS.slice(LAYERS.indexOf(layer) + 1);

// A colour typed into a component is a tuned literal; it belongs to a token
// row (docs/REAL_TIME_DIFFUSION_UI.md §4).
const NO_HEX = {
  selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
  message: 'Colours are tokens: ask for an ink or a surface, never a hex.',
};

// A number may name a token (a spacing row, a step, a line count), sit in a
// named const, or be 0, 1 or 2 - never appear bare in a component's body.
const NO_BARE_NUMBER = {
  selector: [
    'Literal[raw=/^[0-9]/]',
    ':not([value=0]):not([value=1]):not([value=2])',
    ":not(VariableDeclaration[kind='const'] Literal)",
    ':not(CallExpression[callee.property.name=/^(space|font|measure|lineHeight|radius|rule)$/] > Literal)',
    ':not(Property[key.name=/^(step|lines|balance|weight)$/] > Literal)',
  ].join(''),
  message: 'A bare number is a tuned literal: name it as a const or take it from the theme.',
};

const layerRules = LAYERS.map((layer) => ({
  files: [`src/${layer}/**/*.ts`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: above(layer).map((upper) => ({
          group: [`**/${upper}/*`],
          message: `${layer} may not import from ${upper}; the layers are ${LAYERS.join(' <- ')}.`,
        })),
      },
    ],
  },
}));

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'public/**'] },
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'no-restricted-syntax': ['error', NO_HEX],
    },
  },
  ...layerRules,
  {
    // Everything below runtime is pure: no browser globals, no DOM types.
    files: ['src/{tokens,text,layout,components,paint,pages}/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'requestAnimationFrame',
        'OffscreenCanvas',
        'fetch',
        'WebSocket',
      ],
    },
  },
  {
    // A size, offset or share typed into a component is a tuned literal (§4).
    files: ['src/{components,layout,paint}/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', NO_HEX, NO_BARE_NUMBER] },
  },
  {
    files: ['**/*.test.ts', 'tests/**'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // Plain-module scripts (the servers, the build) carry no types to check.
    files: ['**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  }
);
