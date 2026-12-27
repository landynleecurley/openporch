import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import Link from 'next/link';
import { CopyButton } from '@/components/CopyButton';
import { CopyBox, Do, Go, Status, Todo, Trouble, Values } from '@/components/Guide';
import { InboundKey } from '@/components/InboundKey';
import { KeepChecking } from '@/components/KeepChecking';
import { SendingSteps, YouForm } from '@/components/SetupForms';
import { Time } from '@/components/Time';
import { APP_NAME } from '@/lib/brand';
import { inboundHash } from '@/lib/settings';
import { type Progress, type Step, appAddress } from '@/lib/setup';

/* One screen for each step, in the order that never leaves you without mail. */

type Props = Omit<Progress, 'domain'> & { domain: string; link: (to: Step | '') => string };

const WORKER = 'openporch-mail';
const HALF_HOUR = 30 * 60_000;

/** A page of Cloudflare's dashboard. It asks which account when it doesn't know. */
const dash = (page: string, account = '') => (account ? `https://dash.cloudflare.com/${account}${page}` : `https://dash.cloudflare.com/?to=/:account${page}`);

function Heading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <header className="mb-9">
      <h1 className="text-3xl/tight font-bold tracking-tight text-balance">{title}</h1>
      <p className="mt-3 max-w-[62ch] text-base/relaxed text-pretty text-muted-foreground">{children}</p>
    </header>
  );
}

const After = ({ children }: { children: React.ReactNode }) => <div className="mt-9 grid gap-4">{children}</div>;

function Addresses({ settings, domain, dns, done, link }: Props) {
  return (
    <>
      <Heading title="Which addresses are yours?">
        Use a domain you own, even if its mail goes somewhere else today. Nothing moves until you say so, near the end.
      </Heading>
      <YouForm name={settings.name} addresses={settings.addresses} />
      {dns?.dns === 'cloudflare' && (
        <After><Status is="done" title={`${domain} is on Cloudflare`}><Link href={link('sending')} prefetch={false} className="font-medium text-primary underline underline-offset-4">Go on to sending</Link></Status></After>
      )}
      {dns && !done.addresses && (
        <section className="mt-12 grid gap-7 border-t pt-9">
          {dns.dns === 'nobody' ? (
            <Status is="careful" title={`${domain} doesn't seem to exist`}>Check how it&apos;s spelled above. If you bought it in the last day, it may need a little longer.</Status>
          ) : (
            <>
              <Status is="careful" title={`${dns.zone} isn't on Cloudflare yet`}>
                <p>Its DNS is at {Array.isArray(dns.dns) && dns.dns.slice(0, 2).join(' and ')}. Cloudflare can only carry mail for a domain whose DNS it runs.</p>
              </Status>
              <Todo>
                <Do title={`Add ${dns.zone} to Cloudflare`}>
                  <p>Choose <b>Onboard a domain</b> and type {dns.zone}. The free plan is enough for this part.</p>
                  <Go href={dash('/domains/overview')}>Open Domains</Go>
                </Do>
                <Do title="Check the records it found">
                  <p>Compare them with the ones at your current DNS provider, and add any it missed. Your website and mail then carry on as before.</p>
                </Do>
                <Do title="Change the nameservers">
                  <p>Cloudflare gives you two. Go to the company you bought the domain from and put them in place of the ones there now. If DNSSEC is on there, turn it off first.</p>
                </Do>
              </Todo>
            </>
          )}
          <KeepChecking />
          {dns.dns !== 'nobody' && <p className="text-sm text-muted-foreground">It usually takes under an hour, and can take a day. You can close this page and come back.</p>}
        </section>
      )}
    </>
  );
}

