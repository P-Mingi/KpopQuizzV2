// CHANTIER-1 lot T2: the reader of page sources. It reads a file with the TypeScript parser and answers questions about its
// syntax tree, so a comment, a string or dead code never counts as a fact. page-registry.test.ts is its only user.
//
// What it reads:
//   metadataOutcomes  every object the exported `metadata` or `generateMetadata` of a file can produce: the initializer, each
//                     return, both sides of a ternary, and the returns of a helper the file calls (followed through imports).
//                     Each outcome says its robots, its canonical and the conditions on the way to it.
//   exits             how the default export ends: the first unconditional redirect() or notFound(), and the conditions of
//                     every `if (...) notFound()` or redirect.
//   sitemapRows       the values of a property (`url`, `path`) inside one function, with constants resolved.
//   hrefs             the addresses the `href` of a file can take: a literal, a constant, a property of a constant object, a
//                     path function followed with its arguments. Both sides of a condition it cannot decide are kept.
//   hrefExpressions   the source text of every `href` that is not a plain string, with its line.
//   jsonLdTypes, robotsMetaTags, indexFalseCount, importsOf, ifStatements, initializerText, returnTexts, identifiers,
//   comments          small facts by name.
//   judgePage         the verdict on one page for one site, from the facts above (second half of the file).
// What it does not do: it runs nothing. For the metadata it follows no value through a function parameter: an expression
// it does not understand is returned as `opaque`, with its text, and the test fails on it: nothing is guessed. For an
// `href` it follows a string argument into a path function, and no further: an item of a list, a lookup or a value read
// from data is not followed, and that `href` gives no address. In a robots object only `index` and `follow` are read:
// any other key that can close a page (googleBot) makes the value opaque. No regular expression
// runs over a source file: the two used here read the text of one syntax node (a condition on the site, a parameter).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import ts from 'typescript';

export type Robots =
  | { readonly is: 'unset' }
  | { readonly is: 'noindex' }
  | { readonly is: 'index' }
  /**
   * A function decides: `robots: f(x)`, `robots: { index: f(x) }` or a spread `...f(x)`. `from` is the file that declares it, `args` the
   * source text of its arguments and `values` what each one is when it is a constant string (an unknown part is written `{}`).
   */
  | { readonly is: 'call'; readonly fn: string; readonly from: string | null; readonly args: readonly string[]; readonly values: readonly (string | null)[] }
  /** An expression decides (a ternary, a spread under a condition): `on` is its source text. */
  | { readonly is: 'conditional'; readonly on: string }
  | { readonly is: 'opaque'; readonly text: string };

export type Canonical =
  | { readonly is: 'unset' }
  /** `alternates.canonical` is written in `file` (the page, or the helper that builds the alternates). */
  | { readonly is: 'set'; readonly file: string; readonly text: string }
  | { readonly is: 'opaque'; readonly text: string };

export interface Outcome {
  /** The file and the line of the object, from src/. */
  readonly file: string;
  readonly line: number;
  readonly shape: 'object' | 'empty' | 'opaque';
  readonly text: string;
  /** The conditions that hold on the way to this outcome, each as source text (a negated one starts with `!`). */
  readonly guards: readonly string[];
  readonly robots: Robots;
  readonly canonical: Canonical;
  /** The other files crossed to reach it (helpers). */
  readonly via: readonly string[];
}

export interface Exits {
  /** The conditions under which the default export answers not found or redirects, as source text. */
  readonly guards: readonly string[];
  /** The top-level statements of the default export, in order, as far as an exit can be judged. */
  readonly steps: readonly ExitStep[];
}
export type ExitStep =
  | { readonly kind: 'exit'; readonly call: 'redirect' | 'permanentRedirect' | 'notFound' }
  | { readonly kind: 'if'; readonly cond: string; readonly then: readonly ExitStep[]; readonly hasElse: boolean }
  | { readonly kind: 'returns' }
  | { readonly kind: 'other' };

export interface IfFact {
  readonly cond: string;
  /** The functions called inside the condition. */
  readonly condCalls: readonly string[];
  /** The functions called inside the `then` branch. */
  readonly thenCalls: readonly string[];
  /** The functions called inside the `else` branch. */
  readonly elseCalls: readonly string[];
  readonly thenReturns: boolean;
}

export interface RowFacts {
  /** The values of the property, constants resolved, an unknown part written `{}`. */
  readonly values: readonly string[];
  /** Every identifier named inside the function (or the branch). */
  readonly identifiers: ReadonlySet<string>;
}

const EXIT_CALLS = new Set(['redirect', 'permanentRedirect', 'notFound']);
const MAX_DEPTH = 6;
/** How deep a string is followed (constants, objects, path functions), and how many values one expression may take. */
const MAX_STRING_DEPTH = 14;
const MAX_VALUES = 24;
/** The keys of a robots object that cannot close a page for one crawler only. Any other key is not judged. */
const ROBOTS_KEYS = new Set(['index', 'follow', 'nocache', 'noarchive', 'nosnippet', 'noimageindex', 'max-snippet', 'max-image-preview', 'max-video-preview']);

const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();

function unwrap(node: ts.Expression): ts.Expression {
  let e = node;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isAwaitExpression(e) || ts.isNonNullExpression(e)) e = e.expression;
  return e;
}

/** The source text of the opposite of a condition. */
function negate(cond: ts.Expression, sf: ts.SourceFile): string {
  const c = ts.isParenthesizedExpression(cond) ? cond.expression : cond;
  if (ts.isPrefixUnaryExpression(c) && c.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = ts.isParenthesizedExpression(c.operand) ? c.operand.expression : c.operand;
    return squash(inner.getText(sf));
  }
  const simple = ts.isIdentifier(c) || ts.isCallExpression(c) || ts.isPropertyAccessExpression(c) || ts.isElementAccessExpression(c);
  return simple ? `!${squash(c.getText(sf))}` : `!(${squash(c.getText(sf))})`;
}

const nameOf = (name: ts.PropertyName | undefined): string | null =>
  !name ? null : ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name) ? name.text : null;

