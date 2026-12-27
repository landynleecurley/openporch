# <img src="components/openporch.svg" width="300" alt="OpenPorch">

Open source email for your own domain. You run it on your own accounts: Cloudflare carries the mail, and OpenPorch stores it, groups it into conversations and sends your replies.

Each copy is one person's mailbox, with as many addresses and domains as you like.

Built with Next.js, shadcn/ui, Tailwind CSS, Postgres (Neon) and Cloudflare Email.

> **Early version.** It runs on one live domain so far. Try it on a domain you can spare first, and keep the backup copy on.

## Try it

```bash
git clone https://github.com/landynleecurley/openporch.git
cd openporch
npm install
npm run demo
```

Open http://localhost:3006. The demo uses made-up mail, needs no sign-in and sends nothing.

## What it does

A full mail app, with keyboard shortcuts for most of it (press `?`).

- **Reading:** conversations, stars, labels, archive, snooze, mute, spam, trash, a Newsletters tab, and one-click unsubscribe. Pictures from the internet stay hidden until you ask for them.
- **Finding:** search words, such as `from:ann has:attachment before:2026/01/31`, or a form that writes them for you. Filters use the same words to label, archive, star or delete new mail.
- **Writing:** formatting, pictures, attachments, drafts that save themselves, signatures, templates, undo send, scheduled send and vacation replies.
- **Several addresses:** see them together, or one at a time. `/mail/inbox` is everything, and `/mail/u/0/inbox` is your first address.
- **On any screen:** light and dark, phone to desktop. You can add it to your phone's home screen, and it can open email links from other sites.

Not included: video calls, chat, file storage, AI writing, spam detection that learns, confidential mode, and working offline.

## How mail moves

1. Someone emails your domain, and Cloudflare Email Routing passes it to `workers/inbound.js`.
2. The Worker posts it to `/api/inbound` and forwards a copy to a backup mailbox. If the app is down, the sender's server is asked to try again.
3. The app saves the email and adds it to its conversation. An open mailbox shows it within seconds.
4. Emails you write go out through Cloudflare Email Sending.
5. Every half hour the Worker tells the app the time, so emails scheduled for the hour or half hour leave on time while the app is closed. You can run it every minute (`* * * * *`), but that keeps the database awake all day, which uses up Neon's free plan in about 17 days.

## Attachments

Pictures, PDFs, video, audio, spreadsheets, text and office files show a preview in the conversation. Word, Excel, PowerPoint, OpenDocument, RTF, Outlook and zip files are converted in your own browser, so they never go to an outside viewer. Those previews show the content, not the exact layout.

## Set it up

You need a domain on Cloudflare, with Email Sending available on your plan, and somewhere to run a Next.js app, such as Vercel.

1. Run `npm run password`. It prints a password hash, an authenticator key and a settings key, and draws a QR code to scan with your authenticator app. On Vercel, the first two are required to sign in. If the folder is linked to a Vercel project, `npm run password -- --vercel` saves all three there for you.
2. Create a Postgres database (Neon works), set `DATABASE_URL`, and run `npm run db:setup`. On your own machine you can leave it empty to use a local file.
3. Put those values in `.env.local`, or add the same names in Vercel. `.env.example` lists them all.
4. Sign in and open Settings. Add your addresses and your Cloudflare account ID and email token. You can add your own logo there too.
5. Still in Settings, follow "Connect your domain". It has the Worker code and the values to paste into Cloudflare. The last step moves all of the domain's incoming mail, so do it once sending works.

The email token is encrypted with `SETTINGS_KEY` before it is saved. The receiving key is shown once and only its hash is kept. Anyone who has that key can add mail to your inbox, so use a different one for each copy.

## Updating

Get the new code, run `npm run db:setup` again, then deploy. The setup only adds what's missing, so your mail stays. If `workers/inbound.js` changed, paste it into your Worker again and check that it still has its Cron Trigger.

## Offer a demo

Your copy can show visitors a landing page and a demo. Without one, its front page goes straight to your mail. Run the demo as a second copy of the app, so visitors never touch your mailbox:

1. Deploy this repo again with `DEMO=1` and an empty Postgres database in `DEMO_DATABASE_URL`. Give it none of your other settings.
2. In your own copy, set `DEMO_URL` to its address. The front page then shows what OpenPorch is, and links to the demo, as does the sign-in page. Once you're signed in, it still opens your mail.

Every visitor gets a mailbox of their own, which is deleted after a day.

## Limits

- An email over 4 MB loses its last attachment here. The backup copy is complete.
- Attachments you send can total 18 MB in one email.
- Mail from before you switched stays with your old provider.

## Checks

```bash
npm test
npm run lint
npm run build
```

## License

MIT. See [LICENSE](LICENSE).
