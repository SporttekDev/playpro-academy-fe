'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { IconDownload, IconFileZip } from '@tabler/icons-react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalendarEventsPanel } from '@/components/calendar-events-panel';
import { ScheduleCard } from '@/components/schedule-card';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { downloadAllCards, downloadCard } from '@/lib/schedule-card-export';
import {
    CARD_HEIGHT,
    CARD_WIDTH,
    MONTH_NAMES,
    buildCards,
    type CardBranch,
    type CardClass,
    type CardEvent,
    type CardModel,
    type CardSchedule,
} from '@/lib/schedule-card-utils';

const ALL = 'all';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    branches: CardBranch[];
    classes: CardClass[];
    /** Nilai awal filter dari halaman jadwal: bulan 1-12, tahun, dan id cabang atau 'all'. */
    defaultMonth: string;
    defaultYear: string;
    defaultBranch: string;
}

/** Menampilkan kartu 2000 x 1414 yang diperkecil mengikuti lebar kontainer. */
function ScaledCard({ model }: { model: CardModel }) {
    const ref = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(0.4);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        const update = () => setScale(el.clientWidth / CARD_WIDTH);
        update();

        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <div
            ref={ref}
            className="relative w-full overflow-hidden rounded-md border bg-white"
            style={{ aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}` }}
        >
            <div
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: CARD_WIDTH,
                    height: CARD_HEIGHT,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                }}
            >
                <ScheduleCard model={model} />
            </div>
        </div>
    );
}

export function ScheduleCardDialog({ open, onOpenChange, branches, classes, defaultMonth, defaultYear, defaultBranch }: Props) {
    const currentYear = new Date().getFullYear();
    const years = [currentYear - 1, currentYear, currentYear + 1];

    const [month, setMonth] = useState(defaultMonth);
    const [year, setYear] = useState(defaultYear);
    const [branchId, setBranchId] = useState(defaultBranch);

    const [schedules, setSchedules] = useState<CardSchedule[]>([]);
    const [events, setEvents] = useState<CardEvent[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);

    const requestId = useRef(0);

    // Setiap dialog dibuka, mulai dari filter yang sedang aktif di halaman.
    useEffect(() => {
        if (!open) return;
        setMonth(defaultMonth);
        setYear(defaultYear);
        setBranchId(defaultBranch);
        setSelectedKey(null);
    }, [open, defaultMonth, defaultYear, defaultBranch]);

    const load = useCallback(async () => {
        const id = ++requestId.current;
        setIsLoading(true);
        try {
            const [sch, ev] = await Promise.all([
                apiRequest<CardSchedule[]>('/admin/schedule', {
                    query: { month, year, branch_id: branchId !== ALL ? branchId : undefined },
                }),
                apiRequest<CardEvent[]>('/admin/calendar-event', { query: { month, year } }),
            ]);
            if (id !== requestId.current) return; // jawaban lama, sudah ada permintaan yang lebih baru
            setSchedules(sch.data ?? []);
            setEvents(ev.data ?? []);
        } catch (error) {
            if (id !== requestId.current) return;
            console.error('Load schedule card data error:', error);
            toast.error(getErrorMessage(error, 'Failed to load schedule data'));
        } finally {
            if (id === requestId.current) setIsLoading(false);
        }
    }, [month, year, branchId]);

    useEffect(() => {
        if (open) load();
    }, [open, load]);

    const cards = useMemo(
        () =>
            buildCards({
                year: Number(year),
                month: Number(month),
                schedules,
                classes,
                branches,
                events,
            }),
        [year, month, schedules, classes, branches, events]
    );

    const categories = useMemo(() => {
        const map = new Map<string, string>();
        classes.forEach((c) => {
            const id = c.category_id ?? c.category?.id;
            if (id != null && c.category?.name) map.set(String(id), c.category.name);
        });
        return [...map].map(([id, name]) => ({ id, name }));
    }, [classes]);

    const selected = cards.find((c) => c.key === selectedKey) ?? cards[0];
    const isBusy = busyKey !== null || zipProgress !== null;

    const handleDownload = async (model: CardModel) => {
        try {
            setBusyKey(model.key);
            await downloadCard(model);
        } catch (error) {
            console.error('Download card error:', error);
            toast.error(getErrorMessage(error, 'Failed to create the PNG'));
        } finally {
            setBusyKey(null);
        }
    };

    const handleDownloadAll = async () => {
        try {
            setZipProgress({ done: 0, total: cards.length });
            await downloadAllCards(cards, (done, total) => setZipProgress({ done, total }));
        } catch (error) {
            console.error('Download all cards error:', error);
            toast.error(getErrorMessage(error, 'Failed to create the zip'));
        } finally {
            setZipProgress(null);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !isBusy && onOpenChange(next)}>
            <DialogContent className="sm:max-w-6xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Schedule Cards</DialogTitle>
                    <DialogDescription>
                        One card per branch and category, built from the schedules of the chosen month. Add holidays
                        and notes under Events, then download the card as PNG.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-1">
                        <Label>Month</Label>
                        <Select value={month} onValueChange={setMonth}>
                            <SelectTrigger className="w-36">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {MONTH_NAMES.map((name, i) => (
                                    <SelectItem key={name} value={String(i + 1)}>{name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Year</Label>
                        <Select value={year} onValueChange={setYear}>
                            <SelectTrigger className="w-28">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {years.map((y) => (
                                    <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Branch</Label>
                        <Select value={branchId} onValueChange={setBranchId}>
                            <SelectTrigger className="w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>All branches</SelectItem>
                                {branches.map((b) => (
                                    <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <Tabs defaultValue="cards">
                    <TabsList>
                        <TabsTrigger value="cards">Cards ({cards.length})</TabsTrigger>
                        <TabsTrigger value="events">Events ({events.length})</TabsTrigger>
                    </TabsList>

                    <TabsContent value="cards" className="space-y-3">
                        {isLoading ? (
                            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Loading...</p>
                        ) : cards.length === 0 || !selected ? (
                            <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                                No schedules found for this month and branch.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_1fr]">
                                <div className="space-y-2">
                                    <Button type="button" variant="outline" size="sm" className="w-full" onClick={handleDownloadAll} disabled={isBusy}>
                                        <IconFileZip className="w-4 h-4" />
                                        {zipProgress ? `Creating ${zipProgress.done}/${zipProgress.total}...` : `Download all (${cards.length}) .zip`}
                                    </Button>

                                    <div className="max-h-[28rem] divide-y overflow-y-auto rounded-md border text-sm">
                                        {cards.map((c) => (
                                            <button
                                                key={c.key}
                                                type="button"
                                                onClick={() => setSelectedKey(c.key)}
                                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/50 ${
                                                    c.key === selected.key ? 'bg-muted' : ''
                                                }`}
                                            >
                                                <span className="min-w-0">
                                                    <span className="block truncate font-medium">{c.branchName}</span>
                                                    <span className="block truncate text-xs text-muted-foreground">
                                                        {c.categoryLabel} · {c.sessionCount} sessions
                                                    </span>
                                                </span>
                                                <span
                                                    className="h-4 w-4 shrink-0 rounded-full border"
                                                    style={{ background: c.theme.headerBg }}
                                                    aria-hidden
                                                />
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-sm font-medium">
                                            {selected.branchName} · {selected.categoryLabel}
                                        </span>
                                        <Button type="button" size="sm" onClick={() => handleDownload(selected)} disabled={isBusy}>
                                            <IconDownload className="w-4 h-4" />
                                            {busyKey === selected.key ? 'Creating...' : 'Download PNG'}
                                        </Button>
                                    </div>
                                    <ScaledCard model={selected} />
                                </div>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="events">
                        <CalendarEventsPanel
                            branches={branches}
                            categories={categories}
                            events={events}
                            onChanged={load}
                        />
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}
