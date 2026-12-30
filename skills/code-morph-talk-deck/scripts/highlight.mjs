// A small syntax highlighter for code slides. No dependencies.
//
//   highlight(text, lang) -> lines: [{ t: text, c: class }][]
//
// Languages: ts/js, py, go, rs, sh, json, yaml; anything else is plain text (words and
// punctuation, no colours). Classes: kw key str fn num const re type id prop p com ws.
// The whole text is lexed at once (so block comments and multi-line strings keep their
// colour across lines), then split into lines.

const words = (s) => new Set(s.split(/\s+/).filter(Boolean));

const C_LIKE = {
  ts: {
    kw: words(`break case catch class const continue debugger default delete do else enum export extends finally for from function if
      implements import in instanceof interface let new of package private protected public readonly return static super switch this
      throw try type typeof var void while with yield async await as satisfies declare keyof namespace abstract get set
      true false null undefined`),
    types: words("string number boolean any unknown never object bigint symbol"),
    comment: [/\/\/[^\n]*/y, /\/\*[\s\S]*?\*\//y],
    strings: [/`(?:\\[\s\S]|[^`\\])*`/y, /"(?:\\.|[^"\\\n])*"/y, /'(?:\\.|[^'\\\n])*'/y],
    regex: true,
    decorator: true,
  },
  go: {
    kw: words(`break case chan const continue default defer else fallthrough for func go goto if import interface map package range
      return select struct switch type var true false nil iota`),
    types: words("int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 string bool byte rune error any"),
    comment: [/\/\/[^\n]*/y, /\/\*[\s\S]*?\*\//y],
    strings: [/`[^`]*`/y, /"(?:\\.|[^"\\\n])*"/y, /'(?:\\.|[^'\\\n])+'/y],
  },
  rs: {
    kw: words(`as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref
      return self static struct super trait type unsafe use where while true false`),
    types: words("i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str"),
    comment: [/\/\/[^\n]*/y, /\/\*[\s\S]*?\*\//y],
    strings: [/b?r(#*)"[\s\S]*?"\1/y, /b?"(?:\\[\s\S]|[^"\\])*"/y, /b?'(?:\\.[^']*|[^'\\\n])'/y],
    lifetime: true,
    macro: true,
  },
  py: {
    kw: words(`and as assert async await break class continue def del elif else except finally for from global if import in is lambda
      nonlocal not or pass raise return try while with yield match case True False None`),
    types: words("self cls int str float bool list dict set tuple bytes object type"),
    comment: [/#[^\n]*/y],
    strings: [/[rRbBuUfF]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?''')/y, /[rRbBuUfF]{0,2}(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/y],
    decorator: true,
  },
};

const ALIASES = {
  ts: "ts", tsx: "ts", typescript: "ts", js: "ts", jsx: "ts", mjs: "ts", cjs: "ts", mts: "ts", cts: "ts", javascript: "ts", node: "ts",
  py: "py", python: "py", pyw: "py",
  go: "go", golang: "go",
  rs: "rs", rust: "rs",
  sh: "sh", bash: "sh", zsh: "sh", shell: "sh", console: "sh", fish: "sh",
  json: "json", jsonc: "json", json5: "json",
  yaml: "yaml", yml: "yaml",
  text: "text", txt: "text", plain: "text",
};

/** Map a language name or a file name to one of: ts py go rs sh json yaml text. */
export function langFor(nameOrFile) {
  const s = String(nameOrFile ?? "").toLowerCase();
  if (ALIASES[s]) return ALIASES[s];
  const base = s.split(/[\\/]/).pop();
  if (base === "dockerfile" || base === "makefile") return "sh";
  const ext = base.includes(".") ? base.split(".").pop() : "";
  return ALIASES[ext] ?? "text";
}

const NUM = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z\d_]*/y;
const IDENT = /[A-Za-z_$][\w$]*/y;
const PUNCT = /(?:…|⋯|\.\.\.|=>|->|::|===|!==|==|!=|<=|>=|\?\?|\?\.|&&|\|\||\+\+|--|<<|>>|:=|[^\w\s])/y;
const WS = /[ \t]+|\r?\n/y;

function at(re, s, i) {
  re.lastIndex = i;
  const m = re.exec(s);
  return m ? m[0] : null;
}

function nextNonSpace(s, i) {
  while (i < s.length && (s[i] === " " || s[i] === "\t")) i++;
  return s[i];
}

function lexCLike(s, L) {
  const out = [];
  let i = 0, prev = null;
  const push = (t, c) => {
    out.push({ t, c });
    if (c !== "ws" && c !== "com") prev = { t, c };
  };
  while (i < s.length) {
    let m;
    if ((m = at(WS, s, i))) { push(m, "ws"); i += m.length; continue; }
    let done = false;
    for (const re of L.comment) if ((m = at(re, s, i))) { push(m, "com"); i += m.length; done = true; break; }
    if (done) continue;
    for (const re of L.strings) if ((m = at(re, s, i))) { push(m, "str"); i += m.length; done = true; break; }
    if (done) continue;
    if (L.lifetime && (m = at(/'[a-z_]\w*/y, s, i))) { push(m, "type"); i += m.length; continue; }
    if (L.regex && s[i] === "/" && (!prev || /^(?:[(,=:[!&|?{};+\-*%<>~^]|=>|return|typeof|case)$/.test(prev.t))) {
      if ((m = at(/\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y, s, i))) { push(m, "re"); i += m.length; continue; }
    }
    if (L.decorator && s[i] === "@" && (m = at(/@[A-Za-z_][\w.]*/y, s, i))) { push(m, "fn"); i += m.length; continue; }
    if ((m = at(NUM, s, i))) { push(m, "num"); i += m.length; continue; }
    if ((m = at(IDENT, s, i))) {
      const after = nextNonSpace(s, i + m.length);
      let c;
      if (L.kw.has(m)) c = "kw";
      else if (L.macro && s[i + m.length] === "!" && s[i + m.length + 1] !== "=") c = "fn";
      else if (after === "(") c = "fn";
      else if (prev && (prev.t === "." || prev.t === "?.")) c = "prop";
      else if (L.types.has(m)) c = "type";
      else if (/^[A-Z][A-Z0-9_]+$/.test(m)) c = "const";
      else if (/^[A-Z]/.test(m)) c = "type";
      else c = "id";
      push(m, c); i += m.length; continue;
    }
    m = at(PUNCT, s, i) ?? s[i];
    push(m, "p"); i += m.length;
  }
  return out;
}

const SH_KW = words("if then else elif fi for in do done while until case esac function return export local readonly declare set unset shift break continue exit source alias");
const SH_CMD_AFTER = new Set(["|", "||", "&&", ";", "(", "$(", "`", "then", "do", "else", "{", "!"]);

function lexShell(s) {
  const out = [];
  let i = 0, atCmd = true, lineStart = true;
  const push = (t, c) => out.push({ t, c });
  while (i < s.length) {
    let m;
    if ((m = at(/\r?\n/y, s, i))) { push(m, "ws"); i += m.length; atCmd = true; lineStart = true; continue; }
    if ((m = at(/[ \t]+/y, s, i))) { push(m, "ws"); i += m.length; continue; }
    if (lineStart && (m = at(/(?:\$|❯|%|>)(?= )/y, s, i))) { push(m, "p"); i += m.length; lineStart = false; atCmd = true; continue; }
    lineStart = false;
    const before = i === 0 ? " " : s[i - 1];
    if (s[i] === "#" && /\s/.test(before)) { m = at(/#[^\n]*/y, s, i); push(m, "com"); i += m.length; continue; }
    if ((m = at(/"(?:\\[\s\S]|[^"\\])*"|'[^']*'/y, s, i))) { push(m, "str"); i += m.length; atCmd = false; continue; }
    if ((m = at(/\$\{[^}\n]*\}|\$[A-Za-z_]\w*|\$[0-9@#?$!*-]/y, s, i))) { push(m, "const"); i += m.length; atCmd = false; continue; }
    if ((m = at(/\$\(|&&|\|\||[|;&()<>{}`!]|>>|2>&1/y, s, i))) { push(m, "p"); i += m.length; atCmd = SH_CMD_AFTER.has(m); continue; }
    if ((m = at(/[^\s|&;()<>"'`$#{}]+/y, s, i))) {
      let c;
      if (SH_KW.has(m)) c = "kw";
      else if (atCmd && /^[A-Za-z_]\w*=/.test(m)) c = "prop";
      else if (atCmd) c = "fn";
      else if (/^-/.test(m)) c = "type";
      else if (/^\d+$/.test(m)) c = "num";
      else c = "id";
      push(m, c); i += m.length;
      atCmd = c === "kw" ? SH_CMD_AFTER.has(m) || ["if", "while", "until"].includes(m) : c === "prop";
      continue;
    }
    push(s[i], "p"); i++;
  }
  return out;
}

function lexJson(s) {
  const out = [];
  let i = 0, m;
  const push = (t, c) => out.push({ t, c });
  while (i < s.length) {
    if ((m = at(WS, s, i))) { push(m, "ws"); i += m.length; continue; }
    if ((m = at(/\/\/[^\n]*|\/\*[\s\S]*?\*\//y, s, i))) { push(m, "com"); i += m.length; continue; }
    if ((m = at(/"(?:\\.|[^"\\\n])*"(?=\s*:)/y, s, i))) { push(m, "key"); i += m.length; continue; }
    if ((m = at(/"(?:\\.|[^"\\\n])*"/y, s, i))) { push(m, "str"); i += m.length; continue; }
    if ((m = at(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, s, i))) { push(m, "num"); i += m.length; continue; }
    if ((m = at(/true|false|null/y, s, i))) { push(m, "kw"); i += m.length; continue; }
    if ((m = at(/[A-Za-z_]\w*/y, s, i))) { push(m, "id"); i += m.length; continue; }
    m = at(PUNCT, s, i) ?? s[i];
    push(m, "p"); i += m.length;
  }
  return out;
}

function yamlScalar(v) {
  if (/^(?:true|false|yes|no|on|off|null|~)$/i.test(v)) return "kw";
  if (/^[-+]?(?:\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?|0x[\da-fA-F]+|\.inf|\.nan)$/.test(v)) return "num";
  return "str";
}

function lexYamlValue(v, push) {
  let i = 0, m;
  while (i < v.length) {
    if ((m = at(/[ \t]+/y, v, i))) { push(m, "ws"); i += m.length; continue; }
    if (v[i] === "#" && (i === 0 || /\s/.test(v[i - 1]))) { push(v.slice(i), "com"); return; }
    if ((m = at(/"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/y, v, i))) { push(m, "str"); i += m.length; continue; }
    if ((m = at(/[&*][\w-]+/y, v, i))) { push(m, "const"); i += m.length; continue; }
    if ((m = at(/!!?[\w/-]*/y, v, i))) { push(m, "type"); i += m.length; continue; }
    if ((m = at(/[[\]{},]|[|>][+-]?\d*(?=\s*(?:#|$))/y, v, i))) { push(m, "p"); i += m.length; continue; }
    if ((m = at(/[^,[\]{}#\s][^,[\]{}\n]*?(?=[ \t]+#|[ \t]*[,[\]{}]|[ \t]*$)/y, v, i))) {
      const t = m.replace(/[ \t]+$/, "");
      push(t, yamlScalar(t));
      if (t.length < m.length) push(m.slice(t.length), "ws");
      i += m.length;
      continue;
    }
    push(v[i], "p"); i++;
  }
}

function lexYaml(s) {
  const out = [];
  const push = (t, c) => t && out.push({ t, c });
  let block = -1; // indent of the key that opened a | or > block scalar
  const lines = s.split("\n");
  lines.forEach((line, li) => {
    const indent = /^[ \t]*/.exec(line)[0].length;
    if (block >= 0 && (line.trim() === "" || indent > block)) {
      push(line.slice(0, indent), "ws");
      push(line.slice(indent), "str");
    } else {
      block = -1;
      let rest = line, m;
      if ((m = /^[ \t]+/.exec(rest))) { push(m[0], "ws"); rest = rest.slice(m[0].length); }
      while ((m = /^-(?=\s|$)[ \t]*/.exec(rest))) { push("-", "p"); push(m[0].slice(1), "ws"); rest = rest.slice(m[0].length); }
      if (/^(?:---|\.\.\.)(?=\s|$)/.test(rest)) { push(rest.slice(0, 3), "p"); rest = rest.slice(3); }
      if (rest.startsWith("#")) { push(rest, "com"); rest = ""; }
      m = /^("(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[^\s#:"'[{][^#\n]*?)(\s*)(:)(?=\s|$)/.exec(rest);
      if (m) {
        push(m[1], "key"); push(m[2], "ws"); push(":", "p");
        rest = rest.slice(m[0].length);
        if (/^\s*[|>][+-]?\d*\s*(?:#.*)?$/.test(rest)) block = indent;
      }
      lexYamlValue(rest, push);
    }
    if (li < lines.length - 1) push("\n", "ws");
  });
  return out;
}

function lexText(s) {
  const out = [];
  const re = /\r?\n|[ \t]+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]+/gu;
  let m;
  while ((m = re.exec(s))) out.push({ t: m[0], c: /^\s+$/.test(m[0]) ? "ws" : /^[\p{L}\p{N}_]/u.test(m[0]) ? "id" : "p" });
  return out;
}

export function highlight(text, lang) {
  const src = String(text).replace(/\t/g, "    ");
  const L = langFor(lang);
  const toks = L === "sh" ? lexShell(src) : L === "json" ? lexJson(src) : L === "yaml" ? lexYaml(src) : C_LIKE[L] ? lexCLike(src, C_LIKE[L]) : lexText(src);
  const lines = [[]];
  for (const tk of toks) {
    const parts = tk.t.split(/\r?\n/);
    parts.forEach((part, k) => {
      if (k > 0) lines.push([]);
      if (part) lines.at(-1).push({ t: part, c: /^[ \t]+$/.test(part) ? "ws" : tk.c });
    });
  }
  return lines;
}
