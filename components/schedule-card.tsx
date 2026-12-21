/* eslint-disable @next/next/no-img-element */
'use client';

import { Open_Sans, Poppins } from 'next/font/google';
import {
    ASSET_BASE,
    ASSET_FILES,
    CARD_HEIGHT,
    CARD_WIDTH,
    DAY_NAMES,
    formatTime,
    type CardModel,
    type DayCell,
    type VenueBlock,
} from '@/lib/schedule-card-utils';
import { MarkerType } from '@/lib/schedule-card-utils';

// Kartu digambar dengan inline style (tanpa kelas Tailwind) pada ukuran tetap
// 2000 x 1414 px, supaya hasil PNG dari html2canvas sama persis dengan tampilan layar.

const poppins = Poppins({
    subsets: ['latin'],
    weight: ['300', '400', '500', '600', '700', '800'],
    style: ['normal', 'italic'],
});
const openSans = Open_Sans({ subsets: ['latin'], weight: ['400', '600', '700'] });

const POPPINS = poppins.style.fontFamily;
const OPEN_SANS = openSans.style.fontFamily;

const INK = '#1F3A56';
const GRID = '#2B3F59';
const MUTED = '#9AA5B1';
const CELL_W = 168;
const CELL_H = 135;
const HEAD_H = 84;
const LINE = `2px solid ${GRID}`;

const WEEKDAY_HEADERS = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU', 'MINGGU'];

/** **tebal** -> <strong>. Hanya itu yang didukung. */
function rich(text: string) {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
            <strong key={i} style={{ fontWeight: 700 }}>{part.slice(2, -2)}</strong>
        ) : (
            <span key={i}>{part}</span>
        )
    );
}

function nameFontSize(lines: string[]) {
    const maxLen = Math.max(...lines.map((l) => l.length));
    if (lines.length === 1) return maxLen <= 3 ? 190 : Math.min(165, Math.floor(540 / (maxLen * 0.68)));
    return Math.min(112, Math.floor(540 / (maxLen * 0.68)));
}

const lineCount = (venues: VenueBlock[]) => venues.reduce((n, v) => n + 1 + v.lines.length, 0);

/**
 * Bagi blok venue ke satu atau dua kolom (CSS columns tidak didukung html2canvas).
 * Urutan blok dipertahankan; titik potong dipilih supaya kolom terpanjang sependek mungkin.
 */
function splitColumns(venues: VenueBlock[]): VenueBlock[][] {
    const total = lineCount(venues);
    if (total <= 7 || venues.length < 2) return [venues];

    let best = 1;
    let bestMax = Infinity;
    for (let i = 1; i < venues.length; i++) {
        const left = lineCount(venues.slice(0, i));
        const max = Math.max(left, total - left);
        if (max < bestMax) {
            bestMax = max;
            best = i;
        }
    }
    return [venues.slice(0, best), venues.slice(best)];
}

/** Lebar maksimum gambar tulisan (PSF, Family Fun Day, dst.) di dalam satu sel. */
const TEXT_MAX_W = 158;

function SportGlyph({ s, h }: { s: DayCell['sports'][number]; h: number }) {
    if (s.icon === 'other') {
        return (
            <div
                style={{
                    maxWidth: 148,
                    minHeight: h < 70 ? 40 : 52,
                    padding: '4px 12px',
                    borderRadius: 14,
                    border: `3px solid ${INK}`,
                    color: INK,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    lineHeight: 1.1,
                    fontFamily: POPPINS,
                    fontWeight: 700,
                    fontSize: h < 70 ? 19 : 23,
                }}
            >
                {s.label}
            </div>
        );
    }
    return <img src={`${ASSET_BASE}/${ASSET_FILES[s.icon]}`} alt={s.label} style={{ height: h, width: 'auto', objectFit: 'contain' }} />;
}

