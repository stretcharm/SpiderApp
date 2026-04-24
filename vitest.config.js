module.exports = {
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.spec.js"],
    exclude: ["tests/e2e/**"]
  }
};
