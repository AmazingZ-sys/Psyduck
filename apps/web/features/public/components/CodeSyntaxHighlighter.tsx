import { Fragment } from "react";

type TokenKind = "plain" | "comment" | "keyword" | "string" | "number" | "type" | "func";

interface CodeToken {
  kind: TokenKind;
  value: string;
}

const SUPPORTED_LANGUAGES = new Set([
  "ts",
  "tsx",
  "typescript",
  "js",
  "jsx",
  "javascript",
  "json",
  "sql",
  "bash",
  "sh",
  "shell",
  "zsh",
  "css",
  "scss",
  "python",
  "py",
  "go",
  "rust",
  "rs",
  "yaml",
  "yml",
]);

const KEYWORDS = new Set([
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "defer",
  "def",
  "delete",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "fn",
  "for",
  "from",
  "func",
  "function",
  "if",
  "impl",
  "import",
  "in",
  "interface",
  "let",
  "match",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "pub",
  "public",
  "readonly",
  "return",
  "select",
  "static",
  "struct",
  "switch",
  "throw",
  "true",
  "try",
  "type",
  "typeof",
  "undefined",
  "use",
  "var",
  "void",
  "where",
  "while",
  "yield",
  // SQL keywords
  "SELECT",
  "FROM",
  "WHERE",
  "INSERT",
  "INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE",
  "CREATE",
  "TABLE",
  "INDEX",
  "JOIN",
  "INNER",
  "LEFT",
  "ON",
  "AND",
  "OR",
  "NOT",
  "NULL",
  "ORDER",
  "BY",
  "GROUP",
  "LIMIT",
  "OFFSET",
  "AS",
  "RETURNING",
]);

const TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|--[^\n]*|#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(\d+(?:\.\d+)?)\b|\b([A-Z][A-Za-z0-9_]*)\b|\b([a-zA-Z_$][a-zA-Z0-9_$]*)(?=\s*\()|\b([a-zA-Z_$][a-zA-Z0-9_$]*)\b/g;

function tokenize(code: string, language: string): CodeToken[] {
  const normalized = language.trim().toLowerCase();
  if (!normalized || !SUPPORTED_LANGUAGES.has(normalized)) {
    return [{ kind: "plain", value: code }];
  }

  const tokens: CodeToken[] = [];
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ kind: "plain", value: code.slice(lastIndex, match.index) });
    }

    const [full, comment, str, num, pascal, funcName, ident] = match;
    if (comment) {
      tokens.push({ kind: "comment", value: comment });
    } else if (str) {
      tokens.push({ kind: "string", value: str });
    } else if (num) {
      tokens.push({ kind: "number", value: num });
    } else if (pascal) {
      tokens.push({
        kind: KEYWORDS.has(pascal) ? "keyword" : "type",
        value: pascal,
      });
    } else if (funcName) {
      tokens.push({
        kind: KEYWORDS.has(funcName) ? "keyword" : "func",
        value: funcName,
      });
    } else if (ident) {
      tokens.push({
        kind: KEYWORDS.has(ident) ? "keyword" : "plain",
        value: ident,
      });
    } else {
      tokens.push({ kind: "plain", value: full });
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < code.length) {
    tokens.push({ kind: "plain", value: code.slice(lastIndex) });
  }

  return tokens;
}

const KIND_CLASS: Record<TokenKind, string | undefined> = {
  plain: undefined,
  comment: "tok-comment",
  keyword: "tok-keyword",
  string: "tok-string",
  number: "tok-number",
  type: "tok-type",
  func: "tok-func",
};

export function HighlightedCode({ code, language }: { code: string; language: string }) {
  const tokens = tokenize(code, language);
  return (
    <>
      {tokens.map((token, idx) => {
        const className = KIND_CLASS[token.kind];
        if (!className) {
          return <Fragment key={idx}>{token.value}</Fragment>;
        }
        return (
          <span key={idx} className={className}>
            {token.value}
          </span>
        );
      })}
    </>
  );
}
