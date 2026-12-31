import js from '@eslint/js'
import prettier from 'eslint-plugin-prettier'
import hooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import ignores from './eslint.ignores.mjs'

export default [
    {ignores},
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx}'],
        plugins: {'react-hooks': hooks, prettier},
        rules: {
            ...hooks.configs.recommended.rules,
            '@typescript-eslint/no-explicit-any': 'warn',
            '@typescript-eslint/no-unused-vars': ['warn', {argsIgnorePattern: '^_'}],
            eqeqeq: ['error', 'always', {null: 'ignore'}],
            'no-var': 'error',
            'prettier/prettier': 'warn',
            'no-irregular-whitespace': ['error', {skipJSXText: true}],
            'prefer-const': 'warn'
        }
    }
]
