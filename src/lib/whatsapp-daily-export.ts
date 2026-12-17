export async function renderSvgToPngBlob(
  svg: string,
  width = 2048,
  height = 1360
): Promise<Blob> {
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Gagal merender grafik SVG menjadi gambar PNG."));
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context tidak tersedia di browser.");
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), "image/png")
    );
    if (!pngBlob) {
      throw new Error("Gagal membuat file PNG dari canvas.");
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyChartImageToClipboard(
  svg: string,
  width = 2048,
  height = 1360
): Promise<{ ok: boolean; error?: string }> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return {
      ok: false,
      error:
        "Browser belum mendukung salin gambar langsung ke clipboard. Gunakan tombol Unduh PNG sebagai cadangan.",
    };
  }

  try {
    // Pass Promise<Blob> to ClipboardItem to preserve transient user activation
    const item = new ClipboardItem({
      "image/png": renderSvgToPngBlob(svg, width, height),
    });
    await navigator.clipboard.write([item]);
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error && err.message
        ? err.message
        : "Izin clipboard ditolak atau tidak tersedia.";
    return {
      ok: false,
      error: `Gagal menyalin gambar (${message}). Gunakan Unduh PNG sebagai cadangan.`,
    };
  }
}

export async function downloadChartPng(
  svg: string,
  filename: string,
  width = 2048,
  height = 1360
): Promise<void> {
  const pngBlob = await renderSvgToPngBlob(svg, width, height);
  const url = URL.createObjectURL(pngBlob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function copyWhatsappTextToClipboard(
  text: string
): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
