import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** No other page may show ours inside it, and ours sends nothing elsewhere. */
export const NOBODY_ELSES = "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export function setUsualHeaders(response: ServerResponse, rules: string) {
  response.setHeader('content-security-policy', rules);
  response.setHeader('cache-control', 'no-store');
  response.setHeader('referrer-policy', 'no-referrer');
  response.setHeader('x-content-type-options', 'nosniff');
}

/** A page in one file beside this one, with rules that let the browser run only the script and style in it. */
export function readPage(name: string): { html: string; rules: string } {
  const html = readFileSync(new URL(name, import.meta.url), 'utf8');
  const hashOf = (tag: string) => {
    const [, content = ''] = new RegExp(`<${tag}>(.*?)</${tag}>`, 's').exec(html) ?? [];
    return `'sha256-${createHash('sha256').update(content).digest('base64')}'`;
  };
  return {
    html,
    rules: `default-src 'none'; script-src ${hashOf('script')}; style-src ${hashOf('style')}; connect-src 'self'; ${NOBODY_ELSES}`,
  };
}

/** Nothing that our own pages send comes near this. */
const MOST_HEARD_OUT_BYTES = 4_000_000;

/**
 * The JSON object in a request, or undefined when it holds anything else or is longer than this. One that is too long is
 * still heard out, and not kept: to stop in the middle would cut off the connection, and with it whatever is asked next.
 * Only someone who goes on and on is cut off.
 */
export async function readJson(
  request: IncomingMessage,
  mostBytes: number,
): Promise<Record<string, unknown> | undefined> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of request) {
      bytes += chunk.length;
      if (bytes > MOST_HEARD_OUT_BYTES) return undefined;
      if (bytes <= mostBytes) chunks.push(chunk);
    }
    if (bytes > mostBytes) return undefined;
    const content = JSON.parse(Buffer.concat(chunks).toString());
    return typeof content === 'object' && content !== null ? content : undefined;
  } catch {
    // It was not JSON, or whoever sent it hung up.
    return undefined;
  }
}
