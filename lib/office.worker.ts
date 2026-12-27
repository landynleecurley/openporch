import { PreviewError, officeToHtml } from './office';

export type OfficeResult = { html: string } | { problem: string };

const reply = (result: OfficeResult) => postMessage(result);

addEventListener('message', (e: MessageEvent<Uint8Array>) => {
  officeToHtml(e.data).then(
    (html) => reply({ html }),
    (err) => reply({ problem: err instanceof PreviewError ? err.message : "This file can't be previewed" }),
  );
});
