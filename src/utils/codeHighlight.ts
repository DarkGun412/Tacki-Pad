export type TokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'function'
  | 'tag'
  | 'attr';

export interface CodeToken {
  type: TokenType;
  text: string;
}

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends',
  'false', 'finally', 'for', 'from', 'function', 'if', 'implements', 'import',
  'in', 'instanceof', 'interface', 'let', 'new', 'null', 'of', 'private',
  'protected', 'public', 'readonly', 'return', 'static', 'super', 'switch',
  'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'var',
  'void', 'while', 'yield', 'as', 'keyof', 'infer', 'satisfies',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue',
  'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from',
  'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not',
  'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield',
  'self', 'match', 'case',
]);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET',
  'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'JOIN', 'LEFT', 'RIGHT',
  'INNER', 'OUTER', 'ON', 'AS', 'AND', 'OR', 'NOT', 'NULL', 'IS', 'IN',
  'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'DISTINCT', 'COUNT',
  'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC',
  'DESC', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'INDEX', 'UNION', 'ALL',
]);

const BASH_KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'do', 'done', 'while', 'case',
  'esac', 'in', 'function', 'export', 'local', 'return', 'echo', 'cd', 'ls',
  'rm', 'cp', 'mv', 'mkdir', 'cat', 'grep', 'curl', 'npm', 'npx', 'yarn',
  'pnpm', 'git', 'docker', 'sudo', 'chmod', 'exit', 'true', 'false',
]);

const SYSTEMS_KEYWORDS = new Set([
  'abstract', 'auto', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'class',
  'const', 'continue', 'crate', 'default', 'defer', 'do', 'double', 'echo',
  'else', 'enum', 'extends', 'extern', 'false', 'final', 'finally', 'float',
  'fn', 'for', 'foreach', 'func', 'function', 'go', 'if', 'impl', 'implements',
  'import', 'in', 'include', 'int', 'interface', 'let', 'long', 'loop', 'map',
  'match', 'mod', 'mut', 'namespace', 'new', 'nil', 'null', 'override',
  'package', 'private', 'protected', 'pub', 'public', 'range', 'ref', 'require',
  'return', 'self', 'short', 'signed', 'sizeof', 'static', 'string', 'struct',
  'super', 'switch', 'template', 'this', 'throw', 'trait', 'true', 'try',
  'type', 'typedef', 'typename', 'uint', 'unsigned', 'use', 'using', 'var',
  'virtual', 'void', 'while', 'where', 'async', 'await',
]);

function getKeywords(lang: string): Set<string> | null {
  switch (lang) {
    case 'typescript':
    case 'javascript':
      return JS_KEYWORDS;
    case 'python':
      return PY_KEYWORDS;
    case 'sql':
      return SQL_KEYWORDS;
    case 'bash':
      return BASH_KEYWORDS;
    case 'java':
    case 'csharp':
    case 'cpp':
    case 'go':
    case 'rust':
    case 'php':
      return SYSTEMS_KEYWORDS;
    default:
      return null;
  }
}

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_$@]/.test(ch);
}

function isIdentChar(ch: string): boolean {
  return /[A-Za-z0-9_$-]/.test(ch);
}

