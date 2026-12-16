import type { Metadata } from "next";
import ApiDocsViewer from "./ApiDocsViewer";
import { openApiSpec } from "./openapi";

export const metadata: Metadata = {
  title: "Dokumentasi API | IoT Portal",
  description:
    "Referensi endpoint REST API IoT Portal dalam mode baca saja untuk data curah hujan, TMAT, perusahaan, dan laporan IoT.",
};

export default function ApiDocsPage() {
  return <ApiDocsViewer spec={openApiSpec} />;
}