function Sending({ settings, domain, address, dns, done }: Props) {
  const { accountId, token, tokenLost } = settings;
  const on = dns?.sending;
  return (
    <>
      <Heading title="Send from your address">
        Your mail goes out through your own Cloudflare account. This doesn&apos;t change where your incoming mail goes.
      </Heading>
      <div className="mb-9 grid gap-4">
        {done.sending && <Status is="done" title="Sending works">You&apos;ve sent email from {domain} with {APP_NAME}.</Status>}
        <Status is="note" title="To email anyone, you need Cloudflare's paid Workers plan">
          <p>It starts at $5 a month and includes 3,000 emails. On the free plan you can receive everything, but send only to addresses you&apos;ve verified with Cloudflare.</p>
          <a href={dash('/workers/plans', accountId)} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-4">See the plans</a>
        </Status>
      </div>
      <Todo>
        <Do title={`Turn on Email Sending for ${domain}`}>
          <p>Press <b>Onboard Domain</b>, choose {domain}, then press <b>Done</b>. Cloudflare adds the records it needs by itself.</p>
          <Go href={dash('/email-service/sending', accountId)}>Open Email Sending</Go>
          {on
            ? <Status is="done" title={`Email Sending is on for ${domain}`} />
            : <><Status is="waiting" title="Not on yet">The records show up here 5 to 15 minutes after you press Done. You can go on with the next steps meanwhile.</Status><KeepChecking /></>}
        </Do>
        <SendingSteps domain={domain} address={address} accountId={accountId} hasToken={!!token} tokenLost={tokenLost} canSave={!!process.env.SETTINGS_KEY}
          home="https://dash.cloudflare.com" tokens="https://dash.cloudflare.com/profile/api-tokens" />
      </Todo>
    </>
  );
}

/** Mail can't get to a copy that only runs here. */
const OnlyHere = () => (
  <div className="mb-9">
    <Status is="careful" title="This copy runs on your own computer">
      Cloudflare can&apos;t reach it here. Put {APP_NAME} on a host such as Vercel first, then open the setup there and carry on from this step.
    </Status>
  </div>
);

async function Worker({ settings, link }: Props) {
  const [{ url, local }, code] = await Promise.all([appAddress(), readFile(join(process.cwd(), 'workers/inbound.js'), 'utf8')]);
  const { accountId, lastTick } = settings;
  return (
    <>
      <Heading title="Let Cloudflare hand mail to the app">
        A Worker is a small program that runs in your Cloudflare account. This one passes each email to {APP_NAME} and sends a copy to a second mailbox.
      </Heading>
      {local && <OnlyHere />}
      <Todo>
        <Do title="Create the Worker">
          <p>Press <b>Create</b>, then <b>Start with Hello World!</b>. Name it <code>{WORKER}</code> and press <b>Deploy</b>.</p>
          <Go href={dash('/workers-and-pages', accountId)}>Open Workers</Go>
        </Do>
        <Do title="Put the code in">
          <p>Press <b>Edit code</b>. Select everything there, paste this over it, and press <b>Deploy</b>.</p>
          <CopyButton text={code}>Copy the Worker code</CopyButton>
        </Do>
        <Do title="Tell it where to go">
          <p>Go back to the Worker&apos;s <b>Settings</b>. Next to Variables and secrets, press <b>Add variable</b> and put in these three. <b>+ Add</b> gives you another row.</p>
          <Values rows={[
            ['INBOUND_URL', `${url}/api/inbound`],
            ['INBOUND_EMAIL_SECRET', <InboundKey key="key" exists={inboundHash(settings) !== null} />],
            ['BACKUP_TO', <span key="to">The address of a mailbox you have on another domain. It gets a copy of everything, in case this app is ever down.</span>],
          ]} />
          <p>Tick <b>Secret</b> for <code>INBOUND_EMAIL_SECRET</code>. Then press <b>Add 3 variables and deploy</b>.</p>
        </Do>
        <Do title="Give it a timer">
          <p>Still in Settings, find <b>Trigger events</b> and press <b>Add</b> next to Cron triggers. Choose <b>Cron expression</b>, enter this, and press <b>Add</b>.</p>
          <CopyBox text="*/30 * * * *" />
          <p>It sends scheduled emails on time and empties old trash while the app is closed. It also tells this page that the Worker can reach the app.</p>
        </Do>
      </Todo>
      <After>
        {lastTick ? (
          <Status is="done" title="The Worker reaches the app"><p>It last called <Time at={lastTick} full />.</p></Status>
        ) : (
          <>
            <Status is="waiting" title="The Worker hasn't called yet">
              <p>It calls on every hour and half hour, so expect it at <NextCall />. Cloudflare can take 15 minutes to notice a new timer, so it may be the time after that.</p>
              <p>You don&apos;t have to wait. <Link href={link('delivery')} prefetch={false} className="font-medium text-primary underline underline-offset-4">Do the next step</Link> in the meantime.</p>
            </Status>
            <KeepChecking seconds={30} minutes={75} />
          </>
        )}
        <Trouble items={[
          ["The time has passed and it still hasn't called", (
            <ul key="late">
              <li>Look at <code>INBOUND_URL</code> in the Worker. It has to be exactly <code>{url}/api/inbound</code>.</li>
              <li>Not sure the key is the same? Make a new one above and put it in the Worker.</li>
              <li>Check that you pressed Deploy after pasting the code, and that the timer is in the list of triggers.</li>
              <li>The Worker&apos;s <b>Logs</b> say what happened. &quot;App answered 401&quot; means the key is different. &quot;App answered 404&quot; or a number starting with 3 means the address is wrong.</li>
            </ul>
          )],
          ['Can the app have its own address, like mail.example.com?', (
            <p key="own">Yes. In Vercel, add it under the project&apos;s <b>Settings</b>, then <b>Domains</b>. It&apos;s easiest to do now: open the app at the new address, come back to this step, and use the <code>INBOUND_URL</code> it shows there.</p>
          )],
        ]} />
      </After>
    </>
  );
}

