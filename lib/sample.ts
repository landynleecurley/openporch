import { DOCX, PPTX, XLSX } from './sample-files';

/** Made-up mail for the demo. */
type Sample = {
  who: [string, string];
  to: 0 | 1;
  subject: string;
  hoursAgo: number;
  folder?: 'inbox' | 'archive' | 'sent' | 'trash';
  unread?: boolean;
  starred?: boolean;
  suspicious?: boolean;
  /** Oldest first; `me` marks our replies. */
  messages: { me?: boolean; text: string; html?: string; files?: [name: string, type: string, content: string | { base64: string }][] }[];
};

const OURS = ['sales@example.com', 'contact@example.com'];

const photo = (sky: string, sun: string, hill: string, x: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="${sky}"/><circle cx="${x}" cy="150" r="52" fill="${sun}"/><path d="M0 300 Q150 190 300 280 T600 240 V400 H0Z" fill="${hill}"/></svg>`;

const INVOICE = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj\n4 0 obj<</Length 140>>stream\nBT /F1 28 Tf 60 700 Td (Invoice 20418) Tj /F1 14 Tf 0 -44 Td (Starter hosting, December) Tj 0 -24 Td (Amount due: $14.00 on January 3) Tj ET\nendstreamendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \n0000000211 00000 n \n0000000397 00000 n \ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n458\n%%EOF";

const SAMPLES: Sample[] = [
  {
    who: ['Priya Nair', 'priya@fernandfold.example'], to: 0, subject: 'Website for our paper studio',
    hoursAgo: 0.4, unread: true, starred: true,
    messages: [
      { text: "Hi Sam,\n\nWe run a small paper goods studio and our site is three years out of date. We'd like a shop with about 40 products and a page for custom orders.\n\nDo you take on projects this size? We're hoping to launch in March.\n\nPriya" },
      { me: true, text: 'Hi Priya,\n\nYes, that is a good size for me, and March is realistic if we agree the design in January.\n\nCould you send your product list and two or three sites you like?\n\nSam' },
      { text: "That works for us. The product list is attached, and I'll send the sites tonight.\n\nWould Thursday at 10 suit you for a call?\n\nPriya\n\nOn Dec 25, 2026, Sam Rivera wrote:\n> Hi Priya,\n>\n> Yes, that is a good size for me, and March is realistic if we agree the design in January.", files: [['product-list.csv', 'text/csv', 'name,size,price\nLinen notebook,A5,18\nCard set,"A6, folded",12\nWall calendar,A3,24\n']] },
    ],
  },
  {
    who: ['Marcus Bell', 'marcus@bellroofing.example'], to: 0, subject: 'Quote for a booking form', hoursAgo: 5, unread: true,
    messages: [{ text: 'Hello,\n\nCan you add a booking form to an existing WordPress site? Customers need to pick a day and upload photos of their roof.\n\nWhat would that cost?\n\nMarcus', files: [['job-list.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { base64: XLSX }], ['about-us.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', { base64: PPTX }]] }],
  },
  {
    who: ['Northside Hosting', 'billing@northside.example'], to: 1, subject: 'Your December invoice', hoursAgo: 20,
    messages: [{
      text: 'Invoice 20418. Amount due: $14.00 on January 3.',
      html: '<div style="font-family:Arial;max-width:520px"><img src="https://northside.example/logo.png" width="120" alt="Northside"><h2 style="color:#1b4b8a">Your December invoice</h2><p>Hi Sam, your invoice is ready.</p><table cellpadding="8" style="border:1px solid #ddd;width:100%"><tr><td>Starter hosting</td><td align="right">$14.00</td></tr><tr><td><b>Due January 3</b></td><td align="right"><b>$14.00</b></td></tr></table><p><a href="https://northside.example/invoice">View invoice</a></p><script>document.body.innerHTML="script ran"</script></div>',
      files: [['invoice-20418.pdf', 'application/pdf', INVOICE]],
    }],
  },
  {
    who: ['Account Security', 'alert@example-secure.test'], to: 1, subject: 'Your mailbox will be closed today', hoursAgo: 27, suspicious: true,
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
];

const q = (s: string | null) => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);

export const SAMPLE_SQL = SAMPLES.map((s, i) => {
  const thread = `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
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
    return `INSERT INTO messages (id, thread_id, outgoing, from_name, from_addr, to_addrs, subject, body_text, body_html, message_id, suspicious, created_at)
      VALUES ('${id}', '${thread}', ${!!m.me}, ${q(m.me ? '' : s.who[0])}, ${q(m.me ? address : s.who[1])}, ${q(m.me ? s.who[1] : address)},
        ${q(s.subject)}, ${q(m.text)}, ${q(m.html ?? null)}, '<${id}@demo>', ${!!s.suspicious}, ${at}); ${files}`;
  });
  return `INSERT INTO threads (id, address, subject, who, snippet, folder, unread, starred, has_sent, last_at)
    VALUES ('${thread}', '${address}', ${q(s.subject)}, ${q(folder === 'sent' ? s.who[1] : s.who[0])}, ${q(last.text.replace(/\s+/g, ' ').slice(0, 160))},
      '${folder}', ${!!s.unread}, ${!!s.starred}, ${s.messages.some((m) => m.me)}, now() - interval '${s.hoursAgo * 60} minutes');
    ${rows.join('\n')}`;
}).join('\n');
