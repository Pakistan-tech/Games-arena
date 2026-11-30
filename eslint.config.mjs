import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'android/**/*', 'ios/**/*', 'node_modules/**/*', 'src/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
