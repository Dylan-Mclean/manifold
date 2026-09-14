/* A small Python interpreter, written to be watched rather than to be fast.
 *
 * Why an interpreter at all: the renderer's Content-Security-Policy has no
 * `unsafe-eval`, deliberately (see the note at the top of math/compile.ts), so
 * `new Function` and `eval` are both unavailable — and even if they were not,
 * running a user's JavaScript would make the algorithm visualiser a script
 * host. Everything here is a tree walk over an AST this file produced, so the
 * worst a hostile program can do is run out of its step budget.
 *
 * Why Python: it is the language algorithms are written in when the point is to
 * read them. The subset is chosen to be exactly what the classic sorting,
 * searching and graph algorithms need and nothing else — statements, `if`,
 * `while`, `for … in range`, `def`, lists, slices, and the arithmetic. There
 * are no classes, no imports, no exceptions, no dictionaries, no comprehensions
 * and no strings beyond a literal. A program that needs any of those gets a
 * parse error naming the line, which is a better outcome than a half-supported
 * feature that works until it does not.
 *
 * Every statement passes through `hooks.onStatement`, and every list subscript
 * and comparison through a hook of its own. That is what makes the same source
 * text drive the animation, the operation counts and the complexity fit: there
 * is one implementation being measured, not a display copy and a real copy that
 * can disagree.
 */

export type Value = number | boolean | string | Value[] | null;

export class PyliteError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(message);
    this.name = 'PyliteError';
  }
}

// --------------------------------------------------------------- tokenising

type TokenKind = 'number' | 'string' | 'name' | 'op' | 'newline' | 'indent' | 'dedent' | 'eof';

interface Token {
  kind: TokenKind;
  text: string;
  line: number;
}

const KEYWORDS = new Set([
  'if', 'elif', 'else', 'while', 'for', 'in', 'def', 'return', 'break', 'continue',
  'and', 'or', 'not', 'True', 'False', 'None', 'pass',
]);

/* Longest first: `//=` must be found before `//`, and `<=` before `<`. */
const OPERATORS = [
  '//=', '**=', '==', '!=', '<=', '>=', '//', '**', '+=', '-=', '*=', '/=', '%=',
  '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', ',', ':', '.',
];

export function tokenise(source: string): Token[] {
  const tokens: Token[] = [];
  const indents: number[] = [0];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  /* Bracket depth, so a list literal or a call may be written across several
   * lines without the newline ending the statement — which is how anybody
   * actually writes a graph out in source. */
  let depth = 0;

  for (let ln = 0; ln < lines.length; ln++) {
    const raw = lines[ln];
    const lineNo = ln + 1;

    if (depth === 0) {
      const stripped = raw.replace(/#.*$/, '').trim();
      if (!stripped) continue; // blank or comment-only: no INDENT, no NEWLINE
      const width = countIndent(raw, lineNo);
      const top = indents[indents.length - 1];
      if (width > top) {
        indents.push(width);
        tokens.push({ kind: 'indent', text: '', line: lineNo });
      } else if (width < top) {
        while (indents.length > 1 && width < indents[indents.length - 1]) {
          indents.pop();
          tokens.push({ kind: 'dedent', text: '', line: lineNo });
        }
        if (indents[indents.length - 1] !== width) {
          throw new PyliteError('This line does not line up with any block above it', lineNo);
        }
      }
    }

    let i = 0;
    while (i < raw.length) {
      const c = raw[i];
      if (c === ' ' || c === '\t') {
        i++;
        continue;
      }
      if (c === '#') break;

      if (c === '"' || c === "'") {
        const end = raw.indexOf(c, i + 1);
        if (end < 0) throw new PyliteError('Unterminated string', lineNo);
        tokens.push({ kind: 'string', text: raw.slice(i + 1, end), line: lineNo });
        i = end + 1;
        continue;
      }

      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(raw[i + 1] ?? ''))) {
        const m = /^[0-9]*\.?[0-9]+(e[+-]?[0-9]+)?/i.exec(raw.slice(i));
        if (!m) throw new PyliteError(`Could not read a number at "${raw.slice(i, i + 8)}"`, lineNo);
        tokens.push({ kind: 'number', text: m[0], line: lineNo });
        i += m[0].length;
        continue;
      }

      if (/[A-Za-z_]/.test(c)) {
        const m = /^[A-Za-z_]\w*/.exec(raw.slice(i));
        if (!m) throw new PyliteError('Could not read a name', lineNo);
        tokens.push({ kind: 'name', text: m[0], line: lineNo });
        i += m[0].length;
        continue;
      }

      const op = OPERATORS.find((o) => raw.startsWith(o, i));
      if (!op) throw new PyliteError(`This character means nothing here: ${c}`, lineNo);
      if (op === '(' || op === '[') depth++;
      if (op === ')' || op === ']') depth = Math.max(0, depth - 1);
      tokens.push({ kind: 'op', text: op, line: lineNo });
      i += op.length;
    }

    if (depth === 0 && tokens.length && tokens[tokens.length - 1].kind !== 'newline') {
      tokens.push({ kind: 'newline', text: '', line: lineNo });
    }
  }

  const last = lines.length;
  while (indents.length > 1) {
    indents.pop();
    tokens.push({ kind: 'dedent', text: '', line: last });
  }
  tokens.push({ kind: 'eof', text: '', line: last });
  return tokens;
}

