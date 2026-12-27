export interface StaffSessionData {
  staffId: string;
  role: 'CASHIER' | 'STOCK_ASSOCIATE' | 'SECURITY' | 'MANAGER';
  storeId: string;
  storeName: string;
  token: string;
}

export { parseJwt } from './jwt';
export * from './session';
