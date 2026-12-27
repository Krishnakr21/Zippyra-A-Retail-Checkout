// The one place that says which service answers each /v1 path for the web apps.
// Set <NAME>_SERVICE_URL (for example ADMIN_AUTH_SERVICE_URL) when building for a
// deployment. The defaults are the local ports from backend/.env.example.
const services = {
  'admin-auth': ['ADMIN_AUTH', 8095],
  'admin-store': ['ADMIN_STORE', 8097],
  analytics: ['ANALYTICS', 8092],
  audit: ['AUDIT', 8101],
  auth: ['AUTH', 8080],
  cart: ['CART', 8084],
  catalog: ['CATALOG', 8083],
  'chain-hq': ['CHAIN_HQ', 8096],
  compliance: ['COMPLIANCE', 8098],
  'device-mgmt': ['DEVICE_MGMT', 8102],
  grn: ['WAREHOUSE', 8091],
  integration: ['INTEGRATION', 8103],
  inventory: ['INVENTORY', 8090],
  order: ['ORDER', 8086],
  payment: ['PAYMENT', 8085],
  qc: ['QC', 8099],
  'retailer-auth': ['RETAILER_AUTH', 8094],
  store: ['STORE', 8082],
  support: ['SUPPORT', 8093],
  transfer: ['TRANSFER', 8100],
  transfers: ['TRANSFER', 8100],
  warehouse: ['WAREHOUSE', 8091],
};

function serviceUrl(name) {
  const [service, port] = services[name];
  return process.env[`${service}_SERVICE_URL`] || `http://localhost:${port}`;
}

module.exports = function serviceRewrites(...names) {
  return names.map((name) => ({ source: `/v1/${name}/:path*`, destination: `${serviceUrl(name)}/v1/${name}/:path*` }));
};
module.exports.serviceUrl = serviceUrl;
