import { run } from "eslint-vitest-rule-tester";
import rule from "../../../src/rules/prefer-has-atleast";
import { fromMessage, withDefaultPragma } from "../testUtil/optionsUtil";

const remedaImport = 'import * as R from "remeda"; ';
const toErrorObject = fromMessage(rule.meta.messages["prefer-has-atleast"]);
const toEmptyErrorObject = fromMessage(
  rule.meta.messages["prefer-has-atleast-over-negated-isempty"],
);

await run({
  name: "prefer-has-atleast",
  rule,
  parserOptions: {
    sourceType: "module",
  },
  valid: [
    "R.hasAtLeast(arr, 3)",
    "R.hasAtLeast(arr, 1)",
    "arr.length === 3",
    "arr.length < 3",
    "arr.length <= 3",
    "arr.length !== 3",
    "arr.length == 3",
    "arr.length != 3",
    "3 > arr.length",
    "3 === arr.length",
    "otherValue >= 3",
    `${remedaImport}const items = [1, 2, 3], length = 0; items[length] > 2`,
    `${remedaImport}const items = [1, 2, 3], length = 0; 2 < items[length]`,
    "R.isEmpty(arr)",
    "R.isEmpty(arr) === true",
    "R.isEmpty(arr) !== false",
  ].map(withDefaultPragma),
  invalid: [
    ...[
      // Array length comparisons
      { code: "arr.length >= 3", output: "R.hasAtLeast(arr, 3)" },
      { code: "arr.length > 2", output: "R.hasAtLeast(arr, 3)" },
      { code: "3 <= arr.length", output: "R.hasAtLeast(arr, 3)" },
      { code: "2 < arr.length", output: "R.hasAtLeast(arr, 3)" },
      { code: "arr.length >= 0", output: "R.hasAtLeast(arr, 0)" },
      { code: "arr.length > 0", output: "R.hasAtLeast(arr, 1)" },
      { code: "0 <= arr.length", output: "R.hasAtLeast(arr, 0)" },
      { code: "0 < arr.length", output: "R.hasAtLeast(arr, 1)" },
      { code: "arr.length >= 2.5", output: "R.hasAtLeast(arr, 3)" },
      { code: "arr.length > 2.5", output: "R.hasAtLeast(arr, 3)" },
      { code: "2.5 <= arr.length", output: "R.hasAtLeast(arr, 3)" },
      { code: "2.5 < arr.length", output: "R.hasAtLeast(arr, 3)" },
      {
        code: "(calls++, arr).length > 1",
        output: "R.hasAtLeast((calls++, arr), 2)",
      },
      {
        code: "1 < (calls++, arr).length",
        output: "R.hasAtLeast((calls++, arr), 2)",
      },
    ]
      .map(({ code, output }) => {
        return {
          code: remedaImport + code,
          output: remedaImport + output,
        };
      })
      .map(toErrorObject),
    ...[
      {
        code: 'import * as M from "remeda"; items.length > 2',
        output: 'import * as M from "remeda"; M.hasAtLeast(items, 3)',
      },
      {
        code: 'import { hasAtLeast as enough } from "remeda"; 2 < items.length',
        output:
          'import { hasAtLeast as enough } from "remeda"; enough(items, 3)',
      },
      {
        code: 'const R = require("remeda"); items.length >= 3',
        output: 'const R = require("remeda"); R.hasAtLeast(items, 3)',
      },
      {
        code: "arr.length > 2",
        settings: { remeda: { pragma: "R" } },
        languageOptions: { globals: { R: "readonly" } },
        output: "R.hasAtLeast(arr, 3)",
      },
      // Keep the diagnostic when the call would be unbound or use another R.
      {
        code: 'import { isEmpty } from "remeda"; if (items.length > 2) {}',
        output: null,
      },
      { code: "items.length > 2", output: null },
      withDefaultPragma({ code: "items.length >= 3", output: null }),
      {
        code: `${remedaImport}function check(R) { return items.length > 2; }`,
        output: null,
      },
      {
        code: 'import * as R from "other"; items.length > 2',
        output: null,
      },
      {
        code: `function check(require) {
          const R = require("remeda");
          return items.length > 2;
        }`,
        output: null,
      },
      { code: 'items.length > 2; const R = require("remeda");', output: null },
    ].map(toErrorObject),
    ...[
      // Negated isEmpty patterns
      "!R.isEmpty(arr)",
      "R.isEmpty(arr) === false",
      "false === R.isEmpty(arr)",
      "R.isEmpty(arr) !== true",
      "true !== R.isEmpty(arr)",
    ]
      .map(withDefaultPragma)
      .map(toEmptyErrorObject),
  ],
});
