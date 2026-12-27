import { run } from "eslint-vitest-rule-tester";
import rule from "../../../src/rules/prefer-has-atleast";
import { fromMessage, withDefaultPragma } from "../testUtil/optionsUtil";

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
      .map(withDefaultPragma)
      .map(toErrorObject),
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
