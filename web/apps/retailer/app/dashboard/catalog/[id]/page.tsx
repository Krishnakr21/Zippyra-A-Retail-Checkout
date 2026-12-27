'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCatalog } from '@zippyra/hooks';
import { LoadError } from '../../../components/LoadError';
import { useSignedInStaff } from '../../../lib/session';

export default function ProductEditPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const isNew = id === 'new';
  const { store_id: storeId, chain_id: chainId } = useSignedInStaff();
  const savedBarcode = useSearchParams().get('barcode') || '';
  const { createProduct, updateProduct, getProductByBarcode } = useCatalog();

  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState(savedBarcode);
  const [priceRupees, setPriceRupees] = useState(0);
  const [mrpRupees, setMrpRupees] = useState(0);
  const [hsnCode, setHsnCode] = useState('');
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isNew) return;
    getProductByBarcode(storeId, savedBarcode)
      .then((product) => {
        setName(product.name);
        setPriceRupees(product.price_paise / 100);
        setMrpRupees(product.mrp_paise / 100);
        setHsnCode(product.hsn_code);
        setLoading(false);
      })
      .catch((err) => setError(`Could not load the product: ${err.message}`));
    // The hook returns new functions on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, storeId, savedBarcode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const payload = {
      name,
      price_paise: Math.round(priceRupees * 100),
      mrp_paise: Math.round(mrpRupees * 100),
      hsn_code: hsnCode,
    };

    try {
      if (isNew) {
        await createProduct({ ...payload, store_id: storeId, chain_id: chainId, barcode });
      } else {
        await updateProduct(id, payload);
      }
      router.push('/dashboard/catalog');
    } catch (err: any) {
      setError(`Could not save the product: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <button onClick={() => router.back()} className="text-xs text-blue-600 hover:underline mb-1">
          ← Back to Catalog
        </button>
        <h1 className="text-2xl font-bold text-gray-900">{isNew ? 'Add New Product' : 'Edit Product'}</h1>
      </div>

      <LoadError message={error} />

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Product Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 border rounded-md text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Barcode</label>
          <input
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            disabled={!isNew}
            className="w-full px-3 py-2 border rounded-md text-sm disabled:bg-gray-50 disabled:text-gray-500"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Selling Price (₹)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={priceRupees}
              onChange={(e) => setPriceRupees(Number(e.target.value))}
              className="w-full px-3 py-2 border rounded-md text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">MRP (₹)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={mrpRupees}
              onChange={(e) => setMrpRupees(Number(e.target.value))}
              className="w-full px-3 py-2 border rounded-md text-sm"
              required
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">HSN Code</label>
          <input
            type="text"
            value={hsnCode}
            onChange={(e) => setHsnCode(e.target.value)}
            className="w-full px-3 py-2 border rounded-md text-sm"
            required
          />
        </div>

        <div className="pt-4 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="px-4 py-2 bg-gray-100 text-gray-700 text-sm font-medium rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-md disabled:opacity-50"
          >
            Save Product
          </button>
        </div>
      </form>
    </div>
  );
}
