import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Incoming, explain, judge, siteOf } from '../lib/spam.ts';

const PASS = 'mx.cloudflare.net; dkim=pass header.d=x; dmarc=pass header.from=x; spf=pass';
const FAIL = 'mx.cloudflare.net; dkim=none; dmarc=fail header.from=x; spf=fail';
const a = (href: string, label: string) => `<a style="color:red" href="${href}">${label}</a>`;
/** An email from someone new that passed every check, with nothing wrong. */
const email = (m: Partial<Incoming>): Incoming => ({
  fromName: '', fromAddr: 'someone@new.example', replyTo: null, subject: '', text: '', html: null,
  ours: ['contact@studio.example', 'sales@studio.example'], files: [], listed: false, checks: PASS, score: 0, knows: 'new', ...m,
});

const PRIZE_PAGE = 'https://redirect-7.s3.amazonaws.com/index.html';
const SPAM: Record<string, Partial<Incoming>> = {
  'free months, sent through a stolen account': {
    fromAddr: 'developer@consultants.example', subject: 'You earned 3 months of Premium',
    text: 'Good news - your account has been selected for 3 months of Premium, free. Confirm your account below.\nThis offer is available to a limited number of accounts and expires in 7 days.\nUnsubscribe',
    html: ['Claim 3 months free', 'Privacy Policy', 'Terms of Service', 'Help Center', 'Unsubscribe'].map((l) => a(PRIZE_PAGE, `<b> ${l}\n </b>`)).join(' | '),
  },
  'your own mail service, but not really': {
    fromName: 'studio.example Mail Support', fromAddr: 'it@random.example', subject: 'Action needed',
    text: 'Your mailbox is almost full. Confirm your password within 24 hours.', html: a('https://random.example/login', 'Keep my mailbox'),
  },
  'a well-known name from somewhere else': {
    fromName: 'PayPal Support', fromAddr: 'service@paypal-secure.example', subject: 'Your account has been limited',
    text: 'Dear customer, verify your account immediately.', html: a('https://paypal-secure.example/x', 'Verify'),
  },
  'a parcel at a bare number': {
    fromName: 'Parcel desk', subject: 'Final notice: parcel waiting', text: 'Dear customer, confirm your payment within 12 hours.', html: a('http://203.0.113.9/pay', 'Pay the fee'), listed: false,
  },
  'a prize behind a short link': {
    subject: 'YOU HAVE WON!!!', text: 'Congratulations, you have won. Claim your bitcoin: https://bit.ly/3abc\nReply to the agent.', replyTo: 'agent@else.example', checks: 'mx.cloudflare.net; dkim=none; spf=none',
  },
  'a shared file that asks for a password': { fromName: 'DocuSign', fromAddr: 'x@tenant.example', subject: 'Completed: verify your account', files: ['Contract.html'], text: 'See the file.' },
  'a page in file storage': { subject: 'Password expires today', text: 'Dear user, your password expires today. Update your password.', html: a('https://storage.googleapis.com/abc/i.htm', 'Keep password') },
  'made to look like it came from you': { fromAddr: 'contact@studio.example', checks: FAIL, subject: 'I recorded you', text: 'Send bitcoin.' },
};

