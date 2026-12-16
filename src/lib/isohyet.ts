export type MapStation = {
  stationId: string;
  companyCode: string;
  estComplete: string;
  estAlias?: string | null;
  location?: string | null;
  latitude: number;
  longitude: number;
  rainfallMm: number;
};

// BMKG Rainfall Classification & Color Mapping
export const BMKG_LEVELS = [
  { min: 0, max: 0.5, label: "Berawan atau 0 mm", color: "#E2E8F0", text: "#475569", desc: "Tidak ada hujan" },
  { min: 0.5, max: 20, label: "0,5 sampai 20 mm", color: "#22C55E", text: "#000000", desc: "Hujan ringan" },
  { min: 20, max: 50, label: "20 sampai 50 mm", color: "#FACC15", text: "#000000", desc: "Hujan sedang" },
  { min: 50, max: 100, label: "50 sampai 100 mm", color: "#FB923C", text: "#000000", desc: "Hujan lebat" },
  { min: 100, max: 150, label: "100 sampai 150 mm", color: "#DC2626", text: "#FFFFFF", desc: "Hujan sangat lebat" },
  { min: 150, max: 9999, label: "Di atas 150 mm", color: "#7E22CE", text: "#FFFFFF", desc: "Hujan ekstrem" },
];

export function getBmkgCategory(rainfallMm: number) {
  if (rainfallMm < 0.5) return BMKG_LEVELS[0];
  if (rainfallMm < 20) return BMKG_LEVELS[1];
  if (rainfallMm < 50) return BMKG_LEVELS[2];
  if (rainfallMm < 100) return BMKG_LEVELS[3];
  if (rainfallMm < 150) return BMKG_LEVELS[4];
  return BMKG_LEVELS[5];
}