/** Indentation width, with tabs rejected rather than silently guessed at. */
function countIndent(raw: string, line: number): number {
  let n = 0;
  for (const ch of raw) {
    if (ch === ' ') n++;
    else if (ch === '\t') throw new PyliteError('Indent with spaces rather than tabs', line);
    else break;
  }
  return n;
}

// ------------------------------------------------------------------- syntax

export type Expr =
  | { type: 'num'; value: number; line: number }
  | { type: 'str'; value: string; line: number }
  | { type: 'bool'; value: boolean; line: number }
  | { type: 'none'; line: number }
  | { type: 'name'; name: string; line: number }
  | { type: 'list'; items: Expr[]; line: number }
  | { type: 'unary'; op: string; operand: Expr; line: number }
  | { type: 'binary'; op: string; left: Expr; right: Expr; line: number }
  | { type: 'compare'; ops: string[]; operands: Expr[]; line: number }
  | { type: 'logical'; op: 'and' | 'or'; left: Expr; right: Expr; line: number }
  | { type: 'index'; target: Expr; index: Expr; line: number }
  | { type: 'slice'; target: Expr; from: Expr | null; to: Expr | null; line: number }
  | { type: 'call'; callee: string; args: Expr[]; line: number }
  | { type: 'method'; target: Expr; name: string; args: Expr[]; line: number };

export type Stmt =
  | { type: 'assign'; targets: Expr[]; values: Expr[]; line: number }
  | { type: 'augment'; op: string; target: Expr; value: Expr; line: number }
  | { type: 'expr'; value: Expr; line: number }
  | { type: 'if'; branches: { test: Expr; body: Stmt[] }[]; otherwise: Stmt[]; line: number }
  | { type: 'while'; test: Expr; body: Stmt[]; line: number }
  | { type: 'for'; name: string; iterable: Expr; body: Stmt[]; line: number }
  | { type: 'def'; name: string; params: string[]; body: Stmt[]; line: number }
  | { type: 'return'; value: Expr | null; line: number }
  | { type: 'break'; line: number }
  | { type: 'continue'; line: number }
  | { type: 'pass'; line: number };

