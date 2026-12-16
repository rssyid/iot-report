"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Code2,
  Copy,
  Search,
  X,
} from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import PanelCard from "@/components/ui/PanelCard";
import type {
  HttpMethod,
  OpenApiMediaContent,
  OpenApiOperation,
  OpenApiParameter,
  OpenApiSchema,
  OpenApiSpec,
} from "./openapi";

type MethodFilter = "all" | "get" | "post" | "write" | "delete";

interface EndpointEntry {
  id: string;
  path: string;
  method: HttpMethod;
  operation: OpenApiOperation;
}

const METHOD_STYLE: Record<
  HttpMethod,
  {
    label: string;
    badgeBg: string;
    headerBg: string;
    bodyBg: string;
  }
> = {
  get: {
    label: "GET",
    badgeBg: "#2563EB",
    headerBg: "#DBEAFE",
    bodyBg: "#EFF6FF",
  },
  post: {
    label: "POST",
    badgeBg: "#15803D",
    headerBg: "#DCFCE7",
    bodyBg: "#F0FDF4",
  },
  put: {
    label: "PUT",
    badgeBg: "#B45309",
    headerBg: "#FEF3C7",
    bodyBg: "#FFFBEB",
  },
  patch: {
    label: "PATCH",
    badgeBg: "#B45309",
    headerBg: "#FEF3C7",
    bodyBg: "#FFFBEB",
  },
  delete: {
    label: "DELETE",
    badgeBg: "#DC2626",
    headerBg: "#FFE4E6",
    bodyBg: "#FFF1F2",
  },
};

const METHOD_ORDER: HttpMethod[] = ["get", "post", "put", "patch", "delete"];

const METHOD_FILTERS: Array<{ id: MethodFilter; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "get", label: "GET" },
  { id: "post", label: "POST" },
  { id: "write", label: "PUT / PATCH" },
  { id: "delete", label: "DELETE" },
];

const TYPE_LABELS: Record<string, string> = {
  string: "teks",
  integer: "bilangan bulat",
  number: "angka",
  boolean: "boolean",
  array: "daftar",
  object: "objek",
};

function formatSchemaType(schema?: {
  type?: string;
  format?: string;
  items?: OpenApiSchema;
}): string {
  if (!schema?.type) return "bebas";
  if (schema.type === "array") {
    const itemType = schema.items ? formatSchemaType(schema.items) : "item";
    return `daftar (${itemType})`;
  }
  const base = TYPE_LABELS[schema.type] ?? schema.type;
  if (!schema.format) return base;
  if (schema.format === "date") return `${base} (YYYY-MM-DD)`;
  if (schema.format === "date-time") return `${base} (ISO tanggal-waktu)`;
  if (schema.format === "uuid") return `${base} (UUID)`;
  return `${base} (${schema.format})`;
}

function getStatusTone(code: string): string {
  if (code.startsWith("2")) return "bg-[#DCFCE7] text-black";
  if (code.startsWith("4")) return "bg-[#FEF3C7] text-black";
  return "bg-[#FFD1D1] text-black";
}

