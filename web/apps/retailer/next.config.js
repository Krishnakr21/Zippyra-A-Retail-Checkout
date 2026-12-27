const serviceRewrites = require('../../service-rewrites');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@zippyra/ui', '@zippyra/api-client', '@zippyra/auth', '@zippyra/hooks', '@zippyra/types'],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: '**.cloudfront.net',
      },
    ],
  },
  async rewrites() {
    return serviceRewrites(
      'analytics',
      'auth',
      'cart',
      'catalog',
      'compliance',
      'device-mgmt',
      'grn',
      'inventory',
      'order',
      'payment',
      'qc',
      'retailer-auth',
      'store',
      'support',
      'transfer',
      'transfers',
      'warehouse',
    );
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' http://localhost:* ws://localhost:*;`,
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
