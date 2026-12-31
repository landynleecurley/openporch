import { createHash } from 'node:crypto';
import { DOCX, PPTX, XLSX } from './sample-files.ts';
import type { Sign } from './spam.ts';

/** Made-up mail for the demo. */
type Sample = {
  who: [string, string];
  to: 0 | 1;
  subject: string;
  hoursAgo: number;
  folder?: 'inbox' | 'archive' | 'sent' | 'spam' | 'trash';
  labels?: number[];
  /** Hours from now. Below zero, it's back already. */
  snoozed?: number;
  /** A newsletter, with a working-looking unsubscribe address. */
  list?: boolean;
  unread?: boolean;
  starred?: boolean;
  suspicious?: boolean;
  /** What lib/spam.ts would say about it. */
  signs?: Sign[];
  /** Oldest first; `me` marks our replies. */
  messages: { me?: boolean; text: string; html?: string; files?: [name: string, type: string, content: string | { base64: string }][] }[];
};

const OURS = ['sales@example.com', 'contact@example.com'];

const photo = (sky: string, sun: string, hill: string, x: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="${sky}"/><circle cx="${x}" cy="150" r="52" fill="${sun}"/><path d="M0 300 Q150 190 300 280 T600 240 V400 H0Z" fill="${hill}"/></svg>`;

const INVOICE = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length 140>>stream\nBT /F1 28 Tf 60 700 Td (Invoice 20418) Tj /F1 14 Tf 0 -44 Td (Starter hosting, December) Tj 0 -24 Td (Amount due: $14.00 on January 3) Tj ET\nendstreamendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \n0000000211 00000 n \n0000000397 00000 n \ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n458\n%%EOF";

/** Inside the email, because the made-up sites have none to load. */
const LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="32" viewBox="0 0 120 32"><path d="M4 26V6l16 20V6" fill="none" stroke="#1b4b8a" stroke-width="4"/><text x="30" y="22" font-family="Arial" font-size="17" font-weight="700" fill="#1b4b8a">Northside</text></svg>')}`;

const SAMPLES: Sample[] = [
  {
    who: ['Priya Nair', 'priya@fernandfold.example'], to: 0, subject: 'Website for our paper studio', labels: [0],
    hoursAgo: 0.4, unread: true, starred: true,
    messages: [
      { text: "Hi Sam,\n\nWe run a small paper goods studio and our site is three years out of date. We'd like a shop with about 40 products and a page for custom orders.\n\nDo you take on projects this size? We're hoping to launch in March.\n\nPriya" },
      { me: true, text: 'Hi Priya,\n\nYes, that is a good size for me, and March is realistic if we agree the design in January.\n\nCould you send your product list and two or three sites you like?\n\nSam' },
      { text: "That works for us. The product list is attached, and I'll send the sites tonight.\n\nWould Thursday at 10 suit you for a call?\n\nPriya\n\nOn Dec 25, 2026, Sam Rivera wrote:\n> Hi Priya,\n>\n> Yes, that is a good size for me, and March is realistic if we agree the design in January.", files: [['product-list.csv', 'text/csv', 'name,size,price\nLinen notebook,A5,18\nCard set,"A6, folded",12\nWall calendar,A3,24\n']] },
    ],
  },
  {
    who: ['Marcus Bell', 'marcus@bellroofing.example'], to: 0, subject: 'Quote for a booking form', hoursAgo: 5, unread: true, labels: [0],
    messages: [{ text: 'Hello,\n\nCan you add a booking form to an existing WordPress site? Customers need to pick a day and upload photos of their roof.\n\nWhat would that cost?\n\nMarcus', files: [['job-list.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { base64: XLSX }], ['about-us.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', { base64: PPTX }]] }],
  },
  {
    who: ['Northside Hosting', 'billing@northside.example'], to: 1, subject: 'Your December invoice', hoursAgo: 20, labels: [1],
    messages: [{
      text: 'Invoice 20418. Amount due: $14.00 on January 3.',
      html: `<div style="font-family:Arial;max-width:520px"><img src="${LOGO}" width="120" alt="Northside"><h2 style="color:#1b4b8a">Your December invoice</h2><p>Hi Sam, your invoice is ready.</p><table cellpadding="8" style="border:1px solid #ddd;width:100%"><tr><td>Starter hosting</td><td align="right">$14.00</td></tr><tr><td><b>Due January 3</b></td><td align="right"><b>$14.00</b></td></tr></table><p><a href="https://northside.example/invoice">View invoice</a></p><script>document.body.innerHTML="script ran"</script></div>`,
      files: [['invoice-20418.pdf', 'application/pdf', INVOICE]],
    }],
  },
  {
    who: ['Account Security', 'alert@example-secure.test'], to: 1, subject: 'Your mailbox will be closed today', hoursAgo: 27, suspicious: true, signs: ['forged', 'account', 'first', 'hurry', 'stranger'],
    messages: [{ text: 'Dear user,\n\nYour mailbox is full and will be closed today. Confirm your password to keep it.\n\nSupport team' }],
  },
  {
    who: ['Elena Ortiz', 'elena@ortizphoto.example'], to: 1, subject: 'Photos from the shoot', hoursAgo: 76,
    messages: [{ text: 'The edited photos are ready. I picked twelve for the home page and marked my favorites.\n\nElena', files: [['hills-morning.svg', 'image/svg+xml', photo('#f3d9b8', '#e8895a', '#4b6b57', 170)], ['hills-evening.svg', 'image/svg+xml', photo('#33405c', '#f0d28a', '#1f2c33', 430)], ['notes.txt', 'text/plain', 'Favorites: hills-morning for the top of the page.\nThe evening one suits the contact page.\n'], ['license.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', { base64: DOCX }]] }],
  },
  {
    who: ['Jon Whitaker', 'jon@whitaker.example'], to: 0, subject: 'Maintenance plan for next year', hoursAgo: 120, folder: 'sent',
    messages: [{ me: true, text: 'Hi Jon,\n\nYour maintenance plan ends in January. The price stays the same if you want to continue.\n\nSam' }],
  },
  {
    who: ['Dana Cho', 'dana@chobakery.example'], to: 0, subject: 'The menu page looks great', hoursAgo: 260, folder: 'archive',
    messages: [{ text: 'Just wanted to say the new menu page looks great. Customers have already noticed.\n\nDana' }],
  },
  {
    who: ['The Layout Letter', 'hello@layoutletter.example'], to: 1, subject: 'Five grids worth borrowing', hoursAgo: 9, unread: true, list: true,
    messages: [{
      text: 'This week: five page grids worth borrowing, and why wide margins are back.',
      html: '<div style="font-family:Georgia,serif;max-width:560px;margin:auto"><h1 style="font-size:26px">Five grids worth borrowing</h1><p>This week: five page grids worth borrowing, and why wide margins are back.</p><ol><li>The offset column</li><li>The quiet half</li><li>The ledger</li><li>The poster</li><li>The long read</li></ol><p style="color:#666;font-size:13px">You get this because you signed up at layoutletter.example.</p></div>',
    }],
  },
  {
    who: ['Tomás Vega', 'tomas@vegafurniture.example'], to: 0, subject: 'New photos for the shop', hoursAgo: 50, snoozed: 38, labels: [0],
    messages: [{ text: "Hi Sam,\n\nThe photographer needs until Monday. I'll send the new shop photos then.\n\nTomás" }],
  },
  {
    who: ['Lucky Prize Center', 'winner@prize.example'], to: 1, subject: 'You have been selected!!!', hoursAgo: 30, unread: true, folder: 'spam', suspicious: true, signs: ['same', 'prize', 'first', 'hurry', 'shouting', 'list'],
    messages: [{
      text: 'Congratulations! Claim your prize within 24 hours.\n\nPrivacy | Terms | Unsubscribe',
      html: '<div style="font-family:Arial;text-align:center"><img src="https://prize.example/winner.png" width="480" alt="You won!"><h2 style="color:#b3261e">Congratulations!</h2><p>Claim your prize within 24 hours.</p><p><a href="https://claims.example/win" style="background:#b3261e;color:#fff;padding:10px 18px">Claim my prize</a></p><p style="font-size:12px"><a href="https://claims.example/win">Privacy</a> | <a href="https://claims.example/win">Terms</a> | <a href="https://claims.example/win">Unsubscribe</a></p></div>',
    }],
  },
  {
    who: ['Ruth Adler', 'ruth@adlerbooks.example'], to: 0, subject: 'Opening hours on the site', hoursAgo: 30, labels: [0, 2],
    messages: [
      { text: 'Hi Sam,\n\nCould the site show our holiday hours? We close early on the 31st.\n\nRuth' },
      { me: true, text: 'Hi Ruth,\n\nSure. What time on the 31st, and are you open on the 1st?\n\nSam' },
      { text: 'We close at 3 on the 31st and stay closed on the 1st.\n\nRuth' },
      { me: true, text: "Done. It's on the home page and the contact page now.\n\nSam" },
      { text: 'Perfect, thank you! One more thing: can the phone number be bigger on mobile?\n\nRuth' },
    ],
  },
];

const LABELS = [['Clients', 'green'], ['Money', 'orange'], ['This week', 'purple']];

const q = (s: string | null) => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);

const labelId = (n: number) => `00000000-0000-4000-b000-${String(n + 1).padStart(12, '0')}`;

export const SAMPLE_SQL = LABELS.map(([name, color], i) => `INSERT INTO labels (id, name, color) VALUES ('${labelId(i)}', '${name}', '${color}');`).join('\n') + SAMPLES.map((s, i) => {
  // Real ids are random, so these look it. They end up in links.
  const thread = createHash('md5').update(s.subject).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
  const address = OURS[s.to];
  const last = s.messages.at(-1)!;
  const folder = s.folder ?? 'inbox';
  const rows = s.messages.map((m, j) => {
    const id = `00000000-0000-4000-9000-${String(i * 100 + j + 1).padStart(12, '0')}`;
    const at = `now() - interval '${s.hoursAgo * 60 + (s.messages.length - 1 - j) * 400} minutes'`;
    const files = (m.files ?? []).map(([name, type, content]) => {
      const data = typeof content === 'string' ? `convert_to(${q(content)}, 'UTF8')` : `decode('${content.base64}', 'base64')`;
      return `INSERT INTO attachments (message_id, name, type, size, data) VALUES ('${id}', ${q(name)}, ${q(type)}, octet_length(${data}), ${data});`;
    }).join('\n');
    return `INSERT INTO messages (id, thread_id, outgoing, from_name, from_addr, to_addrs, subject, body_text, body_html, message_id, suspicious, signs, unsubscribe, unsubscribe_click, created_at)
      VALUES ('${id}', '${thread}', ${!!m.me}, ${q(m.me ? '' : s.who[0])}, ${q(m.me ? address : s.who[1])}, ${q(m.me ? s.who[1] : address)},
        ${q(s.subject)}, ${q(m.text)}, ${q(m.html ?? null)}, '<${id}@demo>', ${!!s.suspicious}, ${q((s.signs ?? []).join(' '))}, ${q(s.list ? `<https://${s.who[1].split('@')[1]}/unsubscribe>` : null)}, ${!!s.list}, ${at}); ${files}`;
  });
  return `INSERT INTO threads (id, address, subject, who, snippet, folder, unread, starred, has_sent, snoozed_until, last_at)
    VALUES ('${thread}', '${address}', ${q(s.subject)}, ${q(folder === 'sent' ? s.who[1] : s.who[0])}, ${q(last.text.replace(/\s+/g, ' ').slice(0, 160))},
      '${folder}', ${!!s.unread}, ${!!s.starred}, ${s.messages.some((m) => m.me)},
      ${s.snoozed === undefined ? 'NULL' : `now() + interval '${s.snoozed} hours'`}, now() - interval '${s.hoursAgo * 60} minutes');
    ${rows.join('\n')}
    ${(s.labels ?? []).map((l) => `INSERT INTO thread_labels VALUES ('${thread}', '${labelId(l)}');`).join('\n')}`;
}).join('\n') + `
INSERT INTO filters (query, actions) VALUES ('from:northside.example subject:invoice', '{"label": "${labelId(1)}"}');
INSERT INTO spam_senders VALUES ('winner@prize.example');
INSERT INTO templates (name, subject, html) VALUES
  ('Asking for project details', 'A few questions about your project', '<div>Thanks for getting in touch. Before I can give you a price, could you tell me:</div><ul><li>What the site needs to do</li><li>When you would like it live</li><li>Two or three sites you like</li></ul>'),
  ('Payment reminder', '', '<div>A quick reminder that this invoice is still open. If you have already paid, please ignore this.</div>');
INSERT INTO drafts (id, kind, from_addr, to_addrs, cc_addrs, bcc_addrs, subject, html, state, send_at) VALUES
  ('00000000-0000-4000-a000-000000000001', 'new', '${OURS[0]}', 'elena@ortizphoto.example', '', '', 'Dates for the spring shoot', '<div>Hi Elena,</div><div><br></div><div>I am planning the spring shoot. Are you free in the second week of April?</div>', 'draft', NULL),
  ('00000000-0000-4000-a000-000000000002', 'new', '${OURS[0]}', 'dana@chobakery.example', '', '', 'Your site report for December', '<div>Hi Dana,</div><div><br></div><div>Here is how your site did in December. Visits to the <b>menu page</b> went up by a third.</div><div><br></div><div>Sam</div>', 'queued', now() + interval '3 days');
INSERT INTO settings (id, prefs) VALUES (1, '{"tabs": true, "signatures": {"${OURS[0]}": "<div>Sam Rivera</div><div>Websites for small shops</div>"}}');`;