function toAnchorId(tagName: string): string {
  return `kategori-${tagName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

function matchesMethodFilter(method: HttpMethod, filter: MethodFilter): boolean {
  if (filter === "all") return true;
  if (filter === "write") return method === "put" || method === "patch";
  return method === filter;
}

interface FlattenedSchemaField {
  name: string;
  type: string;
  required: boolean;
  meta: string;
}

function flattenSchemaFields(
  schema?: OpenApiSchema,
  prefix = "",
  depth = 0
): FlattenedSchemaField[] {
  if (!schema || depth > 3) return [];

  if (schema.type === "array" && schema.items) {
    const itemPrefix = prefix ? `${prefix}[]` : "[]";
    if (schema.items.properties) {
      return flattenSchemaFields(schema.items, itemPrefix, depth + 1);
    }
    return [
      {
        name: itemPrefix,
        type: formatSchemaType(schema),
        required: false,
        meta: schema.description || "",
      },
    ];
  }

  if (!schema.properties) return [];

  const requiredSet = new Set(schema.required ?? []);
  const rows: FlattenedSchemaField[] = [];

  for (const [key, prop] of Object.entries(schema.properties)) {
    const fullName = prefix ? `${prefix}.${key}` : key;
    const notes: string[] = [];
    if (prop.description) notes.push(prop.description);
    if (prop.enum && prop.enum.length > 0) {
      notes.push(`Pilihan: ${prop.enum.join(", ")}`);
    }
    if (prop.default !== undefined) {
      notes.push(`Bawaan: ${String(prop.default)}`);
    }
    if (prop.example !== undefined && typeof prop.example !== "object") {
      notes.push(`Contoh: ${String(prop.example)}`);
    }

    rows.push({
      name: fullName,
      type: formatSchemaType(prop),
      required: requiredSet.has(key),
      meta: notes.join(" | "),
    });

    if (prop.type === "object" && prop.properties) {
      rows.push(...flattenSchemaFields(prop, fullName, depth + 1));
    } else if (prop.type === "array" && prop.items?.properties) {
      rows.push(...flattenSchemaFields(prop.items, `${fullName}[]`, depth + 1));
    }
  }

  return rows;
}

function CopyTextButton({
  text,
  label,
  copiedLabel = "Tersalin",
  ariaLabel,
  compact = false,
}: {
  text: string;
  label: string;
  copiedLabel?: string;
  ariaLabel: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      // Abaikan diam-diam jika izin clipboard ditolak browser
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={ariaLabel}
        className={`inline-flex items-center justify-center gap-1.5 rounded-md border-2 border-black font-black uppercase tracking-wide text-black transition shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none ${
          compact
            ? "min-h-[44px] sm:min-h-[32px] px-2.5 py-1 text-[11px]"
            : "min-h-[44px] sm:min-h-[36px] px-3 py-1.5 text-xs"
        } ${copied ? "bg-[#86EFAC]" : "bg-white hover:bg-[#FFE600]"}`}
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
            <span>{copiedLabel}</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
            <span>{label}</span>
          </>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? `${label} berhasil disalin ke papan klip` : ""}
      </span>
    </>
  );
}

function PayloadViewer({
  content,
  copyAriaLabel,
}: {
  content: OpenApiMediaContent;
  copyAriaLabel: string;
}) {
  const hasExample = content.example !== undefined;
  const schemaRows = useMemo(
    () => flattenSchemaFields(content.schema),
    [content.schema]
  );
  const hasSchema = schemaRows.length > 0;
  const [activeTab, setActiveTab] = useState<"example" | "schema">(
    hasExample ? "example" : "schema"
  );
  const tabId = useId();

  const formattedJson = useMemo(() => {
    if (!hasExample) return "";
    return JSON.stringify(content.example, null, 2);
  }, [content.example, hasExample]);

  if (!hasExample && !hasSchema) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Tampilan format data"
          className="inline-flex rounded-lg border-2 border-black bg-[#F4F0EA] p-1 gap-1"
        >
          {hasExample ? (
            <button
              type="button"
              role="tab"
              id={`${tabId}-tab-example`}
              aria-selected={activeTab === "example"}
              aria-controls={`${tabId}-panel`}
              onClick={() => setActiveTab("example")}
              className={`min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-black uppercase transition ${
                activeTab === "example"
                  ? "bg-[#FFE600] text-black border-2 border-black shadow-[1px_1px_0px_0px_#000]"
                  : "text-slate-700 border-2 border-transparent hover:bg-white"
              }`}
            >
              Contoh JSON
            </button>
          ) : null}
          {hasSchema ? (
            <button
              type="button"
              role="tab"
              id={`${tabId}-tab-schema`}
              aria-selected={activeTab === "schema"}
              aria-controls={`${tabId}-panel`}
              onClick={() => setActiveTab("schema")}
              className={`min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-md text-xs font-black uppercase transition ${
                activeTab === "schema"
                  ? "bg-[#FFE600] text-black border-2 border-black shadow-[1px_1px_0px_0px_#000]"
                  : "text-slate-700 border-2 border-transparent hover:bg-white"
              }`}
            >
              Struktur data
            </button>
          ) : null}
        </div>

        {activeTab === "example" && hasExample ? (
          <CopyTextButton
            text={formattedJson}
            label="Salin contoh"
            ariaLabel={copyAriaLabel}
            compact
          />
        ) : null}
      </div>

      <div
        id={`${tabId}-panel`}
        role="tabpanel"
        aria-labelledby={
          activeTab === "example"
            ? `${tabId}-tab-example`
            : `${tabId}-tab-schema`
        }
      >
        {activeTab === "example" && hasExample ? (
          <div className="rounded-lg border-2 border-black bg-[#111827] text-[#F8FAFC] shadow-[2px_2px_0px_0px_#000] overflow-hidden">
            <pre className="p-3 sm:p-4 text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre">
              <code>{formattedJson}</code>
            </pre>
          </div>
        ) : (
          <div className="rounded-lg border-2 border-black bg-white overflow-hidden">
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F4F0EA] border-b-2 border-black text-[11px] font-black uppercase tracking-wider text-black">
                    <th className="px-3 py-2">Nama field</th>
                    <th className="px-3 py-2">Tipe</th>
                    <th className="px-3 py-2">Aturan</th>
                    <th className="px-3 py-2">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/20 text-xs">
                  {schemaRows.map((row) => (
                    <tr key={row.name}>
                      <td className="px-3 py-2 font-mono font-bold text-black align-top">
                        {row.name}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700 align-top whitespace-nowrap">
                        {row.type}
                      </td>
                      <td className="px-3 py-2 align-top whitespace-nowrap">
                        <span
                          className={`inline-block rounded border border-black px-1.5 py-0.5 text-[10px] font-black uppercase ${
                            row.required ? "bg-[#FFD1D1]" : "bg-[#F4F0EA]"
                          }`}
                        >
                          {row.required ? "Wajib" : "Opsional"}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-700 align-top">
                        {row.meta || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden divide-y-2 divide-black/15">
              {schemaRows.map((row) => (
                <div key={row.name} className="p-3 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-black text-black break-all">
                      {row.name}
                    </span>
                    <span
                      className={`rounded border border-black px-1.5 py-0.5 text-[10px] font-black uppercase ${
                        row.required ? "bg-[#FFD1D1]" : "bg-[#F4F0EA]"
                      }`}
                    >
                      {row.required ? "Wajib" : "Opsional"}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] font-bold text-slate-700">
                    {row.type}
                  </div>
                  {row.meta ? (
                    <p className="text-xs font-medium text-slate-700 leading-relaxed">
                      {row.meta}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ParameterList({ parameters }: { parameters?: OpenApiParameter[] }) {
  if (!parameters || parameters.length === 0) {
    return (
      <p className="text-xs font-bold text-slate-700">
        Endpoint ini tidak memerlukan parameter.
      </p>
    );
  }

  return (
    <div className="rounded-lg border-2 border-black bg-white overflow-hidden">
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F4F0EA] border-b-2 border-black text-[11px] font-black uppercase tracking-wider text-black">
              <th className="px-3 py-2">Nama</th>
              <th className="px-3 py-2">Lokasi</th>
              <th className="px-3 py-2">Tipe</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Bawaan / Contoh</th>
              <th className="px-3 py-2">Keterangan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/20 text-xs">
            {parameters.map((param) => {
              const fallbackVal =
                param.schema.default !== undefined
                  ? `Bawaan: ${String(param.schema.default)}`
                  : param.schema.example !== undefined
                  ? `Contoh: ${String(param.schema.example)}`
                  : "-";
              return (
                <tr key={`${param.in}-${param.name}`}>
                  <td className="px-3 py-2.5 font-mono font-black text-black align-top">
                    {param.name}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <span className="inline-block rounded border border-black bg-[#F4F0EA] px-1.5 py-0.5 font-mono text-[11px] font-bold text-black">
                      {param.in}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-700 align-top whitespace-nowrap">
                    {formatSchemaType(param.schema)}
                  </td>
                  <td className="px-3 py-2.5 align-top whitespace-nowrap">
                    <span
                      className={`inline-block rounded border border-black px-1.5 py-0.5 text-[10px] font-black uppercase ${
                        param.required ? "bg-[#FFD1D1]" : "bg-[#F4F0EA]"
                      }`}
                    >
                      {param.required ? "Wajib" : "Opsional"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-700 align-top">
                    {fallbackVal}
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-700 align-top">
                    {param.description || "-"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="md:hidden divide-y-2 divide-black/15">
        {parameters.map((param) => (
          <div key={`${param.in}-${param.name}`} className="p-3 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-black text-black break-all">
                  {param.name}
                </span>
                <span className="rounded border border-black bg-[#F4F0EA] px-1.5 py-0.5 font-mono text-[10px] font-bold text-black">
                  {param.in}
                </span>
              </div>
              <span
                className={`rounded border border-black px-1.5 py-0.5 text-[10px] font-black uppercase ${
                  param.required ? "bg-[#FFD1D1]" : "bg-[#F4F0EA]"
                }`}
              >
                {param.required ? "Wajib" : "Opsional"}
              </span>
            </div>
            <div className="font-mono text-[11px] font-bold text-slate-700">
              {formatSchemaType(param.schema)}
              {param.schema.default !== undefined
                ? ` · Bawaan: ${String(param.schema.default)}`
                : param.schema.example !== undefined
                ? ` · Contoh: ${String(param.schema.example)}`
                : ""}
            </div>
            {param.description ? (
              <p className="text-xs font-medium text-slate-700 leading-relaxed">
                {param.description}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function EndpointCard({
  entry,
  isOpen,
  onToggle,
}: {
  entry: EndpointEntry;
  isOpen: boolean;
  onToggle: (id: string) => void;
}) {
  const { id, path, method, operation } = entry;
  const style = METHOD_STYLE[method];
  const panelId = useId();
  const requestJson = operation.requestBody?.content?.["application/json"];

  return (
    <article
      className="rounded-xl border-2 border-black shadow-[3px_3px_0px_0px_#000] overflow-hidden transition-shadow hover:shadow-[4px_4px_0px_0px_#000]"
      style={{ backgroundColor: style.bodyBg }}
    >
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 sm:px-4 py-2.5 ${
          isOpen ? "border-b-2 border-black" : ""
        }`}
        style={{ backgroundColor: style.headerBg }}
      >
        <button
          type="button"
          onClick={() => onToggle(id)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className="flex flex-1 items-start sm:items-center justify-between gap-3 text-left min-w-0 min-h-[44px] py-1 rounded-md focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-2"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <span
              className="inline-flex w-[76px] shrink-0 items-center justify-center rounded-md border-2 border-black px-2 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-[2px_2px_0px_0px_#000]"
              style={{ backgroundColor: style.badgeBg }}
            >
              {style.label}
            </span>
            <span className="font-mono text-xs sm:text-sm font-black text-black break-all">
              {path}
            </span>
            <span className="text-xs font-bold text-slate-700 leading-snug">
              {operation.summary}
            </span>
          </div>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-black stroke-[2.5] mt-1 sm:mt-0 transition-transform duration-150 ${
              isOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        <div className="flex items-center justify-end shrink-0">
          <CopyTextButton
            text={path}
            label="Salin path"
            ariaLabel={`Salin path ${style.label} ${path}`}
            compact
          />
        </div>
      </div>

      {isOpen ? (
        <div id={panelId} className="p-4 sm:p-5 space-y-5">
          {operation.description ? (
            <p className="text-xs sm:text-sm font-bold text-slate-700 leading-relaxed max-w-[75ch]">
              {operation.description}
            </p>
          ) : null}

          <div className="space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              Parameter
            </h3>
            <ParameterList parameters={operation.parameters} />
          </div>

          {requestJson ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-black">
                  Isi permintaan
                </h3>
                <span className="rounded border border-black bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-black">
                  application/json
                </span>
                {operation.requestBody?.required ? (
                  <span className="rounded border border-black bg-[#FFD1D1] px-2 py-0.5 text-[10px] font-black uppercase text-black">
                    Wajib
                  </span>
                ) : null}
              </div>
              <PayloadViewer
                content={requestJson}
                copyAriaLabel={`Salin contoh isi permintaan ${style.label} ${path}`}
              />
            </div>
          ) : null}

          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-black">
              Respons
            </h3>
            <div className="space-y-3">
              {Object.entries(operation.responses).map(([code, resp]) => {
                const respJson = resp.content?.["application/json"];
                return (
                  <div
                    key={code}
                    className="rounded-lg border-2 border-black bg-white p-3 sm:p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center rounded border-2 border-black px-2 py-0.5 font-mono text-xs font-black ${getStatusTone(
                          code
                        )}`}
                      >
                        {code}
                      </span>
                      <span className="text-xs font-bold text-black">
                        {resp.description}
                      </span>
                    </div>
                    {respJson ? (
                      <PayloadViewer
                        content={respJson}
                        copyAriaLabel={`Salin contoh respons ${code} untuk ${style.label} ${path}`}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export default function ApiDocsViewer({ spec }: { spec: OpenApiSpec }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("all");
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});
  const searchInputId = useId();

  const allEndpoints = useMemo<EndpointEntry[]>(() => {
    const list: EndpointEntry[] = [];
    for (const [path, pathItem] of Object.entries(spec.paths)) {
      for (const method of METHOD_ORDER) {
        const op = pathItem[method];
        if (!op) continue;
        list.push({
          id: `${method.toUpperCase()} ${path}`,
          path,
          method,
          operation: op,
        });
      }
    }
    return list;
  }, [spec.paths]);

  const filteredEndpoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEndpoints.filter((entry) => {
      if (!matchesMethodFilter(entry.method, methodFilter)) return false;
      if (!q) return true;
      const haystack = [
        entry.path,
        entry.method,
        entry.operation.summary,
        entry.operation.description ?? "",
        ...entry.operation.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allEndpoints, methodFilter, searchQuery]);

  const groupedSections = useMemo(() => {
    const groups = new Map<string, EndpointEntry[]>();
    for (const tag of spec.tags) {
      groups.set(tag.name, []);
    }
    for (const entry of filteredEndpoints) {
      const primaryTag = entry.operation.tags[0] || "Lainnya";
      const current = groups.get(primaryTag) ?? [];
      current.push(entry);
      groups.set(primaryTag, current);
    }

    return spec.tags
      .map((tag) => ({
        tag,
        items: groups.get(tag.name) ?? [],
      }))
      .filter((section) => section.items.length > 0);
  }, [filteredEndpoints, spec.tags]);

  const allVisibleOpen =
    filteredEndpoints.length > 0 &&
    filteredEndpoints.every((item) => Boolean(openIds[item.id]));

  const toggleEndpoint = (id: string) => {
    setOpenIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const toggleAllVisible = () => {
    const nextState = !allVisibleOpen;
    setOpenIds((prev) => {
      const next = { ...prev };
      for (const item of filteredEndpoints) {
        next[item.id] = nextState;
      }
      return next;
    });
  };

  const resetFilters = () => {
    setSearchQuery("");
    setMethodFilter("all");
  };

  return (
    <div className="flex flex-col min-h-screen">
      <PageHeader
        title="Dokumentasi API"
        subtitle="Referensi endpoint REST API IoT Portal dalam mode baca saja"
        icon={<Code2 className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#C7D2FE"
        actions={
          <span className="rounded border-2 border-black bg-[#FFF385] px-2.5 py-1 text-xs font-black uppercase text-black">
            Baca saja
          </span>
        }
      />

      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-16 space-y-6">
        <PanelCard
          title={spec.info.title}
          subtitle={
            spec.servers[0]?.description
              ? `Alamat dasar: ${spec.servers[0].description}`
              : undefined
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border-2 border-black bg-[#F4F0EA] px-2 py-0.5 font-mono text-xs font-black text-black">
                Versi {spec.info.version}
              </span>
              <span className="rounded border-2 border-black bg-[#86EFAC] px-2 py-0.5 font-mono text-xs font-black text-black">
                OpenAPI {spec.openapi}
              </span>
              <span className="rounded border-2 border-black bg-white px-2 py-0.5 font-mono text-xs font-black text-black">
                {spec.tags.length} kategori, {allEndpoints.length} endpoint
              </span>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-xs sm:text-sm font-bold text-slate-700 leading-relaxed max-w-[75ch]">
              {spec.info.description}
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor={searchInputId}
                  className="block text-[11px] font-black uppercase tracking-wider text-black"
                >
                  Cari endpoint atau kata kunci
                </label>
                <div className="relative flex items-center">
                  <Search
                    className="pointer-events-none absolute left-3 h-4 w-4 text-black stroke-[2.5]"
                    aria-hidden="true"
                  />
                  <input
                    id={searchInputId}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="cth. /api/tmat, sinkronisasi, GeoJSON"
                    className="w-full min-h-[44px] rounded-lg border-2 border-black bg-white pl-9 pr-11 py-2 text-xs font-bold text-black placeholder:text-slate-600 shadow-[3px_3px_0px_0px_#000] focus:bg-[#FFF385] focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-2 transition"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-md border-2 border-black bg-white text-black hover:bg-[#FFD1D1] transition"
                    >
                      <X className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-1.5">
                <span className="block text-[11px] font-black uppercase tracking-wider text-black">
                  Filter metode
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {METHOD_FILTERS.map((item) => {
                    const active = methodFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setMethodFilter(item.id)}
                        className={`whitespace-nowrap min-h-[44px] sm:min-h-[38px] rounded-lg border-2 border-black px-2.5 py-1.5 text-xs font-black uppercase tracking-wide text-black transition shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none ${
                          active ? "bg-[#FFE600]" : "bg-white hover:bg-slate-100"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-2 flex lg:justify-end">
                <button
                  type="button"
                  onClick={toggleAllVisible}
                  disabled={filteredEndpoints.length === 0}
                  className="w-full lg:w-auto min-h-[44px] sm:min-h-[38px] rounded-lg border-2 border-black bg-white hover:bg-[#FFE600] px-3 py-1.5 text-xs font-black uppercase tracking-wide text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
                >
                  {allVisibleOpen ? "Tutup semua" : "Buka semua"}
                </button>
              </div>
            </div>

            {groupedSections.length > 0 ? (
              <nav
                aria-label="Lompat ke kategori endpoint"
                className="flex flex-wrap items-center gap-2 pt-2 border-t-2 border-black/15"
              >
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 mr-1">
                  Kategori:
                </span>
                {groupedSections.map(({ tag, items }) => (
                  <a
                    key={tag.name}
                    href={`#${toAnchorId(tag.name)}`}
                    className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1.5 rounded-md border-2 border-black bg-[#F4F0EA] hover:bg-[#FFE600] px-2.5 py-1 text-xs font-black text-black transition"
                  >
                    <span>{tag.name}</span>
                    <span className="font-mono text-[11px] text-slate-700">
                      ({items.length})
                    </span>
                  </a>
                ))}
              </nav>
            ) : null}
          </div>
        </PanelCard>

        {groupedSections.length === 0 ? (
          <PanelCard>
            <div className="py-6 text-center space-y-3">
              <h2 className="text-sm font-black uppercase text-black">
                Tidak ada endpoint yang cocok
              </h2>
              <p className="text-xs font-bold text-slate-700">
                Ubah kata kunci pencarian atau pilih filter metode lain.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border-2 border-black bg-[#FFE600] px-4 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
              >
                Tampilkan semua endpoint
              </button>
            </div>
          </PanelCard>
        ) : (
          <div className="space-y-8">
            {groupedSections.map(({ tag, items }) => {
              const headingId = `${toAnchorId(tag.name)}-judul`;
              return (
                <section
                  key={tag.name}
                  id={toAnchorId(tag.name)}
                  aria-labelledby={headingId}
                  className="space-y-3 scroll-mt-24"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-[3px] border-black pb-2">
                    <div className="space-y-0.5">
                      <h2
                        id={headingId}
                        className="text-base font-black uppercase tracking-tight text-black"
                      >
                        {tag.name}
                      </h2>
                      <p className="text-xs font-bold text-slate-700">
                        {tag.description}
                      </p>
                    </div>
                    <span className="rounded border-2 border-black bg-[#FFFDF5] px-2 py-0.5 font-mono text-xs font-black text-black">
                      {items.length} endpoint
                    </span>
                  </div>

                  <div className="space-y-3">
                    {items.map((entry) => (
                      <EndpointCard
                        key={entry.id}
                        entry={entry}
                        isOpen={Boolean(openIds[entry.id])}
                        onToggle={toggleEndpoint}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