const GOOD: Record<string, Partial<Incoming>> = {
  'a new client': { fromName: 'Ann Lee', fromAddr: 'ann@bakery.example', subject: 'Website quote', text: 'Hi Sam,\n\nDo you do free consultations? Our site is www.bakery.example and we want it live soon.\n\nAnn' },
  'a client who shouts': { fromAddr: 'bob@roof.example', subject: 'NEED A WEBSITE ASAP', text: 'Call me immediately. Urgent!' },
  'a client who sends files': { fromAddr: 'cy@photo.example', subject: 'Photos', text: 'All of them: https://cy-photos.s3.amazonaws.com/shoot.zip and https://cy-photos.s3.amazonaws.com/index.html' },
  'a sign-in code': { fromName: 'Bank', fromAddr: 'alerts@bank.example', subject: 'Your code is 123456', text: "Your code expires in 10 minutes. We'll never ask for your password. If this wasn't you, lock your account." },
  'a new account to confirm': { fromAddr: 'hello@app.example', subject: 'Verify your email address', text: 'Confirm your email within 24 hours to finish signing up.', html: a('https://u1.ct.sendgrid.net/ls/click?x', 'Verify email') + a('https://app.example/privacy', 'Privacy') },
  'a password reset': { fromAddr: 'no-reply@app.example', subject: 'Reset your password', text: 'Someone asked to update your password. The link expires in 1 hour.', html: a('https://app.example/reset?t=1', 'Reset password') },
  'a credit alert': { fromName: 'Credit Bureau', fromAddr: 'alerts@bureau.example', subject: 'New alert on your credit report', text: 'A new account has been reported. Review your account.\nUnsubscribe', html: a('https://click.bureau-mail.example/1', 'Review') + a('https://click.bureau-mail.example/2', 'Unsubscribe'), listed: true },
  'a shop newsletter': { fromName: 'Shop', fromAddr: 'news@shop.example', subject: 'LAST CHANCE: FREE GIFT!!!', listed: true, text: 'Free gift with every order. Limited time.\nUnsubscribe', html: a('https://shop.us1.list-manage.com/track/1', 'www.shop.example') + a('https://shop.us1.list-manage.com/track/2', 'Privacy') + a('https://shop.us1.list-manage.com/u', 'Unsubscribe') },
  'every link leads to the sender': { fromAddr: 'hi@small.example', subject: 'Hello', text: 'x', html: ['Read more', 'Privacy', 'Terms', 'Contact'].map((l) => a('https://www.small.example/', l)).join('') },
  'the real company': { fromName: 'PayPal', fromAddr: 'service@paypal.com', subject: 'Receipt', text: 'You paid $5. Log in to see your account.', html: a('https://www.paypal.com/x', 'View') },
  'the real company, from its other domain': { fromName: 'Facebook', fromAddr: 'security@facebookmail.com', subject: 'New login', text: 'Was this you? Update your password.', html: a('https://www.facebook.com/x', 'Review') },
  'a bank with a second domain': { fromName: 'Big Bank', fromAddr: 'alerts@bigbankrewards.example', subject: 'Your account is limited', text: 'Dear customer, verify your account today.', html: a('https://www.bigbank.example/login', 'Log in') + a('https://www.bigbank.example/privacy', 'Privacy') },
  'a contract to sign': { fromName: 'Dana via DocuSign', fromAddr: 'dse@docusign.net', subject: 'Please sign', replyTo: 'dana@law.example', text: 'Review the document.', html: a('https://na4.docusign.net/x', 'Review document') },
  'a shared document': { fromName: 'Priya (via Google Docs)', fromAddr: 'drive-shares-noreply@google.com', replyTo: 'priya@paper.example', subject: 'Shared with you', text: 'Priya shared a document', html: a('https://docs.google.com/document/d/1', 'Open') },
  'links checked by a company first': { fromAddr: 'lee@bigco.example', subject: 'Intro', text: 'x', html: a('https://urldefense.com/v3/__https://www.linkedin.com', 'www.linkedin.com/in/lee') },
  'a sales pitch': { fromAddr: 'joe@seo.example', subject: 'Get on page one', text: 'Hi, I looked at your site and can improve its ranking. Interested?' },
  'someone named like a company': { fromName: 'Stripe Johnson', fromAddr: 'stripe@home.example', subject: 'Hi', text: 'Hello' },
  'a reply with the old email under it': { fromAddr: 'x@y.example', subject: 'Re: offer', text: 'Thanks!\n\nOn Dec 1, 2026, Prize wrote:\n> Congratulations, claim your bitcoin at http://203.0.113.9/ immediately' },
  'nothing at all': {},
};

for (const [name, m] of Object.entries(SPAM)) test(`spam: ${name}`, () => assert.equal(judge(email(m)).verdict, 'spam', judge(email(m)).signs.join(' ')));
for (const [name, m] of Object.entries(GOOD)) test(`not spam: ${name}`, () => assert.deepEqual(judge(email(m)), { verdict: 'fine', signs: [] }));