class Parser {
  private at = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.at + offset, this.tokens.length - 1)];
  }
  private next(): Token {
    return this.tokens[this.at++];
  }
  private isOp(text: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.kind === 'op' && t.text === text;
  }
  private isName(text: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.kind === 'name' && t.text === text;
  }
  private eatOp(text: string): boolean {
    if (!this.isOp(text)) return false;
    this.at++;
    return true;
  }
  private expectOp(text: string): void {
    if (!this.eatOp(text)) {
      throw new PyliteError(`Expected "${text}" here`, this.peek().line);
    }
  }
  private expectKind(kind: TokenKind, what: string): Token {
    const t = this.peek();
    if (t.kind !== kind) throw new PyliteError(`Expected ${what}`, t.line);
    return this.next();
  }

  parseProgram(): Stmt[] {
    const body: Stmt[] = [];
    while (this.peek().kind !== 'eof') {
      if (this.peek().kind === 'newline') {
        this.at++;
        continue;
      }
      body.push(this.parseStatement());
    }
    return body;
  }

  private parseBlock(): Stmt[] {
    this.expectOp(':');
    this.expectKind('newline', 'a line break after ":"');
    this.expectKind('indent', 'an indented block');
    const body: Stmt[] = [];
    while (this.peek().kind !== 'dedent' && this.peek().kind !== 'eof') {
      if (this.peek().kind === 'newline') {
        this.at++;
        continue;
      }
      body.push(this.parseStatement());
    }
    if (this.peek().kind === 'dedent') this.at++;
    if (!body.length) throw new PyliteError('This block is empty', this.peek().line);
    return body;
  }

  private parseStatement(): Stmt {
    const t = this.peek();
    const line = t.line;

    if (t.kind === 'name') {
      switch (t.text) {
        case 'if':
          return this.parseIf();
        case 'while': {
          this.at++;
          const test = this.parseExpression();
          return { type: 'while', test, body: this.parseBlock(), line };
        }
        case 'for': {
          this.at++;
          const name = this.expectKind('name', 'a loop variable').text;
          if (!this.isName('in')) throw new PyliteError('Expected "in" after the loop variable', line);
          this.at++;
          const iterable = this.parseExpression();
          return { type: 'for', name, iterable, body: this.parseBlock(), line };
        }
        case 'def': {
          this.at++;
          const name = this.expectKind('name', 'a function name').text;
          this.expectOp('(');
          const params: string[] = [];
          if (!this.isOp(')')) {
            do {
              params.push(this.expectKind('name', 'a parameter name').text);
            } while (this.eatOp(','));
          }
          this.expectOp(')');
          return { type: 'def', name, params, body: this.parseBlock(), line };
        }
        case 'return': {
          this.at++;
          const value = this.peek().kind === 'newline' ? null : this.parseExpression();
          this.endStatement();
          return { type: 'return', value, line };
        }
        case 'break':
          this.at++;
          this.endStatement();
          return { type: 'break', line };
        case 'continue':
          this.at++;
          this.endStatement();
          return { type: 'continue', line };
        case 'pass':
          this.at++;
          this.endStatement();
          return { type: 'pass', line };
        default:
          break;
      }
    }

    /* An assignment is only recognisable after its left-hand side has been
     * parsed as an expression, which is why this is not a separate branch
     * above: `a[i]` and `a[i] = 3` begin identically. */
    const first = this.parseExpression();
    if (this.isOp(',') || this.isOp('=')) {
      const targets = [first];
      while (this.eatOp(',')) targets.push(this.parseExpression());
      this.expectOp('=');
      const values = [this.parseExpression()];
      while (this.eatOp(',')) values.push(this.parseExpression());
      this.endStatement();
      if (targets.length !== values.length) {
        throw new PyliteError(
          `${targets.length} names on the left but ${values.length} values on the right`,
          line,
        );
      }
      for (const target of targets) assertAssignable(target, line);
      return { type: 'assign', targets, values, line };
    }

    for (const op of ['+=', '-=', '*=', '/=', '//=', '%=', '**=']) {
      if (this.isOp(op)) {
        this.at++;
        const value = this.parseExpression();
        this.endStatement();
        assertAssignable(first, line);
        return { type: 'augment', op: op.slice(0, -1), target: first, value, line };
      }
    }

    this.endStatement();
    return { type: 'expr', value: first, line };
  }

  private endStatement(): void {
    if (this.peek().kind === 'newline') this.at++;
    else if (this.peek().kind !== 'eof' && this.peek().kind !== 'dedent') {
      throw new PyliteError('Unexpected extra code at the end of this line', this.peek().line);
    }
  }

  private parseIf(): Stmt {
    const line = this.peek().line;
    this.at++;
    const branches: { test: Expr; body: Stmt[] }[] = [];
    branches.push({ test: this.parseExpression(), body: this.parseBlock() });
    let otherwise: Stmt[] = [];
    for (;;) {
      if (this.isName('elif')) {
        this.at++;
        branches.push({ test: this.parseExpression(), body: this.parseBlock() });
        continue;
      }
      if (this.isName('else')) {
        this.at++;
        otherwise = this.parseBlock();
      }
      break;
    }
    return { type: 'if', branches, otherwise, line };
  }

  // --- expressions, loosest binding first

  parseExpression(): Expr {
    return this.parseOr();
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.isName('or')) {
      const line = this.next().line;
      left = { type: 'logical', op: 'or', left, right: this.parseAnd(), line };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseNot();
    while (this.isName('and')) {
      const line = this.next().line;
      left = { type: 'logical', op: 'and', left, right: this.parseNot(), line };
    }
    return left;
  }

  private parseNot(): Expr {
    if (this.isName('not')) {
      const line = this.next().line;
      return { type: 'unary', op: 'not', operand: this.parseNot(), line };
    }
    return this.parseComparison();
  }

  /* Chained comparisons are supported because `0 <= i < n` is how the bounds
   * check in a graph algorithm is actually written, and silently parsing it as
   * `(0 <= i) < n` would give the wrong answer without an error. */
  private parseComparison(): Expr {
    const first = this.parseSum();
    const ops: string[] = [];
    const operands: Expr[] = [first];
    while (this.isOp('<') || this.isOp('>') || this.isOp('<=') || this.isOp('>=') || this.isOp('==') || this.isOp('!=')) {
      ops.push(this.next().text);
      operands.push(this.parseSum());
    }
    if (!ops.length) return first;
    return { type: 'compare', ops, operands, line: first.line };
  }

  private parseSum(): Expr {
    let left = this.parseProduct();
    while (this.isOp('+') || this.isOp('-')) {
      const t = this.next();
      left = { type: 'binary', op: t.text, left, right: this.parseProduct(), line: t.line };
    }
    return left;
  }

  private parseProduct(): Expr {
    let left = this.parseUnary();
    while (this.isOp('*') || this.isOp('/') || this.isOp('//') || this.isOp('%')) {
      const t = this.next();
      left = { type: 'binary', op: t.text, left, right: this.parseUnary(), line: t.line };
    }
    return left;
  }

  private parseUnary(): Expr {
    if (this.isOp('-') || this.isOp('+')) {
      const t = this.next();
      return { type: 'unary', op: t.text, operand: this.parseUnary(), line: t.line };
    }
    return this.parsePower();
  }

  /** Right-associative, as in Python: 2 ** 3 ** 2 is 512. */
  private parsePower(): Expr {
    const base = this.parsePostfix();
    if (this.isOp('**')) {
      const t = this.next();
      return { type: 'binary', op: '**', left: base, right: this.parseUnary(), line: t.line };
    }
    return base;
  }

  private parsePostfix(): Expr {
    let node = this.parseAtom();
    for (;;) {
      if (this.isOp('[')) {
        const line = this.next().line;
        if (this.isOp(':')) {
          this.at++;
          const to = this.isOp(']') ? null : this.parseExpression();
          this.expectOp(']');
          node = { type: 'slice', target: node, from: null, to, line };
          continue;
        }
        const index = this.parseExpression();
        if (this.eatOp(':')) {
          const to = this.isOp(']') ? null : this.parseExpression();
          this.expectOp(']');
          node = { type: 'slice', target: node, from: index, to, line };
        } else {
          this.expectOp(']');
          node = { type: 'index', target: node, index, line };
        }
        continue;
      }
      if (this.isOp('.')) {
        const line = this.next().line;
        const name = this.expectKind('name', 'a method name').text;
        this.expectOp('(');
        const args = this.parseArgs();
        node = { type: 'method', target: node, name, args, line };
        continue;
      }
      break;
    }
    return node;
  }

  private parseArgs(): Expr[] {
    const args: Expr[] = [];
    if (!this.isOp(')')) {
      do {
        args.push(this.parseExpression());
      } while (this.eatOp(','));
    }
    this.expectOp(')');
    return args;
  }

  private parseAtom(): Expr {
    const t = this.peek();
    if (t.kind === 'number') {
      this.at++;
      return { type: 'num', value: Number(t.text), line: t.line };
    }
    if (t.kind === 'string') {
      this.at++;
      return { type: 'str', value: t.text, line: t.line };
    }
    if (t.kind === 'name') {
      if (t.text === 'True' || t.text === 'False') {
        this.at++;
        return { type: 'bool', value: t.text === 'True', line: t.line };
      }
      if (t.text === 'None') {
        this.at++;
        return { type: 'none', line: t.line };
      }
      if (KEYWORDS.has(t.text)) throw new PyliteError(`"${t.text}" cannot appear here`, t.line);
      this.at++;
      if (this.isOp('(')) {
        this.at++;
        return { type: 'call', callee: t.text, args: this.parseArgs(), line: t.line };
      }
      return { type: 'name', name: t.text, line: t.line };
    }
    if (this.isOp('(')) {
      this.at++;
      const first = this.parseExpression();
      if (this.isOp(',')) {
        const items = [first];
        while (this.eatOp(',')) {
          if (this.isOp(')')) break;
          items.push(this.parseExpression());
        }
        this.expectOp(')');
        return { type: 'list', items, line: t.line };
      }
      this.expectOp(')');
      return first;
    }
    if (this.isOp('[')) {
      this.at++;
      const items: Expr[] = [];
      if (!this.isOp(']')) {
        do {
          if (this.isOp(']')) break;
          items.push(this.parseExpression());
        } while (this.eatOp(','));
      }
      this.expectOp(']');
      return { type: 'list', items, line: t.line };
    }
    throw new PyliteError(t.kind === 'newline' ? 'This line is incomplete' : `Unexpected "${t.text}"`, t.line);
  }
}

