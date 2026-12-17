import {
  buildTmatAccuracyChartSvg,
  svgToPngDataUrl,
} from "./tmat-accuracy-chart-svg";
import {
  CoverageRecap,
  StationBundle,
  TMAT_DEPTH_ZONES,
  formatAngkaId,
  formatWaktuTabelId,
} from "./tmat-accuracy-engine";

export interface TmatAccuracyPdfPayload {
  meta: {
    coverage: string;
    startDate: string;
    endDate: string;
    periodeId: string;
    generatedAt: string;
  };
  coverageRecaps: CoverageRecap[];
  anomalies: StationBundle[];
}

export async function exportTmatAccuracyPdf(
  payload: TmatAccuracyPdfPayload,
  fileName: string,
  onProgress?: (current: number, total: number, pid: string) => void
): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 28;
  const usableW = pageWidth - margin * 2;

  // Page 1: Summary & Anomaly Index
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text("Laporan anomali akurasi dan respon hujan IoT TMAT", margin, 38);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const subtitle = `Coverage: ${payload.meta.coverage} | Periode: ${payload.meta.periodeId} | Dibuat pada: ${payload.meta.generatedAt}`;
  const subLines = doc.splitTextToSize(subtitle, usableW);
  doc.text(subLines, margin, 54);

  let yPos = 54 + subLines.length * 12 + 6;

  autoTable(doc, {
    startY: yPos,
    margin: { left: margin, right: margin },
    head: [
      [
        "Coverage",
        "Total stasiun",
        "Akurat",
        "Perlu kalibrasi",
        "Anomali hujan",
        "Total anomali",
      ],
    ],
    body: payload.coverageRecaps.map((c) => [
      c.coverage,
      String(c.totalStasiun),
      String(c.akuratLolos),
      String(c.perluKalibrasi),
      String(c.anomaliHujan),
      String(c.totalStasiunAnomali),
    ]),
    styles: {
      fontSize: 8.5,
      cellPadding: 4,
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [30, 58, 95],
      textColor: 255,
      fontStyle: "bold",
    },
    columnStyles: {
      1: { halign: "center" },
      2: { halign: "center" },
      3: { halign: "center" },
      4: { halign: "center" },
      5: { halign: "center" },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY;
  yPos = (lastY ?? yPos + 60) + 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(30, 58, 95);
  doc.text(
    `Daftar stasiun anomali (${payload.anomalies.length} stasiun)`,
    margin,
    yPos
  );
  yPos += 8;

  autoTable(doc, {
    startY: yPos,
    margin: { left: margin, right: margin },
    head: [
      [
        "No",
        "Piezometer ID",
        "Kebun",
        "Status keseluruhan",
        "Rata-rata selisih (cm)",
        "Saran kalibrasi (m)",
      ],
    ],
    body: payload.anomalies.map((bundle, idx) => [
      String(idx + 1),
      bundle.summary.pieRecordId,
      bundle.summary.kebun,
      bundle.summary.statusKeseluruhan,
      formatAngkaId(bundle.summary.maeCm, 2),
      formatAngkaId(bundle.summary.saranKalibrasiM, 3),
    ]),
    styles: {
      fontSize: 8.5,
      cellPadding: 4,
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [153, 27, 27],
      textColor: 255,
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 28, halign: "center" },
      1: { cellWidth: 82 },
      2: { cellWidth: 80 },
      3: { cellWidth: 162 },
      4: { cellWidth: 96, halign: "right" },
      5: { cellWidth: 91, halign: "right" },
    },
    alternateRowStyles: { fillColor: [254, 242, 242] },
  });

  // Subsequent pages: 1 per anomalous station
  for (let i = 0; i < payload.anomalies.length; i++) {
    const bundle = payload.anomalies[i];
    const sm = bundle.summary;
    const st = bundle.station;
    onProgress?.(i + 1, payload.anomalies.length, sm.pieRecordId);

    doc.addPage();
    let y = 34;

    // Header bar
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(`${i + 1}. ${sm.pieRecordId} - ${sm.statusKeseluruhan}`, margin, y);

    y += 13;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Coverage: ${sm.coverage} | Periode: ${payload.meta.periodeId}`,
      margin,
      y
    );
    y += 10;

    // 2-column identity info
    const kalStr =
      sm.kalibrasiAktifM !== null
        ? `${formatAngkaId(sm.kalibrasiAktifM, 3)} m`
        : "-";
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      body: [
        [
          "Piezometer ID",
          `: ${sm.pieRecordId}`,
          "AWL TMAT",
          `: ${st.awlType || "-"}`,
        ],
        [
          "Kebun",
          `: ${sm.kebun}`,
          "ID perangkat",
          `: ${sm.deviceId || "-"}`,
        ],
        [
          "Block",
          `: ${sm.block || "-"}`,
          "Nama stasiun",
          `: ${sm.namaStation || "-"}`,
        ],
        ["Jenis", `: ${sm.jenis || "-"}`, "Kalibrasi aktif", `: ${kalStr}`],
      ],
      theme: "plain",
      styles: {
        fontSize: 8,
        cellPadding: { top: 2, bottom: 2, left: 2, right: 4 },
        textColor: [30, 41, 59],
        overflow: "linebreak",
      },
      columnStyles: {
        0: { cellWidth: 74, fontStyle: "bold" },
        1: { cellWidth: 185 },
        2: { cellWidth: 78, fontStyle: "bold" },
        3: { cellWidth: usableW - 337 },
      },
    });

    y =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? y + 52) + 8;

    // Rasterize SVG chart to PNG
    const built = buildTmatAccuracyChartSvg(
      bundle,
      payload.meta.startDate,
      payload.meta.endDate
    );
    const pngDataUrl = await svgToPngDataUrl(
      built.svg,
      built.geometry.width,
      built.geometry.height,
      2
    );

    const imgW = usableW;
    const imgH = (built.geometry.height / built.geometry.width) * imgW;
    doc.addImage(pngDataUrl, "PNG", margin, y, imgW, imgH);
    y += imgH + 8;

    // Compact chart legend text
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    const zoneText = TMAT_DEPTH_ZONES.map((z) => z.label).join(" | ");
    const legLines = doc.splitTextToSize(
      `Seri: Titik IoT (${built.iotCount}) | Garis manual (${built.manualCount}) | Wajik kalibrasi (${built.calibCount}) | Batang curah hujan (${built.rainCount}). Zona: ${zoneText}`,
      usableW
    );
    doc.text(legLines, margin, y);
    y += legLines.length * 10 + 6;

    // Diagnosis
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text("Diagnosis teknis:", margin, y);
    y += 12;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(31, 41, 55);
    const diagLines = doc.splitTextToSize(sm.diagnosis, usableW);
    doc.text(diagLines, margin, y);
    y += diagLines.length * 11 + 8;

    // Manual comparison table (last 10)
    if (bundle.manualDetails.length > 0) {
      if (y > pageHeight - 110) {
        doc.addPage();
        y = 34;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text("Perbandingan data manual dan IoT serta saran kalibrasi", margin, y);
      y += 5;

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [
          [
            "Waktu manual (WIB)",
            "Manual (cm)",
            "IoT (cm)",
            "Selisih (cm)",
            "Kalibrasi (m)",
            "Saran (m)",
            "Status",
          ],
        ],
        body: bundle.manualDetails.slice(-10).map((d) => [
          formatWaktuTabelId(d.waktuManual),
          formatAngkaId(d.manualCm, 1),
          formatAngkaId(d.iotCm, 1),
          formatAngkaId(d.selisihCm, 1, true),
          formatAngkaId(d.kalibrasiSaatItuM, 3),
          formatAngkaId(d.saranKalibrasiM, 3),
          d.statusTitik,
        ]),
        styles: {
          fontSize: 7.5,
          cellPadding: 3,
          lineColor: [203, 213, 225],
          lineWidth: 0.4,
          overflow: "linebreak",
        },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: 255,
          fontStyle: "bold",
        },
        columnStyles: {
          0: { cellWidth: 100 },
          1: { cellWidth: 52, halign: "right" },
          2: { cellWidth: 48, halign: "right" },
          3: { cellWidth: 56, halign: "right" },
          4: { cellWidth: 62, halign: "right" },
          5: { cellWidth: 56, halign: "right" },
          6: { cellWidth: usableW - 374 },
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });

      y =
        ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY ?? y + 40) + 10;
    }

    // Rain evaluation table (last 8)
    if (bundle.rainDetails.length > 0) {
      if (y > pageHeight - 100) {
        doc.addPage();
        y = 34;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text("Evaluasi respon hujan dalam 6 jam", margin, y);
      y += 5;

      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [
          [
            "Mulai hujan (WIB)",
            "Total (mm)",
            "Awal (cm)",
            "Terdangkal 6 jam (cm)",
            "Naik (cm)",
            "Status respon",
          ],
        ],
        body: bundle.rainDetails.slice(-8).map((r) => [
          formatWaktuTabelId(r.mulaiHujan),
          formatAngkaId(r.totalHujanMm, 1),
          formatAngkaId(r.baselineTmatCm, 1),
          formatAngkaId(r.puncakNaikTmatCm, 1),
          formatAngkaId(r.kenaikanCm, 1, true),
          r.statusRespon,
        ]),
        styles: {
          fontSize: 7.5,
          cellPadding: 3,
          lineColor: [203, 213, 225],
          lineWidth: 0.4,
          overflow: "linebreak",
        },
        headStyles: {
          fillColor: [51, 65, 85],
          textColor: 255,
          fontStyle: "bold",
        },
        columnStyles: {
          0: { cellWidth: 102 },
          1: { cellWidth: 54, halign: "right" },
          2: { cellWidth: 58, halign: "right" },
          3: { cellWidth: 98, halign: "right" },
          4: { cellWidth: 58, halign: "right" },
          5: { cellWidth: usableW - 370 },
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
      });
    }
  }

  doc.save(fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`);
}
