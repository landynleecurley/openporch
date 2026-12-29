import { type Office, PreviewError, readOffice } from './office';

export type OfficeResult = Office | { problem: string };

const reply = (result: OfficeResult) => postMessage(result);

addEventListener('message', (e: MessageEvent<Uint8Array>) => {
  readOffice(e.data).then(
    (office) => reply(office),
    (err) => reply({ problem: err instanceof PreviewError ? err.message : "This file can't be previewed" }),
  );
});