function assertAssignable(target: Expr, line: number): void {
  if (target.type === 'name' || target.type === 'index') return;
  throw new PyliteError('Only a name or a list element can be assigned to', line);
}

export function parse(source: string): Stmt[] {
  return new Parser(tokenise(source)).parseProgram();
}

// -------------------------------------------------------------- interpreting

/**
 * Everything the outside world is told while a program runs.
 *
 * `onStatement` fires before each statement, which is what drives the line
 * highlight and the step timeline. The rest are what the visualisers and the
 * operation counter are built from — and because they are hooks on the one
 * interpreter, the counts always describe the code on screen.
 */
export interface RunHooks {
  onStatement?(line: number): void;
  /** Any comparison operator, including each link of a chained one. */
  onCompare?(line: number): void;
  onRead?(list: Value[], index: number, line: number): void;
  onWrite?(list: Value[], index: number, value: Value, line: number): void;
  /** Both elements of `a[i], a[j] = a[j], a[i]`, once, after the exchange. */
  onSwap?(list: Value[], i: number, j: number, line: number): void;
}

export interface RunOptions {
  /** Names bound before the program starts: its input. */
  globals?: Record<string, Value>;
  hooks?: RunHooks;
  /** Statements executed before the run is abandoned. */
  maxSteps?: number;
  /** Nested user-function calls before the run is abandoned. */
  maxDepth?: number;
}

