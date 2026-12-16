"use client";

import dynamic from "next/dynamic";
import { openApiSpec } from "./openapi";
import "swagger-ui-react/swagger-ui.css";
import { Code2 } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";

// Swagger UI hanya bisa di client-side karena bergantung pada window/document
const SwaggerUI = dynamic(() => import("swagger-ui-react"), { ssr: false });

export default function ApiDocsPage() {
  return (
    <div className="flex flex-col min-h-screen">
      {/* Header */}
      <PageHeader
        title="API DOCS"
        subtitle="Referensi REST API IoT Telemetry Portal (Mode Baca Saja / Read-Only Spec)"
        icon={<Code2 className="h-5 w-5 stroke-[2.5]" />}
        iconBg="#C7D2FE"
        actions={
          <span className="rounded border-2 border-black bg-[#FFF385] px-2.5 py-1 text-xs font-black uppercase text-black">
            Read-Only Spec
          </span>
        }
      />

      {/* Swagger UI Container */}
      <div className="flex-1 px-0">
        <style>{`
          /* ========== Neobrutalism Swagger UI Override ========== */

          /* Base layout */
          .swagger-ui {
            font-family: inherit !important;
          }

          /* Hide default swagger topbar if any */
          .swagger-ui .topbar {
            display: none !important;
          }

          /* Info block */
          .swagger-ui .info {
            margin: 24px 24px 16px !important;
            padding: 20px !important;
            background: #fff !important;
            border: 3px solid #000 !important;
            border-radius: 12px !important;
            box-shadow: 4px 4px 0px 0px #000 !important;
          }

          .swagger-ui .info .title {
            font-size: 24px !important;
            font-weight: 900 !important;
            color: #000 !important;
            letter-spacing: -0.5px !important;
          }

          .swagger-ui .info .description p {
            font-size: 14px !important;
            color: #334155 !important;
          }

          /* Tag section headers */
          .swagger-ui .opblock-tag {
            font-size: 14px !important;
            font-weight: 900 !important;
            text-transform: uppercase !important;
            letter-spacing: 1px !important;
            color: #000 !important;
            border-bottom: 2px solid #000 !important;
            padding: 12px 0 !important;
            margin: 0 24px !important;
          }

          .swagger-ui .opblock-tag:hover {
            background: #FFF385 !important;
          }

          /* Operation blocks */
          .swagger-ui .opblock {
            margin: 8px 24px !important;
            border: 2px solid #000 !important;
            border-radius: 12px !important;
            box-shadow: 3px 3px 0px 0px #000 !important;
            overflow: hidden !important;
          }

          .swagger-ui .opblock:hover {
            box-shadow: 4px 4px 0px 0px #000 !important;
            transform: translate(-1px, -1px) !important;
            transition: all 0.1s !important;
          }

          /* GET */
          .swagger-ui .opblock.opblock-get {
            background: #EFF6FF !important;
            border-color: #000 !important;
          }
          .swagger-ui .opblock.opblock-get .opblock-summary {
            background: #DBEAFE !important;
          }
          .swagger-ui .opblock.opblock-get .opblock-summary-method {
            background: #2563EB !important;
          }

          /* POST */
          .swagger-ui .opblock.opblock-post {
            background: #F0FDF4 !important;
            border-color: #000 !important;
          }
          .swagger-ui .opblock.opblock-post .opblock-summary {
            background: #DCFCE7 !important;
          }
          .swagger-ui .opblock.opblock-post .opblock-summary-method {
            background: #15803D !important;
          }

          /* PUT */
          .swagger-ui .opblock.opblock-put {
            background: #FFFBEB !important;
            border-color: #000 !important;
          }
          .swagger-ui .opblock.opblock-put .opblock-summary {
            background: #FEF3C7 !important;
          }
          .swagger-ui .opblock.opblock-put .opblock-summary-method {
            background: #B45309 !important;
          }

          /* DELETE */
          .swagger-ui .opblock.opblock-delete {
            background: #FFF1F2 !important;
            border-color: #000 !important;
          }
          .swagger-ui .opblock.opblock-delete .opblock-summary {
            background: #FFE4E6 !important;
          }
          .swagger-ui .opblock.opblock-delete .opblock-summary-method {
            background: #DC2626 !important;
          }

          /* Method badge */
          .swagger-ui .opblock-summary-method {
            font-size: 11px !important;
            font-weight: 900 !important;
            letter-spacing: 1px !important;
            border-radius: 6px !important;
            border: 2px solid #000 !important;
            min-width: 64px !important;
            padding: 4px 8px !important;
            box-shadow: 2px 2px 0px 0px #000 !important;
          }

          /* Summary path */
          .swagger-ui .opblock-summary-path {
            font-size: 14px !important;
            font-weight: 700 !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
            color: #000 !important;
          }

          /* Summary description */
          .swagger-ui .opblock-summary-description {
            font-size: 12px !important;
            color: #334155 !important;
            font-weight: 500 !important;
          }

          /* Buttons */
          .swagger-ui .btn {
            font-weight: 800 !important;
            border: 2px solid #000 !important;
            border-radius: 6px !important;
            box-shadow: 2px 2px 0px 0px #000 !important;
            transition: all 0.1s !important;
          }

          .swagger-ui .btn:hover {
            box-shadow: 3px 3px 0px 0px #000 !important;
            transform: translate(-1px, -1px) !important;
          }

          .swagger-ui .btn:active {
            box-shadow: none !important;
            transform: translate(0px, 0px) !important;
          }

          .swagger-ui .btn.execute {
            background: #FFE600 !important;
            color: #000 !important;
            border-color: #000 !important;
          }

          .swagger-ui .btn.execute:hover {
            background: #FFE600 !important;
          }

          /* Try-it-out button */
          .swagger-ui .try-out__btn {
            background: #E9D5FF !important;
            color: #000 !important;
          }

          /* Parameters table */
          .swagger-ui table thead tr td,
          .swagger-ui table thead tr th {
            font-size: 12px !important;
            font-weight: 900 !important;
            text-transform: uppercase !important;
            letter-spacing: 0.5px !important;
            color: #000 !important;
            background: #F4F0EA !important;
            border-bottom: 2px solid #000 !important;
            padding: 8px 12px !important;
          }

          .swagger-ui .parameter__name {
            font-size: 12px !important;
            font-weight: 700 !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          }

          .swagger-ui .parameter__type {
            font-size: 11px !important;
            color: #2563EB !important;
            font-weight: 600 !important;
          }

          /* Required badge */
          .swagger-ui .parameter__name.required::after {
            content: " *" !important;
            color: #DC2626 !important;
            font-weight: 900 !important;
          }

          /* Response codes */
          .swagger-ui .responses-inner h4 {
            font-size: 14px !important;
            font-weight: 800 !important;
          }

          .swagger-ui .response-col_status {
            font-size: 12px !important;
            font-weight: 900 !important;
          }

          /* Code blocks / JSON response */
          .swagger-ui .highlight-code {
            border: 2px solid #000 !important;
            border-radius: 8px !important;
            box-shadow: 2px 2px 0px 0px #000 !important;
          }

          .swagger-ui .microlight {
            font-size: 12px !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          }

          /* Input fields */
          .swagger-ui input[type="text"],
          .swagger-ui input[type="number"],
          .swagger-ui select,
          .swagger-ui textarea {
            border: 2px solid #000 !important;
            border-radius: 6px !important;
            font-size: 12px !important;
            padding: 6px 10px !important;
            box-shadow: 2px 2px 0px 0px #000 !important;
          }

          .swagger-ui input[type="text"]:focus-visible,
          .swagger-ui input[type="number"]:focus-visible,
          .swagger-ui select:focus-visible,
          .swagger-ui textarea:focus-visible {
            outline: 2px solid #000 !important;
            outline-offset: 2px !important;
            box-shadow: 3px 3px 0px 0px #000 !important;
          }

          /* Model / schema section */
          .swagger-ui section.models {
            margin: 0 24px 24px !important;
            border: 2px solid #000 !important;
            border-radius: 12px !important;
            box-shadow: 3px 3px 0px 0px #000 !important;
            overflow: hidden !important;
          }

          .swagger-ui section.models h4 {
            font-size: 14px !important;
            font-weight: 900 !important;
            text-transform: uppercase !important;
            background: #F4F0EA !important;
            padding: 12px 16px !important;
            border-bottom: 2px solid #000 !important;
          }

          /* Servers / base URL selector */
          .swagger-ui .scheme-container {
            background: #FFF385 !important;
            border: 2px solid #000 !important;
            border-radius: 8px !important;
            margin: 0 24px 16px !important;
            padding: 12px 16px !important;
            box-shadow: 2px 2px 0px 0px #000 !important;
          }

          /* Loading spinner area */
          .swagger-ui .loading-container {
            padding: 60px !important;
          }
        `}</style>

        <SwaggerUI
          spec={openApiSpec}
          docExpansion="list"
          defaultModelsExpandDepth={-1}
          displayRequestDuration={true}
          filter={true}
          tryItOutEnabled={false}
          supportedSubmitMethods={[]}
        />
      </div>
    </div>
  );
}
