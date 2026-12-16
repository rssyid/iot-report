"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import {
  Radio,
  Search,
  Filter,
  Plus,
  Edit3,
  Trash2,
  RefreshCw,
  MapPin,
} from "lucide-react";
import SettingNavTabs from "@/components/SettingNavTabs";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import NeoModal from "@/components/ui/NeoModal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import InlineAlert from "@/components/ui/InlineAlert";

interface TmatDeviceItem {
  id: string;
  companyCode: string;
  deviceId: string;
  deviceName: string;
  estate: string;
  block: string;
  latitude: string | null;
  longitude: string | null;
  active: boolean;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  latestDate: string | null;
  latestHour: number | null;
  latestTmat: string | null;
  latestBattery: string | null;
  latestSignal: string | null;
}

export default function SettingTmatDevicesPage() {
  const formId = useId();
  const [devices, setDevices] = useState<TmatDeviceItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Modal & Alert states
  const [editingDevice, setEditingDevice] = useState<TmatDeviceItem | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [deletingDevice, setDeletingDevice] = useState<TmatDeviceItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form states for Add / Edit
  const [formCompanyCode, setFormCompanyCode] = useState("");
  const [formDeviceId, setFormDeviceId] = useState("");
  const [formDeviceName, setFormDeviceName] = useState("");
  const [formEstate, setFormEstate] = useState("");
  const [formBlock, setFormBlock] = useState("");
  const [formLatitude, setFormLatitude] = useState("");
  const [formLongitude, setFormLongitude] = useState("");
  const [formActive, setFormActive] = useState(true);

  const loadDevices = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await fetch(`/api/tmat/devices?_t=${Date.now()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Daftar perangkat TMAT belum bisa dimuat (kode ${res.status}).`);
      }
      if (json.data) {
        setDevices(json.data);
      } else if (json.error) {
        setFetchError(json.error);
      }
    } catch (err: unknown) {
      setFetchError(
        err instanceof Error ? err.message : "Daftar perangkat TMAT belum bisa dimuat. Coba lagi sebentar lagi."
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
  }, []);

  const companiesList = useMemo(() => {
    const set = new Set<string>();
    devices.forEach((d) => set.add(d.companyCode));
    return Array.from(set).sort();
  }, [devices]);

  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (companyFilter !== "ALL" && d.companyCode !== companyFilter) return false;
      if (statusFilter === "ACTIVE" && !d.active) return false;
      if (statusFilter === "INACTIVE" && d.active) return false;

      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        return (
          d.deviceName.toLowerCase().includes(q) ||
          d.deviceId.toLowerCase().includes(q) ||
          d.estate.toLowerCase().includes(q) ||
          d.block.toLowerCase().includes(q) ||
          d.companyCode.toLowerCase().includes(q)
        );
      }

      return true;
    });
  }, [devices, companyFilter, statusFilter, searchQuery]);

  const activeCount = useMemo(() => devices.filter((d) => d.active).length, [devices]);
  const mappedCount = useMemo(
    () => devices.filter((d) => d.latitude && d.longitude).length,
    [devices]
  );

  // Toggle active/inactive
  const handleToggleActive = async (device: TmatDeviceItem) => {
    const nextState = !device.active;
    setActionError(null);
    // Optimistic update
    setDevices((prev) =>
      prev.map((d) => (d.id === device.id ? { ...d, active: nextState } : d))
    );

    try {
      const res = await fetch(`/api/tmat/devices/${device.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextState }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        // Revert on error
        setDevices((prev) =>
          prev.map((d) => (d.id === device.id ? { ...d, active: device.active } : d))
        );
        setActionError(
          json.error || `Status perangkat ${device.deviceName} belum bisa diubah. Coba lagi.`
        );
      }
    } catch {
      setDevices((prev) =>
        prev.map((d) => (d.id === device.id ? { ...d, active: device.active } : d))
      );
      setActionError("Koneksi terputus saat mengubah status perangkat. Periksa jaringan, lalu coba lagi.");
    }
  };

  // Close Add/Edit Modal
  const closeDeviceModal = () => {
    setIsEditModalOpen(false);
    setIsAddModalOpen(false);
    setModalError(null);
  };

  // Open Edit Modal
  const openEditModal = (device: TmatDeviceItem) => {
    setModalError(null);
    setEditingDevice(device);
    setFormCompanyCode(device.companyCode);
    setFormDeviceId(device.deviceId);
    setFormDeviceName(device.deviceName);
    setFormEstate(device.estate);
    setFormBlock(device.block);
    setFormLatitude(device.latitude || "");
    setFormLongitude(device.longitude || "");
    setFormActive(device.active);
    setIsEditModalOpen(true);
  };

  // Open Add Modal
  const openAddModal = () => {
    setModalError(null);
    setEditingDevice(null);
    setFormCompanyCode("PT.BAS");
    setFormDeviceId("");
    setFormDeviceName("");
    setFormEstate("");
    setFormBlock("");
    setFormLatitude("");
    setFormLongitude("");
    setFormActive(true);
    setIsAddModalOpen(true);
  };

  // Validate optional paired coordinates (-90..90, -180..180)
  const validateCoordinates = (
    latRaw: string,
    lngRaw: string
  ): { ok: true; lat: string | null; lng: string | null } | { ok: false; error: string } => {
    const latTrim = latRaw.trim();
    const lngTrim = lngRaw.trim();

    if ((latTrim !== "" && lngTrim === "") || (latTrim === "" && lngTrim !== "")) {
      return {
        ok: false,
        error: "Isi nilai lintang dan bujur keduanya, atau kosongkan keduanya.",
      };
    }

    if (latTrim === "" && lngTrim === "") {
      return { ok: true, lat: null, lng: null };
    }

    const parsedLat = Number(latTrim);
    if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      return {
        ok: false,
        error: "Lintang harus berupa angka antara -90 hingga 90.",
      };
    }

    const parsedLng = Number(lngTrim);
    if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      return {
        ok: false,
        error: "Bujur harus berupa angka antara -180 hingga 180.",
      };
    }

    return { ok: true, lat: String(parsedLat), lng: String(parsedLng) };
  };

  // Save Edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDevice) return;
    setModalError(null);

    const coordCheck = validateCoordinates(formLatitude, formLongitude);
    if (!coordCheck.ok) {
      setModalError(coordCheck.error);
      return;
    }

    setIsSaving(true);

    try {
      const res = await fetch(`/api/tmat/devices/${editingDevice.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyCode: formCompanyCode,
          deviceId: formDeviceId,
          deviceName: formDeviceName,
          estate: formEstate,
          block: formBlock,
          latitude: coordCheck.lat,
          longitude: coordCheck.lng,
          active: formActive,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Perubahan perangkat belum bisa disimpan. Coba lagi.");

      setDevices((prev) =>
        prev.map((d) => (d.id === editingDevice.id ? { ...d, ...json.data } : d))
      );
      setIsEditModalOpen(false);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : "Perubahan perangkat belum bisa disimpan. Coba lagi."
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Save Add
  const handleSaveAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    const coordCheck = validateCoordinates(formLatitude, formLongitude);
    if (!coordCheck.ok) {
      setModalError(coordCheck.error);
      return;
    }

    setIsSaving(true);

    try {
      const res = await fetch("/api/tmat/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyCode: formCompanyCode,
          deviceId: formDeviceId,
          deviceName: formDeviceName,
          estate: formEstate,
          block: formBlock,
          latitude: coordCheck.lat,
          longitude: coordCheck.lng,
          active: formActive,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Perangkat baru belum bisa ditambahkan. Coba lagi.");

      setDevices((prev) => [json.data, ...prev]);
      setIsAddModalOpen(false);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : "Perangkat baru belum bisa ditambahkan. Coba lagi."
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingDevice) return;
    setIsDeleting(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/tmat/devices/${deletingDevice.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Perangkat belum bisa dihapus (kode ${res.status}). Coba lagi.`);
      }
      setDevices((prev) => prev.filter((d) => d.id !== deletingDevice.id));
      setDeletingDevice(null);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Perangkat TMAT belum bisa dihapus. Coba lagi."
      );
      setDeletingDevice(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen pb-16 text-black">
      {/* Top Navbar */}
      <PageHeader
        title="Pengaturan perangkat TMAT"
        subtitle={
          devices.length > 0
            ? `Atur ${devices.length} sensor tinggi muka air tanah (Holykell), status aktif, koordinat, dan lokasi kebun.`
            : "Atur sensor tinggi muka air tanah (Holykell), status aktif, koordinat, dan lokasi kebun."
        }
        icon={<Radio className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#86EFAC"
      />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Tabs */}
        <SettingNavTabs />

        {/* Fetch Error Banner */}
        {fetchError && (
          <InlineAlert
            variant="error"
            title="Data belum bisa dimuat"
            message={fetchError}
            action={{ label: "Coba lagi", onClick: loadDevices }}
            onDismiss={() => setFetchError(null)}
          />
        )}

        {/* Action Error Banner */}
        {actionError && (
          <InlineAlert
            variant="error"
            title="Tindakan belum berhasil"
            message={actionError}
            onDismiss={() => setActionError(null)}
          />
        )}

        {/* Summary Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#FFFDF5] border-[3px] border-black rounded-xl p-4 shadow-[5px_5px_0px_0px_#000]">
            <p className="text-xs font-black uppercase text-slate-700">Total sensor terdaftar</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-3xl font-black text-black">{devices.length}</span>
              <span className="text-xs font-bold text-slate-700">unit terpasang</span>
            </div>
          </div>

          <div className="bg-[#86EFAC] border-[3px] border-black rounded-xl p-4 shadow-[5px_5px_0px_0px_#000]">
            <p className="text-xs font-black uppercase text-black">Sensor aktif</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-3xl font-black text-black">{activeCount}</span>
              <span className="text-xs font-black text-black">
                {devices.length > 0 ? Math.round((activeCount / devices.length) * 100) : 0}% aktif
              </span>
            </div>
          </div>

          <div className="bg-[#FFE600] border-[3px] border-black rounded-xl p-4 shadow-[5px_5px_0px_0px_#000]">
            <p className="text-xs font-black uppercase text-black">Sudah berkoordinat</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-3xl font-black text-black">{mappedCount}</span>
              <span className="text-xs font-black text-black">
                {devices.length - mappedCount} perlu koordinat
              </span>
            </div>
          </div>
        </div>

        {/* Toolbar / Filters */}
        <PanelCard noPadding>
          <div className="p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-600" />
                <input
                  type="text"
                  aria-label="Cari perangkat TMAT"
                  placeholder="Cari nama perangkat, ID, estate, atau blok..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold text-black focus:bg-[#FFF385] shadow-[2px_2px_0px_0px_#000]"
                />
              </div>

              {/* Company Filter */}
              <div className="flex items-center gap-1.5">
                <Filter className="h-4 w-4 text-slate-600" />
                <select
                  aria-label="Filter perusahaan TMAT"
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value)}
                  className="border-2 border-black rounded-lg bg-white px-3 py-2 text-xs font-black uppercase text-black focus:bg-[#FFF385] shadow-[2px_2px_0px_0px_#000]"
                >
                  <option value="ALL">Semua perusahaan</option>
                  {companiesList.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <select
                aria-label="Filter status aktif perangkat TMAT"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
                className="border-2 border-black rounded-lg bg-white px-3 py-2 text-xs font-black uppercase text-black focus:bg-[#FFF385] shadow-[2px_2px_0px_0px_#000]"
              >
                <option value="ALL">Semua status</option>
                <option value="ACTIVE">Aktif saja</option>
                <option value="INACTIVE">Nonaktif saja</option>
              </select>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadDevices}
                disabled={isLoading}
                aria-label="Segarkan daftar perangkat TMAT"
                className="px-3 py-2 border-2 border-black rounded-lg bg-white hover:bg-[#FFE600] font-black text-xs uppercase text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] flex items-center gap-1.5 transition disabled:opacity-50"
                title="Segarkan data"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isLoading ? "animate-spin motion-reduce:animate-none" : ""}`}
                />
                <span className="hidden sm:inline">Segarkan</span>
              </button>

              <button
                type="button"
                onClick={openAddModal}
                className="px-3.5 py-2 border-2 border-black rounded-lg bg-[#00E599] text-black font-black text-xs uppercase shadow-[2.5px_2.5px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none flex items-center gap-1.5 transition-all"
              >
                <Plus className="h-4 w-4 stroke-[3]" />
                Tambah perangkat
              </button>
            </div>
          </div>
        </PanelCard>

        {/* Devices Table */}
        <PanelCard noPadding>
          <div className="bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#86EFAC] border-b-[3px] border-black font-black uppercase tracking-tight text-black">
                  <tr>
                    <th className="py-3 px-3 w-16 text-center">Status</th>
                    <th className="py-3 px-3">Perusahaan</th>
                    <th className="py-3 px-3">ID perangkat</th>
                    <th className="py-3 px-4">Nama perangkat</th>
                    <th className="py-3 px-3">Estate</th>
                    <th className="py-3 px-3">Blok</th>
                    <th className="py-3 px-3">Koordinat</th>
                    <th className="py-3 px-4">Telemetri terakhir</th>
                    <th className="py-3 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-black font-bold">
                  {isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-600">
                        <RefreshCw className="h-6 w-6 animate-spin motion-reduce:animate-none mx-auto mb-2 text-black" />
                        Memuat daftar sensor TMAT...
                      </td>
                    </tr>
                  ) : filteredDevices.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-600">
                        Belum ada perangkat yang cocok dengan filter ini. Coba ubah kata pencarian atau filter.
                      </td>
                    </tr>
                  ) : (
                    filteredDevices.map((dev) => (
                      <tr
                        key={dev.id}
                        className={`hover:bg-[#FFFDF5] transition ${
                          !dev.active ? "bg-slate-100/80 text-slate-700" : ""
                        }`}
                      >
                        {/* Active Toggle Switch */}
                        <td className="py-3 px-3 text-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={dev.active}
                            aria-label={`Status aktif ${dev.deviceName}`}
                            onClick={() => handleToggleActive(dev)}
                            title={dev.active ? "Klik untuk menonaktifkan" : "Klik untuk mengaktifkan"}
                            className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded border-2 border-black transition-colors duration-200 ease-in-out ${
                              dev.active ? "bg-[#00E599]" : "bg-slate-200"
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-[2px] bg-black transition duration-200 ease-in-out ${
                                dev.active ? "translate-x-4" : "translate-x-0.5"
                              } mt-[1px]`}
                            />
                          </button>
                        </td>

                        {/* Company */}
                        <td className="py-3 px-3">
                          <span className="inline-block px-2 py-0.5 rounded border border-black bg-white font-black text-[10px] text-black shadow-[1px_1px_0px_0px_#000]">
                            {dev.companyCode}
                          </span>
                        </td>

                        {/* Device ID */}
                        <td className="py-3 px-3 font-mono font-black text-black">
                          {dev.deviceId}
                        </td>

                        {/* Device Name */}
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {dev.deviceName}
                        </td>

                        {/* Estate */}
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-blue-50 border border-black font-bold text-blue-950 text-[11px]">
                            {dev.estate}
                          </span>
                        </td>

                        {/* Block */}
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded bg-amber-50 border border-black font-bold text-amber-950 text-[11px]">
                            {dev.block}
                          </span>
                        </td>

                        {/* Koordinat */}
                        <td className="py-3 px-3">
                          {dev.latitude && dev.longitude ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-900">
                              <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                              {Number(dev.latitude).toFixed(4)}, {Number(dev.longitude).toFixed(4)}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-600 italic">Belum diisi</span>
                          )}
                        </td>

                        {/* Telemetri Terakhir */}
                        <td className="py-3 px-4">
                          {dev.latestDate ? (
                            <div className="text-[11px]">
                              <span className="font-black text-black">
                                {Number(dev.latestTmat).toFixed(1)} cm
                              </span>
                              <span className="text-slate-600 text-[10px] ml-1.5">
                                ({dev.latestDate} {String(dev.latestHour).padStart(2, "0")}:00)
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-600 italic">Belum ada data</span>
                          )}
                        </td>

                        {/* Aksi */}
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(dev)}
                              aria-label={`Ubah perangkat ${dev.deviceName}`}
                              className="p-1.5 border border-black rounded-lg bg-white hover:bg-[#FFE600] shadow-[1.5px_1.5px_0px_0px_#000] active:translate-x-[0.5px] active:translate-y-[0.5px] transition"
                              title="Ubah data perangkat"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-black" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingDevice(dev)}
                              aria-label={`Hapus perangkat ${dev.deviceName}`}
                              className="p-1.5 border border-black rounded-lg bg-white hover:bg-[#FFD1D1] shadow-[1.5px_1.5px_0px_0px_#000] active:translate-x-[0.5px] active:translate-y-[0.5px] transition"
                              title="Hapus perangkat"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-black" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer info */}
            <div className="p-3 bg-[#F4F0EA] border-t-2 border-black flex justify-between items-center text-xs font-bold text-slate-700">
              <span>Menampilkan {filteredDevices.length} dari {devices.length} sensor</span>
            </div>
          </div>
        </PanelCard>
      </main>

      {/* Edit / Add Modal */}
      <NeoModal
        isOpen={isEditModalOpen || isAddModalOpen}
        onClose={closeDeviceModal}
        title={isEditModalOpen ? "Ubah data perangkat TMAT" : "Tambah sensor TMAT baru"}
        icon={<Radio className="h-5 w-5 stroke-[2.5]" />}
        headerBg="#FFE600"
        maxWidth="lg"
        disableClose={isSaving}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={closeDeviceModal}
              disabled={isSaving}
              className="px-4 py-2 border-2 border-black rounded-lg bg-white hover:bg-[#FFE600] font-black text-xs uppercase text-black shadow-[2px_2px_0px_0px_#000] active:enabled:translate-x-[1px] active:enabled:translate-y-[1px] active:enabled:shadow-none disabled:opacity-50 transition"
            >
              Batal
            </button>
            <button
              type="submit"
              form={`${formId}-form`}
              disabled={isSaving}
              className="px-5 py-2 border-2 border-black rounded-lg bg-[#00E599] font-black text-xs uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:pointer-events-none disabled:opacity-50 transition-all"
            >
              {isSaving ? "Menyimpan..." : "Simpan perangkat"}
            </button>
          </div>
        }
      >
        <form
          id={`${formId}-form`}
          onSubmit={isEditModalOpen ? handleSaveEdit : handleSaveAdd}
          className="space-y-4"
        >
          {modalError && (
            <InlineAlert
              variant="error"
              title="Belum bisa disimpan"
              message={modalError}
              onDismiss={() => setModalError(null)}
            />
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${formId}-companyCode`}
                className="block text-xs font-black uppercase text-slate-700 mb-1"
              >
                Kode perusahaan *
              </label>
              <input
                id={`${formId}-companyCode`}
                type="text"
                required
                value={formCompanyCode}
                onChange={(e) => setFormCompanyCode(e.target.value.toUpperCase())}
                placeholder="PT.BAS"
                className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold text-black focus:bg-[#FFF385]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-deviceId`}
                className="block text-xs font-black uppercase text-slate-700 mb-1"
              >
                ID perangkat (Holykell) *
              </label>
              <input
                id={`${formId}-deviceId`}
                type="text"
                required
                value={formDeviceId}
                onChange={(e) => setFormDeviceId(e.target.value)}
                placeholder="441"
                className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold font-mono text-black focus:bg-[#FFF385]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${formId}-deviceName`}
              className="block text-xs font-black uppercase text-slate-700 mb-1"
            >
              Nama perangkat atau label sensor *
            </label>
            <input
              id={`${formId}-deviceName`}
              type="text"
              required
              value={formDeviceName}
              onChange={(e) => setFormDeviceName(e.target.value)}
              placeholder="BS-KSU-A07-T-HK105-AWL-BT"
              className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold font-mono text-black focus:bg-[#FFF385]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${formId}-estate`}
                className="block text-xs font-black uppercase text-slate-700 mb-1"
              >
                Estate *
              </label>
              <input
                id={`${formId}-estate`}
                type="text"
                required
                value={formEstate}
                onChange={(e) => setFormEstate(e.target.value.toUpperCase())}
                placeholder="KSU"
                className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold uppercase text-black focus:bg-[#FFF385]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-block`}
                className="block text-xs font-black uppercase text-slate-700 mb-1"
              >
                Blok kebun *
              </label>
              <input
                id={`${formId}-block`}
                type="text"
                required
                value={formBlock}
                onChange={(e) => setFormBlock(e.target.value.toUpperCase())}
                placeholder="A07"
                className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold uppercase text-black focus:bg-[#FFF385]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${formId}-latitude`}
                className="block text-xs font-black uppercase text-slate-700 mb-1"
              >
                Lintang (opsional)
              </label>
              <input
                id={`${formId}-latitude`}
                type="number"
                step="any"
                value={formLatitude}
                onChange={(e) => setFormLatitude(e.target.value)}
                placeholder="-0.123456"
                className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold font-mono text-black focus:bg-[#FFF385]"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-longitude`}
                className="block text-xs font-black uppercase text-slate-700 mb-1"
              >
                Bujur (opsional)
              </label>
              <input
                id={`${formId}-longitude`}
                type="number"
                step="any"
                value={formLongitude}
                onChange={(e) => setFormLongitude(e.target.value)}
                placeholder="109.123456"
                className="w-full px-3 py-2 border-2 border-black rounded-lg bg-white text-xs font-bold font-mono text-black focus:bg-[#FFF385]"
              />
            </div>
          </div>

          {/* Status Aktif */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id={`${formId}-active`}
              checked={formActive}
              onChange={(e) => setFormActive(e.target.checked)}
              className="h-4 w-4 rounded border-2 border-black text-black cursor-pointer"
            />
            <label htmlFor={`${formId}-active`} className="text-xs font-black uppercase text-black cursor-pointer">
              Perangkat aktif (ikut sinkronisasi otomatis)
            </label>
          </div>
        </form>
      </NeoModal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deletingDevice)}
        onClose={() => {
          if (!isDeleting) setDeletingDevice(null);
        }}
        title="Hapus perangkat TMAT"
        message={
          deletingDevice
            ? `Hapus perangkat ${deletingDevice.deviceName} (ID: ${deletingDevice.deviceId})? Perangkat ini akan hilang dari daftar dan tidak bisa dikembalikan.`
            : ""
        }
        confirmLabel="Hapus perangkat"
        confirmVariant="danger"
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