export interface RunResult {
  /** The value of a top-level `return`, if the program has one. */
  value: Value;
  /** Every global name at the end of the run. */
  globals: Record<string, Value>;
  steps: number;
}

const BREAK = { signal: 'break' } as const;
const CONTINUE = { signal: 'continue' } as const;
interface ReturnSignal {
  signal: 'return';
  value: Value;
}
type Signal = typeof BREAK | typeof CONTINUE | ReturnSignal | null;

interface FunctionValue {
  params: string[];
  body: Stmt[];
}

class Interpreter {
  private steps = 0;
  private depth = 0;
  private readonly functions = new Map<string, FunctionValue>();
  private readonly hooks: RunHooks;
  private readonly maxSteps: number;
  private readonly maxDepth: number;
  private globals: Record<string, Value> = {};

  constructor(options: RunOptions) {
    this.hooks = options.hooks ?? {};
    this.maxSteps = options.maxSteps ?? 2_000_000;
    this.maxDepth = options.maxDepth ?? 200;
  }

  run(program: Stmt[], globals: Record<string, Value>): RunResult {
    this.globals = globals;
    // Functions are hoisted so a program may call one defined further down,
    // which is how a driver at the top of the file reads best.
    this.hoist(program);
    const signal = this.execBlock(program, globals);
    return {
      value: signal && signal.signal === 'return' ? signal.value : null,
      globals,
      steps: this.steps,
    };
  }

  private hoist(body: Stmt[]): void {
    for (const s of body) {
      if (s.type === 'def') this.functions.set(s.name, { params: s.params, body: s.body });
    }
  }

  private execBlock(body: Stmt[], env: Record<string, Value>): Signal {
    for (const stmt of body) {
      const signal = this.exec(stmt, env);
      if (signal) return signal;
    }
    return null;
  }

  private tick(line: number): void {
    this.steps += 1;
    if (this.steps > this.maxSteps) {
      throw new PyliteError(
        `This program ran for more than ${this.maxSteps.toLocaleString()} steps — it is probably looping forever`,
        line,
      );
    }
    this.hooks.onStatement?.(line);
  }

