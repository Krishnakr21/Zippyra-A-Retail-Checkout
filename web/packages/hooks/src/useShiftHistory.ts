import { api } from '@zippyra/api-client';

export interface ShiftRecord {
  id: string;
  staff_id: string;
  staff_name: string;
  started_at: string;
  ended_at?: string;
}

export function useShiftHistory() {
  const getShiftHistory = async (storeId: string, dateFrom?: string, dateTo?: string) => {
    let url = `/v1/retailer-auth/shift/history?store_id=${storeId}`;
    // Whole days in the user's time zone, in the format the service reads.
    const dayEdge = (date: string, time: string) => encodeURIComponent(new Date(`${date}T${time}`).toISOString());
    if (dateFrom) url += `&date_from=${dayEdge(dateFrom, '00:00:00')}`;
    if (dateTo) url += `&date_to=${dayEdge(dateTo, '23:59:59')}`;
    return api.get<{ shifts: ShiftRecord[] }>(url);
  };

  return {
    getShiftHistory,
  };
}
