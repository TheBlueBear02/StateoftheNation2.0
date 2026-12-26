import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

/** Next.js recommended rules (React, hooks, accessibility basics, Core Web Vitals, TypeScript). */
const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // `const { a: _a, ...rest } = obj` is how we drop a field; allow the `_` prefix.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      // Most hits are the "setLoading(true) at the top of a fetch effect" pattern in the
      // data hooks. Kept as a warning until those hooks move to a shared fetch helper.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    ignores: [
      '.next/**',
      '.claude/**',
      'node_modules/**',
      'next-env.d.ts',
      'design/**',
      'Layer 1 - Gathering Data/**',
    ],
  },
]

export default eslintConfig
