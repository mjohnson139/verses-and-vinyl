import { describe, expect, it } from 'vitest';
import { docsUploadRequest } from '../docsExport';
import { docsMonospaceHtml } from '../docsHtml';
import { line, paperPlanets } from './fixtures';
import type { Song } from '../types';

/** The committed fixture: a repeated chorus, a long line, an emoji and `<&"` in the title. */
function fixtureSong(): Song {
  const song = paperPlanets();
  song.title = 'Tom & "Jerry" <3 \u{1F3B8}';
  song.sections.v1!.lines.push(line('long', 'word '.repeat(30).trim(), [['G'], ['D', 'word', 0]]), line('emo', 'Moon \u{1F319} rising', [['Am']]));
  return song;
}

interface Part {
  headers: Record<string, string>;
  content: string;
}

/** A tiny fake Drive: parses multipart/related (RFC 2387 basics) and throws on a malformed request. */
function fakeDrive(req: { method: string; url: string; headers: Record<string, string>; body: string }): Part[] {
  expect(req.method).toBe('POST');
  const match = /^multipart\/related; boundary=([^\s;"]+)$/.exec(req.headers['Content-Type'] ?? '');
  if (!match) throw new Error('bad Content-Type');
  const boundary = match[1] as string;
  const pieces = ('\r\n' + req.body).split(`\r\n--${boundary}`);
  expect(pieces[0]).toBe(''); // nothing before the first boundary
  expect(pieces[pieces.length - 1]).toBe('--\r\n'); // closing boundary
  return pieces.slice(1, -1).map((piece) => {
    expect(piece.startsWith('\r\n')).toBe(true);
    const [head, ...rest] = piece.slice(2).split('\r\n\r\n');
    expect(head).not.toMatch(/(^|[^\r])\n/); // CRLF in the framing; the HTML content keeps its own LF
    const headers: Record<string, string> = {};
    for (const h of (head as string).split('\r\n')) {
      const i = h.indexOf(':');
      headers[h.slice(0, i)] = h.slice(i + 1).trim();
    }
    return { headers, content: rest.join('\r\n\r\n') };
  });
}

describe('docsUploadRequest', () => {
  it('has the request shape Drive expects', () => {
    const req = docsUploadRequest(fixtureSong());
    expect(req.method).toBe('POST');
    expect(req.url).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink');
    expect(req.headers).toEqual({ 'Content-Type': 'multipart/related; boundary=vv_docs_upload_boundary' });
    expect(req.headers.Authorization).toBeUndefined();
  });

  it('matches the exact body', () => {
    const song = fixtureSong();
    const html = docsMonospaceHtml(song);
    const metadata = '{"name":"Tom & \\"Jerry\\" <3 \u{1F3B8}","mimeType":"application/vnd.google-apps.document"}';
    expect(docsUploadRequest(song).body).toBe(
      [
        '--vv_docs_upload_boundary',
        'Content-Type: application/json; charset=UTF-8',
        '',
        metadata,
        '--vv_docs_upload_boundary',
        'Content-Type: text/html; charset=UTF-8',
        '',
        html,
        '--vv_docs_upload_boundary--',
        '',
      ].join('\r\n'),
    );
  });

  it('parses back into a JSON part and the HTML part', () => {
    const song = fixtureSong();
    const parts = fakeDrive(docsUploadRequest(song));
    expect(parts).toHaveLength(2);
    expect(parts[0]!.headers['Content-Type']).toBe('application/json; charset=UTF-8');
    expect(JSON.parse(parts[0]!.content)).toEqual({ name: song.title, mimeType: 'application/vnd.google-apps.document' });
    expect(parts[1]!.headers['Content-Type']).toBe('text/html; charset=UTF-8');
    expect(parts[1]!.content).toBe(docsMonospaceHtml(song));
  });

  it('R1: writes sections in play order, the repeated chorus twice', () => {
    const html = fakeDrive(docsUploadRequest(fixtureSong()))[1]!.content;
    const headings = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);
    expect(headings).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
    expect(html.match(/Paper&nbsp;planets/g)).toHaveLength(2);
  });

  it('names an untitled song "Untitled song"', () => {
    const song = paperPlanets();
    song.title = '   ';
    expect(JSON.parse(fakeDrive(docsUploadRequest(song))[0]!.content).name).toBe('Untitled song');
  });

  it('is deterministic', () => {
    expect(docsUploadRequest(fixtureSong())).toEqual(docsUploadRequest(fixtureSong()));
  });

  it('picks another boundary when the wanted one is in the HTML or the title', () => {
    const song = fixtureSong();
    song.title = 'my_boundary';
    song.sections.v1!.lines = [line('a', 'see --my_boundary here', [['G']])];
    const req = docsUploadRequest(song, { boundary: 'my_boundary' });
    const boundary = /boundary=(\S+)$/.exec(req.headers['Content-Type']!)![1]!;
    expect(boundary).not.toBe('my_boundary');
    const parts = fakeDrive(req);
    expect(parts).toHaveLength(2);
    expect(parts[1]!.content).toBe(docsMonospaceHtml(song));
    expect(JSON.parse(parts[0]!.content).name).toBe('my_boundary');
  });

  it('carries the chord rows and lyric rows of the song, not only the headings', () => {
    const [, html] = fakeDrive(docsUploadRequest(fixtureSong()));
    const text = html!.content.replace(/&nbsp;/g, ' ');
    expect(text).toContain('Tom &amp; &quot;Jerry&quot; &lt;3');
    expect(text).toMatch(/>Am\s*</); // the chord row over "Moon"
    expect(text).toContain('Moon \u{1F319} rising');
    expect(text).toMatch(/>G {4}D?/); // chords over the long line
  });
});
