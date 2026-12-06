/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // Browser calls /api/* on the web origin; Next proxies to the Nest API (no CORS needed for REST).
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${process.env.API_URL || 'http://localhost:3001'}/api/:path*` }];
  },
};