  private exec(stmt: Stmt, env: Record<string, Value>): Signal {
    this.tick(stmt.line);
    switch (stmt.type) {
      case 'pass':
      case 'def':
        return null;

      case 'expr':
        this.eval(stmt.value, env);
        return null;

      case 'assign': {
        /* Right-hand side first, all of it, before any target is written. That
         * is what makes `a[i], a[j] = a[j], a[i]` an exchange rather than two
         * copies of one element — the single most common line in this whole
         * catalogue, and the one a naive left-to-right loop gets wrong. */
        const values = stmt.values.map((v) => this.eval(v, env));
        const written: { list: Value[]; index: number }[] = [];
        for (let i = 0; i < stmt.targets.length; i++) {
          const where = this.assign(stmt.targets[i], values[i], env, stmt.line);
          if (where) written.push(where);
        }
        if (written.length === 2 && written[0].list === written[1].list) {
          this.hooks.onSwap?.(written[0].list, written[0].index, written[1].index, stmt.line);
        }
        return null;
      }

      case 'augment': {
        const current = this.eval(stmt.target, env);
        const value = this.binary(stmt.op, current, this.eval(stmt.value, env), stmt.line);
        this.assign(stmt.target, value, env, stmt.line);
        return null;
      }

      case 'if': {
        for (const branch of stmt.branches) {
          if (truthy(this.eval(branch.test, env))) return this.execBlock(branch.body, env);
        }
        return this.execBlock(stmt.otherwise, env);
      }

      case 'while': {
        while (truthy(this.eval(stmt.test, env))) {
          const signal = this.execBlock(stmt.body, env);
          if (signal === BREAK) break;
          if (signal && signal !== CONTINUE) return signal;
          this.tick(stmt.line);
        }
        return null;
      }

      case 'for': {
        const iterable = this.eval(stmt.iterable, env);
        if (!Array.isArray(iterable)) {
          throw new PyliteError('Only a list or range(…) can be looped over', stmt.line);
        }
        // A copy, so a body that appends to the list it is iterating terminates.
        for (const item of [...iterable]) {
          env[stmt.name] = item;
          const signal = this.execBlock(stmt.body, env);
          if (signal === BREAK) break;
          if (signal && signal !== CONTINUE) return signal;
          this.tick(stmt.line);
        }
        return null;
      }

      case 'return':
        return { signal: 'return', value: stmt.value ? this.eval(stmt.value, env) : null };

      case 'break':
        return BREAK;

      case 'continue':
        return CONTINUE;
    }
  }

  /** Writes a value, and reports where if the target was a list element. */
  private assign(
    target: Expr,
    value: Value,
    env: Record<string, Value>,
    line: number,
  ): { list: Value[]; index: number } | null {
    if (target.type === 'name') {
      env[target.name] = value;
      return null;
    }
    if (target.type === 'index') {
      const list = this.eval(target.target, env);
      if (!Array.isArray(list)) throw new PyliteError('Only a list can be indexed', line);
      const index = this.indexOf(list, this.eval(target.index, env), line);
      list[index] = value;
      this.hooks.onWrite?.(list, index, value, line);
      return { list, index };
    }
    throw new PyliteError('Only a name or a list element can be assigned to', line);
  }

