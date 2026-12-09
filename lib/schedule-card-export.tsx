'use client';

import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import html2canvas from 'html2canvas-pro';
import JSZip from 'jszip';
import { ScheduleCard } from '@/components/schedule-card';
import { CARD_HEIGHT, CARD_WIDTH, cardFileName, type CardModel } from '@/lib/schedule-card-utils';

/** Tunggu font dan semua gambar kartu selesai dimuat sebelum difoto. */
async function waitForAssets(root: HTMLElement) {
    await document.fonts.ready;

    const images = Array.from(root.querySelectorAll('img'));
    await Promise.all(
        images.map(
            (img) =>
                img.complete
                    ? Promise.resolve()
                    : new Promise<void>((resolve) => {
                          img.onload = () => resolve();
                          img.onerror = () => resolve(); // gambar hilang tidak boleh menggantung proses
                      })
        )
    );
}

/** Render satu kartu pada ukuran penuh (2000 x 1414) di luar layar, lalu jadikan PNG. */
export async function renderCardToBlob(model: CardModel): Promise<Blob> {
    const host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-10000px;top:0;width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;pointer-events:none;`;
    document.body.appendChild(host);

    const root = createRoot(host);
    try {
        flushSync(() => root.render(<ScheduleCard model={model} />));

        const node = host.firstElementChild as HTMLElement;
        await waitForAssets(node);

        const canvas = await html2canvas(node, {
            width: CARD_WIDTH,
            height: CARD_HEIGHT,
            scale: 1,
            backgroundColor: '#ffffff',
            useCORS: true,
            logging: false,
        });

        return await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to create PNG'))), 'image/png')
        );
    } finally {
        root.unmount();
        host.remove();
    }
}

export function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function downloadCard(model: CardModel) {
    downloadBlob(await renderCardToBlob(model), cardFileName(model));
}

/** Semua kartu menjadi satu berkas .zip berisi PNG. Diproses satu per satu agar memori aman. */
export async function downloadAllCards(models: CardModel[], onProgress?: (done: number, total: number) => void) {
    if (models.length === 0) return;

    const zip = new JSZip();
    const used = new Set<string>();

    for (let i = 0; i < models.length; i++) {
        const blob = await renderCardToBlob(models[i]);

        let name = cardFileName(models[i]);
        if (used.has(name)) name = name.replace(/\.png$/, ` (${i + 1}).png`);
        used.add(name);

        zip.file(name, blob);
        onProgress?.(i + 1, models.length);
    }

    const { monthLabel, year } = models[0];
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `Jadwal ${monthLabel} ${year}.zip`);
}