function Cell({ cell, first }: { cell: DayCell; first: boolean }) {
    // Gambar bertuliskan (penanda event, Family Fun Day) berada di DEPAN; ikon olahraga di BELAKANG.
    const fronts: MarkerType[] = cell.marker ? [cell.marker] : [];
    const backs = cell.sports.filter((s) => {
        if (s.icon !== 'fun_day') return true;
        if (!fronts.includes('fun_day')) fronts.push('fun_day');
        return false;
    });

    const hasFront = fronts.length > 0;
    const hasBack = backs.length > 0;
    const frontMaxH = fronts.length > 1 ? 40 : hasBack ? 64 : 90;
    const backH = hasFront ? (backs.length > 1 ? 56 : 76) : backs.length > 1 ? 66 : 96;
    const backBottom = hasFront ? (fronts.length > 1 ? 52 : 44) : 7;

    return (
        <div
            style={{
                position: 'relative',
                width: CELL_W,
                height: CELL_H,
                boxSizing: 'border-box',
                borderRight: LINE,
                borderBottom: LINE,
                borderLeft: first ? LINE : 'none',
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    left: 8,
                    top: 6,
                    fontFamily: POPPINS,
                    fontWeight: 500,
                    fontSize: 26,
                    lineHeight: 1.2,
                    color: cell.inMonth ? INK : MUTED,
                }}
            >
                {cell.day}
            </div>

            {hasBack && (
                <div style={{ position: 'absolute', left: 0, right: 0, bottom: backBottom, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }}>
                    {backs.map((s) => (
                        <SportGlyph key={s.key} s={s} h={backH} />
                    ))}
                </div>
            )}

            {hasFront && (
                <div style={{ position: 'absolute', left: 0, right: 0, bottom: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                    {fronts.map((f) => (
                        <img
                            key={f}
                            src={`${ASSET_BASE}/${ASSET_FILES[f]}`}
                            alt={f}
                            style={{ maxWidth: TEXT_MAX_W, maxHeight: frontMaxH, width: 'auto', height: 'auto' }}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

export function ScheduleCard({ model }: { model: CardModel }) {
    const { theme } = model;

    const columns = splitColumns(model.venues);
    const maxLines = Math.max(...columns.map(lineCount));
    // Dua kolom hanya selebar ~336px, jadi hurufnya harus lebih kecil agar baris jam tidak terbungkus.
    const venueFont =
        columns.length === 2 ? (maxLines <= 6 ? 26 : 23) : maxLines <= 5 ? 36 : maxLines <= 7 ? 29 : 25;
    const lineFont = Math.round(venueFont * 0.9);

    const noteChars = model.notes.reduce((n, x) => n + x.text.length + (x.dates?.length ?? 0), 0);
    const noteFont = noteChars > 700 ? 24 : noteChars > 450 ? 27 : 30;

    const nameSize = nameFontSize(model.nameLines);
    const twoLine = model.nameLines.length > 1;

    return (
        <div
            data-schedule-card
            // light: kartu diekspor ke PNG, jadi harus tetap terang walau panel dalam dark mode
            className="light text-foreground"
            style={{
                position: 'relative',
                width: CARD_WIDTH,
                height: CARD_HEIGHT,
                background: '#FFFFFF',
                overflow: 'hidden',
                fontFamily: OPEN_SANS,
            }}
        >
            {/* Header */}
            <div
                style={{
                    position: 'absolute',
                    left: 72,
                    top: 113,
                    width: 1856,
                    height: 297,
                    borderRadius: 30,
                    background: theme.headerBg,
                    color: theme.headerText,
                    display: 'flex',
                    alignItems: 'center',
                    fontFamily: POPPINS,
                    overflow: 'hidden',
                }}
            >
                <div style={{ width: 520, display: 'flex', justifyContent: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                        <div style={{ fontSize: 88, fontStyle: 'italic', fontWeight: 400, lineHeight: 1 }}>{model.monthLabel}</div>
                        <div style={{ fontSize: 70, fontWeight: 700, lineHeight: 1, marginTop: 4, marginRight: 24 }}>{model.year}</div>
                    </div>
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                    {model.nameLines.map((line) => (
                        <div key={line} style={{ fontSize: nameSize, fontWeight: 700, lineHeight: twoLine ? 0.95 : 1 }}>
                            {line}
                        </div>
                    ))}
                    <div style={{ fontSize: twoLine ? 40 : 52, fontWeight: 700, lineHeight: 1.1, marginTop: 8 }}>{model.subtitle}</div>
                </div>

                <div style={{ width: 760, boxSizing: 'border-box', paddingLeft: 24, paddingRight: 36, display: 'flex', gap: 28 }}>
                    {columns.map((col, ci) => (
                        <div key={ci} style={{ flex: 1 }}>
                            {col.map((v) => (
                                <div key={v.venueName} style={{ marginBottom: 8 }}>
                                    <div style={{ fontSize: venueFont, fontWeight: 700, lineHeight: 1.2 }}>{v.venueName}</div>
                                    {v.lines.map((l) => (
                                        <div key={`${l.day}${l.start}${l.end}`} style={{ fontSize: lineFont, lineHeight: 1.25 }}>
                                            <span style={{ fontWeight: 600 }}>{DAY_NAMES[l.day]}</span>{' '}
                                            <span style={{ fontStyle: 'italic' }}>
                                                ({formatTime(l.start)} - {formatTime(l.end)})
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
            </div>

            {/* NOTE */}
            <div
                style={{
                    position: 'absolute',
                    left: 72,
                    top: 440,
                    width: 609,
                    height: 911,
                    borderRadius: 30,
                    background: theme.noteBg,
                    color: theme.noteText,
                    padding: '28px 34px',
                    boxSizing: 'border-box',
                    overflow: 'hidden',
                }}
            >
                <div style={{ fontFamily: POPPINS, fontWeight: 800, fontSize: 92, lineHeight: 1.1 }}>NOTE :</div>

                <div style={{ marginTop: 14, fontSize: noteFont, lineHeight: 1.3 }}>
                    {model.notes.map((n, i) =>
                        n.kind === 'bullet' ? (
                            <div key={i} style={{ display: 'flex', gap: 14, marginBottom: 12, textAlign: 'justify' }}>
                                <span>•</span>
                                <span style={{ flex: 1 }}>
                                    {n.dates}: {rich(n.text)}
                                </span>
                            </div>
                        ) : (
                            <div key={i} style={{ marginBottom: 14, textAlign: 'justify' }}>
                                {rich(n.text)}
                            </div>
                        )
                    )}
                </div>
            </div>

            {/* Kalender */}
            <div style={{ position: 'absolute', left: 731, top: 450 }}>
                <div style={{ display: 'flex' }}>
                    {WEEKDAY_HEADERS.map((d, i) => (
                        <div
                            key={d}
                            style={{
                                width: CELL_W,
                                height: HEAD_H,
                                boxSizing: 'border-box',
                                borderTop: LINE,
                                borderRight: LINE,
                                borderBottom: LINE,
                                borderLeft: i === 0 ? LINE : 'none',
                                display: 'flex',
                                alignItems: 'center',
                                paddingLeft: 26,
                                fontFamily: POPPINS,
                                fontWeight: 600,
                                fontSize: 26,
                                letterSpacing: 3,
                                color: INK,
                            }}
                        >
                            {d}
                        </div>
                    ))}
                </div>

                {model.weeks.map((row, wi) => (
                    <div key={wi} style={{ display: 'flex' }}>
                        {row.map((cell, ci) => (
                            <Cell key={ci} cell={cell} first={ci === 0} />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}