  private indexOf(list: Value[], raw: Value, line: number): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      throw new PyliteError('A list index has to be a whole number', line);
    }
    // Python's negative indexing, because a[-1] is idiomatic and its absence
    // would be a silent out-of-range rather than an obvious missing feature.
    const index = raw < 0 ? list.length + Math.trunc(raw) : Math.trunc(raw);
    if (index < 0 || index >= list.length) {
      throw new PyliteError(`Index ${raw} is outside a list of length ${list.length}`, line);
    }
    return index;
  }

  private eval(expr: Expr, env: Record<string, Value>): Value {
    switch (expr.type) {
      case 'num':
        return expr.value;
      case 'str':
        return expr.value;
      case 'bool':
        return expr.value;
      case 'none':
        return null;

      case 'name': {
        if (!(expr.name in env)) throw new PyliteError(`${expr.name} has no value yet`, expr.line);
        return env[expr.name];
      }

      case 'list':
        return expr.items.map((item) => this.eval(item, env));

      case 'unary': {
        const v = this.eval(expr.operand, env);
        if (expr.op === 'not') return !truthy(v);
        const n = numeric(v, expr.line);
        return expr.op === '-' ? -n : n;
      }

      case 'binary':
        return this.binary(expr.op, this.eval(expr.left, env), this.eval(expr.right, env), expr.line);

      case 'logical': {
        const left = this.eval(expr.left, env);
        if (expr.op === 'and') return truthy(left) ? this.eval(expr.right, env) : left;
        return truthy(left) ? left : this.eval(expr.right, env);
      }

      case 'compare': {
        // Each link is its own comparison, and each is counted: `a <= b < c`
        // really does ask the machine two questions.
        let left = this.eval(expr.operands[0], env);
        for (let i = 0; i < expr.ops.length; i++) {
          const right = this.eval(expr.operands[i + 1], env);
          this.hooks.onCompare?.(expr.line);
          if (!compare(expr.ops[i], left, right, expr.line)) return false;
          left = right;
        }
        return true;
      }

      case 'index': {
        const list = this.eval(expr.target, env);
        if (!Array.isArray(list)) throw new PyliteError('Only a list can be indexed', expr.line);
        const index = this.indexOf(list, this.eval(expr.index, env), expr.line);
        this.hooks.onRead?.(list, index, expr.line);
        return list[index];
      }

      case 'slice': {
        const list = this.eval(expr.target, env);
        if (!Array.isArray(list)) throw new PyliteError('Only a list can be sliced', expr.line);
        const from = expr.from ? clampSlice(numeric(this.eval(expr.from, env), expr.line), list.length) : 0;
        const to = expr.to ? clampSlice(numeric(this.eval(expr.to, env), expr.line), list.length) : list.length;
        // A slice is a copy in Python, and merge sort depends on it being one.
        return list.slice(from, Math.max(from, to));
      }

      case 'call':
        return this.call(expr, env);

      case 'method':
        return this.method(expr, env);
    }
  }

  private call(expr: Extract<Expr, { type: 'call' }>, env: Record<string, Value>): Value {
    const user = this.functions.get(expr.callee);
    if (user) {
      if (expr.args.length !== user.params.length) {
        throw new PyliteError(
          `${expr.callee} takes ${user.params.length} argument(s), got ${expr.args.length}`,
          expr.line,
        );
      }
      const args = expr.args.map((a) => this.eval(a, env));
      this.depth += 1;
      if (this.depth > this.maxDepth) {
        this.depth -= 1;
        throw new PyliteError(`${expr.callee} called itself more than ${this.maxDepth} deep`, expr.line);
      }
      /* Python's scope rule, implemented with a prototype: reads fall through
       * to the globals, writes always land on the call's own object. So a
       * heuristic function can read the coordinates it was handed at the top of
       * the file, while a recursive merge sort never sees its parent's `mid`
       * — the fallback is to the module, never to the caller. */
      const local: Record<string, Value> = Object.create(this.globals) as Record<string, Value>;
      user.params.forEach((p, i) => {
        local[p] = args[i];
      });
      const signal = this.execBlock(user.body, local);
      this.depth -= 1;
      return signal && signal.signal === 'return' ? signal.value : null;
    }

    const args = expr.args.map((a) => this.eval(a, env));
    return builtin(expr.callee, args, expr.line);
  }

  private method(expr: Extract<Expr, { type: 'method' }>, env: Record<string, Value>): Value {
    const target = this.eval(expr.target, env);
    if (!Array.isArray(target)) throw new PyliteError(`Only a list has a .${expr.name}() method`, expr.line);
    const args = expr.args.map((a) => this.eval(a, env));
    switch (expr.name) {
      case 'append': {
        if (args.length !== 1) throw new PyliteError('append takes one value', expr.line);
        target.push(args[0]);
        this.hooks.onWrite?.(target, target.length - 1, args[0], expr.line);
        return null;
      }
      case 'pop': {
        if (!target.length) throw new PyliteError('pop from an empty list', expr.line);
        if (!args.length) return target.pop() ?? null;
        const index = this.indexOf(target, args[0], expr.line);
        return target.splice(index, 1)[0];
      }
      case 'insert': {
        if (args.length !== 2) throw new PyliteError('insert takes an index and a value', expr.line);
        target.splice(Math.trunc(numeric(args[0], expr.line)), 0, args[1]);
        return null;
      }
      case 'reverse':
        target.reverse();
        return null;
      default:
        throw new PyliteError(`Lists have no .${expr.name}() here`, expr.line);
    }
  }

  private binary(op: string, left: Value, right: Value, line: number): Value {
    if (op === '+' && Array.isArray(left) && Array.isArray(right)) return [...left, ...right];
    if (op === '*' && Array.isArray(left) && typeof right === 'number') {
      const out: Value[] = [];
      for (let i = 0; i < Math.max(0, Math.trunc(right)); i++) out.push(...left.map(copyOf));
      return out;
    }
    if (op === '+' && typeof left === 'string' && typeof right === 'string') return left + right;

    const a = numeric(left, line);
    const b = numeric(right, line);
    switch (op) {
      case '+':
        return a + b;
      case '-':
        return a - b;
      case '*':
        return a * b;
      case '/':
        if (b === 0) throw new PyliteError('Division by zero', line);
        return a / b;
      case '//':
        if (b === 0) throw new PyliteError('Division by zero', line);
        // Python floors; JavaScript's / truncates towards zero. -7 // 2 is -4.
        return Math.floor(a / b);
      case '%':
        if (b === 0) throw new PyliteError('Division by zero', line);
        return a - b * Math.floor(a / b);
      case '**':
        return Math.pow(a, b);
      default:
        throw new PyliteError(`Unsupported operator ${op}`, line);
    }
  }
}

