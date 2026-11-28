import { describe, expect, it } from 'vitest';
import { S3BlobStore, signV4 } from '../../src/assets/blobs';

describe('AWS Signature Version 4', () => {
  // The worked example "GET Object" from the AWS S3 documentation (Authenticating Requests: Using the
  // Authorization Header, Signature Version 4).
  it('matches the AWS documentation example', () => {
    const headers = signV4({
      method: 'GET',
      url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
      headers: { Range: 'bytes=0-9' },
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      now: new Date('2013-05-24T00:00:00Z'),
      region: 'us-east-1',
      service: 's3',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    });
    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
        'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
        'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
    );
  });
});

describe('S3BlobStore', () => {
  it('puts, gets and deletes with signed, path-style requests', async () => {
    const calls: Array<{ method: string; url: string; headers: Record<string, string> }> = [];
    const stored = new Map<string, Uint8Array>();
    const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      const method = init.method ?? 'GET';
      calls.push({ method, url, headers: init.headers as Record<string, string> });
      if (method === 'PUT') stored.set(url, new Uint8Array(init.body as Buffer));
      if (method === 'DELETE') stored.delete(url);
      if (method === 'GET') {
        const bytes = stored.get(url);
        return bytes ? new Response(Buffer.from(bytes)) : new Response('missing', { status: 404 });
      }
      return new Response(null, { status: method === 'DELETE' ? 204 : 200 });
    }) as typeof globalThis.fetch;
    const store = new S3BlobStore(
      {
        endpoint: 'https://acct.r2.cloudflarestorage.com/',
        bucket: 'burrow',
        accessKeyId: 'AK',
        secretAccessKey: 'SK',
        region: 'auto',
      },
      { fetch, now: () => new Date('2026-11-28T12:00:00Z') },
    );
    await store.put('c1/a1', new Uint8Array([1, 2, 3]), 'image/webp');
    expect(calls[0]).toMatchObject({
      method: 'PUT',
      url: 'https://acct.r2.cloudflarestorage.com/burrow/c1/a1',
    });
    expect(calls[0]!.headers['content-type']).toBe('image/webp');
    expect(calls[0]!.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AK\/20261128\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect([...(await store.get('c1/a1'))!]).toEqual([1, 2, 3]);
    await store.delete('c1/a1');
    expect(await store.get('c1/a1')).toBeNull();
    await expect(store.delete('c1/a1')).resolves.toBeUndefined();
  });
});