function property(obj: ts.ObjectLiteralExpression, name: string): ts.PropertyAssignment | ts.ShorthandPropertyAssignment | null {
  for (const p of obj.properties) {
    if ((ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && nameOf(p.name) === name) return p;
  }
  return null;
}

const isExported = (node: ts.Node): boolean => (ts.canHaveModifiers(node) ? ts.getModifiers(node) ?? [] : []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const isDefault = (node: ts.Node): boolean => (ts.canHaveModifiers(node) ? ts.getModifiers(node) ?? [] : []).some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

type FnLike = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;
const asFn = (node: ts.Node | undefined): FnLike | null =>
  node && (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isFunctionExpression(node)) ? node : null;

/** Visits the nodes of `root` that run as part of it: the bodies of nested functions are skipped. */
function visitOwn(root: ts.Node, visit: (node: ts.Node) => void): void {
  const walk = (node: ts.Node): void => {
    if (node !== root && ts.isFunctionLike(node)) return;
    visit(node);
    ts.forEachChild(node, walk);
  };
  ts.forEachChild(root, walk);
}

/** The name of the function a call statement calls, when it is one of the exits. */
function exitCall(stmt: ts.Statement): 'redirect' | 'permanentRedirect' | 'notFound' | null {
  if (!ts.isExpressionStatement(stmt) && !ts.isReturnStatement(stmt)) return null;
  const e = stmt.expression ? unwrap(stmt.expression) : null;
  if (!e || !ts.isCallExpression(e) || !ts.isIdentifier(e.expression) || !EXIT_CALLS.has(e.expression.text)) return null;
  return e.expression.text as 'redirect' | 'permanentRedirect' | 'notFound';
}

interface Found {
  readonly file: string;
  readonly node: ts.Node;
}

export interface PageSources {
  /** True when the file exists under src/. */
  exists(file: string): boolean;
  /** The file an import written in `from` points to, from src/, or null. */
  resolve(from: string, spec: string): string | null;
  /** True when the file exports `metadata` or `generateMetadata` (itself or by a re-export). */
  exportsMetadata(file: string): boolean;
  metadataOutcomes(file: string, stopAt?: ReadonlySet<string>): Outcome[];
  exits(file: string): Exits;
  robotsMetaTags(file: string): { readonly content: string; readonly guards: readonly string[]; readonly line: number }[];
  indexFalseCount(file: string): number;
  propertyCount(file: string, name: string): number;
  jsonLdTypes(file: string): string[];
  hrefs(file: string): string[];
  /** Every `href` that is not a plain string: its source text and its line. */
  hrefExpressions(file: string): { readonly text: string; readonly line: number }[];
  /** Every identifier written in the file. */
  identifiers(file: string): ReadonlySet<string>;
  /** The text of every comment of the file. */
  comments(file: string): string[];
  /** The source text of every return expression of the function `fn` of a file, nested functions left out. */
  returnTexts(file: string, fn: string): string[];
  importsOf(file: string): string[];
  /** The source text of the arguments of every call of the function `fn` written in a file. */
  callArguments(file: string, fn: string): string[][];
  ifStatements(file: string): IfFact[];
  /** The source text of the initializer of the variable `name` (module level, or inside the function `inFn`), or null. */
  initializerText(file: string, name: string, inFn?: string): string | null;
  sitemapRows(file: string, fn: string, prop: string, branch?: { readonly cond: string; readonly take: 'then' | 'rest' }): RowFacts;
}

/** `virtual` replaces the disk for the files it names (path from src/, to its text): the unit tests of the reader use it. */
export function readPageSources(srcDir: string, virtual: ReadonlyMap<string, string> = new Map()): PageSources {
  const parsed = new Map<string, ts.SourceFile | null>();
  const has = (file: string): boolean => virtual.has(file) || existsSync(join(srcDir, file));
  const read = (file: string): string | null => virtual.get(file) ?? (existsSync(join(srcDir, file)) ? readFileSync(join(srcDir, file), 'utf8') : null);

  function source(file: string): ts.SourceFile | null {
    const hit = parsed.get(file);
    if (hit !== undefined) return hit;
    const text = read(file);
    const sf = text === null ? null : ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    parsed.set(file, sf);
    return sf;
  }

  function resolve(from: string, spec: string): string | null {
    const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? join(dirname(from), spec) : null;
    if (base === null || base.startsWith('..')) return null;
    return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((c) => /\.tsx?$/.test(c) && has(c)) ?? null;
  }

  /** A module-level declaration by name, or null (a parameter is not one). */
  function local(file: string, name: string, at: ts.Node): Found | null {
    const found = declared(file, name, at);
    return found === 'parameter' ? null : found;
  }

  /** The declaration an exported name of a file stands for, re-exports followed. */
  function exported(file: string, name: string, depth = 0): Found | null {
    const sf = source(file);
    if (!sf || depth > MAX_DEPTH) return null;
    for (const st of sf.statements) {
      if (ts.isFunctionDeclaration(st) && isExported(st) && (name === 'default' ? isDefault(st) : st.name?.text === name && !isDefault(st))) return { file, node: st };
      if (ts.isVariableStatement(st) && isExported(st)) {
        for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name) return { file, node: d };
      }
      if (ts.isExportAssignment(st) && name === 'default' && !st.isExportEquals) {
        const e = unwrap(st.expression);
        if (ts.isIdentifier(e)) return local(file, e.text, sf);
        return { file, node: e };
      }
      if (ts.isExportDeclaration(st) && st.exportClause && ts.isNamedExports(st.exportClause)) {
        for (const el of st.exportClause.elements) {
          if (el.name.text !== name) continue;
          const name0 = (el.propertyName ?? el.name).text;
          if (st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
            const target = resolve(file, st.moduleSpecifier.text);
            return target ? exported(target, name0, depth + 1) : null;
          }
          return local(file, name0, sf);
        }
      }
      if (ts.isExportDeclaration(st) && !st.exportClause && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) && name !== 'default') {
        const target = resolve(file, st.moduleSpecifier.text);
        const hit = target ? exported(target, name, depth + 1) : null;
        if (hit) return hit;
      }
    }
    return null;
  }

  /** The declaration a name stands for when read at `at`: a local of an enclosing function, a module-level one, or an import. */
  function declared(file: string, name: string, at: ts.Node): Found | 'parameter' | null {
    const sf = source(file);
    if (!sf) return null;
    const inList = (stmts: readonly ts.Statement[]): Found | null => {
      for (const st of stmts) {
        if (ts.isFunctionDeclaration(st) && st.name?.text === name) return { file, node: st };
        if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name) return { file, node: d };
      }
      return null;
    };
    for (let n: ts.Node | undefined = at; n; n = n.parent) {
      if (ts.isFunctionLike(n) && n.parameters.some((p) => p.name.getText(sf).split(/\W+/).includes(name))) return 'parameter';
      if (ts.isBlock(n) || ts.isSourceFile(n)) {
        const hit = inList(n.statements);
        if (hit) return hit;
      }
    }
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !st.importClause) continue;
      const clause = st.importClause;
      const target = resolve(file, st.moduleSpecifier.text);
      if (clause.name?.text === name) return target ? exported(target, 'default') : null;
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          if (el.name.text === name) return target ? exported(target, (el.propertyName ?? el.name).text) : null;
        }
      }
    }
    return null;
  }

  /** The function a found declaration is, or null. */
  const fnOf = (found: Found | 'parameter' | null): { file: string; fn: FnLike } | null => {
    if (!found || found === 'parameter') return null;
    const node = ts.isVariableDeclaration(found.node) ? (found.node.initializer ? unwrap(found.node.initializer) : undefined) : found.node;
    const fn = asFn(node);
    return fn ? { file: found.file, fn } : null;
  };

  /** A constant string a name stands for, or null. */
  function constantString(file: string, name: string, at: ts.Node, depth = 0): string | null {
    if (depth > MAX_DEPTH) return null;
    const found = declared(file, name, at);
    if (!found || found === 'parameter' || !ts.isVariableDeclaration(found.node) || !found.node.initializer) return null;
    return stringOf(found.file, found.node.initializer, depth + 1);
  }

  /** The value of a string expression: a literal, or a template whose unknown parts are written `{}`. */
  function stringOf(file: string, node: ts.Expression, depth = 0): string | null {
    const e = unwrap(node);
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
    if (ts.isIdentifier(e)) return constantString(file, e.text, e, depth);
    if (ts.isTemplateExpression(e)) {
      let out = e.head.text;
      for (const span of e.templateSpans) {
        const inner = unwrap(span.expression);
        const known = ts.isIdentifier(inner) ? constantString(file, inner.text, inner, depth) : ts.isStringLiteral(inner) ? inner.text : null;
        out += `${known ?? '{}'}${span.literal.text}`;
      }
      return out;
    }
    return null;
  }

  /** What the parameters of the function being followed are bound to: the values of the argument, or null when unknown. */
  type Env = ReadonlyMap<ts.ParameterDeclaration, readonly string[] | null>;
  const NO_ENV: Env = new Map();
  const isConst = (d: ts.VariableDeclaration): boolean => (d.parent.flags & ts.NodeFlags.Const) !== 0;

  /** The parameter a name stands for when read at `at`: a plain parameter of the nearest function that has one of that name. */
  function parameterOf(name: string, at: ts.Node): ts.ParameterDeclaration | null {
    for (let n: ts.Node | undefined = at; n; n = n.parent) {
      if (!ts.isFunctionLike(n)) continue;
      const p = n.parameters.find((q) => ts.isIdentifier(q.name) && q.name.text === name);
      if (p) return p;
    }
    return null;
  }

  /** The object literal an expression stands for: itself, a const, or a property of such an object, through imports. */
  function objectOf(file: string, node: ts.Expression, depth: number): { file: string; obj: ts.ObjectLiteralExpression } | null {
    if (depth > MAX_STRING_DEPTH) return null;
    const e = unwrap(node);
    if (ts.isObjectLiteralExpression(e)) return { file, obj: e };
    if (ts.isIdentifier(e)) {
      const found = declared(file, e.text, e);
      if (!found || found === 'parameter' || !ts.isVariableDeclaration(found.node) || !found.node.initializer || !isConst(found.node)) return null;
      return objectOf(found.file, found.node.initializer, depth + 1);
    }
    if (ts.isPropertyAccessExpression(e)) {
      const base = objectOf(file, e.expression, depth + 1);
      const p = base ? property(base.obj, e.name.text) : null;
      return base && p && ts.isPropertyAssignment(p) ? objectOf(base.file, p.initializer, depth + 1) : null;
    }
    return null;
  }

  /** The function a callee stands for: a declared or imported function, or a function property of a constant object. */
  function functionOf(file: string, callee: ts.Expression, depth: number): { file: string; fn: FnLike } | null {
    const c = unwrap(callee);
    if (ts.isIdentifier(c)) return fnOf(declared(file, c.text, c));
    if (ts.isPropertyAccessExpression(c)) {
      const base = objectOf(file, c.expression, depth + 1);
      const p = base ? property(base.obj, c.name.text) : null;
      const fn = p && ts.isPropertyAssignment(p) ? asFn(unwrap(p.initializer)) : null;
      return base && fn ? { file: base.file, fn } : null;
    }
    return null;
  }

  /** A comparison of two strings the reader knows in full: true, false, or null when it cannot tell. */
  function decide(file: string, cond: ts.Expression, env: Env, depth: number): boolean | null {
    const c = unwrap(cond);
    if (!ts.isBinaryExpression(c)) return null;
    const op = c.operatorToken.kind;
    if (op !== ts.SyntaxKind.EqualsEqualsEqualsToken && op !== ts.SyntaxKind.ExclamationEqualsEqualsToken) return null;
    const a = stringsOf(file, c.left, env, depth + 1);
    const b = stringsOf(file, c.right, env, depth + 1);
    if (!a || !b || a.length !== 1 || b.length !== 1 || a[0]!.includes('{}') || b[0]!.includes('{}')) return null;
    return (a[0] === b[0]) === (op === ts.SyntaxKind.EqualsEqualsEqualsToken);
  }

  /** The strings a function can return for these arguments. A return it cannot follow gives nothing. */
  function returnedStrings(target: { file: string; fn: FnLike }, env: Env, depth: number): string[] | null {
    const body = target.fn.body;
    if (!body || depth > MAX_STRING_DEPTH) return null;
    if (!ts.isBlock(body)) return stringsOf(target.file, body, env, depth + 1);
    const out: string[] = [];
    const add = (x: ts.Expression): void => { out.push(...(stringsOf(target.file, x, env, depth + 1) ?? [])); };
    const list = (st: ts.Statement): readonly ts.Statement[] => (ts.isBlock(st) ? st.statements : [st]);
    // Returns true when every path through the statements has returned.
    const run = (stmts: readonly ts.Statement[]): boolean => {
      for (const st of stmts) {
        if (ts.isReturnStatement(st)) {
          if (st.expression) add(st.expression);
          return true;
        }
        if (ts.isIfStatement(st)) {
          const pick = decide(target.file, st.expression, env, depth);
          if (pick === true) {
            if (run(list(st.thenStatement))) return true;
          } else if (pick === false) {
            if (st.elseStatement && run(list(st.elseStatement))) return true;
          } else {
            const a = run(list(st.thenStatement));
            const b = st.elseStatement ? run(list(st.elseStatement)) : false;
            if (a && b) return true;
          }
          continue;
        }
        visitOwn(st, (n) => { if (ts.isReturnStatement(n) && n.expression) add(n.expression); });
      }
      return false;
    };
    run(body.statements);
    return out.length > 0 && out.length <= MAX_VALUES ? [...new Set(out)] : null;
  }

  /**
   * Every value a string expression can take, or null when the reader cannot follow it. A literal, a template (an unknown part
   * is written `{}`), a const, a property of a constant object, a call of a path function (its parameters bound to the
   * arguments), and both sides of a condition that `decide` cannot settle.
   */
  function stringsOf(file: string, node: ts.Expression, env: Env = NO_ENV, depth = 0): string[] | null {
    if (depth > MAX_STRING_DEPTH) return null;
    const e = unwrap(node);
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return [e.text];
    if (ts.isTemplateExpression(e)) {
      let outs = [e.head.text];
      for (const span of e.templateSpans) {
        const parts = stringsOf(file, span.expression, env, depth + 1) ?? ['{}'];
        outs = outs.flatMap((o) => parts.map((p) => `${o}${p}${span.literal.text}`));
        if (outs.length > MAX_VALUES) return null;
      }
      return [...new Set(outs)];
    }
    if (ts.isIdentifier(e)) {
      const found = declared(file, e.text, e);
      if (found === 'parameter') {
        const p = parameterOf(e.text, e);
        const bound = p ? env.get(p) : undefined;
        return bound ? [...bound] : null;
      }
      if (!found || !ts.isVariableDeclaration(found.node) || !found.node.initializer || !isConst(found.node)) return null;
      return stringsOf(found.file, found.node.initializer, env, depth + 1);
    }
    if (ts.isPropertyAccessExpression(e)) {
      const base = objectOf(file, e.expression, depth + 1);
      const p = base ? property(base.obj, e.name.text) : null;
      return base && p && ts.isPropertyAssignment(p) ? stringsOf(base.file, p.initializer, NO_ENV, depth + 1) : null;
    }
    if (ts.isConditionalExpression(e)) {
      const pick = decide(file, e.condition, env, depth);
      if (pick !== null) return stringsOf(file, pick ? e.whenTrue : e.whenFalse, env, depth + 1);
      const both = [...(stringsOf(file, e.whenTrue, env, depth + 1) ?? []), ...(stringsOf(file, e.whenFalse, env, depth + 1) ?? [])];
      return both.length > 0 && both.length <= MAX_VALUES ? [...new Set(both)] : null;
    }
    if (ts.isCallExpression(e)) {
      const target = functionOf(file, e.expression, depth);
      if (!target) return null;
      const bound = new Map<ts.ParameterDeclaration, readonly string[] | null>();
      target.fn.parameters.forEach((p, i) => {
        const arg = e.arguments[i];
        bound.set(p, arg ? stringsOf(file, arg, env, depth + 1) : p.initializer ? stringsOf(target.file, p.initializer, NO_ENV, depth + 1) : null);
      });
      return returnedStrings(target, bound, depth + 1);
    }
    return null;
  }

  interface Ctx {
    readonly file: string;
    readonly guards: readonly string[];
    readonly via: readonly string[];
    readonly depth: number;
    readonly stopAt: ReadonlySet<string>;
  }

  const fileOfDecl = (file: string, name: string, at: ts.Node): string | null => {
    const found = declared(file, name, at);
    return found && found !== 'parameter' ? found.file : null;
  };

  function callOf(call: ts.CallExpression, ctx: Ctx): Robots {
    const sf = source(ctx.file)!;
    const fn = ts.isIdentifier(call.expression) ? call.expression.text : squash(call.expression.getText(sf));
    return {
      is: 'call', fn, from: fileOfDecl(ctx.file, fn, call),
      args: call.arguments.map((a) => squash(a.getText(sf))), values: call.arguments.map((a) => stringOf(ctx.file, a)),
    };
  }

  function robotsValue(init: ts.Expression, ctx: Ctx): Robots {
    const sf = source(ctx.file)!;
    const e = unwrap(init);
    if (ts.isObjectLiteralExpression(e)) {
      // A key other than index and follow (googleBot, a spread) can close the page for one crawler: it is not judged.
      const odd = e.properties.find((p) => !(ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) || !ROBOTS_KEYS.has(nameOf(p.name) ?? ''));
      if (odd) return { is: 'opaque', text: `a robots object with ${squash(odd.getText(sf)).slice(0, 60)}` };
      const idx = property(e, 'index');
      if (!idx) return { is: 'index' };
      if (ts.isShorthandPropertyAssignment(idx)) return { is: 'conditional', on: 'index' };
      const v = unwrap(idx.initializer);
      if (v.kind === ts.SyntaxKind.FalseKeyword) return { is: 'noindex' };
      if (v.kind === ts.SyntaxKind.TrueKeyword) return { is: 'index' };
      if (ts.isCallExpression(v) && ts.isIdentifier(v.expression)) {
        return callOf(v, ctx);
      }
      return { is: 'conditional', on: squash(v.getText(sf)) };
    }
    if (ts.isConditionalExpression(e)) {
      const a = robotsValue(e.whenTrue, ctx);
      const b = robotsValue(e.whenFalse, ctx);
      if (a.is === 'noindex' && b.is === 'noindex') return a;
      if ((a.is === 'index' || a.is === 'unset') && (b.is === 'index' || b.is === 'unset')) return a;
      return { is: 'conditional', on: squash(e.condition.getText(sf)) };
    }
    if (ts.isIdentifier(e)) {
      if (e.text === 'undefined') return { is: 'unset' };
      const found = declared(ctx.file, e.text, e);
      if (found && found !== 'parameter' && ts.isVariableDeclaration(found.node) && found.node.initializer && ctx.depth < MAX_DEPTH) {
        return robotsValue(found.node.initializer, { ...ctx, file: found.file, depth: ctx.depth + 1 });
      }
      return { is: 'opaque', text: e.text };
    }
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) {
      const fn = e.expression.text;
      const call = callOf(e, ctx);
      if (ctx.stopAt.has(fn) || ctx.depth >= MAX_DEPTH) return call;
      const target = fnOf(declared(ctx.file, fn, e));
      if (!target) return call;
      const inner: Ctx = { ...ctx, file: target.file, depth: ctx.depth + 1 };
      const results = returnExpressions(target.fn).map((r) => robotsValue(r, inner));
      if (results.length === 1) return results[0]!;
      if (results.length > 1 && results.every((r) => r.is === 'noindex')) return { is: 'noindex' };
      return call;
    }
    return { is: 'opaque', text: squash(e.getText(sf)) };
  }

  /** The return expressions of a function, nested functions left out. */
  function returnExpressions(fn: FnLike): ts.Expression[] {
    if (!fn.body) return [];
    if (!ts.isBlock(fn.body)) return [fn.body];
    const out: ts.Expression[] = [];
    visitOwn(fn.body, (n) => { if (ts.isReturnStatement(n) && n.expression) out.push(n.expression); });
    return out;
  }

  /** The robots a spread can bring into an object, or null when it brings none. */
  function spreadRobots(expr: ts.Expression, ctx: Ctx): Robots | null {
    const sf = source(ctx.file)!;
    const e = unwrap(expr);
    const ofObject = (o: ts.Expression): Robots | null | 'unknown' => {
      const u = unwrap(o);
      if (!ts.isObjectLiteralExpression(u)) return 'unknown';
      const r = property(u, 'robots');
      if (!r) return u.properties.some((p) => ts.isSpreadAssignment(p)) ? 'unknown' : null;
      return ts.isShorthandPropertyAssignment(r) ? { is: 'opaque', text: 'robots' } : robotsValue(r.initializer, ctx);
    };
    if (ts.isObjectLiteralExpression(e)) {
      const r = ofObject(e);
      return r === 'unknown' ? { is: 'opaque', text: squash(e.getText(sf)) } : r;
    }
    if (ts.isConditionalExpression(e)) {
      const a = ofObject(e.whenTrue);
      const b = ofObject(e.whenFalse);
      if (a === 'unknown' || b === 'unknown') return { is: 'opaque', text: squash(e.getText(sf)) };
      if (a === null && b === null) return null;
      if (a?.is === 'noindex' && b?.is === 'noindex') return a;
      return { is: 'conditional', on: squash(e.condition.getText(sf)) };
    }
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) {
      return callOf(e, ctx);
    }
    if (ts.isIdentifier(e)) {
      const found = declared(ctx.file, e.text, e);
      if (found && found !== 'parameter' && ts.isVariableDeclaration(found.node) && found.node.initializer && ctx.depth < MAX_DEPTH) {
        return spreadRobots(found.node.initializer, { ...ctx, file: found.file, depth: ctx.depth + 1 });
      }
    }
    return { is: 'opaque', text: squash(e.getText(sf)) };
  }

  function robotsOf(obj: ts.ObjectLiteralExpression, ctx: Ctx): Robots {
    const found: { robots: Robots; own: boolean }[] = [];
    for (const p of obj.properties) {
      if (ts.isSpreadAssignment(p)) {
        const r = spreadRobots(p.expression, ctx);
        if (r) found.push({ robots: r, own: false });
      } else if (ts.isShorthandPropertyAssignment(p) && p.name.text === 'robots') {
        found.push({ robots: robotsValue(p.name, ctx), own: true });
      } else if (ts.isPropertyAssignment(p) && nameOf(p.name) === 'robots') {
        found.push({ robots: robotsValue(p.initializer, ctx), own: true });
      }
    }
    if (found.length === 0) return { is: 'unset' };
    if (found.length === 1) return found[0]!.robots;
    // Two sources in one object: the last one wins when it is the object's own property, else nothing is sure.
    const last = found[found.length - 1]!;
    if (last.own && (last.robots.is === 'noindex' || last.robots.is === 'index')) return last.robots;
    return { is: 'opaque', text: 'robots set twice in one object' };
  }

  function alternatesValue(init: ts.Expression, ctx: Ctx): Canonical {
    const sf = source(ctx.file)!;
    const e = unwrap(init);
    if (ts.isObjectLiteralExpression(e)) {
      const c = property(e, 'canonical');
      if (!c) return { is: 'unset' };
      return { is: 'set', file: ctx.file, text: squash(ts.isShorthandPropertyAssignment(c) ? c.name.text : c.initializer.getText(sf)) };
    }
    if (ts.isConditionalExpression(e)) {
      const a = alternatesValue(e.whenTrue, ctx);
      const b = alternatesValue(e.whenFalse, ctx);
      return a.is === 'set' && b.is === 'set' ? a : a.is === 'set' ? b : a;
    }
    if (ts.isIdentifier(e)) {
      const found = declared(ctx.file, e.text, e);
      if (found && found !== 'parameter' && ts.isVariableDeclaration(found.node) && found.node.initializer && ctx.depth < MAX_DEPTH) {
        return alternatesValue(found.node.initializer, { ...ctx, file: found.file, depth: ctx.depth + 1 });
      }
      return { is: 'opaque', text: e.text };
    }
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && ctx.depth < MAX_DEPTH) {
      const target = fnOf(declared(ctx.file, e.expression.text, e));
      if (target) {
        const inner: Ctx = { ...ctx, file: target.file, depth: ctx.depth + 1 };
        const results = returnExpressions(target.fn).map((r) => alternatesValue(r, inner));
        const miss = results.find((r) => r.is !== 'set');
        if (results.length > 0) return miss ?? results[0]!;
      }
    }
    return { is: 'opaque', text: squash(e.getText(sf)) };
  }

  function canonicalOf(obj: ts.ObjectLiteralExpression, ctx: Ctx): Canonical {
    const p = property(obj, 'alternates');
    if (!p) return { is: 'unset' };
    return alternatesValue(ts.isShorthandPropertyAssignment(p) ? p.name : p.initializer, ctx);
  }

  function outcomesOfExpression(expr: ts.Expression, ctx: Ctx): Outcome[] {
    const sf = source(ctx.file)!;
    const e = unwrap(expr);
    const at = (shape: Outcome['shape'], robots: Robots, canonical: Canonical): Outcome => ({
      file: ctx.file, line: sf.getLineAndCharacterOfPosition(e.getStart(sf)).line + 1, shape, text: squash(e.getText(sf)).slice(0, 120),
      guards: ctx.guards, robots, canonical, via: ctx.via,
    });
    const opaque = (): Outcome[] => [at('opaque', { is: 'opaque', text: squash(e.getText(sf)).slice(0, 120) }, { is: 'opaque', text: squash(e.getText(sf)).slice(0, 120) })];
    if (ts.isObjectLiteralExpression(e)) {
      if (e.properties.length === 0) return [at('empty', { is: 'unset' }, { is: 'unset' })];
      return [at('object', robotsOf(e, ctx), canonicalOf(e, ctx))];
    }
    if (ts.isConditionalExpression(e)) {
      return [
        ...outcomesOfExpression(e.whenTrue, { ...ctx, guards: [...ctx.guards, squash(e.condition.getText(sf))] }),
        ...outcomesOfExpression(e.whenFalse, { ...ctx, guards: [...ctx.guards, negate(e.condition, sf)] }),
      ];
    }
    if (ctx.depth >= MAX_DEPTH) return opaque();
    if (ts.isIdentifier(e)) {
      const found = declared(ctx.file, e.text, e);
      if (found && found !== 'parameter' && ts.isVariableDeclaration(found.node) && found.node.initializer) {
        const via = found.file === ctx.file ? ctx.via : [...ctx.via, found.file];
        return outcomesOfExpression(found.node.initializer, { ...ctx, file: found.file, via, depth: ctx.depth + 1 });
      }
      return opaque();
    }
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression)) {
      const target = fnOf(declared(ctx.file, e.expression.text, e));
      if (!target) return opaque();
      const via = target.file === ctx.file ? ctx.via : [...ctx.via, target.file];
      return outcomesOfFunction(target.fn, { ...ctx, file: target.file, via, depth: ctx.depth + 1 });
    }
    return opaque();
  }

  /** Walks a list of statements, carrying the conditions that hold. Returns true when every path through it has ended. */
  function walk(stmts: readonly ts.Statement[], ctx: Ctx, out: Outcome[]): boolean {
    const sf = source(ctx.file)!;
    let guards = ctx.guards;
    for (const st of stmts) {
      const here: Ctx = { ...ctx, guards };
      if (ts.isReturnStatement(st)) {
        if (exitCall(st)) return true;
        if (st.expression) out.push(...outcomesOfExpression(st.expression, here));
        return true;
      }
      if (ts.isThrowStatement(st) || exitCall(st)) return true;
      if (ts.isBlock(st)) {
        if (walk(st.statements, here, out)) return true;
        continue;
      }
      if (ts.isIfStatement(st)) {
        const yes = squash(st.expression.getText(sf));
        const no = negate(st.expression, sf);
        const list = (s: ts.Statement): readonly ts.Statement[] => (ts.isBlock(s) ? s.statements : [s]);
        const thenEnds = walk(list(st.thenStatement), { ...ctx, guards: [...guards, yes] }, out);
        const elseEnds = st.elseStatement ? walk(list(st.elseStatement), { ...ctx, guards: [...guards, no] }, out) : false;
        if (thenEnds && elseEnds) return true;
        if (thenEnds) guards = [...guards, no];
        else if (elseEnds) guards = [...guards, yes];
        continue;
      }
      if (ts.isTryStatement(st)) {
        const tryEnds = walk(st.tryBlock.statements, here, out);
        const catchEnds = st.catchClause ? walk(st.catchClause.block.statements, { ...ctx, guards: [...guards, 'catch'] }, out) : true;
        if (tryEnds && catchEnds) return true;
        continue;
      }
      // A loop or a switch: its returns are read, under a condition named after the statement.
      visitOwn(st, (n) => {
        if (ts.isReturnStatement(n) && n.expression && !exitCall(n)) out.push(...outcomesOfExpression(n.expression, { ...ctx, guards: [...guards, `inside ${ts.SyntaxKind[st.kind]}`] }));
      });
    }
    return false;
  }

  function outcomesOfFunction(fn: FnLike, ctx: Ctx): Outcome[] {
    if (!fn.body) return [];
    if (!ts.isBlock(fn.body)) return outcomesOfExpression(fn.body, ctx);
    const out: Outcome[] = [];
    walk(fn.body.statements, ctx, out);
    return out;
  }

  function metadataExport(file: string): Found | null {
    return exported(file, 'generateMetadata') ?? exported(file, 'metadata');
  }

  function metadataOutcomes(file: string, stopAt: ReadonlySet<string> = new Set()): Outcome[] {
    const found = metadataExport(file);
    if (!found) return [];
    const via = found.file === file ? [] : [found.file];
    const ctx: Ctx = { file: found.file, guards: [], via, depth: 0, stopAt };
    const fn = fnOf(found);
    if (fn) return outcomesOfFunction(fn.fn, ctx);
    if (ts.isVariableDeclaration(found.node) && found.node.initializer) return outcomesOfExpression(found.node.initializer, ctx);
    return [];
  }

  function exitSteps(stmts: readonly ts.Statement[], sf: ts.SourceFile): ExitStep[] {
    return stmts.map((st): ExitStep => {
      const call = exitCall(st);
      if (call) return { kind: 'exit', call };
      if (ts.isIfStatement(st)) {
        const list = ts.isBlock(st.thenStatement) ? st.thenStatement.statements : [st.thenStatement];
        let elseReturns = false;
        if (st.elseStatement) visitOwn(st.elseStatement, (n) => { if (ts.isReturnStatement(n)) elseReturns = true; });
        if (st.elseStatement && ts.isReturnStatement(st.elseStatement)) elseReturns = true;
        if (elseReturns) return { kind: 'returns' };
        return { kind: 'if', cond: squash(st.expression.getText(sf)), then: exitSteps(list, sf), hasElse: Boolean(st.elseStatement) };
      }
      if (ts.isReturnStatement(st)) return { kind: 'returns' };
      let returns = false;
      visitOwn(st, (n) => { if (ts.isReturnStatement(n)) returns = true; });
      return returns ? { kind: 'returns' } : { kind: 'other' };
    });
  }

  function exits(file: string): Exits {
    const found = exported(file, 'default');
    const fn = fnOf(found);
    if (!fn || !fn.fn.body || !ts.isBlock(fn.fn.body)) return { guards: [], steps: [] };
    const sf = source(fn.file)!;
    const guards: string[] = [];
    visitOwn(fn.fn.body, (n) => {
      if (!ts.isIfStatement(n)) return;
      const list = ts.isBlock(n.thenStatement) ? n.thenStatement.statements : [n.thenStatement];
      if (list.some((s) => exitCall(s))) guards.push(squash(n.expression.getText(sf)));
    });
    return { guards, steps: exitSteps(fn.fn.body.statements, sf) };
  }

  /** Every node of a file. */
  function each(file: string, visit: (node: ts.Node, sf: ts.SourceFile) => void): void {
    const sf = source(file);
    if (!sf) return;
    const walkAll = (node: ts.Node): void => { visit(node, sf); ts.forEachChild(node, walkAll); };
    walkAll(sf);
  }

  function robotsMetaTags(file: string): { content: string; guards: string[]; line: number }[] {
    const out: { content: string; guards: string[]; line: number }[] = [];
    each(file, (node, sf) => {
      if (!ts.isJsxSelfClosingElement(node) && !ts.isJsxOpeningElement(node)) return;
      if (node.tagName.getText(sf) !== 'meta') return;
      const attr = (name: string): string | null => {
        for (const a of node.attributes.properties) {
          if (ts.isJsxAttribute(a) && a.name.getText(sf) === name && a.initializer && ts.isStringLiteral(a.initializer)) return a.initializer.text;
        }
        return null;
      };
      if (attr('name') !== 'robots') return;
      const guards: string[] = [];
      for (let child: ts.Node = node, p: ts.Node | undefined = node.parent; p; child = p, p = p.parent) {
        if (ts.isConditionalExpression(p)) {
          if (p.whenTrue === child) guards.unshift(squash(p.condition.getText(sf)));
          else if (p.whenFalse === child) guards.unshift(negate(p.condition, sf));
        } else if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && p.right === child) {
          guards.unshift(squash(p.left.getText(sf)));
        }
      }
      out.push({ content: attr('content') ?? '', guards, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 });
    });
    return out;
  }

  function indexFalseCount(file: string): number {
    let n = 0;
    each(file, (node) => {
      if (ts.isPropertyAssignment(node) && nameOf(node.name) === 'index' && unwrap(node.initializer).kind === ts.SyntaxKind.FalseKeyword) n += 1;
    });
    return n;
  }

  function propertyCount(file: string, name: string): number {
    let n = 0;
    each(file, (node) => {
      if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && nameOf(node.name) === name) n += 1;
    });
    return n;
  }

  function jsonLdTypes(file: string): string[] {
    const out = new Set<string>();
    each(file, (node) => {
      if (ts.isPropertyAssignment(node) && nameOf(node.name) === '@type' && ts.isStringLiteral(node.initializer)) out.add(node.initializer.text);
    });
    return [...out].sort();
  }

  function hrefs(file: string): string[] {
    const out = new Set<string>();
    each(file, (node) => {
      let value: ts.Expression | undefined;
      if (ts.isJsxAttribute(node) && node.name.getText() === 'href' && node.initializer) {
        value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : ts.isStringLiteral(node.initializer) ? node.initializer : undefined;
      } else if (ts.isPropertyAssignment(node) && nameOf(node.name) === 'href') {
        value = node.initializer;
      }
      if (!value) return;
      for (const v of stringsOf(file, value) ?? []) out.add(v);
    });
    return [...out];
  }

  function hrefExpressions(file: string): { text: string; line: number }[] {
    const out: { text: string; line: number }[] = [];
    each(file, (node, sf) => {
      let value: ts.Expression | undefined;
      if (ts.isJsxAttribute(node) && node.name.getText() === 'href' && node.initializer && ts.isJsxExpression(node.initializer)) value = node.initializer.expression;
      else if (ts.isPropertyAssignment(node) && nameOf(node.name) === 'href') value = node.initializer;
      if (!value) return;
      const e = unwrap(value);
      if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return;
      out.push({ text: squash(e.getText(sf)), line: sf.getLineAndCharacterOfPosition(e.getStart(sf)).line + 1 });
    });
    return out;
  }

  function identifiers(file: string): ReadonlySet<string> {
    const out = new Set<string>();
    each(file, (node) => { if (ts.isIdentifier(node)) out.add(node.text); });
    return out;
  }

  function comments(file: string): string[] {
    const sf = source(file);
    if (!sf) return [];
    const text = sf.getFullText();
    const seen = new Set<number>();
    const out: string[] = [];
    each(file, (node) => {
      // The text of a JSX element is not code: a `//` in it is not a comment.
      if (ts.isJsxText(node)) return;
      for (const r of ts.getLeadingCommentRanges(text, node.getFullStart()) ?? []) {
        if (seen.has(r.pos)) continue;
        seen.add(r.pos);
        out.push(text.slice(r.pos, r.end));
      }
    });
    return out;
  }

  function returnTexts(file: string, fn: string): string[] {
    const sf = source(file);
    const target = functionNamed(file, fn);
    return sf && target ? returnExpressions(target).map((r) => squash(r.getText(sf))) : [];
  }

  function importsOf(file: string): string[] {
    const text = read(file);
    if (text === null) return [];
    const info = ts.preProcessFile(text, true, true);
    const out = new Set<string>();
    for (const imp of info.importedFiles) {
      const hit = resolve(file, imp.fileName);
      if (hit) out.add(hit);
    }
    return [...out];
  }

  function callArguments(file: string, fn: string): string[][] {
    const out: string[][] = [];
    each(file, (node, sf) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === fn) out.push(node.arguments.map((a) => squash(a.getText(sf))));
    });
    return out;
  }

  function ifStatements(file: string): IfFact[] {
    const out: IfFact[] = [];
    each(file, (node, sf) => {
      if (!ts.isIfStatement(node)) return;
      const calls = (root: ts.Node): string[] => {
        const names: string[] = [];
        const walkAll = (n: ts.Node): void => { if (ts.isCallExpression(n)) names.push(squash(n.expression.getText(sf))); ts.forEachChild(n, walkAll); };
        walkAll(root);
        return names;
      };
      let returns = ts.isReturnStatement(node.thenStatement);
      visitOwn(node.thenStatement, (n) => { if (ts.isReturnStatement(n)) returns = true; });
      out.push({ cond: squash(node.expression.getText(sf)), condCalls: calls(node.expression), thenCalls: calls(node.thenStatement), elseCalls: node.elseStatement ? calls(node.elseStatement) : [], thenReturns: returns });
    });
    return out;
  }

  function functionNamed(file: string, name: string): FnLike | null {
    const sf = source(file);
    if (!sf) return null;
    if (name === 'default') return fnOf(exported(file, 'default'))?.fn ?? null;
    return fnOf(declared(file, name, sf))?.fn ?? null;
  }

  function initializerText(file: string, name: string, inFn?: string): string | null {
    const sf = source(file);
    if (!sf) return null;
    const root: ts.Node | null = inFn ? functionNamed(file, inFn) : sf;
    if (!root) return null;
    let hit: string | null = null;
    const walkAll = (n: ts.Node): void => {
      if (hit !== null) return;
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name && n.initializer) { hit = squash(n.initializer.getText(sf)); return; }
      if (!inFn && n !== sf && ts.isFunctionLike(n)) return;
      ts.forEachChild(n, walkAll);
    };
    walkAll(root);
    return hit;
  }

  function sitemapRows(file: string, fn: string, prop: string, branch?: { readonly cond: string; readonly take: 'then' | 'rest' }): RowFacts {
    const sf = source(file);
    const target = functionNamed(file, fn);
    const values = new Set<string>();
    const identifiers = new Set<string>();
    if (!sf || !target || !target.body || !ts.isBlock(target.body)) return { values: [], identifiers };
    let roots: readonly ts.Node[] = target.body.statements;
    if (branch) {
      const split = target.body.statements.find((s): s is ts.IfStatement => ts.isIfStatement(s) && squash(s.expression.getText(sf)) === branch.cond);
      if (!split) return { values: [], identifiers };
      roots = branch.take === 'then' ? [split.thenStatement] : target.body.statements.filter((s) => s !== split);
    }
    // A local helper that writes `${ORIGIN}${path}` from its first parameter: its calls are rows too.
    const prefixers = new Map<string, string>();
    const collect = (n: ts.Node): void => {
      if (ts.isIdentifier(n)) identifiers.add(n.text);
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
        const f = asFn(unwrap(n.initializer));
        const first = f?.parameters[0]?.name;
        if (f && first && ts.isIdentifier(first)) {
          const seek = (m: ts.Node): void => {
            if (ts.isTemplateExpression(m) && m.head.text === '' && m.templateSpans.length === 2 && m.templateSpans[0]!.literal.text === '' && m.templateSpans[1]!.literal.text === '') {
              const a = unwrap(m.templateSpans[0]!.expression);
              const b = unwrap(m.templateSpans[1]!.expression);
              const origin = ts.isIdentifier(a) ? constantString(file, a.text, a) : null;
              if (origin && ts.isIdentifier(b) && b.text === first.text) prefixers.set((n.name as ts.Identifier).text, origin);
            }
            ts.forEachChild(m, seek);
          };
          seek(f);
        }
      }
      if (ts.isPropertyAssignment(n) && nameOf(n.name) === prop) {
        const v = stringOf(file, n.initializer);
        if (v !== null) values.add(v);
      }
      if (ts.isShorthandPropertyAssignment(n) && n.name.text === prop) {
        const v = constantString(file, prop, n);
        if (v !== null) values.add(v);
      }
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && prefixers.has(n.expression.text) && n.arguments[0]) {
        const v = stringOf(file, n.arguments[0]);
        if (v !== null) values.add(`${prefixers.get(n.expression.text)}${v}`);
      }
      ts.forEachChild(n, collect);
    };
    for (const r of roots) collect(r);
    return { values: [...values], identifiers };
  }

  return {
    exists: (file) => source(file) !== null,
    resolve,
    exportsMetadata: (file) => metadataExport(file) !== null,
    metadataOutcomes, exits, robotsMetaTags, indexFalseCount, propertyCount, jsonLdTypes, hrefs, hrefExpressions, identifiers, comments, returnTexts, importsOf, callArguments, ifStatements, initializerText, sitemapRows,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The verdict on one page for one site, from the facts above. It runs nothing: a function that decides (listRobots,
// landingIndexable) is executed by the caller, who passes it as a Decider.

export type Site = 'kpop' | 'hub' | 'anime';

export interface PageVerdict {
  /** 'unknown': the reader cannot tell and `problems` says why. The test fails on it. */
  readonly index: 'yes' | 'no' | 'conditional' | 'unknown';
  /** no: metadata, layout, redirect, not-found, meta-tag or the name of a decider. yes: open or the name of a decider. conditional: condition. */
  readonly by: string;
  /** conditional only: the source text of each expression that decides, sorted. */
  readonly on: readonly string[];
  /** The files where the canonical of the page is written. */
  readonly canonical: readonly string[];
  /** A `return {}` on a path the page does not close with a not-found or a redirect, as file:line. */
  readonly emptyMetadata: readonly string[];
  /** The same answers with the file they are written in and the last condition on the way to them. */
  readonly empties: readonly { readonly at: string; readonly file: string; readonly guard: string }[];
  /** An answer that can be indexed and sets no canonical, as file:line. */
  readonly noCanonical: readonly string[];
  readonly problems: readonly string[];
}

/** Says if a deciding call lets the page be indexed (true), forbids it (false), or cannot be executed for this page (null). */
export type Decider = (call: Extract<Robots, { is: 'call' }>) => boolean | null;

const SITE_GUARD = /^(!\()?(?:SITE_ID|SITE\.id|O1_SITE_ID) (===|!==) '(kpop|hub|anime)'(\))?$/;

/** What a condition on the site says for one site: true, false, or null when the condition is about something else. */
export function siteGuard(text: string, site: Site): boolean | null {
  const m = SITE_GUARD.exec(text);
  if (!m || Boolean(m[1]) !== Boolean(m[4])) return null;
  const holds = (m[3] === site) === (m[2] === '===');
  return m[1] ? !holds : holds;
}

function scanExit(steps: readonly ExitStep[], site: Site): 'redirect' | 'not-found' | 'renders' | 'through' {
  for (const st of steps) {
    if (st.kind === 'exit') return st.call === 'notFound' ? 'not-found' : 'redirect';
    if (st.kind === 'returns') return 'renders';
    if (st.kind !== 'if') continue;
    const holds = st.hasElse ? null : siteGuard(st.cond, site);
    if (holds === false) continue;
    const inner = scanExit(st.then, site);
    if (holds === true && inner !== 'through') return inner;
    // An exit under any other condition is not an exit for every request: only a branch that may render stops the reading.
    if (holds === null && inner === 'renders') return 'renders';
  }
  return 'through';
}

/** The exit every request of this site meets in the default export before anything is rendered, or null. */
export function firstExit(exits: Exits, site: Site): 'redirect' | 'not-found' | null {
  const hit = scanExit(exits.steps, site);
  return hit === 'redirect' || hit === 'not-found' ? hit : null;
}

type State = 'N' | 'O' | 'L' | 'E' | { readonly c: string } | { readonly u: string } | { readonly d: string; readonly index: boolean; readonly text: string };

function stateOf(robots: Robots, deciders: Readonly<Record<string, Decider>>): State | null {
  if (robots.is === 'unset') return null;
  if (robots.is === 'noindex') return 'N';
  if (robots.is === 'index') return 'O';
  if (robots.is === 'conditional') return { c: robots.on };
  if (robots.is === 'opaque') return { u: `robots is ${robots.text}` };
  const text = `${robots.fn}(${robots.args.join(', ')})`;
  // robotsFor(index) of lib/site/indexing.ts: false is noindex, true is open (the test executes it to hold this reading).
  if (robots.fn === 'robotsFor') {
    const first = robots.args[0];
    return first === 'false' ? 'N' : first === 'true' ? 'O' : first === undefined ? { u: text } : { c: first };
  }
  const decide = deciders[robots.fn];
  if (!decide) return { c: text };
  const index = decide(robots);
  return index === null ? { u: `${text} could not be executed for this page` } : { d: robots.fn, index, text };
}

/** What the layouts above a page say, nearest first: N (noindex), O (nothing, or open), U (not readable). */
export function layoutRobots(src: PageSources, layouts: readonly string[], deciders: Readonly<Record<string, Decider>>): { readonly state: 'N' | 'O' | 'U'; readonly layout: string | null } {
  const stop = new Set(['robotsFor', ...Object.keys(deciders)]);
  for (const layout of layouts) {
    const states = src.metadataOutcomes(layout, stop).map((o): 'N' | 'O' | 'U' | null => {
      // A value the reader cannot follow (a parameter) is read as "no robots" only when no `robots` property is written in the files crossed.
      if (o.shape === 'opaque' || o.robots.is === 'opaque') return [layout, ...o.via].every((f) => src.propertyCount(f, 'robots') === 0) ? null : 'U';
      const s = o.shape === 'empty' ? null : stateOf(o.robots, deciders);
      return s === null ? null : s === 'N' || s === 'O' ? s : 'U';
    });
    const set = states.filter((s) => s !== null);
    if (set.length === 0) continue;
    if (set.length !== states.length) return { state: 'U', layout };
    if (set.every((s) => s === 'N')) return { state: 'N', layout };
    if (set.every((s) => s === 'O')) return { state: 'O', layout };
    return { state: 'U', layout };
  }
  return { state: 'O', layout: null };
}

/**
 * The verdict on a page for a site. `layouts` are the layout.tsx files above it, nearest first.
 * The rules, in order:
 *   1. an exit every request meets (redirect, not found) makes the page "no";
 *   2. each answer of the metadata is read: its own robots, else what the layouts say;
 *   3. a `{}` answer counts as nothing only on a path the page closes with a not-found or a redirect, else it is reported;
 *   4. all answers noindex: "no". All open: "yes". Anything else: "conditional", with the text of what decides;
 *   5. a noindex robots <meta> printed by the page or a layout turns "yes" into "conditional" (or "no" when it is not under a condition);
 *   6. "yes" is refused when an `index: false` is written anywhere in the page file or in a layout above it.
 */
export function judgePage(src: PageSources, file: string, site: Site, layouts: readonly string[], deciders: Readonly<Record<string, Decider>>): PageVerdict {
  const stop = new Set(['robotsFor', ...Object.keys(deciders)]);
  const problems: string[] = [];
  const exits = src.exits(file);
  const exit = firstExit(exits, site);
  const above = layoutRobots(src, layouts, deciders);
  const outs = src.metadataOutcomes(file, stop).filter((o) => o.guards.every((g) => siteGuard(g, site) !== false));
  const at = (o: Outcome): string => `${o.file}:${o.line}`;
  const closes = (o: Outcome): boolean => {
    const g = o.guards[o.guards.length - 1];
    if (g === undefined) return false;
    return exits.guards.includes(g) || src.ifStatements(o.file).some((i) => i.cond === g && i.thenCalls.some((c) => EXIT_CALLS.has(c)));
  };
  const rows = outs.map((o): { o: Outcome; s: State } => {
    if (o.shape === 'empty') return { o, s: 'E' };
    if (o.shape === 'opaque') return { o, s: { u: `the metadata is ${o.text}` } };
    const own = stateOf(o.robots, deciders);
    if (own !== null) return { o, s: own };
    return { o, s: above.state === 'N' ? 'L' : above.state === 'O' ? 'O' : { u: `the layout ${above.layout} sets robots in a way the reader cannot judge` } };
  });
  const empties = rows.filter((x) => x.s === 'E' && !closes(x.o)).map((x) => ({ at: at(x.o), file: x.o.file, guard: x.o.guards[x.o.guards.length - 1] ?? '' }));
  const emptyMetadata = empties.map((x) => x.at);
  const real = rows.filter((x) => x.s !== 'E');
  const isClosed = (s: State): boolean => s === 'N' || s === 'L' || (typeof s === 'object' && 'd' in s && !s.index);
  const isOpen = (s: State): boolean => s === 'O' || (typeof s === 'object' && 'd' in s && s.index);
  // A noindex answer on a path that ends in a not-found is not an answer a crawler gets.
  const dead = (x: { o: Outcome; s: State }): boolean => (x.s === 'N' || x.s === 'L') && closes(x.o);
  const live = real.some((x) => !dead(x)) ? real.filter((x) => !dead(x)) : real;
  for (const x of live) if (typeof x.s === 'object' && 'u' in x.s) problems.push(`${at(x.o)} ${x.s.u}`);
  const deciderNames = [...new Set(live.flatMap((x) => (typeof x.s === 'object' && 'd' in x.s ? [x.s.d] : [])))];
  const canonical = [...new Set(live.flatMap((x) => (x.o.canonical.is === 'set' ? [x.o.canonical.file] : [])))].sort();

  let index: PageVerdict['index'];
  let by = '';
  let on: string[] = [];
  if (exit) {
    index = 'no';
    by = exit;
  } else if (!src.exportsMetadata(file) || live.length === 0) {
    if (above.state === 'N') {
      index = 'no';
      by = 'layout';
    } else {
      index = 'unknown';
      problems.push('no metadata is exported for this site, and no layout above says noindex');
    }
  } else if (problems.length > 0) {
    index = 'unknown';
  } else if (live.every((x) => isClosed(x.s))) {
    index = 'no';
    by = deciderNames[0] ?? (live.every((x) => x.s === 'L') ? 'layout' : 'metadata');
  } else if (live.every((x) => isOpen(x.s))) {
    index = 'yes';
    by = deciderNames[0] ?? 'open';
  } else {
    index = 'conditional';
    by = 'condition';
    for (const x of live) {
      if (typeof x.s === 'object' && 'c' in x.s) on.push(x.s.c);
      else if (typeof x.s === 'object' && 'd' in x.s) on.push(x.s.text);
      else if (isClosed(x.s)) on.push(x.o.guards.filter((g) => siteGuard(g, site) === null).join(' && ') || 'always');
    }
  }
  if (index === 'yes' || index === 'conditional') {
    for (const f of [...layouts, file]) {
      for (const tag of src.robotsMetaTags(f)) {
        if (!tag.content.includes('noindex')) continue;
        if (tag.guards.length === 0) {
          index = 'no';
          by = 'meta-tag';
          on = [];
        } else if (index !== 'no') {
          index = 'conditional';
          by = 'condition';
          on.push(tag.guards.join(' && '));
        }
      }
    }
  }
  if (index === 'yes') {
    for (const f of [file, ...layouts]) {
      if (src.indexFalseCount(f) > 0) problems.push(`an index: false is written in ${f}: a page declared "yes" must carry none`);
    }
    if (problems.length > 0) index = 'unknown';
  }
  const noCanonical = index === 'yes' || index === 'conditional'
    ? live.filter((x) => !isClosed(x.s) && x.o.canonical.is !== 'set').map((x) => at(x.o))
    : [];
  return { index, by, on: [...new Set(on)].sort(), canonical, emptyMetadata, empties, noCanonical, problems };
}
