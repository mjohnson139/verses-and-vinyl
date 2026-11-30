import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/*', 'coverage/*'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // The domain stays pure: no React, no React Native, no Expo, no platform APIs.
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['react', 'react-*', 'react-native', 'react-native-*', 'expo', 'expo-*', '@expo/*', '@react-native-*/*'] },
      ],
    },
  },
);
