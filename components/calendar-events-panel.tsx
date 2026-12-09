'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DatePicker } from '@/components/date-picker';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { toIso } from '@/lib/bulk-schedule-utils';
import {
    EVENT_TYPE_LABELS,
    formatDateRange,
    type CalendarEventType,
    type CardBranch,
    type CardEvent,
} from '@/lib/schedule-card-utils';

// Teks catatan yang terisi otomatis saat jenis dipilih. Bebas diubah sebelum disimpan.
const NOTE_PRESETS: Record<CalendarEventType, string> = {
    psf: 'Kegiatan kelas diliburkan karena adanya acara Playpro Sport Festival.',
    off: 'Kegiatan kelas diliburkan dalam rangka memperingati Hari Natal.',
    fun_day: '',
    info: '',
};

const ALL = 'all';

interface Props {
    branches: CardBranch[];
    categories: { id: string | number; name: string }[];
    events: CardEvent[];
    /** Dipanggil setelah event ditambah atau dihapus, untuk memuat ulang daftar. */
    onChanged: () => void;
}

export function CalendarEventsPanel({ branches, categories, events, onChanged }: Props) {
    const [branchId, setBranchId] = useState(ALL);
    const [categoryId, setCategoryId] = useState(ALL);
    const [type, setType] = useState<CalendarEventType>('psf');
    const [date, setDate] = useState<Date | undefined>();
    const [endDate, setEndDate] = useState<Date | undefined>();
    const [note, setNote] = useState(NOTE_PRESETS.psf);
    const [isSaving, setIsSaving] = useState(false);

    const branchName = useMemo(() => new Map(branches.map((b) => [String(b.id), b.name])), [branches]);
    const categoryName = useMemo(() => new Map(categories.map((c) => [String(c.id), c.name])), [categories]);

    const changeType = (next: CalendarEventType) => {
        // Ganti teks hanya bila masih berupa bawaan; jangan timpa ketikan admin.
        if (note === NOTE_PRESETS[type]) setNote(NOTE_PRESETS[next]);
        setType(next);
    };

    const rangeError =
        date && endDate && endDate < date ? 'End date must be on or after start date' : null;

    const handleAdd = async () => {
        if (!date) {
            toast.error('Choose a date first');
            return;
        }
        if (rangeError) {
            toast.error(rangeError);
            return;
        }
        if (type === 'info' && !note.trim()) {
            toast.error('Write the note text');
            return;
        }

        try {
            setIsSaving(true);
            await apiRequest('/admin/calendar-event', {
                method: 'POST',
                body: {
                    branch_id: branchId === ALL ? null : Number(branchId),
                    category_id: categoryId === ALL ? null : Number(categoryId),
                    type,
                    date: toIso(date),
                    end_date: endDate ? toIso(endDate) : null,
                    note: note.trim() || null,
                },
            });
            toast.success('Event saved');
            setDate(undefined);
            setEndDate(undefined);
            onChanged();
        } catch (error) {
            console.error('Save calendar event error:', error);
            toast.error(getErrorMessage(error, 'Failed to save event'));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (event: CardEvent) => {
        if (!window.confirm(`Delete this event (${formatDateRange(event.date, event.end_date)})?`)) return;

        try {
            await apiRequest(`/admin/calendar-event/${event.id}`, { method: 'DELETE' });
            toast.success('Event deleted');
            onChanged();
        } catch (error) {
            console.error('Delete calendar event error:', error);
            toast.error(getErrorMessage(error, 'Failed to delete event'));
        }
    };

    return (
        <div className="space-y-5">
            <div className="space-y-3 rounded-xl border p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                        <Label>Type</Label>
                        <Select value={type} onValueChange={(v) => changeType(v as CalendarEventType)}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {(Object.keys(EVENT_TYPE_LABELS) as CalendarEventType[]).map((t) => (
                                    <SelectItem key={t} value={t}>{EVENT_TYPE_LABELS[t]}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label>Branch</Label>
                        <Select value={branchId} onValueChange={setBranchId}>
                            <SelectTrigger>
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
                    <div className="space-y-1">
                        <Label>Category</Label>
                        <Select value={categoryId} onValueChange={setCategoryId}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>All categories</SelectItem>
                                {categories.map((c) => (
                                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                        <Label>Date</Label>
                        <DatePicker value={date} onChange={setDate} modal={true} />
                    </div>
                    <div className="space-y-1">
                        <Label>End date (optional, for several days)</Label>
                        <DatePicker value={endDate} onChange={setEndDate} modal={true} />
                    </div>
                    {rangeError && <p className="text-xs text-red-600 sm:col-span-2">{rangeError}</p>}
                </div>

                <div className="space-y-1">
                    <Label>Note text (shown in the NOTE panel)</Label>
                    <Textarea
                        value={note}
                        maxLength={500}
                        rows={3}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder={
                            type === 'info'
                                ? 'e.g. Untuk memeriahkan bulan Desember, PlayPro Academy akan mengadakan **SPECIAL FAMILY FUN DAY**'
                                : 'Optional. Shown as a bullet with the date in front.'
                        }
                    />
                    <p className="text-xs text-muted-foreground">
                        Wrap words in **double asterisks** to make them bold. The icon only appears on days when the
                        branch has classes.
                    </p>
                </div>

                <div className="flex justify-end">
                    <Button type="button" size="sm" onClick={handleAdd} disabled={isSaving}>
                        <IconPlus className="w-4 h-4" /> {isSaving ? 'Saving...' : 'Add event'}
                    </Button>
                </div>
            </div>

            <div className="space-y-2">
                <Label>Events this month ({events.length})</Label>
                {events.length === 0 ? (
                    <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                        No events for this month.
                    </p>
                ) : (
                    <div className="divide-y rounded-md border text-sm">
                        {events.map((e) => (
                            <div key={e.id} className="flex items-start justify-between gap-3 px-3 py-2">
                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium">{formatDateRange(e.date, e.end_date)}</span>
                                        <Badge variant="secondary">{EVENT_TYPE_LABELS[e.type]}</Badge>
                                        <span className="text-xs text-muted-foreground">
                                            {e.branch_id == null ? 'All branches' : branchName.get(String(e.branch_id)) ?? `Branch ${e.branch_id}`}
                                            {' · '}
                                            {e.category_id == null ? 'All categories' : categoryName.get(String(e.category_id)) ?? `Category ${e.category_id}`}
                                        </span>
                                    </div>
                                    {e.note && <p className="text-muted-foreground">{e.note}</p>}
                                </div>
                                <Button type="button" variant="ghost" size="icon-sm" title="Delete" onClick={() => handleDelete(e)}>
                                    <IconTrash className="w-4 h-4 text-red-600" />
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