test('doubtful mail only gets a warning', () => {
  const doubtful: Partial<Incoming>[] = [
    { checks: FAIL, subject: 'Hello', text: 'Hi' },
    { files: ['invoice.pdf.exe'] },
    { fromName: 'Big Bank', fromAddr: 'a@mailer.example', subject: 'Final notice: verify your account', html: a('https://tracker.example/1', 'www.bigbank.example') },
    { fromName: 'Netflix', fromAddr: 'x@else.example', subject: 'Hi' },
    { subject: 'Verify your email', text: 'Your link expires in 1 hour', html: a('https://my-app.vercel.app/verify', 'Verify') },
  ];
  for (const m of doubtful) assert.equal(judge(email(m)).verdict, 'careful', JSON.stringify(m));
});

test('people you know never go to spam', () => {
  for (const m of Object.values(SPAM)) assert.notEqual(judge(email({ ...m, knows: 'well' })).verdict, 'spam');
  assert.deepEqual(judge(email({ ...SPAM['a page in file storage'], knows: 'well' })), { verdict: 'fine', signs: [] });
  // Someone else may be using their name, or their computer.
  assert.deepEqual(judge(email({ checks: FAIL, knows: 'well' })), { verdict: 'careful', signs: ['forged'] });
  assert.deepEqual(judge(email({ files: ['a.scr'], knows: 'well' })), { verdict: 'careful', signs: ['program'] });
});

test('words alone never decide', () => {
  const words = 'Dear customer, congratulations! You have won. Verify your account immediately to claim your bitcoin. Unsubscribe';
  assert.equal(judge(email({ subject: 'FREE GIFT!!!', text: words, score: 5, replyTo: 'z@z.example' })).verdict, 'fine');
});

test('names that only look right', () => {
  for (const from of ['x@paypal-help.example', 'x@paypalsecure.com', 'x@paypal.evil.com', 'x@mypaypal.com']) assert.ok(judge(email({ fromName: 'PayPal', fromAddr: from })).signs.includes('brand'), from);
});

test('who runs a website', () => {
  for (const [host, site] of [['a.b.example.com', 'example.com'], ['shop.example.co.uk', 'example.co.uk'], ['Example.com.', 'example.com'], ['t.co', 't.co'], ['x.t.co', 't.co'], ['localhost', 'localhost']]) assert.equal(siteOf(host), site);
});

test('saying why', () => {
  assert.equal(explain('').length, 0);
  assert.equal(explain('storage nonsense constructor prize').length, 2);
  assert.equal(explain(judge(email(SPAM['free months, sent through a stolen account'])).signs.join(' ')).length, 4);
});

test('an email made to be slow to read is still quick', () => {
  const start = Date.now();
  for (const html of ['<a href="https://x.example/'.repeat(60_000), '<a '.repeat(500_000), `<a href="${'x'.repeat(1_400_000)}`, '<a href=x>'.repeat(140_000), `<a href="https://x.example">${'<'.repeat(1_400_000)}`]) judge(email({ html, text: 'account '.repeat(25_000) }));
  assert.ok(Date.now() - start < 2000, `${Date.now() - start} ms`);
});

test("the demo's spam is judged as it says", async () => {
  const { SAMPLE_SQL } = await import('../lib/sample.ts');
  const claim = ['Claim my prize', 'Privacy', 'Terms', 'Unsubscribe'].map((l) => a('https://claims.example/win', l)).join('');
  const prize = judge(email({ fromName: 'Lucky Prize Center', fromAddr: 'winner@prize.example', subject: 'You have been selected!!!', text: 'Congratulations! Claim your prize within 24 hours.\n\nPrivacy | Terms | Unsubscribe', html: claim }));
  assert.equal(prize.verdict, 'spam');
  assert.ok(SAMPLE_SQL.includes(`'${prize.signs.join(' ')}'`), prize.signs.join(' '));
  const closed = judge(email({ fromName: 'Account Security', fromAddr: 'alert@example-secure.test', checks: FAIL, subject: 'Your mailbox will be closed today', text: 'Dear user,\n\nYour mailbox is full and will be closed today. Confirm your password to keep it.' }));
  assert.ok(SAMPLE_SQL.includes(`'${closed.signs.join(' ')}'`), closed.signs.join(' '));
});
