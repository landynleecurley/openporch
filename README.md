# <img src="components/openporch.svg" width="300" alt="OpenPorch">

Open source email for your own domain. You run it on your own accounts: Cloudflare carries the mail, and OpenPorch stores it, groups it into conversations and sends your replies.

Each copy is one person's mailbox, with as many addresses and domains as you like.

Built with Next.js, Postgres (Neon) and Cloudflare Email.

> **Early version.** It has been tested with made-up mail and a stand-in for Cloudflare, not yet on a live domain. Try it on a domain you can spare first, and keep the backup copy on.

## Try it

```bash
git clone https://github.com/landynleecurley/openporch.git
cd openporch
npm install
npm run demo
```

Open http://localhost:3006. The demo uses made-up mail, needs no sign-in and sends nothing.

## How mail moves

1. Someone emails your domain, and Cloudflare Email Routing passes it to `workers/inbound.js`.
2. The Worker posts it to `/api/inbound` and forwards a copy to a backup mailbox. If the app is down, the sender's server is asked to try again.
3. The app saves the email and adds it to its conversation.
4. Emails you write go out through Cloudflare Email Sending.

## Attachments

Pictures, PDFs, video, audio, spreadsheets, text and office files show a preview in the conversation. Word, Excel, PowerPoint, OpenDocument, RTF, Outlook and zip files are converted in your own browser, so they never go to an outside viewer. Those previews show the content, not the exact layout.

## Set it up

You need a domain on Cloudflare, with Email Sending available on your plan, and somewhere to run a Next.js app, such as Vercel.

1. Run `npm run password`. It prints a password hash, an authenticator key and a settings key. On Vercel, the first two are required to sign in.
2. Create a Postgres database (Neon works), set `DATABASE_URL`, and run `npm run db:setup`. On your own machine you can leave it empty to use a local file.
3. Put those values in `.env.local`, or add the same names in Vercel. `.env.example` lists them all.
4. Sign in and open Settings. Add your addresses and your Cloudflare account ID and email token. You can add your own logo there too.
5. Still in Settings, follow "Connect your domain". It has the Worker code and the values to paste into Cloudflare. The last step moves all of the domain's incoming mail, so do it once sending works.

The email token is encrypted with `SETTINGS_KEY` before it is saved. The receiving key is shown once and only its hash is kept. Anyone who has that key can add mail to your inbox, so use a different one for each copy.

## Limits

- An email over 4 MB loses its last attachment here. The backup copy is complete.
- Attachments you send can total 3 MB.
- Mail from before you switched stays with your old provider.

## Checks

```bash
npm test
npm run lint
npm run build
```

## License

MIT. See [LICENSE](LICENSE).
