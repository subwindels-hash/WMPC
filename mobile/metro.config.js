const http = require('node:http');
const https = require('node:https');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const proxyTarget = process.env.EXPO_DEV_API_PROXY_TARGET;

// Expo Web uses same-origin API URLs so remote previews never call the
// visitor's localhost. Opt in during development to forward those requests
// to the shared WMPC API; native clients continue to use EXPO_PUBLIC_API_URL.
if (proxyTarget) {
  const target = new URL(proxyTarget);
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error('EXPO_DEV_API_PROXY_TARGET must use HTTP or HTTPS');
  }

  const previousEnhancer = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const downstream = previousEnhancer
      ? previousEnhancer(middleware, server)
      : middleware;

    return (request, response, next) => {
      const path = request.url || '/';
      if (!/^\/(api\/v1|uploads|socket.io|health)(?:\/|\?|$)/.test(path)) {
        return downstream(request, response, next);
      }

      const transport = target.protocol === 'https:' ? https : http;
      const upstream = transport.request({
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port,
        method: request.method,
        path: `${target.pathname.replace(/\/$/, '')}${path}`,
        headers: { ...request.headers, host: target.host },
      }, (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      });

      upstream.on('error', () => {
        if (response.headersSent) {
          response.end();
          return;
        }
        response.writeHead(502, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: { message: 'Development API is unavailable' } }));
      });
      request.pipe(upstream);
    };
  };
}

module.exports = config;
