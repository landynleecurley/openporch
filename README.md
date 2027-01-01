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

- **Reading:** conversations, stars, labels, archive, snooze, mute, spam, trash, a Newsletters tab, and one-click unsubscribe. Pictures show by themselves, except in spam and suspicious emails, and ones too small to see, which only track you, are left out.
- **Spam:** new mail is checked for signs such as a faked sender, a page in someone's file storage or a well-known name from the wrong address. Several of them together send it to Spam, and it says why. Doubtful mail stays in the inbox with a warning. People you've written to never go to Spam, and you can turn the check off. It knows English wording best and won't catch everything.
- **Finding:** search words, such as `from:ann has:attachment before:2026/01/31`, or a form that writes them for you. Filters use the same words to label, archive, star or delete new mail.
- **Writing:** formatting, pictures, attachments, drafts that save themselves, signatures, templates, undo send, scheduled send and vacation replies.
- **Several addresses:** see them together, or one at a time. `/mail/inbox` is everything, and `/mail/u/0/inbox` is your first address.
- **Settings with a search:** add your logo and photo, add passkeys, change your password or authenticator app, see and sign out devices, edit filters and templates, block a sender or a whole domain, check that each domain is set up right, and download all your mail as one `.mbox` file.
- **On any screen:** light and dark, phone to desktop. You can add it to your phone's home screen, and it can open email links from other sites.

Not included: video calls, chat, file storage, AI writing, spam detection that learns, confidential mode, and working offline.

## How mail moves

1. Someone emails your domain, and Cloudflare Email Routing passes it to `workers/inbound.js`.
2. The Worker posts it to `/api/inbound` and forwards a copy to a backup mailbox. If the app is down, the sender's server is asked to try again.
3. The app saves the email and adds it to its conversation. An open mailbox shows it within seconds.
4. Emails you write go out through Cloudflare Email Sending.
5. Every half hour the Worker tells the app the time, so emails scheduled for the hour or half hour leave on time while the app is closed. You can run it every minute (`* * * * *`), but that keeps the database awake all day, which uses up Neon's free plan in about 17 days.

## Attachments

Every file shows a small preview in the conversation. Click it to open it in the full window, where you can zoom, print, download it and step through the other files.

- **PDFs:** every page, with search, links and files that need a password.
- **Word and PowerPoint:** real pages and slides, close to how Office shows them.
- **Excel, OpenDocument spreadsheets and CSV:** every sheet, up to 20,000 rows each.
- **Pictures, video, audio and text:** as they are.
- **Older Word files, OpenDocument text, RTF, Outlook messages and zip files:** what's in them, without the exact layout.

Everything opens in your own browser, so files never go to an outside viewer. A file can't run anything or load anything from the internet.

## Set it up

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Flandynleecurley%2Fopenporch&project-name=openporch&repository-name=openporch&env=SETTINGS_KEY&envDescription=Make%20up%20a%20long%20random%20value%2C%20at%20least%2020%20characters.%20Keep%20it%3A%20the%20setup%20asks%20for%20it%20next.&envLink=https%3A%2F%2Fgithub.com%2Flandynleecurley%2Fopenporch%23set-it-up&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

You need a domain, a Cloudflare account and a Vercel account. Emailing anyone needs Cloudflare's paid Workers plan. Receiving is free.

1. **Deploy your copy** with the button above. It makes a copy of this repo, adds a Neon database and asks for one value, `SETTINGS_KEY`. Make up a long random one, for example with `openssl rand -base64 32`, and keep it.
2. **Open your copy.** It asks for that value, to see that it's yours. Then you choose a password and scan a code with an authenticator app.
3. **Follow the guide.** It has every button to press and value to paste, checks each step by itself, and waits for you if you close it:
   - your addresses, and whether the domain is on Cloudflare
   - sending, with a real test email
   - the Worker that hands mail to the app, and its timer
   - the backup mailbox and the rule that delivers your mail
   - moving the domain's mail, with a copy of the old records in case you want to go back
   - a first email, to see that it all works

Your mail stays where it is until the step that moves it. The guide is always at `/setup`, also for adding another domain.

### Without the button

Any host that runs Next.js works, with a [Neon](https://neon.com) database. Set `DATABASE_URL` and `SETTINGS_KEY`, deploy, and open the app. It makes its own tables the first time. `.env.example` lists every value you can set.

On your own computer you only need `SETTINGS_KEY` in `.env.local`. The mail is then kept in the `.data` folder. Cloudflare can't deliver to a copy that only runs there, so do the receiving steps on the one that's online.

You can also choose the password in a terminal. `npm run password` prints a password hash, an authenticator key and a settings key to add to your host. If the folder is linked to a Vercel project, `npm run password -- --vercel` saves them there for you.

### Passkeys

Once you're in, add a passkey under Settings > Password and security. You then sign in with your fingerprint, face or screen lock. If that fails, or you're on a device without it, use your password and code. A passkey only works on the address you made it on, so add another one if you move your copy to a different domain. Lost a device? Remove its passkey in the same place.

### If you can't sign in

If only the code isn't accepted, wait for the next one and check that your phone sets its clock by itself.

If you lost your password or your authenticator app, make new ones. Your mail stays as it is, and only someone who can deploy your copy can do this.

1. Get your copy's code on your computer: `git clone` the repo that the deploy button made, open its folder and run `npm install`.
2. On Vercel, run `npx vercel link` and choose the project. Then run `npm run password -- --vercel`. It asks for a new password and shows a new code to scan. On another host, run `npm run password` and set the values it prints there.
3. Deploy again.

What you set this way wins over what the guide saved.

### What's kept secret

The email token and the authenticator key are encrypted with `SETTINGS_KEY` before they're saved, and the password is hashed. For a passkey only its public half is saved, which can't sign anyone in. If `SETTINGS_KEY` changes, neither can be read again. The receiving key is shown once and only its hash is kept. Anyone who has that key can add mail to your inbox, so use a different one for each copy.

## Updating

Get the new code and deploy. The app adds what's new to its database by itself the first time it needs it, and your mail stays. If `workers/inbound.js` changed, paste it into your Worker again and check that it still has its Cron Trigger.

## Offer a demo

Your copy can show visitors a landing page and a demo. Without one, its front page goes straight to your mail. Run the demo as a second copy of the app, so visitors never touch your mailbox:

1. Deploy this repo again with `DEMO=1` and an empty Neon database in `DEMO_DATABASE_URL`. Give it none of your other settings.
2. In your own copy, set `DEMO_URL` to its address. The front page then shows what OpenPorch is, and links to the demo, as does the sign-in page. Once you're signed in, it still opens your mail.

To give out the demo's address instead, set `OWNER_URL` on the demo to your own copy's address. The demo's front page then shows what OpenPorch is, and **Sign in** there leads to your mail.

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
