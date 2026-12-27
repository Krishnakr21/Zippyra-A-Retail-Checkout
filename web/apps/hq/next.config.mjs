import serviceRewrites from '../../service-rewrites.js';

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@zippyra/ui", "@zippyra/types", "@zippyra/api-client", "@zippyra/auth", "@zippyra/hooks"],
  async rewrites() {
    return serviceRewrites(
      'analytics',
      'cart',
      'catalog',
      'chain-hq',
      'compliance',
      'integration',
      'store',
      'support',
    );
  },
};

export default nextConfig;
