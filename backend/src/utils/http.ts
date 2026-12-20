export interface ApiGatewayV2Event {
  version?: string;
  routeKey?: string;
  rawPath: string;
  rawQueryString?: string;
  headers: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined>;
  requestContext?: {
    http?: {
      method: string;
      path: string;
      sourceIp?: string;
    };
  };
  body?: string | null;
  isBase64Encoded?: boolean;
}

export interface ApiGatewayV2Result {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  isBase64Encoded?: boolean;
}

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  roles: string[];
}

export interface HttpRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  params: Record<string, string>;
  body: unknown;
  rawBody: string;
  sourceIp: string;
  auth: AuthContext | null;
}

export function buildCorsHeaders(origin?: string, allowedOrigins: string[] = []): Record<string, string> {
  const allowsWildcard = allowedOrigins.includes('*');
  const isAllowed = Boolean(origin && allowedOrigins.includes(origin));
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,Idempotency-Key,X-Guest-Access-Token',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    Vary: 'Origin',
  };
  if (isAllowed && origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  } else if (allowsWildcard) {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

export function jsonResponse(
  statusCode: number,
  data: unknown,
  corsHeaders: Record<string, string> = {},
): ApiGatewayV2Result {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
    body: JSON.stringify(data),
  };
}

export function binaryResponse(
  statusCode: number,
  buffer: Buffer,
  contentType: string,
  corsHeaders: Record<string, string> = {},
): ApiGatewayV2Result {
  return {
    statusCode,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=3600',
      ...corsHeaders,
    },
    body: buffer.toString('base64'),
    isBase64Encoded: true,
  };
}

export function normalizeHeaders(headers: Record<string, string | undefined> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  for (const [k, v] of Object.entries(headers)) {
    if (typeof v === 'string') {
      out[k.toLowerCase()] = v;
    }
  }
  return out;
}

export function matchRoute(pattern: string, actualPath: string): Record<string, string> | null {
  const pParts = pattern.split('/').filter(Boolean);
  const aParts = actualPath.split('/').filter(Boolean);
  if (pParts.length !== aParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pParts.length; i++) {
    const p = pParts[i];
    const a = aParts[i];
    if (p.startsWith(':')) {
      params[p.slice(1)] = decodeURIComponent(a);
    } else if (p !== a) {
      return null;
    }
  }
  return params;
}
