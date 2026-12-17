// Spesifikasi OpenAPI 3.0 untuk seluruh endpoint REST API IoT Portal

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export interface OpenApiParameter {
  name: string;
  in: "path" | "query";
  required?: boolean;
  schema: {
    type: string;
    format?: string;
    default?: string | number | boolean;
    enum?: Array<string | number>;
    minimum?: number;
    maximum?: number;
    example?: unknown;
  };
  description?: string;
}

export interface OpenApiSchema {
  type?: string;
  format?: string;
  description?: string;
  default?: unknown;
  example?: unknown;
  enum?: Array<string | number>;
  required?: string[];
  minItems?: number;
  minimum?: number;
  maximum?: number;
  items?: OpenApiSchema;
  properties?: Record<string, OpenApiSchema>;
}

export interface OpenApiMediaContent {
  schema?: OpenApiSchema;
  example?: unknown;
}

export interface OpenApiResponse {
  description: string;
  content?: {
    "application/json"?: OpenApiMediaContent;
  };
}

export interface OpenApiOperation {
  tags: string[];
  summary: string;
  description?: string;
  operationId: string;
  parameters?: OpenApiParameter[];
  requestBody?: {
    required?: boolean;
    content: {
      "application/json": OpenApiMediaContent;
    };
  };
  responses: Record<string, OpenApiResponse>;
}

export interface OpenApiTag {
  name: string;
  description: string;
}

export interface OpenApiSpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
    contact?: {
      name: string;
    };
  };
  servers: Array<{
    url: string;
    description: string;
  }>;
  tags: OpenApiTag[];
  paths: Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>;
}