/** Every half hour by Cloudflare's clock, shown on yours. */
function NextCall() {
  // eslint-disable-next-line react-hooks/purity -- it's drawn on the server, once per visit
  return <Time at={Math.ceil(Date.now() / HALF_HOUR) * HALF_HOUR} />;
}

function Delivery({ settings, domain, dns, received }: Props) {
  const page = dash('/email-service/routing', settings.accountId);
  const elsewhere = dns?.incoming.to === 'elsewhere';
  return (
    <>
      <Heading title="Point your domain at the Worker">
        {elsewhere
          ? `Your mail stays with ${dns.incoming.to === 'elsewhere' && dns.incoming.host} for now. Doing this first means there is a place ready for it when you move.`
          : 'This tells Cloudflare what to do with each email that arrives.'}
      </Heading>
      <Todo>
        <Do title="Confirm the backup mailbox">
          <p>In Email Routing, open <b>Destination addresses</b>. Type the address you used for <code>BACKUP_TO</code> and press <b>Add address</b>. Cloudflare emails it a link: press <b>Verify email address</b> there.</p>
          <Go href={page}>Open Email Routing</Go>
        </Do>
        <Do title="Send every address to the Worker">
          <p>Choose {domain}, then open <b>Routing rules</b>. {!elsewhere && <>If {domain} isn&apos;t in the list, press <b>Onboard Domain</b> first. </>}Next to Catch-all, open the ••• menu and press <b>Edit</b>.</p>
          <Values rows={[['Action', <b key="a" className="font-medium text-foreground">Send to a Worker</b>], ['Destination', <b key="d" className="font-medium text-foreground">{WORKER}</b>]]} />
          <p>Press <b>Save</b>, then turn its <b>Status</b> on. It&apos;s off until you do.</p>
        </Do>
      </Todo>
      <After>
        {received
          ? <Status is="done" title="Mail reaches the app"><p>The last one arrived <Time at={received} full />.</p></Status>
          : <Status is="note" title="Look at both once more before you go on">The backup address should say it&apos;s verified, and Catch-all should be on. {APP_NAME} can&apos;t see these from here. Cloudflare turns away mail when no rule is on, and the sender doesn&apos;t try again.</Status>}
        <Trouble items={[['I only want some of my addresses here', (
          <p key="some">Press <b>Create routing rule</b> for each one instead, and leave Catch-all off. Moving your mail affects the whole domain, so every address in use needs a rule. Rules can also send an address to another mailbox.</p>
        )]]} />
      </After>
    </>
  );
}

