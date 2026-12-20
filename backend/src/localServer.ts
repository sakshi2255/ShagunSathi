import http from 'node:http';
import { getConfig } from './config/env.js';
import { handler } from './handlers/api.js';
import type { ApiGatewayV2Event } from './utils/http.js';

const cfg = getConfig();

const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', async () => {
    try {
      const host = req.headers.host || `${cfg.host}:${cfg.port}`;
      const url = new URL(req.url || '/', `http://${host}`);
      const queryStringParameters: Record<string, string> = {};
      url.searchParams.forEach((v, k) => {
        queryStringParameters[k] = v;
      });
      const headers: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        headers[k] = Array.isArray(v) ? v.join(',') : v;
      }

      const event: ApiGatewayV2Event = {
        version: '2.0',
        rawPath: url.pathname,
        rawQueryString: url.search.replace(/^\?/, ''),
        headers,
        queryStringParameters,
        requestContext: {
          http: {
            method: req.method || 'GET',
            path: url.pathname,
            sourceIp: req.socket.remoteAddress || '127.0.0.1',
          },
        },
        body: chunks.length ? Buffer.concat(chunks).toString('utf-8') : undefined,
        isBase64Encoded: false,
      };

      const result = await handler(event);
      res.writeHead(result.statusCode, result.headers);
      if (result.isBase64Encoded) {
        res.end(Buffer.from(result.body, 'base64'));
      } else {
        res.end(result.body);
      }
    } catch (err) {
      console.error('Local server error:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'SERVER_ERROR', message: 'Internal server error' } }));
    }
  });
});

server.listen(cfg.port, cfg.host, () => {
  console.log(
    `ShagunSaathi API running at http://${cfg.host}:${cfg.port} (db=${cfg.databaseProvider}, storage=${cfg.storageProvider}, demo=${cfg.demoMode})`,
  );
});
