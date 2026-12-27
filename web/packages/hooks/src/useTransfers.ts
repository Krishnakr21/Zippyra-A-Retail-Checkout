import { api } from '@zippyra/api-client';
import { TransferLineItem, TransferOrder } from '@zippyra/types';

export function useTransfers() {
  const createTransfer = async (
    transferData: Pick<TransferOrder, 'source_store_id' | 'dest_store_id'> & { line_items: Partial<TransferLineItem>[] }
  ) => {
    // The service answers with line_items but reads items.
    return api.post<TransferOrder>('/api/warehouse/transfer', { ...transferData, items: transferData.line_items });
  };

  const getTransfers = async (chainId: string) => {
    return api.get<{ transfers: TransferOrder[] | null }>(`/api/warehouse/transfers?chain_id=${chainId}`);
  };

  const approveTransfer = async (id: string) => {
    return api.put<{ transfer_id: string; status: string }>(`/api/warehouse/transfer/${id}/approve`);
  };

  const rejectTransfer = async (id: string, reason: string) => {
    return api.put<{ transfer_id: string; status: string }>(`/api/warehouse/transfer/${id}/reject`, { reason });
  };

  const shipTransfer = async (id: string, items: { barcode: string; qty_shipped: number }[]) => {
    return api.put<{ transfer_id: string; status: string }>(`/api/warehouse/transfer/${id}/ship`, { items });
  };

  const receiveTransfer = async (id: string, items: { barcode: string; qty_received: number }[]) => {
    return api.put<{ transfer_id: string; status: string }>(`/api/warehouse/transfer/${id}/receive`, { items });
  };

  return {
    getTransfers,
    createTransfer,
    approveTransfer,
    rejectTransfer,
    shipTransfer,
    receiveTransfer,
  };
}
