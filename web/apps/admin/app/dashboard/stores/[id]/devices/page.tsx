'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  DeviceTable,
  DeviceDetailDrawer,
  DeviceItem,
  CredentialDownloadModal,
  CredentialBundle,
  ConfirmDialog,
} from '@zippyra/ui';
import { errorMessage } from '@zippyra/auth';
import { adminSession } from '../../../../lib/session';

export default function AdminStoreDevicesPage() {
  const params = useParams();
  const storeId = (params?.id as string) || 'store-001';

  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<DeviceItem | null>(null);
  const [heartbeats, setHeartbeats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals & Form State
  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [deviceType, setDeviceType] = useState('GATE');
  const [gateId, setGateId] = useState('');
  const [label, setLabel] = useState('');
  const [formError, setFormError] = useState('');
  const [pageError, setPageError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // One-Time Credential Modal State
  const [credentialBundle, setCredentialBundle] = useState<CredentialBundle | null>(null);

  // Decommission Confirm Modal State
  const [decommissionTarget, setDecommissionTarget] = useState<DeviceItem | null>(null);

  useEffect(() => {
    fetchDevices();
  }, [storeId]);

  async function fetchDevices() {
    try {
      const res = await adminSession.fetch(`/v1/device-mgmt/devices?store_id=${encodeURIComponent(storeId)}`);
      if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
      const data = await res.json();
      setDevices(data.devices || []);
      setPageError('');
    } catch (err: any) {
      setPageError(`Could not load devices: ${err?.message || 'service unavailable'}`);
    } finally {
      setLoading(false);
    }
  }

  const handleRowClick = async (device: DeviceItem) => {
    setSelectedDevice(device);
    setHeartbeats([]);
    try {
      const res = await adminSession.fetch(`/v1/device-mgmt/devices/${device.id}/heartbeats`);
      if (res.ok) setHeartbeats((await res.json()).heartbeats || []);
    } catch {
      // The drawer shows an empty history.
    }
  };

  const showCredentials = (bundle: any) =>
    setCredentialBundle({
      certPem: bundle.cert_pem,
      privateKeyPem: bundle.private_key_pem,
      rootCaPem: bundle.root_ca_pem,
      deviceJwt: bundle.device_jwt,
    });

  const handleProvisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (deviceType === 'GATE' && !gateId.trim()) {
      setFormError('Gate ID is required for GATE device type');
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminSession.fetch('/v1/device-mgmt/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_id: storeId,
          device_type: deviceType,
          gate_id: deviceType === 'GATE' ? gateId : undefined,
          label,
        }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, 'Provisioning failed'));

      const bundle = await res.json();
      setShowProvisionModal(false);
      setLabel('');
      setGateId('');
      showCredentials(bundle);
      fetchDevices();
    } catch (err: any) {
      setFormError(err?.message || 'Provisioning failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRotateCert = async (device: DeviceItem) => {
    setPageError('');
    try {
      const res = await adminSession.fetch(`/v1/device-mgmt/devices/${device.id}/rotate-cert`, { method: 'POST' });
      if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
      showCredentials(await res.json());
    } catch (err: any) {
      setPageError(`Could not rotate the certificate: ${err?.message || 'service unavailable'}`);
    }
  };

  const handleConfirmDecommission = async () => {
    if (!decommissionTarget) return;
    setPageError('');
    const target = decommissionTarget;
    setDecommissionTarget(null);
    try {
      const res = await adminSession.fetch(`/v1/device-mgmt/devices/${target.id}/decommission`, { method: 'PUT' });
      if (!res.ok) throw new Error(await errorMessage(res, `HTTP ${res.status}`));
      fetchDevices();
    } catch (err: any) {
      setPageError(`Could not decommission the device: ${err?.message || 'service unavailable'}`);
    }
  };

  return (
    <div className="space-y-8 p-8 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Store Hardware Provisioning</h1>
          <p className="text-sm text-slate-400 mt-1">Manage AWS IoT Thing identities, certificate lifecycles, and device JWT issuance</p>
        </div>

        <button
          type="button"
          data-testid="provision-device-btn"
          onClick={() => setShowProvisionModal(true)}
          className="px-4 py-2.5 rounded-xl font-semibold text-white bg-indigo-600 hover:bg-indigo-500 transition-all shadow-lg shadow-indigo-600/30 text-sm flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Provision New Device
        </button>
      </div>

      {pageError && (
        <div role="alert" className="bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl text-sm text-rose-300">
          {pageError}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-indigo-500" />
        </div>
      ) : (
        <DeviceTable
          devices={devices}
          onRowClick={handleRowClick}
          showActions={true}
          onDecommission={(d) => setDecommissionTarget(d)}
          onRotateCert={(d) => handleRotateCert(d)}
        />
      )}

      {/* Device Detail Drawer */}
      <DeviceDetailDrawer
        device={selectedDevice}
        heartbeats={heartbeats}
        onClose={() => setSelectedDevice(null)}
      />

      {/* Provision Device Modal */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700/80 w-full max-w-md rounded-2xl p-6 shadow-2xl relative text-slate-200">
            <button
              onClick={() => setShowProvisionModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white text-xl"
            >
              &times;
            </button>
            <h2 className="text-xl font-bold text-white mb-1">Provision Hardware Device</h2>
            <p className="text-xs text-slate-400 mb-6">Mints cryptographic certificate and 1-Year Device JWT</p>

            {formError && (
              <div className="mb-4 bg-rose-500/10 border border-rose-500/30 p-3 rounded-xl text-xs text-rose-400">
                {formError}
              </div>
            )}

            <form onSubmit={handleProvisionSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Device Type</label>
                <select
                  value={deviceType}
                  onChange={(e) => setDeviceType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="GATE">GATE (Exit Verification Gate)</option>
                  <option value="RFID_PAD">RFID_PAD (Deactivation Reader)</option>
                  <option value="SCANNER">SCANNER (Inventory Scanner)</option>
                  <option value="KIOSK">KIOSK (Self-Checkout Station)</option>
                  <option value="PRINTER">PRINTER (Thermal Printer)</option>
                  <option value="CAMERA">CAMERA (Loss Prevention Camera)</option>
                </select>
              </div>

              {deviceType === 'GATE' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Gate ID (Unique per store)</label>
                  <input
                    type="text"
                    required
                    data-testid="gate-id-input"
                    value={gateId}
                    onChange={(e) => setGateId(e.target.value)}
                    placeholder="GATE_MAIN_01"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Device Label / Description</label>
                <input
                  type="text"
                  required
                  data-testid="device-label-input"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Main Entrance Exit Gate 1"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProvisionModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="submit-provision-btn"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 font-semibold text-xs shadow-lg shadow-indigo-600/30"
                >
                  {submitting ? 'Provisioning...' : 'Provision Hardware'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* One-Time Credential Download Modal */}
      {credentialBundle && (
        <CredentialDownloadModal
          bundle={credentialBundle}
          onConfirmed={() => setCredentialBundle(null)}
        />
      )}

      {/* Decommission Confirm Dialog */}
      {decommissionTarget && (
        <ConfirmDialog
          isOpen={!!decommissionTarget}
          title="Decommission Hardware Device?"
          message={`This will immediately cut off access for "${decommissionTarget.label}". Revoked device credentials cannot be restored.`}
          confirmLabel="Yes, Decommission Device"
          isDanger={true}
          onConfirm={handleConfirmDecommission}
          onCancel={() => setDecommissionTarget(null)}
        />
      )}
    </div>
  );
}
