// Minimal message formatter: `{name}` interpolation and an ICU-style plural
// block `{count, plural, one {# day} few {# дня} other {# days}}`.
// Plural categories come from Intl.PluralRules for the active locale.

export type Params = Record<string, string | number>;

function findPluralBlocks(message: string): { start: number; end: number; body: string; name: string }[] {
  const blocks: { start: number; end: number; body: string; name: string }[] = [];
  const re = /\{(\w+),\s*plural,/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(message))) {
    let depth = 1;
    let i = match.index + match[0].length;
    for (; i < message.length && depth > 0; i++) {
      if (message[i] === '{') depth++;
      else if (message[i] === '}') depth--;
    }
    blocks.push({ start: match.index, end: i, body: message.slice(match.index + match[0].length, i - 1), name: match[1] });
    re.lastIndex = i;
  }
  return blocks;
}

function parseOptions(body: string): Record<string, string> {
  const options: Record<string, string> = {};
  const re = /\s*(=\d+|\w+)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(body))) {
    let depth = 1;
    let i = match.index + match[0].length;
    for (; i < body.length && depth > 0; i++) {
      if (body[i] === '{') depth++;
      else if (body[i] === '}') depth--;
    }
    options[match[1]] = body.slice(match.index + match[0].length, i - 1);
    re.lastIndex = i;
  }
  return options;
}

export function formatMessage(message: string, locale: string, params: Params = {}): string {
  let out = message;
  const blocks = findPluralBlocks(out).reverse();
  for (const block of blocks) {
    const raw = params[block.name];
    const count = typeof raw === 'number' ? raw : Number(raw ?? 0);
    const options = parseOptions(block.body);
    const category = new Intl.PluralRules(locale).select(count);
    const chosen = options[`=${count}`] ?? options[category] ?? options.other ?? '';
    const replaced = chosen.replace(/#/g, new Intl.NumberFormat(locale).format(count));
    out = out.slice(0, block.start) + replaced + out.slice(block.end);
  }
  return out.replace(/\{(\w+)\}/g, (whole, name: string) =>
    params[name] === undefined ? whole : String(params[name]),
  );
}

/** Placeholder names used in a message, for the key-parity check. */
export function placeholders(message: string): string[] {
  const names = new Set<string>();
  for (const block of findPluralBlocks(message)) names.add(block.name);
  const stripped = findPluralBlocks(message)
    .reverse()
    .reduce((acc, b) => acc.slice(0, b.start) + acc.slice(b.end), message);
  for (const m of stripped.matchAll(/\{(\w+)\}/g)) names.add(m[1]);
  return [...names].sort();
}
