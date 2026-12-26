export default {
  test: {
    // Both files build the same wasm file, so they must not run at the same time.
    fileParallelism: false,
    forceRerunTriggers: [
      '**/tests/fixtures/**',
      '**/src/**',
    ],
  },
};
