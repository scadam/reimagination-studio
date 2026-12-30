/**
 * Bytes as a response, answering a byte range (206) when the request asks for one, so that an audio or video element can seek. A range
 * outside the file is answered 416.
 */
export function bytesResponse(request: Request, bytes: Uint8Array, headers: Record<string, string>, head = false): Response {
  const size = bytes.length;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` } });
    end = Math.min(end, size - 1);
    start = Math.max(0, start);
    const part = bytes.subarray(start, end + 1);
    return new Response(head ? null : new Uint8Array(part), {
      status: 206, headers: { ...headers, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(part.length) },
    });
  }
  return new Response(head ? null : new Uint8Array(bytes), { headers: { ...headers, 'accept-ranges': 'bytes', 'content-length': String(size) } });
}