function Move({ settings, domain, dns, done }: Props) {
  const routing = dash('/email-service/routing', settings.accountId);
  const records = dash(`/${dns?.zone ?? domain}/dns/records`, settings.accountId);
  const mx = dns?.mx ?? [];
  const from = dns?.incoming.to === 'elsewhere' ? dns.incoming.host : null;

  if (done.move) {
    return (
      <>
        <Heading title={`Mail for ${domain} goes to Cloudflare`}>That was the big one. The last thing to do is send an email and watch it arrive.</Heading>
        <Status is="done" title="Your domain's mail has moved">Some senders remember the old way for a few hours, so look at your old mailbox now and then for the next two days.</Status>
        <After>
          <Trouble items={[['I want to go back', (
            <p key="back">In Email Routing, choose {domain}, open <b>Settings</b> and press <b>Disable Email Routing</b>. Then add your old MX records again under <b>DNS</b>, <b>Records</b>. What has arrived here stays here.</p>
          )]]} />
        </After>
      </>
    );
  }
  if (dns?.incoming.to === 'nobody') {
    return (
      <>
        <Heading title={`Start receiving mail at ${domain}`}>Nothing receives mail for this domain today, so there is nothing to lose.</Heading>
        <Todo>
          <Do title="Turn on Email Routing">
            <p>Press <b>Onboard Domain</b>, choose {domain}, then press <b>Done</b>. Cloudflare adds the records by itself.</p>
            <Go href={routing}>Open Email Routing</Go>
          </Do>
        </Todo>
        <After><Status is="waiting" title="Nothing receives mail for this domain yet" /><KeepChecking /></After>
      </>
    );
  }
  return (
    <>
      <Heading title="Move your mail">
        {from ? `Today, mail for ${domain} goes to ${from}. These steps send it here instead.` : `These steps send mail for ${domain} here.`}
      </Heading>
      <div className="mb-9 grid gap-4">
        {!done.worker && (
          <Status is="careful" title="The Worker hasn't called the app yet">Wait for that before you move your mail. Until it does, nobody knows whether mail can get here.</Status>
        )}
        {dns?.strict && (
          <Status is="careful" title="This domain uses MTA-STS">
            <p>It publishes a list of who may receive its mail, and many senders refuse anyone else. Before you go on, add <code className="font-mono text-[13px]">*.mx.cloudflare.net</code> to that policy and wait until the old one has expired.</p>
          </Status>
        )}
        <Status is="note" title="Good to know before you start">
          <ul className="grid list-disc gap-1 pl-4">
            <li>Every address on {domain} moves at once, including other people&apos;s.</li>
            <li>Mail you already have stays with your old provider. Keep that account open.</li>
            <li>It takes a few minutes. Senders who try in between keep the email and try again.</li>
          </ul>
        </Status>
      </div>
      <Todo>
        <Do title="Keep a copy of the old records">
          <p>These are your way back. Save them somewhere before you change anything.</p>
          {mx.length > 0
            ? <CopyBox text={mx.map((r) => `MX  ${domain}  ${r.exchange}  priority ${r.priority}`).join('\n')} />
            : <p className="text-muted-foreground">They couldn&apos;t be read just now. Copy them from <b>DNS</b>, <b>Records</b>: the ones of type MX named {domain}.</p>}
        </Do>
        {dns?.spf && (
          <Do title="Add Cloudflare to the SPF record">
            <p>In DNS records, edit the TXT record for {domain} that starts with <code>v=spf1</code>, and replace its content with this. A domain can only have one, so Cloudflare won&apos;t add its own.</p>
            <CopyBox text={dns.spf.next} />
          </Do>
        )}
        <Do title="Delete the old MX records">
          <p>In DNS records, tick only the records of type <b>MX</b> named {domain}.{mx.length > 0 && ` There ${mx.length === 1 ? 'is one' : `are ${mx.length}`}.`} Press <b>Delete</b> and confirm. Leave everything else, above all the ones that start with <code>cf-bounce</code>: those send your mail.</p>
          <Go href={records}>Open DNS records</Go>
        </Do>
        <Do title="Add Cloudflare's, straight away">
          <p>In Email Routing, choose {domain} and open <b>Settings</b>. Under DNS records, press <b>Add missing records</b>. If {domain} isn&apos;t in the list, press <b>Onboard Domain</b> instead.</p>
          <Go href={routing}>Open Email Routing</Go>
        </Do>
      </Todo>
      <After>
        <Status is="waiting" title={from ? `Mail still goes to ${from}` : "Couldn't look this domain up just now"}>{from && 'This changes by itself once Cloudflare’s records are in.'}</Status>
        <KeepChecking />
      </After>
    </>
  );
}

