const js = require("@eslint/js");

module.exports = [
  js.configs.recommended,
  {
    ignores: ["dist/**", "dist-web/**", "tmpdist/**", "tmp/**", ".claude/**"]
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: {
        require: "readonly",
        module: "readonly",
        __dirname: "readonly",
        process: "readonly",
        console: "readonly",
        window: "readonly",
        document: "readonly",
        getComputedStyle: "readonly",
        localStorage: "readonly",
        structuredClone: "readonly"
      }
    },
    rules: {
      "no-unused-vars": ["warn", { "argsIgnorePattern": "^_" }]
    }
  },
  {
    files: ["src/renderer/**/*.js"],
    languageOptions: {
      globals: {
        window: "readonly",
        document: "readonly"
      }
    }
  },
  {
    files: ["tests/**/*.js"],
    languageOptions: {
      sourceType: "module",
      globals: {
        describe: "readonly",
        it: "readonly",
        expect: "readonly",
        setTimeout: "readonly",
        Buffer: "readonly",
        vi: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly"
      }
    }
  }
  ,
  {
    files: ["rollup.config.js", "rollup.config.*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module"
    }
  }
];