export const openApiSpec: OpenApiSpec = {
  openapi: "3.0.0",
  info: {
    title: "API IoT Portal",
    version: "1.0.0",
    description:
      "Referensi endpoint REST API untuk data curah hujan, tinggi muka air tanah (TMAT), peta batas GeoJSON, dan laporan IoT. Semua endpoint mengirim dan menerima JSON tanpa autentikasi.",
    contact: {
      name: "IoT Portal",
    },
  },
  servers: [
    {
      url: "",
      description: "Domain aktif saat ini (path relatif)",
    },
  ],
  tags: [
    {
      name: "Perusahaan",
      description: "Daftar perusahaan aktif, estate, dan batas wilayah GeoJSON",
    },
    {
      name: "Stasiun",
      description: "Stasiun hujan (ombrometer) beserta lokasi koordinat",
    },
    {
      name: "Curah hujan",
      description: "Data curah hujan harian, matriks harian, dan ringkasan mingguan GIS",
    },
    {
      name: "TMAT",
      description: "Perangkat sensor tinggi muka air tanah, data per jam, dan sinkronisasi",
    },
    {
      name: "Laporan",
      description: "Laporan IoT mingguan yang menggabungkan CH dan TMAT per blok",
    },
    {
      name: "Sinkronisasi",
      description: "Tarik dan pantau riwayat sinkronisasi data curah hujan dari sumber luar",
    },
    {
      name: "Sistem",
      description: "Pemeriksaan koneksi database dan ringkasan status data terbaru",
    },
  ],
  paths: {
    "/api/companies": {
      get: {
        tags: ["Perusahaan"],
        summary: "Daftar semua perusahaan aktif",
        description:
          "Mengambil daftar perusahaan aktif beserta estate, jumlah stasiun hujan aktif, dan status batas GeoJSON.",
        operationId: "getCompanies",
        responses: {
          "200": {
            description: "Daftar perusahaan berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", format: "uuid" },
                          company_code: { type: "string", example: "PT.THIP" },
                          company_name: {
                            type: "string",
                            example: "PT Tanjung Harapan Inti Permai",
                          },
                          region: { type: "string", example: "THIP Regions 1-2" },
                          active: { type: "boolean" },
                          hasBoundary: { type: "boolean" },
                          estate_count: { type: "integer", example: 5 },
                          station_count: { type: "integer", example: 34 },
                          estates: {
                            type: "array",
                            items: {
                              type: "object",
                              properties: {
                                id: { type: "string", format: "uuid" },
                                estCode: { type: "string", example: "TH1" },
                                estAlias: { type: "string", example: "THIP-1" },
                                estComplete: { type: "string", example: "Estate 1" },
                                wilayah: { type: "string", example: "Wilayah 1" },
                                displayOrder: { type: "integer", example: 1 },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
                example: {
                  data: [
                    {
                      id: "uuid-perusahaan",
                      company_code: "PT.THIP",
                      company_name: "PT Tanjung Harapan Inti Permai",
                      region: "THIP Regions 1-2",
                      active: true,
                      hasBoundary: true,
                      estate_count: 5,
                      station_count: 34,
                      estates: [
                        {
                          id: "uuid-estate",
                          estCode: "TH1",
                          estAlias: "THIP-1",
                          estComplete: "Estate 1",
                          wilayah: "Wilayah 1",
                          displayOrder: 1,
                        },
                      ],
                    },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/companies/{code}/boundary": {
      get: {
        tags: ["Perusahaan"],
        summary: "Ambil batas GeoJSON perusahaan",
        description:
          "Mengambil poligon batas wilayah perusahaan dalam format GeoJSON berdasarkan kode perusahaan.",
        operationId: "getCompanyBoundary",
        parameters: [
          {
            name: "code",
            in: "path",
            required: true,
            schema: { type: "string", example: "PT.THIP" },
            description: "Kode perusahaan, misalnya PT.THIP.",
          },
        ],
        responses: {
          "200": {
            description: "Data batas GeoJSON perusahaan berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        companyCode: { type: "string", example: "PT.THIP" },
                        companyName: { type: "string" },
                        boundaryGeojson: {
                          type: "string",
                          description: "String JSON berisi FeatureCollection GeoJSON.",
                        },
                      },
                    },
                  },
                },
                example: {
                  data: {
                    id: "uuid-perusahaan",
                    companyCode: "PT.THIP",
                    companyName: "PT Tanjung Harapan Inti Permai",
                    boundaryGeojson: "{\"type\":\"FeatureCollection\",\"features\":[]}",
                  },
                },
              },
            },
          },
          "404": { description: "Perusahaan tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      post: {
        tags: ["Perusahaan"],
        summary: "Simpan atau perbarui batas GeoJSON perusahaan",
        description:
          "Memvalidasi dan menyimpan batas wilayah GeoJSON untuk perusahaan tertentu. Koordinat EPSG:3857 otomatis dikonversi ke WGS84.",
        operationId: "saveCompanyBoundary",
        parameters: [
          {
            name: "code",
            in: "path",
            required: true,
            schema: { type: "string", example: "PT.THIP" },
            description: "Kode perusahaan, misalnya PT.THIP.",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["geojson"],
                properties: {
                  geojson: {
                    type: "object",
                    description: "Objek FeatureCollection atau Feature GeoJSON yang valid.",
                  },
                },
              },
              example: {
                geojson: {
                  type: "FeatureCollection",
                  features: [
                    {
                      type: "Feature",
                      geometry: {
                        type: "Polygon",
                        coordinates: [[[103.1, -0.3], [103.2, -0.3], [103.2, -0.4], [103.1, -0.3]]],
                      },
                      properties: { company_code: "PT.THIP" },
                    },
                  ],
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Batas GeoJSON berhasil disimpan.",
            content: {
              "application/json": {
                example: {
                  success: true,
                  message: "Batas GeoJSON untuk PT.THIP sudah disimpan.",
                  data: {
                    id: "uuid-perusahaan",
                    companyCode: "PT.THIP",
                    companyName: "PT Tanjung Harapan Inti Permai",
                    hasBoundary: true,
                    featureCount: 1,
                    geometryTypes: ["Polygon"],
                    isReprojected: false,
                  },
                },
              },
            },
          },
          "400": { description: "Data GeoJSON kosong atau formatnya tidak valid." },
          "404": { description: "Perusahaan tidak ditemukan di database." },
        },
      },
      delete: {
        tags: ["Perusahaan"],
        summary: "Hapus batas GeoJSON perusahaan",
        description: "Mengosongkan data batas wilayah GeoJSON untuk perusahaan tertentu.",
        operationId: "deleteCompanyBoundary",
        parameters: [
          {
            name: "code",
            in: "path",
            required: true,
            schema: { type: "string", example: "PT.THIP" },
            description: "Kode perusahaan, misalnya PT.THIP.",
          },
        ],
        responses: {
          "200": {
            description: "Batas GeoJSON sudah dihapus.",
            content: {
              "application/json": {
                example: {
                  success: true,
                  message: "Batas GeoJSON untuk PT.THIP sudah dihapus.",
                },
              },
            },
          },
          "404": { description: "Perusahaan tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/stations": {
      get: {
        tags: ["Stasiun"],
        summary: "Daftar semua stasiun hujan",
        description:
          "Mengambil seluruh stasiun hujan (ombrometer) beserta perusahaan, estate, koordinat, dan status aktif.",
        operationId: "getStations",
        responses: {
          "200": {
            description: "Daftar stasiun berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", format: "uuid" },
                          stationId: { type: "string", example: "TH1-001" },
                          companyId: { type: "string", format: "uuid" },
                          companyCode: { type: "string", example: "PT.THIP" },
                          companyName: { type: "string" },
                          estateId: { type: "string", format: "uuid" },
                          estCode: { type: "string", example: "TH1" },
                          estAlias: { type: "string", example: "THIP-1" },
                          estComplete: { type: "string", example: "Estate 1" },
                          displayOrder: { type: "integer", example: 1 },
                          location: { type: "string", example: "Blok A1" },
                          latitude: { type: "string", example: "-0.3123400" },
                          longitude: { type: "string", example: "103.4567800" },
                          active: { type: "boolean" },
                          lastSeenAt: { type: "string", format: "date-time" },
                        },
                      },
                    },
                  },
                },
                example: {
                  data: [
                    {
                      id: "uuid-stasiun",
                      stationId: "TH1-001",
                      companyCode: "PT.THIP",
                      companyName: "PT Tanjung Harapan Inti Permai",
                      estCode: "TH1",
                      estAlias: "THIP-1",
                      estComplete: "Estate 1",
                      displayOrder: 1,
                      location: "Blok A1",
                      latitude: "-0.3123400",
                      longitude: "103.4567800",
                      active: true,
                      lastSeenAt: "2026-09-28T10:00:00Z",
                    },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/stations/{id}": {
      patch: {
        tags: ["Stasiun"],
        summary: "Perbarui koordinat dan lokasi stasiun hujan",
        description:
          "Memperbarui garis lintang (latitude), garis bujur (longitude), dan nama lokasi stasiun hujan berdasarkan ID unik stasiun.",
        operationId: "updateStationById",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "ID unik (UUID) stasiun hujan.",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  latitude: {
                    type: "number",
                    minimum: -90,
                    maximum: 90,
                    example: -0.31234,
                    description: "Garis lintang antara -90 hingga 90 (kosongkan untuk menghapus koordinat).",
                  },
                  longitude: {
                    type: "number",
                    minimum: -180,
                    maximum: 180,
                    example: 103.45678,
                    description: "Garis bujur antara -180 hingga 180 (kosongkan untuk menghapus koordinat).",
                  },
                  location: {
                    type: "string",
                    example: "Blok A1",
                    description: "Nama blok atau afdeling lokasi stasiun.",
                  },
                },
              },
              example: {
                latitude: -0.31234,
                longitude: 103.45678,
                location: "Blok A1",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Koordinat stasiun sudah diperbarui.",
            content: {
              "application/json": {
                example: {
                  success: true,
                  message: "Koordinat stasiun sudah diperbarui.",
                  data: {
                    id: "uuid-stasiun",
                    stationId: "TH1-001",
                    location: "Blok A1",
                    latitude: "-0.3123400",
                    longitude: "103.4567800",
                    updatedAt: "2026-09-28T10:05:00Z",
                  },
                },
              },
            },
          },
          "400": { description: "ID stasiun kosong atau angka koordinat di luar batas." },
          "404": { description: "Stasiun tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/rainfall/daily": {
      get: {
        tags: ["Curah hujan"],
        summary: "Data curah hujan harian",
        description:
          "Mengambil catatan curah hujan harian per stasiun dengan filter dan pembagian halaman. Maksimal 10.000 baris per permintaan.",
        operationId: "getRainfallDaily",
        parameters: [
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-01" },
            description: "Tanggal mulai (format YYYY-MM-DD).",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-30" },
            description: "Tanggal akhir (format YYYY-MM-DD).",
          },
          {
            name: "companyCode",
            in: "query",
            schema: { type: "string", example: "PT.THIP" },
            description: "Filter berdasarkan kode perusahaan.",
          },
          {
            name: "estCode",
            in: "query",
            schema: { type: "string", example: "TH1" },
            description: "Filter berdasarkan kode atau alias estate.",
          },
          {
            name: "stationId",
            in: "query",
            schema: { type: "string", example: "TH1-001" },
            description: "Filter berdasarkan kode stasiun.",
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 5000, maximum: 10000 },
            description: "Jumlah baris per halaman (maksimal 10.000).",
          },
          {
            name: "offset",
            in: "query",
            schema: { type: "integer", default: 0 },
            description: "Jumlah baris yang dilewati dari awal.",
          },
        ],
        responses: {
          "200": {
            description: "Data curah hujan harian berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", format: "uuid" },
                          rainDate: { type: "string", format: "date" },
                          companyCode: { type: "string" },
                          companyName: { type: "string" },
                          estCode: { type: "string" },
                          estAlias: { type: "string" },
                          stationId: { type: "string" },
                          location: { type: "string" },
                          latitude: { type: "number" },
                          longitude: { type: "number" },
                          rainfallMm: { type: "number" },
                          sourceMtd: { type: "number" },
                        },
                      },
                    },
                    meta: {
                      type: "object",
                      properties: {
                        startDate: { type: "string" },
                        endDate: { type: "string" },
                        total: { type: "integer" },
                        limit: { type: "integer" },
                        offset: { type: "integer" },
                      },
                    },
                  },
                },
                example: {
                  data: [
                    {
                      id: "uuid-data",
                      rainDate: "2026-09-28",
                      companyCode: "PT.THIP",
                      companyName: "PT Tanjung Harapan Inti Permai",
                      estCode: "TH1",
                      estAlias: "THIP-1",
                      stationId: "TH1-001",
                      location: "Blok A1",
                      latitude: -0.31234,
                      longitude: 103.45678,
                      rainfallMm: 12.5,
                      sourceMtd: 125.0,
                    },
                  ],
                  meta: {
                    startDate: "2026-09-01",
                    endDate: "2026-09-30",
                    total: 1234,
                    limit: 5000,
                    offset: 0,
                  },
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/rainfall/daily-matrix": {
      get: {
        tags: ["Curah hujan"],
        summary: "Matriks curah hujan harian per estate",
        description:
          "Mengambil matriks curah hujan harian per estate dan grup minggu GIS sesuai rentang tanggal. Parameter startDate dan endDate wajib diisi.",
        operationId: "getRainfallDailyMatrix",
        parameters: [
          {
            name: "startDate",
            in: "query",
            required: true,
            schema: { type: "string", format: "date", example: "2026-09-01" },
            description: "Tanggal mulai (format YYYY-MM-DD, wajib diisi).",
          },
          {
            name: "endDate",
            in: "query",
            required: true,
            schema: { type: "string", format: "date", example: "2026-09-30" },
            description: "Tanggal akhir (format YYYY-MM-DD, wajib diisi).",
          },
          {
            name: "companyCode",
            in: "query",
            schema: { type: "string", example: "PT.THIP" },
            description: "Filter per perusahaan (opsional).",
          },
          {
            name: "estCode",
            in: "query",
            schema: { type: "string", example: "TH1" },
            description: "Filter per estate (opsional).",
          },
          {
            name: "stationId",
            in: "query",
            schema: { type: "string", example: "TH1-001" },
            description: "Filter per stasiun hujan (opsional).",
          },
        ],
        responses: {
          "200": {
            description: "Data matriks harian berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    dates: { type: "array", items: { type: "object" } },
                    monthGroups: { type: "array", items: { type: "object" } },
                    weekGroups: { type: "array", items: { type: "object" } },
                    companies: { type: "array", items: { type: "object" } },
                  },
                },
                example: {
                  dates: [
                    {
                      date: "2026-09-01",
                      day: "01",
                      monthName: "September",
                      year: 2026,
                      gisWeekId: 521,
                      weekShortName: "Sep W1",
                      isEndOfWeek: false,
                    },
                  ],
                  monthGroups: [
                    { monthName: "September", year: 2026, colSpan: 30 },
                  ],
                  weekGroups: [
                    {
                      gisWeekId: 521,
                      weekShortName: "Sep W1",
                      startDate: "2026-09-01",
                      endDate: "2026-09-07",
                      colSpan: 7,
                    },
                  ],
                  companies: [
                    {
                      companyCode: "PT.THIP",
                      companyName: "PT Tanjung Harapan Inti Permai",
                      estates: [
                        {
                          estCode: "TH1",
                          dailyValues: { "2026-09-01": 5, "2026-09-02": 0 },
                          totalMm: 75,
                        },
                      ],
                      ch: { dailyValues: { "2026-09-01": 4 }, total: 60 },
                      hh: { dailyValues: { "2026-09-01": 1 }, total: 15 },
                    },
                  ],
                },
              },
            },
          },
          "400": { description: "Parameter startDate atau endDate belum diisi, atau urutannya terbalik." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/rainfall/weekly": {
      get: {
        tags: ["Curah hujan"],
        summary: "Data curah hujan mingguan per stasiun",
        description:
          "Mengambil agregasi curah hujan mingguan per stasiun sesuai kalender minggu GIS.",
        operationId: "getRainfallWeekly",
        parameters: [
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-01" },
            description: "Filter tanggal mulai minggu GIS.",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-30" },
            description: "Filter tanggal akhir minggu GIS.",
          },
          {
            name: "companyCode",
            in: "query",
            schema: { type: "string", example: "PT.THIP" },
            description: "Filter per perusahaan.",
          },
          {
            name: "estCode",
            in: "query",
            schema: { type: "string", example: "TH1" },
            description: "Filter per kode atau alias estate.",
          },
          {
            name: "stationId",
            in: "query",
            schema: { type: "string", example: "TH1-001" },
            description: "Filter per kode stasiun.",
          },
          {
            name: "gisWeekId",
            in: "query",
            schema: { type: "integer", example: 521 },
            description: "Filter berdasarkan ID minggu GIS.",
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 1000, maximum: 5000 },
            description: "Jumlah baris maksimal per halaman (bawaan 1.000, maksimal 5.000).",
          },
          {
            name: "offset",
            in: "query",
            schema: { type: "integer", default: 0 },
            description: "Jumlah baris yang dilewati dari awal.",
          },
        ],
        responses: {
          "200": {
            description: "Data curah hujan mingguan berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { type: "array", items: { type: "object" } },
                    meta: { type: "object" },
                  },
                },
                example: {
                  data: [
                    {
                      gisWeekId: 521,
                      year: 2026,
                      month: 9,
                      week: 1,
                      weekName: "Sep 2026, W1",
                      formattedName: "Sep 2026, W1",
                      startDate: "2026-09-01",
                      endDate: "2026-09-07",
                      companyCode: "PT.THIP",
                      stationId: "TH1-001",
                      rainfallMm: 45.5,
                      observedDays: 7,
                      rainyDays: 3,
                    },
                  ],
                  meta: {
                    total: 500,
                    limit: 1000,
                    offset: 0,
                  },
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/rainfall/station-weekly": {
      get: {
        tags: ["Curah hujan"],
        summary: "Matriks mingguan per stasiun (N minggu terakhir)",
        description:
          "Mengambil matriks curah hujan mingguan per stasiun untuk 4, 8, atau 12 minggu GIS terakhir dari data terbaru.",
        operationId: "getRainfallStationWeekly",
        parameters: [
          {
            name: "weeks",
            in: "query",
            schema: { type: "integer", enum: [4, 8, 12], default: 4 },
            description: "Jumlah minggu yang ditampilkan (4, 8, atau 12).",
          },
          {
            name: "company",
            in: "query",
            schema: { type: "string", example: "PT.THIP" },
            description: "Filter per perusahaan (kode perusahaan atau ID).",
          },
          {
            name: "estate",
            in: "query",
            schema: { type: "string", example: "TH1" },
            description: "Filter per estate (kode, alias, atau ID).",
          },
        ],
        responses: {
          "200": {
            description: "Matriks mingguan per stasiun berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    meta: { type: "object" },
                    weeks: { type: "array", items: { type: "object" } },
                    stations: { type: "array", items: { type: "object" } },
                  },
                },
                example: {
                  meta: {
                    weeksCount: 4,
                    startWeekId: 518,
                    latestWeekId: 521,
                    latestWeekName: "Sep 2026, W4",
                  },
                  weeks: [
                    {
                      gisWeekId: 518,
                      weekName: "Sep 2026, W1",
                      formattedName: "Sep 2026, W1",
                      startDate: "2026-09-01",
                      endDate: "2026-09-07",
                      isThisWeek: false,
                    },
                  ],
                  stations: [
                    {
                      stationId: "TH1-001",
                      companyCode: "PT.THIP",
                      estCode: "TH1",
                      weeklyStats: {
                        "518": { totalMm: 45.5, rainyDays: 3 },
                        "521": { totalMm: 12.0, rainyDays: 1 },
                      },
                    },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/rainfall/company-weekly": {
      get: {
        tags: ["Curah hujan"],
        summary: "Matriks mingguan per perusahaan (N minggu terakhir)",
        description:
          "Mengambil ringkasan curah hujan mingguan per perusahaan untuk 4, 8, atau 12 minggu GIS terakhir.",
        operationId: "getRainfallCompanyWeekly",
        parameters: [
          {
            name: "weeks",
            in: "query",
            schema: { type: "integer", enum: [4, 8, 12], default: 4 },
            description: "Jumlah minggu yang ditampilkan (4, 8, atau 12).",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-28" },
            description:
              "Tanggal acuan minggu akhir (opsional, bawaan memakai minggu terbaru yang memiliki data).",
          },
        ],
        responses: {
          "200": {
            description: "Matriks mingguan per perusahaan berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    meta: { type: "object" },
                    weeks: { type: "array", items: { type: "object" } },
                    companies: { type: "array", items: { type: "object" } },
                  },
                },
                example: {
                  meta: {
                    weeksCount: 4,
                    startWeekId: 518,
                    latestWeekId: 521,
                    latestWeekName: "Sep 2026, W4",
                  },
                  weeks: [
                    {
                      gisWeekId: 521,
                      weekName: "Sep 2026, W4",
                      formattedName: "Sep 2026, W4",
                      startDate: "2026-09-22",
                      endDate: "2026-09-28",
                      isThisWeek: true,
                    },
                  ],
                  companies: [
                    {
                      companyCode: "PT.THIP",
                      companyName: "PT Tanjung Harapan Inti Permai",
                      stationCount: 34,
                      weeklyStats: {
                        "521": {
                          totalMm: 1540.5,
                          rainyDays: 4,
                          avgMm: 45.3,
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/rainfall/summary": {
      get: {
        tags: ["Curah hujan"],
        summary: "Ringkasan statistik curah hujan",
        description:
          "Mengambil total curah hujan, rata-rata harian, jumlah hari hujan, total catatan, jumlah stasiun aktif, dan minggu GIS terbaru.",
        operationId: "getRainfallSummary",
        parameters: [
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-01" },
            description: "Filter tanggal mulai (YYYY-MM-DD).",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-30" },
            description: "Filter tanggal akhir (YYYY-MM-DD).",
          },
          {
            name: "companyCode",
            in: "query",
            schema: { type: "string", example: "PT.THIP" },
            description: "Filter per perusahaan.",
          },
          {
            name: "estCode",
            in: "query",
            schema: { type: "string", example: "TH1" },
            description: "Filter per estate.",
          },
          {
            name: "stationId",
            in: "query",
            schema: { type: "string", example: "TH1-001" },
            description: "Filter per stasiun.",
          },
        ],
        responses: {
          "200": {
            description: "Ringkasan statistik berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    totalRainfall: { type: "number" },
                    averageDaily: { type: "number" },
                    rainyDays: { type: "integer" },
                    totalRecords: { type: "integer" },
                    stationCount: { type: "integer" },
                    latestObservedDate: { type: "string", format: "date" },
                    latestWeekName: { type: "string" },
                    latestWeekRainfall: { type: "number" },
                  },
                },
                example: {
                  totalRainfall: 4560.5,
                  averageDaily: 8.2,
                  rainyDays: 18,
                  totalRecords: 555,
                  stationCount: 34,
                  latestObservedDate: "2026-09-28",
                  latestWeekName: "Sep 2026, W4",
                  latestWeekRainfall: 1540.5,
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/tmat/devices": {
      get: {
        tags: ["TMAT"],
        summary: "Daftar semua perangkat TMAT",
        description:
          "Mengambil daftar perangkat sensor TMAT beserta pembacaan terakhir (tanggal, jam, nilai TMAT, baterai, sinyal, dan curah hujan).",
        operationId: "getTmatDevices",
        responses: {
          "200": {
            description: "Daftar perangkat TMAT berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", format: "uuid" },
                          companyCode: { type: "string" },
                          deviceId: { type: "string" },
                          deviceName: { type: "string" },
                          estate: { type: "string" },
                          block: { type: "string" },
                          latitude: { type: "string" },
                          longitude: { type: "string" },
                          active: { type: "boolean" },
                          latestDate: { type: "string", format: "date" },
                          latestHour: { type: "integer" },
                          latestTmat: { type: "number" },
                          latestBattery: { type: "number" },
                          latestSignal: { type: "number" },
                          latestCh: { type: "number" },
                        },
                      },
                    },
                  },
                },
                example: {
                  data: [
                    {
                      id: "uuid-perangkat",
                      companyCode: "PT.THIP",
                      deviceId: "1001",
                      deviceName: "TMAT-TH1-A1",
                      estate: "TH1",
                      block: "A1",
                      latitude: "-0.31234",
                      longitude: "103.45678",
                      active: true,
                      firstSeenAt: "2026-01-01T00:00:00Z",
                      lastSeenAt: "2026-09-28T10:00:00Z",
                      latestDate: "2026-09-28",
                      latestHour: 10,
                      latestTmat: 65.5,
                      latestBattery: 3.7,
                      latestSignal: -75,
                      latestCh: 0.0,
                    },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      post: {
        tags: ["TMAT"],
        summary: "Tambah perangkat TMAT baru",
        description: "Mendaftarkan perangkat sensor TMAT baru ke database.",
        operationId: "createTmatDevice",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: [
                  "companyCode",
                  "deviceId",
                  "deviceName",
                  "estate",
                  "block",
                ],
                properties: {
                  companyCode: { type: "string", example: "PT.THIP" },
                  deviceId: { type: "string", example: "1001" },
                  deviceName: { type: "string", example: "TMAT-TH1-A1" },
                  estate: { type: "string", example: "TH1" },
                  block: { type: "string", example: "A1" },
                  latitude: { type: "number", example: -0.31234 },
                  longitude: { type: "number", example: 103.45678 },
                  active: { type: "boolean", default: true },
                },
              },
              example: {
                companyCode: "PT.THIP",
                deviceId: "1001",
                deviceName: "TMAT-TH1-A1",
                estate: "TH1",
                block: "A1",
                latitude: -0.31234,
                longitude: 103.45678,
                active: true,
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Perangkat sudah ditambahkan.",
            content: {
              "application/json": {
                example: {
                  data: {
                    id: "uuid-perangkat-baru",
                    companyCode: "PT.THIP",
                    deviceId: "1001",
                    deviceName: "TMAT-TH1-A1",
                    estate: "TH1",
                    block: "A1",
                    active: true,
                  },
                },
              },
            },
          },
          "400": { description: "Isian wajib perangkat belum lengkap." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/tmat/devices/{id}": {
      put: {
        tags: ["TMAT"],
        summary: "Perbarui data perangkat TMAT",
        description:
          "Memperbarui identitas, estate, blok, koordinat, atau status aktif perangkat TMAT berdasarkan ID unik.",
        operationId: "updateTmatDevice",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "ID unik (UUID) perangkat TMAT.",
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  companyCode: { type: "string", example: "PT.THIP" },
                  deviceId: { type: "string", example: "1001" },
                  deviceName: { type: "string", example: "TMAT-TH1-A1" },
                  estate: { type: "string", example: "TH1" },
                  block: { type: "string", example: "A1" },
                  latitude: { type: "number", example: -0.31234 },
                  longitude: { type: "number", example: 103.45678 },
                  active: { type: "boolean", example: true },
                },
              },
              example: {
                deviceName: "TMAT-TH1-A1",
                latitude: -0.31234,
                longitude: 103.45678,
                active: true,
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Data perangkat TMAT sudah diperbarui.",
            content: {
              "application/json": {
                example: {
                  data: {
                    id: "uuid-perangkat",
                    companyCode: "PT.THIP",
                    deviceId: "1001",
                    deviceName: "TMAT-TH1-A1",
                    estate: "TH1",
                    block: "A1",
                    active: true,
                  },
                },
              },
            },
          },
          "404": { description: "Perangkat tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      delete: {
        tags: ["TMAT"],
        summary: "Hapus perangkat TMAT",
        description: "Menghapus perangkat TMAT dari database berdasarkan ID unik.",
        operationId: "deleteTmatDevice",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "ID unik (UUID) perangkat TMAT.",
          },
        ],
        responses: {
          "200": {
            description: "Perangkat sudah dihapus.",
            content: {
              "application/json": {
                example: { message: "Perangkat sudah dihapus." },
              },
            },
          },
          "404": { description: "Perangkat tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/tmat/data": {
      get: {
        tags: ["TMAT"],
        summary: "Data TMAT per jam untuk satu perangkat",
        description:
          "Mengambil data pembacaan per jam sensor TMAT beserta statistik rata-rata, muka air tertinggi, dan terendah. Parameter deviceId wajib diisi. Bawaannya menampilkan 30 hari terakhir.",
        operationId: "getTmatData",
        parameters: [
          {
            name: "deviceId",
            in: "query",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "ID unik (UUID) perangkat TMAT (wajib diisi).",
          },
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-01" },
            description: "Tanggal mulai (opsional, bawaan 30 hari terakhir).",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-30" },
            description: "Tanggal akhir (opsional).",
          },
        ],
        responses: {
          "200": {
            description: "Data pembacaan TMAT dan statistik berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    device: { type: "object" },
                    stats: {
                      type: "object",
                      properties: {
                        totalRecords: { type: "integer" },
                        validRecords: { type: "integer" },
                        avgTmat: { type: "number" },
                        maxTmat: { type: "number" },
                        minTmat: { type: "number" },
                      },
                    },
                    records: { type: "array", items: { type: "object" } },
                  },
                },
                example: {
                  device: {
                    id: "uuid-perangkat",
                    companyCode: "PT.THIP",
                    deviceId: "1001",
                    deviceName: "TMAT-TH1-A1",
                    estate: "TH1",
                    block: "A1",
                    active: true,
                    lastSeenAt: "2026-09-28T10:00:00Z",
                  },
                  stats: {
                    totalRecords: 720,
                    validRecords: 715,
                    avgTmat: 62.5,
                    maxTmat: 45.0,
                    minTmat: 95.0,
                  },
                  records: [
                    {
                      id: "uuid-baris",
                      recordDate: "2026-09-28",
                      recordHour: 10,
                      tmatValue: 62.5,
                      battery: 3.7,
                      signal: -75,
                      chRainfall: 0.0,
                    },
                  ],
                },
              },
            },
          },
          "400": { description: "Parameter deviceId belum diisi." },
          "404": { description: "Perangkat tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/tmat/sync": {
      get: {
        tags: ["TMAT"],
        summary: "Status sinkronisasi TMAT",
        description:
          "Mengambil 10 riwayat sinkronisasi TMAT terbaru dan ringkasan jumlah baris data TMAT di database.",
        operationId: "getTmatSyncStatus",
        responses: {
          "200": {
            description: "Status sinkronisasi TMAT berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: { type: "array", items: { type: "object" } },
                    summary: {
                      type: "object",
                      properties: {
                        totalHourlyRecords: { type: "integer" },
                        activeDevicesCount: { type: "integer" },
                        latestDate: { type: "string", format: "date" },
                        latestHour: { type: "integer" },
                      },
                    },
                  },
                },
                example: {
                  data: [
                    {
                      id: "uuid-riwayat",
                      status: "completed",
                      startedAt: "2026-09-28T08:00:00Z",
                      finishedAt: "2026-09-28T08:15:00Z",
                      deviceCount: 94,
                    },
                  ],
                  summary: {
                    totalHourlyRecords: 250000,
                    activeDevicesCount: 94,
                    latestDate: "2026-09-28",
                    latestHour: 10,
                  },
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      post: {
        tags: ["TMAT"],
        summary: "Jalankan sinkronisasi TMAT",
        description:
          "Menarik data TMAT per jam dari sumber webservice eksternal secara langsung di server hingga selesai.",
        operationId: "triggerTmatSync",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  startDate: {
                    type: "string",
                    format: "date",
                    example: "2026-09-01",
                    description: "Tanggal mulai (bawaan awal tahun berjalan).",
                  },
                  endDate: {
                    type: "string",
                    format: "date",
                    example: "2026-09-28",
                    description: "Tanggal akhir (bawaan hari ini).",
                  },
                  deviceIds: {
                    type: "array",
                    items: { type: "string", format: "uuid" },
                    description: "Kosongkan untuk menarik semua perangkat aktif.",
                  },
                  companyCodes: {
                    type: "array",
                    items: { type: "string" },
                    example: ["PT.THIP"],
                    description: "Daftar kode perusahaan (opsional).",
                  },
                },
              },
              example: {
                startDate: "2026-09-01",
                endDate: "2026-09-28",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Sinkronisasi TMAT selesai dijalankan.",
            content: {
              "application/json": {
                example: {
                  message: "Sinkronisasi TMAT selesai",
                  batchId: "uuid-riwayat",
                  status: "completed",
                  deviceCount: 94,
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/sync": {
      get: {
        tags: ["Sinkronisasi"],
        summary: "Daftar riwayat sinkronisasi curah hujan",
        description:
          "Mengambil 15 riwayat proses sinkronisasi curah hujan terbaru beserta jumlah baris yang masuk.",
        operationId: "getRainfallSyncHistory",
        responses: {
          "200": {
            description: "Daftar riwayat sinkronisasi berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", format: "uuid" },
                          status: { type: "string", example: "completed" },
                          requestedStartDate: { type: "string", format: "date" },
                          requestedEndDate: { type: "string", format: "date" },
                          startedAt: { type: "string", format: "date-time" },
                          finishedAt: { type: "string", format: "date-time" },
                          companyCount: { type: "integer" },
                          successCount: { type: "integer" },
                          failedCount: { type: "integer" },
                          totalRows: { type: "integer" },
                        },
                      },
                    },
                  },
                },
                example: {
                  data: [
                    {
                      id: "uuid-riwayat",
                      status: "completed",
                      requestedStartDate: "2026-09-01",
                      requestedEndDate: "2026-09-28",
                      startedAt: "2026-09-28T08:00:00Z",
                      finishedAt: "2026-09-28T08:01:12Z",
                      companyCount: 10,
                      successCount: 10,
                      failedCount: 0,
                      totalRows: 340,
                    },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      post: {
        tags: ["Sinkronisasi"],
        summary: "Jalankan sinkronisasi data curah hujan",
        description:
          "Menarik data curah hujan dari sumber luar ke database lokal sesuai rentang tanggal dan daftar perusahaan.",
        operationId: "syncRainfall",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["startDate", "endDate", "companyCodes"],
                properties: {
                  startDate: {
                    type: "string",
                    format: "date",
                    example: "2026-09-01",
                    description: "Tanggal mulai (YYYY-MM-DD).",
                  },
                  endDate: {
                    type: "string",
                    format: "date",
                    example: "2026-09-28",
                    description: "Tanggal akhir (YYYY-MM-DD).",
                  },
                  companyCodes: {
                    type: "array",
                    items: { type: "string" },
                    minItems: 1,
                    example: ["PT.THIP", "PT.RKB"],
                    description: "Daftar kode perusahaan yang akan disinkronkan.",
                  },
                  arsiran: {
                    type: "integer",
                    default: 7,
                    example: 7,
                    description: "Kode arsiran sumber data eksternal (bawaan 7).",
                  },
                },
              },
              example: {
                startDate: "2026-09-01",
                endDate: "2026-09-28",
                companyCodes: ["PT.THIP"],
                arsiran: 7,
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Sinkronisasi curah hujan selesai.",
            content: {
              "application/json": {
                example: {
                  message: "Sinkronisasi curah hujan selesai",
                  batchId: "uuid-riwayat",
                  status: "completed",
                  companies: 1,
                  successfulRequests: 1,
                  failedRequests: 0,
                  rowsUpserted: 340,
                  warnings: [],
                },
              },
            },
          },
          "400": { description: "Format data atau rentang tanggal tidak sesuai." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/sync/{batchId}": {
      get: {
        tags: ["Sinkronisasi"],
        summary: "Detail proses sinkronisasi curah hujan",
        description:
          "Memeriksa status dan daftar permintaan per perusahaan untuk satu proses sinkronisasi berdasarkan ID.",
        operationId: "getSyncBatchStatus",
        parameters: [
          {
            name: "batchId",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "ID unik proses sinkronisasi.",
          },
        ],
        responses: {
          "200": {
            description: "Detail proses sinkronisasi berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    batch: { type: "object" },
                    requests: { type: "array", items: { type: "object" } },
                  },
                },
                example: {
                  batch: {
                    id: "uuid-riwayat",
                    requestedStartDate: "2026-09-01",
                    requestedEndDate: "2026-09-28",
                    companyCount: 1,
                    successCount: 1,
                    failedCount: 0,
                    status: "completed",
                    startedAt: "2026-09-28T08:00:00Z",
                    finishedAt: "2026-09-28T08:01:12Z",
                  },
                  requests: [
                    {
                      id: "uuid-req",
                      companyCode: "PT.THIP",
                      endingDate: "2026-09-28",
                      arsiran: 7,
                      status: "completed",
                      httpStatus: 200,
                      rowsReceived: 340,
                    },
                  ],
                },
              },
            },
          },
          "404": { description: "Proses sinkronisasi tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/report/iot": {
      get: {
        tags: ["Laporan"],
        summary: "Laporan IoT (CH dan TMAT per blok)",
        description:
          "Mengambil laporan mingguan IoT yang menggabungkan curah hujan (CH) dan TMAT per blok beserta selisih mingguannya.",
        operationId: "getIotReport",
        parameters: [
          {
            name: "companyCode",
            in: "query",
            schema: { type: "string", example: "PT.THIP" },
            description: "Kode perusahaan (bawaan PT.THIP).",
          },
          {
            name: "weeksCount",
            in: "query",
            schema: { type: "integer", minimum: 4, maximum: 12, default: 4 },
            description: "Jumlah minggu yang ditampilkan (4 hingga 12).",
          },
          {
            name: "referenceDate",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-09-28" },
            description: "Tanggal acuan untuk menentukan minggu terakhir.",
          },
        ],
        responses: {
          "200": {
            description: "Data laporan IoT berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    companyCode: { type: "string" },
                    weeks: { type: "array", items: { type: "object" } },
                    blocks: { type: "array", items: { type: "object" } },
                    companies: { type: "array", items: { type: "object" } },
                  },
                },
                example: {
                  companyCode: "PT.THIP",
                  weeks: [
                    {
                      id: "uuid-minggu",
                      startDate: "2026-09-22",
                      endDate: "2026-09-28",
                      weekName: "Sep 2026, W4",
                      gisWeekId: 521,
                      tuesdayDate: "2026-09-23",
                    },
                  ],
                  blocks: [
                    {
                      id: "uuid-blok",
                      estate: "TH1",
                      block: "A1",
                      statusTanam: "Muda",
                      idl: "Sudah",
                      weeklyData: [
                        {
                          weekLabel: "W4",
                          ch: 45,
                          tmat: 65,
                          monthName: "Sep",
                        },
                      ],
                      selisihMingguan: {
                        diffVal: -5,
                        diffSymbol: "▲",
                        diffLabel: "▲ 5",
                        category: "normal",
                      },
                    },
                  ],
                  companies: [
                    { code: "PT.THIP", name: "PT Tanjung Harapan Inti Permai" },
                  ],
                },
              },
            },
          },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      post: {
        tags: ["Laporan"],
        summary: "Tambah blok ke laporan IoT",
        description: "Mendaftarkan blok baru ke daftar laporan IoT perusahaan.",
        operationId: "createIotReportBlock",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["companyCode", "estate", "block"],
                properties: {
                  companyCode: { type: "string", example: "PT.THIP" },
                  estate: { type: "string", example: "TH1" },
                  block: { type: "string", example: "A1" },
                  wilayah: { type: "integer", default: 1 },
                  statusTanam: {
                    type: "string",
                    example: "Muda",
                    enum: ["Muda", "TBM", "TM"],
                  },
                  idl: {
                    type: "string",
                    example: "Sudah",
                    enum: ["Sudah", "Belum"],
                  },
                  rainStationId: {
                    type: "string",
                    format: "uuid",
                    description: "ID unik stasiun hujan yang terhubung.",
                  },
                  tmatDeviceId: {
                    type: "string",
                    format: "uuid",
                    description: "ID unik perangkat TMAT yang terhubung.",
                  },
                  pic: { type: "string", example: "Petugas lapangan" },
                  rekomendasi: { type: "string" },
                  targetPlan: { type: "string" },
                  progressLastWeek: { type: "string", example: "50" },
                  progressThisWeek: { type: "string", example: "75" },
                },
              },
              example: {
                companyCode: "PT.THIP",
                estate: "TH1",
                block: "A1",
                wilayah: 1,
                statusTanam: "Muda",
                idl: "Sudah",
                pic: "Petugas lapangan",
                progressLastWeek: "50",
                progressThisWeek: "75",
              },
            },
          },
        },
        responses: {
          "201": { description: "Blok berhasil ditambahkan." },
          "400": { description: "Kode perusahaan, estate, atau blok belum diisi." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      put: {
        tags: ["Laporan"],
        summary: "Simpan perubahan blok laporan IoT",
        description:
          "Menyimpan perubahan pada satu atau beberapa blok laporan IoT sekaligus.",
        operationId: "updateIotReportBlocks",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["blocks"],
                properties: {
                  blocks: {
                    type: "array",
                    items: {
                      type: "object",
                      required: ["id"],
                      properties: {
                        id: { type: "string", format: "uuid" },
                        wilayah: { type: "integer" },
                        estate: { type: "string" },
                        block: { type: "string" },
                        statusTanam: { type: "string" },
                        idl: { type: "string" },
                        rainStationId: { type: "string", format: "uuid" },
                        tmatDeviceId: { type: "string", format: "uuid" },
                        progressLastWeek: { type: "string" },
                        progressThisWeek: { type: "string" },
                      },
                    },
                  },
                },
              },
              example: {
                blocks: [
                  {
                    id: "uuid-blok",
                    progressThisWeek: "75",
                    statusTanam: "TM",
                  },
                ],
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Perubahan blok sudah disimpan.",
            content: {
              "application/json": {
                example: {
                  message: "Perubahan sudah disimpan.",
                  count: 1,
                },
              },
            },
          },
          "400": { description: "Daftar blok tidak sesuai format." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
      delete: {
        tags: ["Laporan"],
        summary: "Hapus blok laporan IoT",
        description: "Menghapus satu blok dari laporan IoT berdasarkan ID.",
        operationId: "deleteIotReportBlock",
        parameters: [
          {
            name: "id",
            in: "query",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "ID unik blok yang akan dihapus.",
          },
        ],
        responses: {
          "200": {
            description: "Blok sudah dihapus.",
            content: {
              "application/json": {
                example: { message: "Blok sudah dihapus." },
              },
            },
          },
          "400": { description: "Parameter id belum disertakan." },
          "404": { description: "Blok tidak ditemukan." },
          "500": { description: "Terjadi gangguan pada server." },
        },
      },
    },

    "/api/report/iot-completeness": {
      get: {
        tags: ["Laporan"],
        summary: "Matriks kelengkapan data TMAT per jam",
        description:
          "Menghitung jumlah jam terisi per hari (target 24 jam dari 00.00 sampai 23.00 WIB) untuk setiap perangkat TMAT pada rentang tanggal paling lama 90 hari.",
        operationId: "getIotCompletenessMatrix",
        parameters: [
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal mulai format YYYY-MM-DD (default 14 hari terakhir WIB).",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal selesai format YYYY-MM-DD (default hari ini WIB).",
          },
          {
            name: "companyCode",
            in: "query",
            schema: { type: "string", default: "ALL" },
            description: "Filter kode perusahaan atau ALL untuk semua perusahaan.",
          },
          {
            name: "estate",
            in: "query",
            schema: { type: "string", default: "ALL" },
            description: "Filter kode estate atau ALL untuk semua estate.",
          },
          {
            name: "includeInactive",
            in: "query",
            schema: { type: "string", enum: ["true", "false"], default: "false" },
            description: "Sertakan perangkat nonaktif jika bernilai true.",
          },
        ],
        responses: {
          "200": {
            description: "Matriks kelengkapan data IoT berhasil diambil.",
          },
          "400": {
            description: "Parameter rentang tanggal atau filter tidak valid.",
          },
          "500": {
            description: "Terjadi gangguan pada server.",
          },
        },
      },
    },

    "/api/report/iot-completeness/detail": {
      get: {
        tags: ["Laporan"],
        summary: "Rincian kelengkapan 24 jam untuk satu perangkat TMAT",
        description:
          "Menampilkan status 24 slot jam (00.00 sampai 23.00 WIB) untuk satu perangkat TMAT pada satu tanggal, termasuk nilai TMAT, baterai, sinyal, curah hujan, dan daftar rentang jam yang belum terisi.",
        operationId: "getIotCompletenessDetail",
        parameters: [
          {
            name: "deviceId",
            in: "query",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "UUID perangkat dari kolom id pada tabel tmat_devices.",
          },
          {
            name: "date",
            in: "query",
            required: true,
            schema: { type: "string", format: "date" },
            description: "Tanggal rincian dengan format YYYY-MM-DD.",
          },
        ],
        responses: {
          "200": {
            description: "Rincian 24 jam perangkat berhasil diambil.",
          },
          "400": {
            description: "Parameter deviceId atau date tidak valid.",
          },
          "404": {
            description: "Perangkat tidak ditemukan di database.",
          },
          "500": {
            description: "Terjadi gangguan pada server.",
          },
        },
      },
    },

    "/api/report/tmat-accuracy": {
      get: {
        tags: ["Laporan"],
        summary: "Laporan akurasi TMAT dan respon hujan",
        description:
          "Menghitung ringkasan akurasi sensor TMAT IoT terhadap pengukuran manual mingguan (batas toleransi 3 cm), evaluasi respon hujan 6 jam, rekap per coverage, dan tren mingguan dari data tersimpan.",
        operationId: "getTmatAccuracyReport",
        parameters: [
          {
            name: "coverage",
            in: "query",
            schema: { type: "string", default: "Semua Coverage" },
            description: "Filter coverage atau Semua Coverage.",
          },
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal mulai format YYYY-MM-DD (default 30 hari terakhir WIB).",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal selesai format YYYY-MM-DD (default hari ini WIB).",
          },
          {
            name: "rainEstateOnly",
            in: "query",
            schema: { type: "string", enum: ["true", "false"], default: "true" },
            description: "Jika false, memakai data hujan tingkat coverage saat data kebun kosong.",
          },
        ],
        responses: {
          "200": {
            description: "Laporan akurasi TMAT berhasil dihitung.",
          },
          "400": { description: "Parameter rentang tanggal tidak valid." },
          "503": { description: "Tabel database akurasi TMAT belum dimigrasi." },
        },
      },
    },

    "/api/report/tmat-accuracy/station/{pieRecordId}": {
      get: {
        tags: ["Laporan"],
        summary: "Detail pergerakan satu stasiun akurasi TMAT",
        description:
          "Mengembalikan rangkaian bacaan IoT, pengukuran manual, riwayat kalibrasi, curah hujan per jam, dan hasil evaluasi untuk satu piezometer.",
        operationId: "getTmatAccuracyStationDetail",
        parameters: [
          {
            name: "pieRecordId",
            in: "path",
            required: true,
            schema: { type: "string" },
            description: "ID piezometer stasiun TMAT.",
          },
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal mulai format YYYY-MM-DD.",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal selesai format YYYY-MM-DD.",
          },
          {
            name: "rainEstateOnly",
            in: "query",
            schema: { type: "string", enum: ["true", "false"], default: "true" },
            description: "Filter data hujan per kebun atau fallback coverage.",
          },
        ],
        responses: {
          "200": { description: "Detail stasiun berhasil diambil." },
          "400": { description: "Parameter permintaan tidak valid." },
          "404": { description: "Stasiun tidak ditemukan di database." },
        },
      },
    },

    "/api/report/tmat-accuracy/anomalies": {
      get: {
        tags: ["Laporan"],
        summary: "Bundle lengkap stasiun anomali akurasi TMAT",
        description:
          "Mengembalikan data lengkap seluruh stasiun berstatus perlu kalibrasi ulang atau anomali respon hujan untuk penyusunan dokumen PDF anomali.",
        operationId: "getTmatAccuracyAnomalies",
        parameters: [
          {
            name: "coverage",
            in: "query",
            schema: { type: "string", default: "Semua Coverage" },
            description: "Filter coverage atau Semua Coverage.",
          },
          {
            name: "startDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal mulai format YYYY-MM-DD.",
          },
          {
            name: "endDate",
            in: "query",
            schema: { type: "string", format: "date" },
            description: "Tanggal selesai format YYYY-MM-DD.",
          },
          {
            name: "rainEstateOnly",
            in: "query",
            schema: { type: "string", enum: ["true", "false"], default: "true" },
            description: "Filter data hujan per kebun atau fallback coverage.",
          },
        ],
        responses: {
          "200": { description: "Data stasiun anomali berhasil diambil." },
          "400": { description: "Parameter tidak valid." },
        },
      },
    },

    "/api/report/tmat-accuracy/sync": {
      get: {
        tags: ["Laporan"],
        summary: "Riwayat sinkronisasi data akurasi TMAT",
        description:
          "Mengambil 10 riwayat batch sinkronisasi akurasi TMAT terakhir serta ringkasan jumlah stasiun dan baris data di database.",
        operationId: "getTmatAccuracySyncStatus",
        responses: {
          "200": { description: "Riwayat sinkronisasi berhasil diambil." },
          "503": { description: "Tabel database akurasi TMAT belum dimigrasi." },
        },
      },
      post: {
        tags: ["Laporan"],
        summary: "Jalankan sinkronisasi data akurasi TMAT dari GIS-IoT",
        description:
          "Melakukan autentikasi server-side ke portal GIS-IoT dan menyimpan stasiun, riwayat kalibrasi, bacaan IoT, manual mingguan, dan data hujan secara idempoten. Mendukung mode bertahap (start, sync-coverage, finish) maupun panggilan tunggal.",
        operationId: "runTmatAccuracySync",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  action: {
                    type: "string",
                    enum: ["start", "sync-coverage", "finish"],
                  },
                  coverage: { type: "string", default: "Semua Coverage" },
                  startDate: { type: "string", format: "date" },
                  endDate: { type: "string", format: "date" },
                  batchId: { type: "string", format: "uuid" },
                  status: {
                    type: "string",
                    enum: ["completed", "partial", "failed"],
                  },
                  errorMessage: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Tahap sinkronisasi selesai dijalankan." },
          "400": { description: "Parameter sinkronisasi tidak valid." },
          "500": { description: "Login atau penarikan data GIS-IoT gagal." },
        },
      },
    },

    "/api/report/whatsapp-daily": {
      get: {
        tags: ["Laporan"],
        summary: "Ambil data laporan harian WhatsApp (pasang surut TMAS)",
        description:
          "Memuat konfigurasi grafik stasiun, data TMAS per jam (sensor asli, editan manual, dan interpolasi linear), serta status sinkronisasi terakhir untuk tanggal laporan (default H-1 WIB).",
        operationId: "getWhatsappDailyReport",
        parameters: [
          {
            name: "date",
            in: "query",
            schema: { type: "string", format: "date", example: "2026-12-16" },
            description: "Tanggal data laporan format YYYY-MM-DD (default kemarin WIB).",
          },
          {
            name: "interp",
            in: "query",
            schema: { type: "string", enum: ["tidal", "linear"], default: "tidal" },
            description: "Metode interpolasi jam kosong (tidal = harmonik pasut, linear = interpolasi garis lurus).",
          },
        ],
        responses: {
          "200": { description: "Data laporan harian WhatsApp berhasil dimuat." },
          "400": { description: "Format tanggal tidak valid." },
          "500": { description: "Gagal memuat data laporan." },
        },
      },
    },

    "/api/report/whatsapp-daily/sync": {
      post: {
        tags: ["Laporan"],
        summary: "Picu Sync data GIS-IoT dan tarik TMAS Holykell terbaru",
        description:
          "Memicu proses Sync data di portal GIS-IoT (jika kredensial tersedia), membaca timestamp GetLastSync, lalu menarik data GetMonthlyTMASHolykell 7 hari terakhir dan menyimpannya ke PostgreSQL tanpa menimpa editan manual.",
        operationId: "syncWhatsappDailyReport",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  date: { type: "string", format: "date", example: "2026-12-16" },
                  mode: { type: "string", enum: ["month", "backfill"], default: "month" },
                  startDate: { type: "string", format: "date", example: "2026-11-01" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Sinkronisasi data selesai dan laporan terbaru dikembalikan." },
          "400": { description: "Format tanggal tidak valid." },
          "500": { description: "Sinkronisasi gagal." },
        },
      },
    },

    "/api/report/whatsapp-daily/values": {
      patch: {
        tags: ["Laporan"],
        summary: "Simpan editan manual 24 jam atau reset ke data asli sensor",
        description:
          "Memperbarui kolom manual_value_m per jam pada tanggal tertentu untuk penyesuaian grafik WhatsApp, atau menghapus seluruh editan manual dengan resetAll: true.",
        operationId: "patchWhatsappDailyValues",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["stationKey", "date"],
                properties: {
                  stationKey: { type: "string", example: "simpang_kanan" },
                  date: { type: "string", format: "date", example: "2026-12-16" },
                  resetAll: { type: "boolean" },
                  updates: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        hour: { type: "integer", minimum: 0, maximum: 23 },
                        manualValueM: { type: "number" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Nilai 24 jam berhasil diperbarui." },
          "400": { description: "Payload tidak valid." },
          "404": { description: "Stasiun tidak ditemukan." },
        },
      },
    },

    "/api/report/whatsapp-daily/config": {
      patch: {
        tags: ["Laporan"],
        summary: "Perbarui konfigurasi visual grafik stasiun WhatsApp",
        description:
          "Mengubah judul grafik, nama lokasi, template caption, batas sumbu Y, garis Maximal, dan pita biru pada tabel tmas_wa_stations.",
        operationId: "patchWhatsappDailyConfig",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: [
                  "stationKey",
                  "locationLabel",
                  "chartTitle",
                  "yMin",
                  "yMax",
                  "yStep",
                  "showRightAxis",
                  "showZeroLine",
                  "maxLineValue",
                  "bandMin",
                  "bandMax",
                  "captionTemplate",
                ],
                properties: {
                  stationKey: { type: "string", example: "simpang_kanan" },
                  locationLabel: { type: "string" },
                  chartTitle: { type: "string" },
                  yMin: { type: "number" },
                  yMax: { type: "number" },
                  yStep: { type: "number" },
                  showRightAxis: { type: "boolean" },
                  showZeroLine: { type: "boolean" },
                  maxLineValue: { type: "number" },
                  bandMin: { type: "number" },
                  bandMax: { type: "number" },
                  captionTemplate: { type: "string" },
                  yearMonth: { type: "string", example: "2026-12" },
                  maxLineMode: { type: "string", enum: ["auto", "manual"] },
                  date: { type: "string", format: "date", example: "2026-12-16" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Konfigurasi grafik berhasil disimpan." },
          "400": { description: "Parameter konfigurasi tidak valid." },
          "404": { description: "Stasiun tidak ditemukan." },
        },
      },
    },

    "/api/system/status": {
      get: {
        tags: ["Sistem"],
        summary: "Status koneksi dan data terbaru",
        description:
          "Memeriksa koneksi database serta menampilkan jumlah stasiun ombrometer aktif, perangkat TMAT aktif, dan waktu sinkron terakhir.",
        operationId: "getSystemStatus",
        responses: {
          "200": {
            description: "Sistem terhubung dan status berhasil diambil.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    database: { type: "string", example: "CONNECTED" },
                    ombrometer: {
                      type: "object",
                      properties: {
                        activeStations: { type: "integer", example: 34 },
                        lastSyncAt: { type: "string", format: "date-time" },
                        lastSyncStatus: { type: "string", example: "completed" },
                        latestDataDate: { type: "string", format: "date" },
                      },
                    },
                    tmat: {
                      type: "object",
                      properties: {
                        activeDevices: { type: "integer", example: 94 },
                        lastSyncAt: { type: "string", format: "date-time" },
                        lastSyncStatus: { type: "string", example: "completed" },
                        latestDataDate: { type: "string", format: "date" },
                        latestDataHour: { type: "integer", example: 10 },
                      },
                    },
                  },
                },
                example: {
                  database: "CONNECTED",
                  ombrometer: {
                    activeStations: 34,
                    lastSyncAt: "2026-09-28T08:01:12Z",
                    lastSyncStatus: "completed",
                    latestDataDate: "2026-09-28",
                  },
                  tmat: {
                    activeDevices: 94,
                    lastSyncAt: "2026-09-28T08:15:00Z",
                    lastSyncStatus: "completed",
                    latestDataDate: "2026-09-28",
                    latestDataHour: 10,
                  },
                },
              },
            },
          },
          "500": { description: "Koneksi database gagal." },
        },
      },
    },
    "/api/report/whatsapp-daily/wlr": {
      get: {
        tags: ["Laporan Harian WhatsApp"],
        summary: "Muat laporan harian WLP Flow Utama (30 hari)",
        description:
          "Mengambil konfigurasi grafik WLP aktif per region, seri elevasi Rambu Air 30 hari, rata-rata curah hujan ombrometer, perbandingan Kemaren vs Hari ini beserta selisih (cm), dan teks WhatsApp siap salin.",
        operationId: "getWhatsappDailyWlrReport",
        parameters: [
          {
            name: "date",
            in: "query",
            required: false,
            schema: { type: "string", format: "date", example: "2026-12-17" },
            description: "Tanggal pelaporan WLP (Hari ini) format YYYY-MM-DD.",
          },
          {
            name: "region",
            in: "query",
            required: false,
            schema: { type: "string", example: "region_1" },
            description: "Kode region laporan.",
          },
        ],
        responses: {
          "200": { description: "Data laporan WLP berhasil dimuat." },
          "400": { description: "Format tanggal tidak valid." },
          "500": { description: "Gagal memuat data laporan WLP." },
        },
      },
    },
    "/api/report/whatsapp-daily/wlr/sync": {
      post: {
        tags: ["Laporan Harian WhatsApp"],
        summary: "Sinkronisasi data Rambu Air dan Curah Hujan WLR GIS",
        description:
          "Autentikasi ke portal WLR GIS menggunakan kredensial GIS, menarik seri elevasi Rambu Air 30 hari serta data curah hujan harian ombrometer, dan menyimpannya ke database tanpa menimpa koreksi manual.",
        operationId: "syncWhatsappDailyWlrData",
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  date: { type: "string", format: "date", example: "2026-12-17" },
                  regionCode: { type: "string", example: "region_1" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Sinkronisasi data WLP selesai." },
          "400": { description: "Payload tidak valid." },
          "500": { description: "Gagal menyinkronkan data WLP." },
        },
      },
    },
    "/api/report/whatsapp-daily/wlr/values": {
      put: {
        tags: ["Laporan Harian WhatsApp"],
        summary: "Simpan atau reset koreksi manual elevasi WLP",
        description:
          "Memperbarui atau mereset nilai koreksi manual elevasi Rambu Air (Mdpl) pada tanggal Kemaren atau Hari ini secara per-stasiun.",
        operationId: "updateWhatsappDailyWlrValues",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["graphKey"],
                properties: {
                  graphKey: { type: "string", example: "kut2_kut1" },
                  reportDate: { type: "string", format: "date", example: "2026-12-17" },
                  resetAll: { type: "boolean" },
                  resetDates: { type: "array", items: { type: "string", format: "date" } },
                  updates: {
                    type: "array",
                    items: {
                      type: "object",
                      required: ["stationId", "recordDate", "manualLevelMdpl"],
                      properties: {
                        stationId: { type: "string" },
                        stationName: { type: "string" },
                        recordDate: { type: "string", format: "date" },
                        manualLevelMdpl: { type: "number" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Nilai elevasi WLP diperbarui." },
          "400": { description: "Payload tidak valid." },
          "404": { description: "Grafik WLP tidak ditemukan." },
          "500": { description: "Gagal menyimpan koreksi elevasi WLP." },
        },
      },
    },
    "/api/report/whatsapp-daily/wlr/config": {
      put: {
        tags: ["Laporan Harian WhatsApp"],
        summary: "Simpan konfigurasi outlet notes dan target level WLP",
        description:
          "Memperbarui daftar kondisi pintu air/weir/outlet dan target level Mdpl pada grafik WLP.",
        operationId: "updateWhatsappDailyWlrConfig",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["graphKey"],
                properties: {
                  graphKey: { type: "string", example: "kut2_kut1" },
                  reportDate: { type: "string", format: "date", example: "2026-12-17" },
                  tmasTarget: { type: "number", example: 5.55 },
                  outletNotes: { type: "array", items: { type: "string" } },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Konfigurasi WLP disimpan." },
          "400": { description: "Payload tidak valid." },
          "404": { description: "Grafik WLP tidak ditemukan." },
          "500": { description: "Gagal menyimpan konfigurasi WLP." },
        },
      },
    },
  },
};
