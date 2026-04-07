const vscode = require("vscode");
const ts = require("typescript");

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
  console.log("HueScript activated");

  try {
    const disposable = vscode.commands.registerCommand(
      "huescript.helloWorld",
      () => {
        console.log("COMMAND TRIGGERED");
        vscode.window.showInformationMessage("Hello World");
      },
    );

    context.subscriptions.push(disposable);
  } catch (e) {
    console.error("Command registration failed:", e);
  }

  const provider = {
    provideInlayHints(document) {
      console.log("Running on:", document.fileName);

      // CHECKING FOR JS FILE
      if (document.languageId !== "javascript") {
        console.log("Not a JS file");
        return [];
      }

      try {
        const text = document.getText();
        const fileName = document.fileName;

        const sourceFile = ts.createSourceFile(
          fileName,
          text,
          ts.ScriptTarget.Latest,
          true,
        );

        const compilerHost = ts.createCompilerHost({
          allowJs: true,
          checkJs: true,
        });

        compilerHost.getSourceFile = () => sourceFile;

        const program = ts.createProgram(
          [fileName],
          { allowJs: true, checkJs: true },
          compilerHost,
        );

        const checker = program.getTypeChecker();

        const hints = [];

        const typeHistory = {};

        function visit(node) {
          if (ts.isVariableDeclaration(node) && node.name) {
            const type = checker.getTypeAtLocation(node);
            const typeStr = checker.typeToString(type);

            // console.log("Type found:", node.name.getText(), typeStr);

            const pos = document.positionAt(node.name.getEnd());

            const varName = node.name.getText();

            if (!typeHistory[varName]) {
              typeHistory[varName] = [];
            }

            typeHistory[varName] = [{ type: typeStr, position: pos }];

            hints.push(
              new vscode.InlayHint(
                pos,
                `: ${typeStr}`,
                vscode.InlayHintKind.Type,
              ),
            );
          } else if (ts.isFunctionDeclaration(node) && node.name) {
            const signature = checker.getSignatureFromDeclaration(node);

            if (signature) {
              const returnType = checker.getReturnTypeOfSignature(signature);
              const typeStr = checker.typeToString(returnType);

              const pos = document.positionAt(node.name.getEnd());

              hints.push(
                new vscode.InlayHint(
                  pos,
                  `: ${typeStr}`,
                  vscode.InlayHintKind.Type,
                ),
              );
            }
          } else if (ts.isBinaryExpression(node)) {
            if (node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
              if (ts.isIdentifier(node.left)) {
                const varName = node.left.getText();

                const type = checker.getTypeAtLocation(node.right);
                const typeStr = getReadableType(type, checker);

                const pos = document.positionAt(node.left.getEnd());

                if (!typeHistory[varName]) {
                  typeHistory[varName] = [];
                }

                const history = typeHistory[varName];
                const prev = history[history.length - 1];

                if (prev && prev.type !== typeStr) {
                  hints.push(
                    new vscode.InlayHint(
                      pos,
                      `⚠️ ${prev.type} → ${typeStr}`,
                      vscode.InlayHintKind.Parameter,
                    ),
                  );
                }

                history.push({ type: typeStr, position: pos });
              }
            }
          }

          ts.forEachChild(node, visit);
        }

        visit(sourceFile);

        return hints;
      } catch (err) {
        console.error("ERROR:", err);
        return [];
      }
    },
  };

  context.subscriptions.push(
    vscode.languages.registerInlayHintsProvider(
      { language: "javascript" },
      provider,
    ),
  );
}

function deactivate() {}

function getReadableType(type, checker) {
  if (type.isLiteral && type.isLiteral()) {
    return checker.typeToString(checker.getBaseTypeOfLiteralType(type));
  }

  return checker.typeToString(type);
}

module.exports = {
  activate,
  deactivate,
};
