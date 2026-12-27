/*
 * Gmail's search language: words, "exact phrases", -not, OR, (groups) and
 * operators such as from: and has:attachment. Filters are written in it too.
 */
export type Term =
  | { kind: 'and' | 'or'; terms: Term[] }
  | { kind: 'not'; term: Term }
  /** A plain word has an empty `key`. */
  | { kind: 'match'; key: string; value: string };

const KEYS = new Set([
  'from', 'to', 'cc', 'bcc', 'subject', 'deliveredto', 'has', 'filename', 'is', 'in', 'label', 'before', 'after',
  'older', 'newer', 'older_than', 'newer_than', 'larger', 'smaller', 'size', 'rfc822msgid',
]);

export function parseSearch(input: string): Term {
  let i = 0;

  const quoted = () => {
    const end = input.indexOf('"', i + 1);
    const text = input.slice(i + 1, end < 0 ? undefined : end);
    i = end < 0 ? input.length : end + 1;
    return text;
  };

  /** Plain words inside `from:( )` belong to `from`. */
  const under = (term: Term, key: string): Term =>
    term.kind === 'match' ? (term.key ? term : { ...term, key })
      : term.kind === 'not' ? { kind: 'not', term: under(term.term, key) }
        : { kind: term.kind, terms: term.terms.map((t) => under(t, key)) };

  function one(): Term | null {
    const c = input[i];
    if (c === '-' && /[^\s]/.test(input[i + 1] ?? ' ')) {
      i++;
      const term = one();
      return term && { kind: 'not', term };
    }
    if (c === '(') { i++; return list(')', 'and'); }
    if (c === '{') { i++; return list('}', 'or'); }
    if (c === '"') return { kind: 'match', key: '', value: quoted() };
    const word = /^[^\s(){}"]+/.exec(input.slice(i))?.[0];
    if (!word) { i++; return null; }
    i += word.length;
    const [, key = '', value = ''] = /^(\w+):(.*)$/.exec(word) ?? [];
    if (!KEYS.has(key.toLowerCase())) return { kind: 'match', key: '', value: word };
    const name = key.toLowerCase();
    if (value) return { kind: 'match', key: name, value };
    if (input[i] === '"') return { kind: 'match', key: name, value: quoted() };
    if (input[i] === '(') { i++; return under(list(')', 'and'), name); }
    return null;
  }

  function list(close: string, kind: 'and' | 'or'): Term {
    const terms: Term[] = [];
    let or = false;
    for (;;) {
      while (/\s/.test(input[i] ?? '')) i++;
      if (i >= input.length) break;
      if (input[i] === close) { i++; break; }
      if (/^OR(?=\s)/.test(input.slice(i)) && terms.length > 0) { i += 2; or = true; continue; }
      const term = one();
      if (!term || (term.kind === 'match' && !term.value.trim())) continue;
      const last = terms.at(-1);
      if (or && last) terms[terms.length - 1] = last.kind === 'or' ? { ...last, terms: [...last.terms, term] } : { kind: 'or', terms: [last, term] };
      else terms.push(term);
      or = false;
    }
    return terms.length === 1 ? terms[0] : { kind, terms };
  }

  return list('', 'and');
}

/** Whether a search says where to look. If not, spam and trash are left out. */
export function namesPlace(term: Term): boolean {
  if (term.kind === 'not') return false;
  if (term.kind !== 'match') return term.terms.some(namesPlace);
  return term.key === 'in' || (term.key === 'is' && /^(spam|trash)$/i.test(term.value));
}

export const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

const DAYS: Record<string, string> = { h: 'hour', d: 'day', w: 'week', m: 'month', y: 'year' };

/** 2026/12/26, 2026-12-26 or 12/26/2026. */
function day(value: string): string | null {
  const a = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(value);
  const b = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  const [y, m, d] = a ? a.slice(1).map(Number) : b ? [Number(b[3]), Number(b[1]), Number(b[2])] : [];
  if (!y) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}

/** A condition on a message `m` in its conversation `t`. `add` stores a value and returns its placeholder. */
export function searchSql(term: Term, add: (value: unknown) => string, timeZone = 'UTC'): string {
  const sql = (t: Term): string => {
    if (t.kind === 'not') return `NOT (${sql(t.term)})`;
    if (t.kind !== 'match') return t.terms.length ? `(${t.terms.map(sql).join(t.kind === 'or' ? ' OR ' : ' AND ')})` : 'true';
    return match(t.key, t.value.trim()) ?? text(t.key ? `${t.key}:${t.value}` : t.value);
  };
  const like = (value: string) => `${add(`%${escapeLike(value)}%`)}::text`;
  const any = (value: string, ...columns: string[]) => {
    const p = like(value);
    return `(${columns.map((c) => `${c} ILIKE ${p}`).join(' OR ')})`;
  };
  const files = (condition = 'true') => `EXISTS (SELECT 1 FROM attachments a WHERE a.message_id = m.id AND ${condition})`;
  const text = (value: string) => {
    const p = like(value);
    return `(m.subject ILIKE ${p} OR m.body_text ILIKE ${p} OR m.from_name ILIKE ${p} OR m.from_addr ILIKE ${p}
      OR m.to_addrs ILIKE ${p} OR m.cc_addrs ILIKE ${p} OR ${files(`a.name ILIKE ${p}`)})`;
  };
  const label = (name: string) =>
    `EXISTS (SELECT 1 FROM thread_labels tl JOIN labels l ON l.id = tl.label_id
      WHERE tl.thread_id = t.id AND lower(replace(l.name, ' ', '-')) = ${add(name.toLowerCase().replaceAll(' ', '-'))}::text)`;

  /** Null when the value makes no sense, and it's looked for as plain text. */
  function match(key: string, value: string): string | null {
    const v = value.toLowerCase();
    switch (key) {
      case 'from': return v === 'me' ? 'm.outgoing' : any(value, 'm.from_addr', 'm.from_name');
      case 'to': return v === 'me' ? 'NOT m.outgoing' : any(value, 'm.to_addrs', 'm.cc_addrs', 'm.bcc_addrs');
      case 'cc': return any(value, 'm.cc_addrs');
      case 'bcc': return any(value, 'm.bcc_addrs');
      case 'subject': return any(value, 'm.subject');
      case 'deliveredto': return any(value, 't.address');
      case 'filename': return files(any(value, 'a.name'));
      case 'rfc822msgid': return `trim(both '<>' FROM m.message_id) = ${add(value.replace(/^<|>$/g, ''))}::text`;
      case 'label': return label(value);
      case 'has':
        if (v === 'attachment') return files(`NOT coalesce(position('cid:' || a.content_id IN m.body_html) > 0, false)`);
        if (v === 'userlabels') return 'EXISTS (SELECT 1 FROM thread_labels tl WHERE tl.thread_id = t.id)';
        if (v === 'nouserlabels') return 'NOT EXISTS (SELECT 1 FROM thread_labels tl WHERE tl.thread_id = t.id)';
        if (v === 'pdf') return files(`a.name ILIKE '%.pdf'`);
        if (v === 'image') return files(`a.type LIKE 'image/%'`);
        if (v === 'document') return files(`a.name ~* '\\.(docx?|odt|rtf|pages)$'`);
        if (v === 'spreadsheet') return files(`a.name ~* '\\.(xlsx?|ods|csv|numbers)$'`);
        if (v === 'presentation') return files(`a.name ~* '\\.(pptx?|odp|key)$'`);
        return null;
      case 'is':
        if (v === 'unread') return 't.unread';
        if (v === 'read') return 'NOT t.unread';
        if (v === 'starred') return 't.starred';
        if (v === 'muted') return 't.muted';
        if (v === 'sent') return 'm.outgoing';
        return ['snoozed', 'spam', 'trash'].includes(v) ? match('in', v) : null;
      case 'in':
        if (v === 'anywhere') return 'true';
        if (v === 'inbox') return `(t.folder = 'inbox' AND (t.snoozed_until IS NULL OR t.snoozed_until <= now()))`;
        if (v === 'snoozed') return 't.snoozed_until > now()';
        if (v === 'sent') return 'm.outgoing';
        if (v === 'starred') return 't.starred';
        if (['archive', 'spam', 'trash'].includes(v)) return `t.folder = '${v}'`;
        return label(value);
      case 'before': case 'older': case 'after': case 'newer': {
        const than = key === 'before' || key === 'older' ? '<' : '>=';
        const date = day(value);
        if (date) return `m.created_at ${than} (${add(date)}::text::timestamp AT TIME ZONE ${add(timeZone)}::text)`;
        return /^\d{9,10}$/.test(value) ? `m.created_at ${than} to_timestamp(${add(value)}::text::float8)` : null;
      }
      case 'older_than': case 'newer_than': {
        const [, n, unit] = /^(\d{1,4})([hdwmy])$/.exec(v) ?? [];
        return n ? `m.created_at ${key === 'older_than' ? '<' : '>='} now() - ${Number(n)} * interval '1 ${DAYS[unit]}'` : null;
      }
      case 'larger': case 'smaller': case 'size': {
        const [, n, unit] = /^(\d{1,9})([km]?)b?$/.exec(v) ?? [];
        if (!n) return null;
        const bytes = Number(n) * (unit === 'm' ? 1_048_576 : unit === 'k' ? 1024 : 1);
        return `octet_length(m.body_text) + coalesce(octet_length(m.body_html), 0)
          + coalesce((SELECT sum(a.size) FROM attachments a WHERE a.message_id = m.id), 0) ${key === 'smaller' ? '<' : '>='} ${bytes}`;
      }
      default: return null;
    }
  }
  return sql(term);
}

export type SearchFields = {
  from?: string; to?: string; subject?: string; words?: string; without?: string;
  size?: string; within?: string; place?: string; files?: boolean;
};

/** What the search options form means, written as a search. */
export function buildSearch(f: SearchFields): string {
  const wrap = (s: string) => {
    const v = s.trim();
    return /\s/.test(v) && !/^["({]/.test(v) ? `(${v})` : v;
  };
  const part = (key: string, value?: string) => (value?.trim() ? `${key}:${wrap(value)}` : '');
  return [
    part('from', f.from), part('to', f.to), part('subject', f.subject), f.words?.trim(),
    f.without?.trim() && `-${/\s/.test(f.without.trim()) ? `{${f.without.trim()}}` : f.without.trim()}`,
    f.files && 'has:attachment', part('larger', f.size), part('newer_than', f.within), part('in', f.place),
  ].filter(Boolean).join(' ');
}
