/**
 * Safe recursive-descent mathematical expression evaluator.
 * Supports +, -, *, /, %, ^, parentheses, constants (pi, e),
 * and standard math functions without eval() or new Function().
 */

type Token =
  | { type: "num"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "paren"; value: "(" | ")" }
  | { type: "comma" };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  abs: (x) => Math.abs(x),
  sqrt: (x) => {
    if (x < 0) throw new Error("Square root of negative number");
    return Math.sqrt(x);
  },
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  log: (x) => {
    if (x <= 0) throw new Error("Logarithm input must be positive");
    return Math.log10(x);
  },
  ln: (x) => {
    if (x <= 0) throw new Error("Natural log input must be positive");
    return Math.log(x);
  },
  pow: (a, b) => Math.pow(a, b),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
};

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dots = 0;
      while (i < expr.length && /[0-9._]/.test(expr[i])) {
        if (expr[i] === ".") dots++;
        if (dots > 1) throw new Error("Invalid number format");
        if (expr[i] !== "_") numStr += expr[i];
        i++;
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error("Invalid number");
      tokens.push({ type: "num", value });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        ident += expr[i];
        i++;
      }
      tokens.push({ type: "ident", value: ident.toLowerCase() });
      continue;
    }

    if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch });
      i++;
      continue;
    }

    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }

    if ("+-*/%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }

    throw new Error(`Unsupported character: ${ch}`);
  }

  return tokens;
}

export function evaluateSafeMath(expression: string): number {
  const clean = expression.trim();
  if (!clean || clean.length > 300) {
    throw new Error("Expression must be between 1 and 300 characters.");
  }

  const tokens = tokenize(clean);
  if (tokens.length === 0) throw new Error("Empty expression.");

  let pos = 0;
  let depth = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (
      peek()?.type === "op" &&
      (peek() as { type: "op"; value: string }).value.match(/^[+-]$/)
    ) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (
      peek()?.type === "op" &&
      (peek() as { type: "op"; value: string }).value.match(/^[*/%]$/)
    ) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parsePower();
      if ((op === "/" || op === "%") && right === 0) {
        throw new Error("Division by zero");
      }
      left = op === "*" ? left * right : op === "/" ? left / right : left % right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek()?.type === "op" && (peek() as { type: "op"; value: string }).value === "^") {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === "op") {
      const op = (peek() as { type: "op"; value: string }).value;
      if (op === "+" || op === "-") {
        consume();
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression");

    if (tok.type === "num") {
      consume();
      return tok.value;
    }

    if (tok.type === "paren" && tok.value === "(") {
      if (++depth > 25) throw new Error("Expression nesting too deep");
      consume();
      const val = parseExpression();
      const closing = consume();
      if (!closing || closing.type !== "paren" || closing.value !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      depth--;
      return val;
    }

    if (tok.type === "ident") {
      consume();
      const name = tok.value;
      if (peek()?.type === "paren" && (peek() as { type: "paren"; value: string }).value === "(") {
        const fn = FUNCTIONS[name];
        if (!fn) throw new Error(`Unknown function: ${name}`);
        if (++depth > 25) throw new Error("Expression nesting too deep");
        consume(); // '('
        const args: number[] = [];
        if (!(peek()?.type === "paren" && (peek() as { type: "paren"; value: string }).value === ")")) {
          args.push(parseExpression());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseExpression());
          }
        }
        const closing = consume();
        if (!closing || closing.type !== "paren" || closing.value !== ")") {
          throw new Error("Missing closing parenthesis in function call");
        }
        depth--;
        return fn(...args);
      }
      if (name in CONSTANTS) return CONSTANTS[name];
      throw new Error(`Unknown identifier: ${name}`);
    }

    throw new Error("Invalid syntax in math expression");
  }

  const result = parseExpression();
  if (pos !== tokens.length) {
    throw new Error("Unexpected trailing tokens in expression");
  }
  if (!Number.isFinite(result)) {
    throw new Error("Result is not a finite number");
  }
  return result;
}
