// https://docs.expo.dev/guides/using-eslint/
module.exports = {
  extends: 'expo',
  rules: {
    // eslint-config-expo 58 enables the React Compiler diagnostics as errors.
    // The app predates the compiler and uses established patterns (Animated
    // value refs read in render styles, mount guards, effects that seed state),
    // so the diagnostics are kept visible as warnings while those call sites
    // migrate deliberately. They are lint-clean of real errors.
    'react-hooks/refs': 'warn',
    'react-hooks/set-state-in-effect': 'warn',
    'react-hooks/purity': 'warn',
    'react-hooks/preserve-manual-memoization': 'warn',
  },
};