function tokenizeLine(
  line: string,
  lang: string,
  inBlockComment: boolean
): { tokens: CodeToken[]; inBlockComment: boolean } {
  if (lang === 'plaintext') {
    return { tokens: [{ type: 'plain', text: line }], inBlockComment: false };
  }

  const tokens: CodeToken[] = [];
  const keywords = getKeywords(lang);
  const len = line.length;
  let i = 0;

  const push = (type: TokenType, text: string) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last && last.type === type) {
      last.text += text;
    } else {
      tokens.push({ type, text });
    }
  };

  const blockClose = lang === 'html' ? '-->' : '*/';

  // Continue multiline block comment
  if (inBlockComment) {
    const closeIdx = line.indexOf(blockClose);
    if (closeIdx === -1) {
      push('comment', line);
      return { tokens, inBlockComment: true };
    }
    push('comment', line.slice(0, closeIdx + blockClose.length));
    i = closeIdx + blockClose.length;
    inBlockComment = false;
  }

  while (i < len) {
    const ch = line[i];
    const next = line[i + 1] || '';

    // HTML comments <!-- ... -->
    if (lang === 'html' && line.startsWith('<!--', i)) {
      const closeIdx = line.indexOf('-->', i + 4);
      if (closeIdx === -1) {
        push('comment', line.slice(i));
        return { tokens, inBlockComment: true };
      }
      push('comment', line.slice(i, closeIdx + 3));
      i = closeIdx + 3;
      continue;
    }

    // Block comments /* ... */
    if (lang !== 'python' && lang !== 'bash' && lang !== 'json' && ch === '/' && next === '*') {
      const closeIdx = line.indexOf('*/', i + 2);
      if (closeIdx === -1) {
        push('comment', line.slice(i));
        return { tokens, inBlockComment: true };
      }
      push('comment', line.slice(i, closeIdx + 2));
      i = closeIdx + 2;
      continue;
    }

    // Single-line comments (//, #, --)
    if (
      (ch === '/' && next === '/' && lang !== 'python' && lang !== 'json') ||
      (ch === '#' && (lang === 'python' || lang === 'bash' || lang === 'php')) ||
      (ch === '-' && next === '-' && lang === 'sql')
    ) {
      push('comment', line.slice(i));
      break;
    }

    // Strings ('...', "...", `...`)
    if (ch === '"' || ch === "'" || (ch === '`' && (lang === 'javascript' || lang === 'typescript' || lang === 'bash' || lang === 'go'))) {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\' && j + 1 < len) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      const raw = line.slice(i, j);
      // JSON property keys ("key":)
      if (lang === 'json' && quote === '"') {
        let k = j;
        while (k < len && line[k] === ' ') k++;
        push(line[k] === ':' ? 'attr' : 'string', raw);
      } else {
        push('string', raw);
      }
      i = j;
      continue;
    }

    // HTML tags (<tag, </tag)
    if (lang === 'html' && ch === '<') {
      let j = i + 1;
      if (line[j] === '/') j++;
      const start = j;
      while (j < len && /[A-Za-z0-9:-]/.test(line[j])) j++;
      if (j > start) {
        push('plain', line.slice(i, start));
        push('tag', line.slice(start, j));
        i = j;
        continue;
      }
    }

    // CSS hex colors (#abc123)
    if (lang === 'css' && ch === '#' && /[0-9a-fA-F]/.test(next)) {
      let j = i + 1;
      while (j < len && /[0-9a-fA-F]/.test(line[j])) j++;
      push('number', line.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < len && /[0-9a-fA-FxXbB._%]/.test(line[j])) j++;
      if (lang === 'css') {
        while (j < len && /[a-zA-Z]/.test(line[j])) j++;
      }
      push('number', line.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers, keywords, functions, CSS properties/at-rules, HTML attributes
    if (isIdentStart(ch)) {
      let j = i + 1;
      const allowHyphen = lang === 'css' || lang === 'html' || lang === 'bash';
      while (j < len && (allowHyphen ? isIdentChar(line[j]) : /[A-Za-z0-9_$]/.test(line[j]))) {
        j++;
      }
      const word = line.slice(i, j);
      let k = j;
      while (k < len && line[k] === ' ') k++;

      if (lang === 'json' && (word === 'true' || word === 'false' || word === 'null')) {
        push('keyword', word);
      } else if (lang === 'css' && word.startsWith('@')) {
        push('keyword', word);
      } else if (lang === 'css' && line[k] === ':') {
        push('attr', word);
      } else if (lang === 'html' && line[k] === '=') {
        push('attr', word);
      } else if (keywords && (lang === 'sql' ? keywords.has(word.toUpperCase()) : keywords.has(word))) {
        push('keyword', word);
      } else if (line[k] === '(') {
        push('function', word);
      } else {
        push('plain', word);
      }
      i = j;
      continue;
    }

    // Default single character
    push('plain', ch);
    i += 1;
  }

  return { tokens, inBlockComment };
}

export function highlightCode(code: string, language = 'plaintext'): CodeToken[][] {
  const lang = (language || 'plaintext').toLowerCase();
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let inBlockComment = false;

  return lines.map((line) => {
    const res = tokenizeLine(line, lang, inBlockComment);
    inBlockComment = res.inBlockComment;
    return res.tokens;
  });
}

/** Muted, low-saturation studio syntax classes matching light & dark monochrome themes */
export const TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-neutral-800 dark:text-neutral-200',
  comment: 'text-neutral-400 dark:text-neutral-500 italic',
  string: 'text-[#397357] dark:text-[#86C4A3]',
  keyword: 'text-[#7C4E91] dark:text-[#C59CD9] font-medium',
  number: 'text-[#A66A32] dark:text-[#DEA468]',
  function: 'text-[#3A668F] dark:text-[#85B3DE]',
  tag: 'text-[#9E5252] dark:text-[#DE8E8E]',
  attr: 'text-[#3A7575] dark:text-[#7BC0C0]',
};
