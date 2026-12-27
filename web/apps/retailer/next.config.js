const serviceRewrites = require('../../service-rewrites');

// The addresses @zippyra/hooks calls. A route file under app/api with the same
// address is used first.
const hookRewrites = [
  ['/api/staff/:path*', 'retailer-auth', '/v1/retailer-auth/staff/:path*'],
  ['/api/orders', 'order', '/v1/order/store'],
  ['/api/orders/:path+', 'order', '/v1/order/:path+'],
  ['/api/inventory/:path*', 'inventory', '/v1/inventory/:path*'],
  ['/api/warehouse/:path*', 'warehouse', '/v1/warehouse/:path*'],
  ['/api/catalog', 'catalog', '/v1/catalog/admin/products'],
  ['/api/catalog/:id', 'catalog', '/v1/catalog/admin/products/:id'],
].map(([source, service, path]) => ({ source, destination: serviceRewrites.serviceUrl(service) + path }));

const barcodeRewrite = {
  source: '/api/catalog/barcode',
  has: [{ type: 'query', key: 'barcode', value: '(?<barcode>\\d+)' }],
  destination: `${serviceRewrites.serviceUrl('catalog')}/v1/catalog/barcode/:barcode`,
};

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
    const services = serviceRewrites(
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
    return { afterFiles: services, fallback: [barcodeRewrite, ...hookRewrites] };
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
