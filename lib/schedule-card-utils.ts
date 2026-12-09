// Logika murni untuk kartu jadwal bulanan (tanpa React) supaya mudah diuji.
//
// Satu kartu = satu cabang + satu kategori kelas dalam satu bulan. Seluruh isi kartu
// diturunkan dari data jadwal (schedules), kelas (classes), dan penanda hari khusus
// (calendar_events).

export const CARD_WIDTH = 2000;
export const CARD_HEIGHT = 1414;

/** Folder aset di /public. Ganti bila folder Anda bernama lain. */
export const ASSET_BASE = '/schedule';

export const ASSET_FILES = {
    soccer: 'soccer.png',
    basketball: 'basketball.png',
    tennis: 'tennis.png',
    padel: 'padel.png',
    baseball: 'baseball.png',
    fun_day: 'family-fun-day.png',
    psf: 'psf.png',
    special_class: 'special-class.png',
    assessment_day: 'assessment-day.png',
    coaching_clinic: 'coaching-clinic.png',
    holiday_camp: 'holiday-camp.png',
    off: 'off.png', // otomatis untuk hari yang seluruh sesinya dibatalkan
} as const;

export const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** Indeks = Date.getDay() (0 = Minggu). */
export const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export type CalendarEventType =
    | 'fun_day'
    | 'special_class'
    | 'assessment_day'
    | 'coaching_clinic'
    | 'holiday_camp'
    | 'psf';
/** Ikon penanda di kalender. 'off' hanya dibuat otomatis dari sesi yang dibatalkan. */
export type MarkerType = CalendarEventType | 'off';
export type SportIcon = 'soccer' | 'basketball' | 'tennis' | 'padel' | 'baseball' | 'fun_day' | 'other';

export const EVENT_TYPE_LABELS: Record<CalendarEventType, string> = {
    fun_day: 'Family Fun Day',
    special_class: 'Special Class',
    assessment_day: 'Assessment Day',
    coaching_clinic: 'Coaching Clinic',
    holiday_camp: 'Holiday Camp',
    psf: 'Playpro Sports Festival (PSF)',
};

// -- Tipe masukan -------------------------------------------------------------

type Id = string | number;

export interface CardBranch {
    id: Id;
    name: string;
}

export interface CardClass {
    id: Id;
    name: string;
    branch_id: Id;
    sport_id?: Id | null;
    category_id?: Id | null;
    sport?: { id: Id; name: string } | null;
    category?: { id: Id; name: string } | null;
}

export interface CardSchedule {
    id: number;
    class_id: Id;
    venue_id: Id;
    /** YYYY-MM-DD (atau ISO yang diawali tanggal). */
    date: string;
    /** HH:mm atau HH:mm:ss. */
    start_time: string;
    end_time: string;
    status?: 'scheduled' | 'cancelled';
    venue?: { id: Id; name: string } | null;
}

export interface CardEvent {
    id: number;
    branch_id: Id | null;
    category_id: Id | null;
    date: string;
    end_date: string | null;
    type: CalendarEventType;
    note: string | null;
}

// -- Tipe keluaran ------------------------------------------------------------

export interface CardTheme {
    headerBg: string;
    headerText: string;
    noteBg: string;
    noteText: string;
}

export interface DayCell {
    /** null untuk hari bulan sebelumnya (hanya angka abu-abu). */
    date: string | null;
    day: number;
    inMonth: boolean;
    marker?: MarkerType;
    sports: { key: string; label: string; icon: SportIcon }[];
}

export interface VenueLine {
    day: number;
    start: string;
    end: string;
}

export interface VenueBlock {
    venueName: string;
    lines: VenueLine[];
}

export interface NoteItem {
    kind: 'bullet' | 'paragraph';
    text: string;
    /** Rentang tanggal berformat, hanya untuk kind = bullet. */
    dates?: string;
}

export interface CardModel {
    key: string;
    branchId: string;
    branchName: string;
    nameLines: string[];
    categoryLabel: string;
    subtitle: string;
    isJunior: boolean;
    theme: CardTheme;
    year: number;
    month: number;
    monthLabel: string;
    venues: VenueBlock[];
    /** Baris-baris kalender Senin..Minggu. Sel setelah tanggal terakhir bulan tidak dibuat. */
    weeks: DayCell[][];
    notes: NoteItem[];
    sessionCount: number;
}

// -- Tanggal ------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');

const parse = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
};