function compare(op: string, left: Value, right: Value, line: number): boolean {
  if (op === '==' || op === '!=') {
    const same = deepEqual(left, right);
    return op === '==' ? same : !same;
  }
  const a = numeric(left, line);
  const b = numeric(right, line);
  switch (op) {
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    default:
      throw new PyliteError(`Unsupported comparison ${op}`, line);
  }
}

function deepEqual(a: Value, b: Value): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  return a === b;
}

const copyOf = (v: Value): Value => (Array.isArray(v) ? v.map(copyOf) : v);

function clampSlice(raw: number, length: number): number {
  const i = raw < 0 ? length + Math.trunc(raw) : Math.trunc(raw);
  return Math.max(0, Math.min(length, i));
}

function truthy(v: Value): boolean {
  if (v === null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v.length > 0;
  return v.length > 0;
}

function numeric(v: Value, line: number): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  throw new PyliteError(`Expected a number, got ${describe(v)}`, line);
}

function describe(v: Value): string {
  if (v === null) return 'None';
  if (Array.isArray(v)) return 'a list';
  if (typeof v === 'string') return 'a string';
  return String(v);
}

function builtin(name: string, args: Value[], line: number): Value {
  const num = (i: number) => numeric(args[i], line);
  switch (name) {
    case 'len': {
      const v = args[0];
      if (Array.isArray(v)) return v.length;
      if (typeof v === 'string') return v.length;
      throw new PyliteError('len() needs a list', line);
    }
    case 'range': {
      const start = args.length > 1 ? num(0) : 0;
      const stop = args.length > 1 ? num(1) : num(0);
      const step = args.length > 2 ? num(2) : 1;
      if (step === 0) throw new PyliteError('range() step cannot be zero', line);
      const out: Value[] = [];
      /* Bounded rather than trusted: range(10**9) is a plausible typo and an
       * unbounded loop here would hang the tab before the step budget, which
       * only counts statements, ever noticed. */
      const count = Math.max(0, Math.ceil((stop - start) / step));
      if (count > 5_000_000) throw new PyliteError('range() is too large', line);
      for (let i = 0; i < count; i++) out.push(start + i * step);
      return out;
    }
    case 'abs':
      return Math.abs(num(0));
    case 'min':
    case 'max': {
      const pick = name === 'min' ? Math.min : Math.max;
      const values = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      if (!values.length) throw new PyliteError(`${name}() of an empty list`, line);
      return values.map((v) => numeric(v, line)).reduce((acc, v) => pick(acc, v));
    }
    case 'sum': {
      const values = Array.isArray(args[0]) ? args[0] : args;
      return values.reduce<number>((acc, v) => acc + numeric(v, line), 0);
    }
    case 'int':
      return Math.trunc(num(0));
    case 'float':
      return num(0);
    case 'list': {
      const v = args[0];
      if (!Array.isArray(v)) throw new PyliteError('list() needs a list', line);
      return [...v];
    }
    default:
      throw new PyliteError(`There is no function called ${name} here`, line);
  }
}

/**
 * Runs a parsed program. Throws PyliteError, which carries the line.
 *
 * The globals object passed in is the one the program runs against, and the
 * program writes to it — a caller that wants its own copy left alone must make
 * one. Copying here instead would be the safer-looking choice and the wrong
 * one: a watcher holding the object it handed over would then be watching a
 * dead copy while the program changed something else, which is a bug that
 * produces an empty animation and no error at all.
 */
export function execute(program: Stmt[], options: RunOptions = {}): RunResult {
  return new Interpreter(options).run(program, options.globals ?? {});
}

/** Parses and runs in one go, for callers that do not reuse the AST. */
export function run(source: string, options: RunOptions = {}): RunResult {
  return execute(parse(source), options);
}
