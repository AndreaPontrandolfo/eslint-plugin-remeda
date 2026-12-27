/**
 * Rule to check if array.length comparisons or negated isEmpty calls should be replaced with R.hasAtLeast.
 */

import { isEmpty, isNumber } from "lodash-es";
import {
  AST_NODE_TYPES,
  ASTUtils,
  ESLintUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import { getDocsUrl } from "../util/getDocsUrl";
import { getRemedaContext, isCallToRemedaMethod } from "../util/remedaUtil";

export const RULE_NAME = "prefer-has-atleast";
const LENGTH_COMPARISON_MESSAGE =
  "Prefer R.hasAtLeast over array.length comparison";
const NEGATED_ISEMPTY_MESSAGE =
  "Prefer R.hasAtLeast(data, 1) over negated R.isEmpty for better type narrowing";

type MessageIds =
  | "prefer-has-atleast"
  | "prefer-has-atleast-over-negated-isempty";
type Options = [];

function isArrayLengthProperty(
  node: TSESTree.Node,
): node is TSESTree.MemberExpression {
  return (
    node.type === AST_NODE_TYPES.MemberExpression &&
    !node.computed &&
    node.property.type === AST_NODE_TYPES.Identifier &&
    node.property.name === "length"
  );
}

function isNumberLiteral(node: TSESTree.Node): node is TSESTree.Literal {
  return node.type === AST_NODE_TYPES.Literal && isNumber(node.value);
}

function getNumberValue(node: TSESTree.Node): number | null {
  if (isNumberLiteral(node)) {
    return node.value as number;
  }

  return null;
}

export default ESLintUtils.RuleCreator(getDocsUrl)<Options, MessageIds>({
  name: RULE_NAME,
  meta: {
    type: "problem",
    docs: {
      description:
        "enforce R.hasAtLeast over array.length comparison or negated R.isEmpty.",
      url: getDocsUrl(RULE_NAME),
    },
    fixable: "code",
    schema: [],
    messages: {
      "prefer-has-atleast": LENGTH_COMPARISON_MESSAGE,
      "prefer-has-atleast-over-negated-isempty": NEGATED_ISEMPTY_MESSAGE,
    },
  },
  defaultOptions: [],
  create(context) {
    const { sourceCode } = context;
    const remedaContext = getRemedaContext(context);

    const remedaImports = sourceCode.ast.body.flatMap((statement) => {
      return statement.type === AST_NODE_TYPES.ImportDeclaration &&
        statement.source.value === "remeda" &&
        statement.importKind !== "type"
        ? statement.specifiers
        : [];
    });

    function getHasAtLeastCallee(node: TSESTree.BinaryExpression) {
      const scope = sourceCode.getScope(node);

      // An import can be shadowed at the comparison site.
      for (const specifier of remedaImports) {
        const { name } = specifier.local;

        if (ASTUtils.findVariable(scope, name)?.defs[0]?.node !== specifier) {
          continue;
        }

        if (specifier.type === AST_NODE_TYPES.ImportNamespaceSpecifier) {
          return `${name}.hasAtLeast`;
        }
        if (
          specifier.type === AST_NODE_TYPES.ImportSpecifier &&
          specifier.importKind !== "type" &&
          specifier.imported.type === AST_NODE_TYPES.Identifier &&
          specifier.imported.name === "hasAtLeast"
        ) {
          return name;
        }
      }

      const binding = ASTUtils.findVariable(scope, "R");

      if (binding && isEmpty(binding.defs) && remedaContext.pragma === "R") {
        return "R.hasAtLeast";
      }

      const declaration = binding?.defs[0]?.node;

      if (
        declaration?.type !== AST_NODE_TYPES.VariableDeclarator ||
        declaration.id.type !== AST_NODE_TYPES.Identifier ||
        declaration.parent.kind !== "const" ||
        declaration.range[1] > node.range[0]
      ) {
        return;
      }

      const { init } = declaration;
      const declarationScope = sourceCode.getScope(declaration);

      if (
        init?.type === AST_NODE_TYPES.CallExpression &&
        init.callee.type === AST_NODE_TYPES.Identifier &&
        init.callee.name === "require" &&
        init.arguments.length === 1 &&
        init.arguments[0].type === AST_NODE_TYPES.Literal &&
        init.arguments[0].value === "remeda" &&
        isEmpty(ASTUtils.findVariable(declarationScope, "require")?.defs)
      ) {
        return "R.hasAtLeast";
      }
    }

    function isRemedaIsEmptyCall(
      node: TSESTree.Node,
    ): node is TSESTree.CallExpression {
      return (
        node.type === AST_NODE_TYPES.CallExpression &&
        // @ts-expect-error
        isCallToRemedaMethod(node, "isEmpty", remedaContext)
      );
    }

    function reportArrayLengthComparison(
      node: TSESTree.BinaryExpression,
      arrayNode: TSESTree.Expression,
      numberNode: TSESTree.Expression,
      operator: string,
    ) {
      const numberValue = getNumberValue(numberNode);

      if (numberValue === null) {
        return;
      }

      let targetNumber: number;

      // Array lengths are integers, so use the smallest length that passes.
      switch (operator) {
        case ">=":
        case "<=": {
          targetNumber = Math.ceil(numberValue);

          break;
        }
        case ">":
        case "<": {
          targetNumber = Math.floor(numberValue) + 1;

          break;
        }
        default: {
          return;
        }
      }

      context.report({
        node,
        messageId: "prefer-has-atleast",
        fix(fixer) {
          const callee = getHasAtLeastCallee(node);

          if (!callee) {
            return null;
          }

          const arrayText = sourceCode.getText(arrayNode);
          const arrayArgument =
            arrayNode.type === AST_NODE_TYPES.SequenceExpression
              ? `(${arrayText})`
              : arrayText;

          return fixer.replaceText(
            node,
            `${callee}(${arrayArgument}, ${targetNumber.toString()})`,
          );
        },
      });
    }

    return {
      BinaryExpression(node) {
        if (
          node.operator === ">=" &&
          isArrayLengthProperty(node.left) &&
          isNumberLiteral(node.right)
        ) {
          reportArrayLengthComparison(node, node.left.object, node.right, ">=");
        } else if (
          node.operator === "<=" &&
          isNumberLiteral(node.left) &&
          isArrayLengthProperty(node.right)
        ) {
          reportArrayLengthComparison(node, node.right.object, node.left, "<=");
        } else if (
          node.operator === ">" &&
          isArrayLengthProperty(node.left) &&
          isNumberLiteral(node.right)
        ) {
          reportArrayLengthComparison(node, node.left.object, node.right, ">");
        } else if (
          node.operator === "<" &&
          isNumberLiteral(node.left) &&
          isArrayLengthProperty(node.right)
        ) {
          reportArrayLengthComparison(node, node.right.object, node.left, "<");
        } else if (
          (node.operator === "===" || node.operator === "!==") &&
          ((node.left.type === AST_NODE_TYPES.Literal &&
            node.left.value === false) ||
            (node.right.type === AST_NODE_TYPES.Literal &&
              node.right.value === false) ||
            (node.left.type === AST_NODE_TYPES.Literal &&
              node.left.value === true) ||
            (node.right.type === AST_NODE_TYPES.Literal &&
              node.right.value === true))
        ) {
          let isEmptyCall: TSESTree.CallExpression | null = null;

          if (isRemedaIsEmptyCall(node.left)) {
            isEmptyCall = node.left;
          } else if (isRemedaIsEmptyCall(node.right)) {
            isEmptyCall = node.right;
          }

          if (isEmptyCall && !isEmpty(isEmptyCall.arguments)) {
            // Only report if it's a negated comparison (isEmpty === false or isEmpty !== true)
            const isNegated =
              (node.operator === "===" &&
                node.left.type === AST_NODE_TYPES.Literal &&
                node.left.value === false) ||
              (node.operator === "===" &&
                node.right.type === AST_NODE_TYPES.Literal &&
                node.right.value === false) ||
              (node.operator === "!==" &&
                node.left.type === AST_NODE_TYPES.Literal &&
                node.left.value === true) ||
              (node.operator === "!==" &&
                node.right.type === AST_NODE_TYPES.Literal &&
                node.right.value === true);

            if (isNegated) {
              context.report({
                node,
                messageId: "prefer-has-atleast-over-negated-isempty",
                fix(fixer) {
                  return fixer.replaceText(
                    node,
                    `R.hasAtLeast(${sourceCode.getText(isEmptyCall.arguments[0])}, 1)`,
                  );
                },
              });
            }
          }
        }
      },
      UnaryExpression(node) {
        if (node.operator !== "!" || !isRemedaIsEmptyCall(node.argument)) {
          return;
        }

        const isEmptyCall = node.argument;

        if (isEmpty(isEmptyCall.arguments)) {
          return;
        }

        context.report({
          node,
          messageId: "prefer-has-atleast-over-negated-isempty",
          fix(fixer) {
            return fixer.replaceText(
              node,
              `R.hasAtLeast(${sourceCode.getText(isEmptyCall.arguments[0])}, 1)`,
            );
          },
        });
      },
    };
  },
});