const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Semua tanggal dari start sampai end (inklusif). Dibatasi supaya data salah tidak memutar lama. */
function eachDate(start: string, end: string | null): string[] {
    const out: string[] = [];
    const last = parse(end ?? start);
    for (let d = parse(start), i = 0; d <= last && i < 62; d.setDate(d.getDate() + 1), i++) {
        out.push(toIso(d));
    }
    return out;
}

/** "12 Desember 2026", "12 - 13 Desember 2026", atau "30 Desember 2026 - 2 Januari 2027". */
export function formatDateRange(start: string, end?: string | null): string {
    const a = parse(start);
    const label = (d: Date) => `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
    if (!end || end.slice(0, 10) === start.slice(0, 10)) return label(a);

    const b = parse(end);
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
        return `${a.getDate()} - ${b.getDate()} ${MONTH_NAMES[b.getMonth()]} ${b.getFullYear()}`;
    }
    return `${label(a)} - ${label(b)}`;
}

/** "10:00:00" -> "10.00" */
export const formatTime = (t: string) => t.slice(0, 5).replace(':', '.');

// -- Kelas, olahraga, tema ----------------------------------------------------

const normName = (v: string | null | undefined) => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function classInfo(c: CardClass) {
    // Nama kelas: "Sport - Kategori - Branch". Dipakai sebagai cadangan bila relasi tidak ada.
    const [seg0 = '', seg1 = ''] = c.name.split(' - ').map((s) => s.trim());

    const sportId = c.sport_id ?? c.sport?.id ?? null;
    const categoryId = c.category_id ?? c.category?.id ?? null;

    return {
        sportKey: sportId != null ? String(sportId) : seg0.toLowerCase(),
        sportLabel: c.sport?.name ?? seg0,
        categoryId: categoryId != null ? String(categoryId) : null,
        // Dikelompokkan menurut NAMA kategori (bukan id) supaya kategori ganda dengan nama sama
        // ("Toddler" terdaftar dua kali, atau ada kelas tanpa category_id) tetap menjadi satu kartu.
        categoryKey: normName(c.category?.name ?? seg1) || 'umum',
        categoryLabel: (c.category?.name ?? seg1 ?? '').trim() || 'Umum',
    };
}

export function sportIconKey(sportName: string): SportIcon {
    const n = sportName.toLowerCase();
    if (/family\s*fun/.test(n)) return 'fun_day';
    if (/padel/.test(n)) return 'padel';
    if (/baseball|bisbol/.test(n)) return 'baseball';
    if (/soccer|sepak|futsal|football/.test(n)) return 'soccer';
    if (/basket/.test(n)) return 'basketball';
    if (/tennis|tenis/.test(n)) return 'tennis';
    return 'other';
}

const BRANCH_THEMES: { match: RegExp; bg: string; text: string }[] = [
    { match: /bsd/i, bg: '#F6E733', text: '#1F3A56' },
    { match: /vida/i, bg: '#5CE1E6', text: '#FFFFFF' }, // sebelum "bekasi" supaya "Vida Bekasi" kena sini
    { match: /bekasi/i, bg: '#049FD9', text: '#FFFFFF' },
    { match: /bandung/i, bg: '#FF3131', text: '#FFFFFF' },
    { match: /depok/i, bg: '#0097B2', text: '#FFFFFF' },
    { match: /selatan/i, bg: '#FF6B1F', text: '#FFFFFF' },
    { match: /timur/i, bg: '#7ED957', text: '#FFFFFF' },
    { match: /utara/i, bg: '#1F3A56', text: '#FFFFFF' },
    { match: /karawang/i, bg: '#FDAE20', text: '#FFFFFF' },
];

const FALLBACK_COLORS = ['#8C52FF', '#FF66C4', '#00BF63', '#FF914D', '#38B6FF', '#C1272D'];

const JUNIOR_THEME: CardTheme = {
    headerBg: '#033183',
    headerText: '#FFFFFF',
    noteBg: '#FF3300',
    noteText: '#FFFFFF',
};

export function getCardTheme(branchName: string, branchId: string, isJunior: boolean): CardTheme {
    if (isJunior) return JUNIOR_THEME;

    const hit = BRANCH_THEMES.find((t) => t.match.test(branchName));
    const bg = hit?.bg ?? FALLBACK_COLORS[Math.abs(hashCode(branchId)) % FALLBACK_COLORS.length];
    const text = hit?.text ?? '#FFFFFF';
    return { headerBg: bg, headerText: text, noteBg: bg, noteText: text };
}

function hashCode(s: string) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
}

/** Nama cabang satu kata tetap satu baris; dua kata atau lebih jadi dua baris. */
export function splitBranchName(name: string): string[] {
    const words = name.trim().split(/\s+/);
    if (words.length < 2) return [name.trim()];
    return [words[0], words.slice(1).join(' ')];
}

const categorySubtitle = (label: string) => (/class/i.test(label) ? label : `${label} Class`);

// -- Kalender -----------------------------------------------------------------

function buildGrid(year: number, month: number) {
    const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(year, month, 0).getDate();
    const prevDays = new Date(year, month - 1, 0).getDate();

    const cells: { date: string | null; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < lead; i++) {
        cells.push({ date: null, day: prevDays - lead + 1 + i, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
        cells.push({ date: `${year}-${pad(month)}-${pad(d)}`, day: d, inMonth: true });
    }

    const rows: typeof cells[] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
}

// Bila beberapa event jatuh di hari yang sama, yang angkanya lebih kecil yang tampil.
const MARKER_PRIORITY: Record<CalendarEventType, number> = {
    psf: 0,
    holiday_camp: 1,
    special_class: 2,
    assessment_day: 3,
    coaching_clinic: 4,
    fun_day: 5,
};
// Baris lama di database dengan jenis yang sudah dihapus ('off', 'info') tidak punya ikon.
const isMarker = (t: string): t is CalendarEventType => t in MARKER_PRIORITY;

// -- Pembangun kartu ----------------------------------------------------------

export interface BuildArgs {
    year: number;
    /** 1-12 */
    month: number;
    schedules: CardSchedule[];
    classes: CardClass[];
    branches: CardBranch[];
    events: CardEvent[];
}

interface Group {
    branchId: string;
    categoryIds: Set<string>;
    categoryKey: string;
    categoryLabel: string;
    items: { s: CardSchedule; date: string; sportKey: string; sportLabel: string }[];
}

export function buildCards({ year, month, schedules, classes, branches, events }: BuildArgs): CardModel[] {
    const monthPrefix = `${year}-${pad(month)}`;
    const monthStart = `${monthPrefix}-01`;
    const monthEnd = `${monthPrefix}-${pad(new Date(year, month, 0).getDate())}`;

    const classById = new Map(classes.map((c) => [String(c.id), c]));
    const catNameById = new Map<string, string>();
    for (const c of classes) {
        const id = c.category_id ?? c.category?.id;
        if (id != null && c.category?.name) catNameById.set(String(id), normName(c.category.name));
    }
    const branchNameById = new Map(branches.map((b) => [String(b.id), b.name]));

    // 1. Kelompokkan sesi per cabang + kategori.
    const groups = new Map<string, Group>();
    for (const s of schedules) {
        const date = s.date.slice(0, 10);
        if (!date.startsWith(monthPrefix)) continue;

        const cls = classById.get(String(s.class_id));
        if (!cls) continue;

        const info = classInfo(cls);
        const key = `${cls.branch_id}|${info.categoryKey}`;

        let g = groups.get(key);
        if (!g) {
            g = {
                branchId: String(cls.branch_id),
                categoryIds: new Set<string>(),
                categoryKey: info.categoryKey,
                categoryLabel: info.categoryLabel,
                items: [],
            };
            groups.set(key, g);
        }
        if (info.categoryId != null) g.categoryIds.add(info.categoryId);
        g.items.push({ s, date, sportKey: info.sportKey, sportLabel: info.sportLabel });
    }

    // 2. Bangun satu kartu per kelompok.
    const cards: CardModel[] = [];
    for (const [key, g] of groups) {
        const branchName = branchNameById.get(g.branchId) ?? `Branch ${g.branchId}`;
        const isJunior = /junior/i.test(g.categoryLabel);

        // Data per tanggal. Sesi batal tidak menampilkan olahraga; bila semua sesi hari itu batal -> OFF.
        const days = new Map<string, { active: Map<string, { label: string; icon: SportIcon }>; cancelled: number }>();
        const weekdays = new Set<number>();
        for (const { s, date, sportKey, sportLabel } of g.items) {
            weekdays.add(parse(date).getDay());

            let d = days.get(date);
            if (!d) {
                d = { active: new Map(), cancelled: 0 };
                days.set(date, d);
            }
            if (s.status === 'cancelled') d.cancelled++;
            else if (!d.active.has(sportKey)) d.active.set(sportKey, { label: sportLabel, icon: sportIconKey(sportLabel) });
        }

        // Event yang berlaku untuk kartu ini.
        const applicable = events.filter((e) => {
            const from = e.date.slice(0, 10);
            const to = (e.end_date ?? e.date).slice(0, 10);
            if (from > monthEnd || to < monthStart) return false;
            if (e.branch_id != null && String(e.branch_id) !== g.branchId) return false;
            if (e.category_id != null) {
                const id = String(e.category_id);
                const sameName = catNameById.get(id) === g.categoryKey;
                if (!g.categoryIds.has(id) && !sameName) return false;
            }
            return true;
        });

        // Penanda hanya jatuh pada hari yang memang ada kelas (hari dalam seminggu yang dipakai kartu ini).
        const markers = new Map<string, MarkerType>();
        applicable
            .filter((e) => isMarker(e.type))
            .sort((a, b) => MARKER_PRIORITY[a.type] - MARKER_PRIORITY[b.type] || a.id - b.id)
            .forEach((e) => {
                for (const date of eachDate(e.date.slice(0, 10), e.end_date?.slice(0, 10) ?? null)) {
                    if (!date.startsWith(monthPrefix) || markers.has(date)) continue;
                    if (weekdays.has(parse(date).getDay()) || days.has(date)) {
                        markers.set(date, e.type);
                    }
                }
            });

        const weeks: DayCell[][] = buildGrid(year, month).map((row) =>
            row.map((cell) => {
                if (!cell.date) return { ...cell, sports: [] };

                const d = days.get(cell.date);
                let marker = markers.get(cell.date);
                if (!marker && d && d.active.size === 0 && d.cancelled > 0) marker = 'off';

                return {
                    ...cell,
                    marker,
                    sports: marker || !d ? [] : [...d.active].map(([k, v]) => ({ key: k, ...v })),
                };
            })
        );

        // Venue -> hari + jam (unik), urut menurut hari pertama pemakaian Senin..Minggu.
        const byVenue = new Map<string, Map<string, VenueLine>>();
        for (const { s, date } of g.items) {
            const name = s.venue?.name ?? `Venue ${s.venue_id}`;
            const line: VenueLine = { day: parse(date).getDay(), start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) };
            const lines = byVenue.get(name) ?? new Map<string, VenueLine>();
            lines.set(`${line.day}|${line.start}|${line.end}`, line);
            byVenue.set(name, lines);
        }
        const monFirst = (d: number) => (d + 6) % 7;
        const venues: VenueBlock[] = [...byVenue].map(([venueName, lines]) => ({
            venueName,
            lines: [...lines.values()].sort((a, b) => monFirst(a.day) - monFirst(b.day) || a.start.localeCompare(b.start)),
        }));
        venues.sort(
            (a, b) =>
                Math.min(...a.lines.map((l) => monFirst(l.day))) - Math.min(...b.lines.map((l) => monFirst(l.day))) ||
                a.venueName.localeCompare(b.venueName)
        );

        // Catatan: setiap event ber-note menjadi satu poin bertanggal, urut menurut tanggal.
        const notes: NoteItem[] = applicable
            .filter((e) => (e.note ?? '').trim() !== '')
            .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
            .map((e): NoteItem => ({ kind: 'bullet', dates: formatDateRange(e.date, e.end_date), text: e.note!.trim() }));

        cards.push({
            key,
            branchId: g.branchId,
            branchName,
            nameLines: splitBranchName(branchName),
            categoryLabel: g.categoryLabel,
            subtitle: categorySubtitle(g.categoryLabel),
            isJunior,
            theme: getCardTheme(branchName, g.branchId, isJunior),
            year,
            month,
            monthLabel: MONTH_NAMES[month - 1],
            venues,
            weeks,
            notes,
            sessionCount: g.items.length,
        });
    }

    return cards.sort(
        (a, b) =>
            a.branchName.localeCompare(b.branchName) ||
            Number(a.isJunior) - Number(b.isJunior) ||
            a.categoryLabel.localeCompare(b.categoryLabel)
    );
}

/** Nama berkas PNG: hanya huruf, angka, spasi, titik, garis bawah, dan strip. */
export function cardFileName(m: CardModel): string {
    const raw = `Jadwal ${m.monthLabel} ${m.year} - ${m.branchName} ${m.categoryLabel}`;
    return `${raw.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim()}.png`;
}