function Test({ domain, address, received, done }: Props) {
  if (received) {
    return (
      <>
        <Heading title="Your mail is here">Everything works from end to end: an email came in through Cloudflare, and {APP_NAME} saved it.</Heading>
        <Status is="done" title={<>The last email for {domain} arrived <Time at={received} full /></>}>
          {!done.sending && 'You haven’t tried sending from this domain yet. You can do that whenever you like.'}
        </Status>
        <h2 className="mt-10 font-semibold">From now on</h2>
        <ul className="mt-3 grid list-disc gap-2 pl-5 text-[0.9375rem]/relaxed [&_code]:font-mono [&_code]:text-[13px]">
          <li>Keep <code>SETTINGS_KEY</code> somewhere safe. If it changes, your password and the saved email token stop working.</li>
          <li>Look in the backup mailbox now and then. Everything that arrives here should be there too.</li>
          <li>Had this domain&apos;s mail somewhere else before? Check that mailbox for two more days.</li>
        </ul>
      </>
    );
  }
  return (
    <>
      <Heading title="Send yourself an email">Use a mailbox somewhere else, and write to {address}. It shows up here by itself, usually within a minute.</Heading>
      <Todo>
        <Do title="Write to this address"><CopyBox text={address} /></Do>
        <Do title="Not from the backup mailbox">
          <p>Its copy would go back to where it was sent from, and many providers hide an email you sent to yourself. A friend&apos;s mailbox or a work one is fine.</p>
        </Do>
      </Todo>
      <After>
        <Status is="waiting" title="Nothing has arrived yet" />
        <KeepChecking />
        <Trouble items={[
          ['The sender got an answer that the address does not exist', <p key="rule">No routing rule is on. In Email Routing, open <b>Routing rules</b> and turn on Catch-all, then send another one.</p>],
          ['It reached the backup mailbox, but not this app', <p key="worker">The Worker runs but can&apos;t reach the app. Check its <code>INBOUND_URL</code> and key. The sender&apos;s server tries again by itself, so the email may still come.</p>],
          ["It isn't in either place", (
            <ul key="none">
              <li>Look in the backup mailbox&apos;s spam.</li>
              <li>If you moved your mail in the last hour, the sender may still use the old way. Look in your old mailbox.</li>
              <li>Email Routing has an <b>Activity log</b> in Cloudflare that lists each email and what happened to it.</li>
            </ul>
          )],
        ]} />
      </After>
    </>
  );
}

export const SCREENS: Record<Step, (props: Props) => React.ReactNode | Promise<React.ReactNode>> = {
  addresses: Addresses, sending: Sending, worker: Worker, delivery: Delivery, move: Move, test: Test,
};
