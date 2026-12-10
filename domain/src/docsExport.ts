import { docsMonospaceHtml } from './docsHtml';
import { displayTitle } from './song';
import type { Song } from './types';

/**
 * The Drive request that turns a song into a new Google Doc (issue #118). Pure: the app adds
 * the Authorization header and sends it. Format: multipart/related (RFC 2387), a JSON metadata
 * part then the media part. Source: https://developers.google.com/workspace/drive/api/guides/manage-uploads
 * (multipart upload). `fields` limits the response to what the app needs to open the Doc.
 */
export const DOCS_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink';
export const DOCS_MIME_TYPE = 'application/vnd.google-apps.document';
const DEFAULT_BOUNDARY = 'vv_docs_upload_boundary';
const CRLF = '\r\n';

export interface DocsUploadRequest {
  method: 'POST';
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** The boundary, extended with a fixed suffix until it is not in the body (deterministic, no randomness). */
function safeBoundary(wanted: string, parts: string[]): string {
  let boundary = wanted;
  while (parts.some((p) => p.includes(boundary))) boundary += '_x';
  return boundary;
}

export function docsUploadRequest(song: Song, opts: { boundary?: string } = {}): DocsUploadRequest {
  const metadata = JSON.stringify({ name: displayTitle(song), mimeType: DOCS_MIME_TYPE });
  const html = docsMonospaceHtml(song);
  const boundary = safeBoundary(opts.boundary ?? DEFAULT_BOUNDARY, [metadata, html]);
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    '',
    html,
    `--${boundary}--`,
    '',
  ].join(CRLF);
  return { method: 'POST', url: DOCS_UPLOAD_URL, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body };
}
