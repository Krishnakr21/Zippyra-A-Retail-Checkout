const serviceRewrites = require('../../service-rewrites');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@zippyra/ui', '@zippyra/api-client', '@zippyra/auth', '@zippyra/hooks', '@zippyra/types'],
  async rewrites() {
    return serviceRewrites(
      'admin-auth',
      'admin-store',
      'analytics',
      'audit',
      'catalog',
      'chain-hq',
      'compliance',
      'device-mgmt',
      'payment',
      'retailer-auth',
      'store',
    );
  },
};

module.exports = nextConfig;
