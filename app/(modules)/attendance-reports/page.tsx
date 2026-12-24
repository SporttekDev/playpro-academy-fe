'use client'

import { useCallback, useEffect, useMemo, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/data-table';
import { Button } from '@/components/ui/button';
import {
    IconFilePencil,
    IconDownload,
    IconUpload,
    IconReload,
    IconAlertTriangle,
    IconClockExclamation,
} from '@tabler/icons-react';
import Cookies from 'js-cookie';
import { toast } from 'sonner';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import Link from 'next/link';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Input } from '@/components/ui/input';

interface AttendanceReport {
    id: number;
    schedule_id: string;
    coach_id: string;
    play_kid_id: string;
    attendance: boolean;
    // Isi catatan tidak dikirim di daftar, hanya penanda apakah sudah terisi.
    has_notes: boolean;
    overall: number;
    submitted_at: string | null;
    schedule: Schedule;
    coach: Coach;
    play_kid: PlayKid;
}

interface Schedule {
    id: number;
    class_id: string;
    venue_id: string;
    start_time: string;
    end_time: string;
    date: string;
    class_model: Class;
    venue: Venue;
}

interface Coach {
    id: number;
    user?: {
        name: string;
    };
}

interface PlayKid {
    id: number;
    name: string;
}

interface Class {
    id: number;
    name: string;
    branch_id: number;
    branch: Branch;
}

interface Branch {
    id: number;
    name: string;
}

interface Venue {
    id: number;
    name: string;
}

interface ImportResult {
    imported_count: number;
    updated_count: number;
    skipped_count: number;
    errors: string[];
    warnings: string[];
}

interface Session {
    id: number;
    name: string;
    email: string;
    role: string;
    coach?: {
        id: number;
        user_id: number;
    };
}

const MONTHS = [
    { value: '1', label: 'January' },
    { value: '2', label: 'February' },
    { value: '3', label: 'March' },
    { value: '4', label: 'April' },
    { value: '5', label: 'May' },
    { value: '6', label: 'June' },
    { value: '7', label: 'July' },
    { value: '8', label: 'August' },
    { value: '9', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' },
];

// TODO(import-laporan): tombol Template & Import Data disembunyikan sementara.
// Import belum mengurangi kuota jadwal dan sesi membership anak untuk laporan baru
// (aturan untuk data historis belum diputuskan). Ubah ke true setelah backend
// PlayKidReportImport diperbaiki.
const IMPORT_ENABLED = false;

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => ({
    value: String(currentYear - i),
    label: String(currentYear - i),
}));

/**
 * Laporan dianggap "belum submit" jika submitted_at kosong.
 * Fallback untuk data lama (sebelum kolom submitted_at ada): jika isi laporan
 * sudah terisi (atau absent tapi sudah ada coach), tetap dianggap sudah submit.
 */
function isReportPending(r: AttendanceReport): boolean {
    if (r.submitted_at) return false;

    const hasLegacyContent =
        r.has_notes ||
        (!r.attendance && Boolean(r.coach_id));

    return !hasLegacyContent;
}

/** Jadwal sudah lewat (waktu jadwal dianggap WIB / UTC+7). */
function isScheduleOver(r: AttendanceReport): boolean {
    const s = r.schedule;
    if (!s?.date || !s?.end_time) return false;
    const end = new Date(`${s.date.slice(0, 10)}T${s.end_time.slice(0, 5)}:00+07:00`);
    if (Number.isNaN(end.getTime())) return false;
    return end.getTime() < Date.now();
}

/** Belum submit DAN kelasnya sudah selesai -> ditandai merah. */
function isOverdue(r: AttendanceReport): boolean {
    return isReportPending(r) && isScheduleOver(r);
}

/**
 * Sudah submit tapi lewat dari hari jadwal (tanggal WIB) -> ditandai kuning.
 * Sama dengan aturan payroll: submitted_at harus di hari yang sama dengan jadwal.
 */
function isLate(r: AttendanceReport): boolean {
    if (!r.submitted_at || !r.schedule?.date) return false;
    const submittedDate = new Date(r.submitted_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    return submittedDate > r.schedule.date.slice(0, 10);
}

function scheduleSortKey(r: AttendanceReport): string {
    return `${r.schedule?.date?.slice(0, 10) ?? ''} ${r.schedule?.start_time ?? ''}`;
}

/** Urutan: belum submit, lalu terlambat, sisanya tanggal terbaru dulu. */
function statusRank(r: AttendanceReport): number {
    if (isOverdue(r)) return 0;
    if (isLate(r)) return 1;
    return 2;
}

function sortReports(data: AttendanceReport[]): AttendanceReport[] {
    return [...data].sort((a, b) => {
        const rankDiff = statusRank(a) - statusRank(b);
        if (rankDiff !== 0) return rankDiff;
        return scheduleSortKey(b).localeCompare(scheduleSortKey(a));
    });
}

function AttendanceReportsContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [selectedMonth, setSelectedMonth] = useState<string>(
        searchParams.get('month') ?? String(new Date().getMonth() + 1)
    );
    const [selectedYear, setSelectedYear] = useState<string>(
        searchParams.get('year') ?? String(currentYear)
    );
    const [selectedBranch, setSelectedBranch] = useState<string>(
        searchParams.get('branch') ?? 'all'
    );
    const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'late'>('all');

    const [session, setSession] = useState<Session | null | 'loading'>('loading');
    const [attendanceReports, setAttendanceReports] = useState<AttendanceReport[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [importLoading, setImportLoading] = useState(false);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);
    const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);

    const isCoach = session !== 'loading' && session !== null && session.role === 'coach';
    const basePath = isCoach ? 'coach' : 'admin';

    const overdueCount = useMemo(
        () => attendanceReports.filter(isOverdue).length,
        [attendanceReports]
    );

    const lateCount = useMemo(
        () => attendanceReports.filter(isLate).length,
        [attendanceReports]
    );

    const visibleReports = useMemo(() => {
        if (statusFilter === 'overdue') return attendanceReports.filter(isOverdue);
        if (statusFilter === 'late') return attendanceReports.filter(isLate);
        return attendanceReports;
    }, [attendanceReports, statusFilter]);

    useEffect(() => {
        const sessionString = Cookies.get('session_key');
        if (sessionString) {
            try {
                setSession(JSON.parse(sessionString));
            } catch {
                console.error('Failed to parse session');
                setSession(null);
            }
        } else {
            setSession(null);
        }
    }, []);

    useEffect(() => {
        const params = new URLSearchParams();
        params.set('month', selectedMonth);
        params.set('year', selectedYear);
        params.set('branch', selectedBranch);
        router.replace(`?${params.toString()}`, { scroll: false });
    }, [router, selectedMonth, selectedYear, selectedBranch]);

    const fetchBranches = useCallback(async () => {
        try {
            const { data } = await apiRequest<Branch[]>('/admin/branch');
            setBranches(data);
        } catch (error) {
            console.error(error);
        }
    }, []);

    const fetchAttendanceReports = useCallback(async () => {
        if (session === 'loading') return;

        setIsLoading(true);
        try {
            const { data } = await apiRequest<AttendanceReport[]>(`/${basePath}/attendance-report`, {
                query: {
                    month: selectedMonth,
                    year: selectedYear,
                    branch_id: selectedBranch !== 'all' ? selectedBranch : undefined,
                    coach_id: session !== null && session.role === 'coach' ? session.coach?.id : undefined,
                },
            });
            setAttendanceReports(sortReports(data));
        } catch (error) {
            console.error(error);
            toast.error(getErrorMessage(error, 'Error fetching attendance reports'));
        }
        setIsLoading(false);
    }, [selectedMonth, selectedYear, selectedBranch, session, basePath]);

    useEffect(() => {
        if (session === 'loading' || isCoach) return;
        fetchBranches();
    }, [fetchBranches, session, isCoach]);

    useEffect(() => {
        fetchAttendanceReports();
    }, [fetchAttendanceReports]);

    const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const validTypes = ['.xlsx', '.xls', '.csv'];
            const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();
            if (!validTypes.includes(fileExtension || '')) {
                toast.error('File must be in Excel (.xlsx, .xls) or CSV format');
                return;
            }
            if (file.size > 10 * 1024 * 1024) {
                toast.error('File is too large. Maximum size is 10MB');
                return;
            }
            setSelectedFile(file);
            setImportResult(null);
        }
    };

    const downloadTemplate = async () => {
        try {
            const token = Cookies.get('token');
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_API_URL}/admin/playkid-reports/download-template`,
                { headers: { Authorization: `Bearer ${token}` } }
            );
            if (!response.ok) throw new Error('Failed to download template');
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'playkid_report_template.xlsx';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
            toast.success('Template downloaded successfully');
        } catch (error) {
            console.error(error);
            toast.error('Failed to download template');
        }
    };

    const handleImport = async () => {
        if (!selectedFile) {
            toast.error('Please select a file first');
            return;
        }
        setImportLoading(true);
        try {
            const formData = new FormData();
            formData.append('file', selectedFile);
            const { data } = await apiRequest<ImportResult>('/admin/playkid-reports/import', {
                method: 'POST',
                body: formData,
            });
            setImportResult(data);
            toast.success(
                `Import successful: ${data.imported_count} new, ${data.updated_count} updated`
            );
            fetchAttendanceReports();
            setTimeout(() => {
                setSelectedFile(null);
                setImportResult(null);
                setIsImportDialogOpen(false);
            }, 3000);
        } catch (error) {
            console.error(error);
            toast.error(getErrorMessage(error, 'Error while importing file'));
        }
        setImportLoading(false);
    };

    const resetImport = () => {
        setSelectedFile(null);
        setImportResult(null);
    };

    const columns: ColumnDef<AttendanceReport>[] = [
        {
            header: 'Play Kid',
            accessorFn: (row) => row.play_kid?.name,
        },
        {
            accessorKey: 'schedule.class_model.name',
            header: 'Class',
        },
        {
            accessorKey: 'schedule.start_time',
            header: 'Start Time',
        },
        {
            accessorKey: 'schedule.end_time',
            header: 'End Time',
        },
        {
            accessorKey: 'schedule.date',
            header: 'Date',
        },
        {
            accessorKey: 'attendance',
            header: 'Attendance',
            cell: ({ row }) => (row.original.attendance ? 'Present' : 'Absent'),
        },
        {
            header: 'Reports',
            cell: ({ row }) => {
                const r = row.original;

                if (isLate(r)) {
                    return (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                            <IconClockExclamation size={12} />
                            Late by {r.coach?.user?.name ?? 'Unknown'}
                        </span>
                    );
                }

                if (!isReportPending(r)) {
                    return (
                        <span className="text-sm">
                            Submitted by {r.coach?.user?.name ?? 'Unknown'}
                        </span>
                    );
                }

                if (isScheduleOver(r)) {
                    return (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">
                            <IconAlertTriangle size={12} />
                            Not Submitted
                        </span>
                    );
                }

                return (
                    <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground">
                        Awaiting class
                    </span>
                );
            },
        },
        {
            header: 'Submitted At',
            cell: ({ row }) => {
                const iso = row.original.submitted_at;
                if (!iso) return <span className="text-xs text-muted-foreground">Not Submitted</span>;
                return new Intl.DateTimeFormat('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZone: 'Asia/Jakarta',
                }).format(new Date(iso));
            },
        },
        {
            accessorKey: 'overall',
            header: 'Overall',
            cell: ({ row }) => (row.original.overall ? row.original.overall : '-'),
        },
        {
            id: 'actions',
            header: 'Actions',
            cell: ({ row }) => (
                <div className="flex gap-2">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Link
                                href={`/attendance-reports/${row.original.id}?returnTo=${encodeURIComponent('?' + searchParams.toString())}`}
                            >
                                <Button variant="outline" size="icon">
                                    <IconFilePencil size={16} />
                                </Button>
                            </Link>
                        </TooltipTrigger>
                        <TooltipContent>Submit Report</TooltipContent>
                    </Tooltip>
                </div>
            ),
        },
    ];

    if (session === 'loading') {
        return <div className="px-6 py-8">Loading...</div>;
    }

    return (
        <div className='px-6 space-y-4'>
            {/* Filter + Actions Row */}
            <div className="flex flex-wrap gap-2 justify-between items-center">
                {/* Filters */}
                <div className="flex flex-wrap gap-2">
                    {/* Month */}
                    <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                        <SelectTrigger className="h-9 w-36 text-sm">
                            <SelectValue placeholder="Select Month" />
                        </SelectTrigger>
                        <SelectContent>
                            {MONTHS.map((m) => (
                                <SelectItem key={m.value} value={m.value}>
                                    {m.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Year */}
                    <Select value={selectedYear} onValueChange={setSelectedYear}>
                        <SelectTrigger className="h-9 w-28 text-sm">
                            <SelectValue placeholder="Select Year" />
                        </SelectTrigger>
                        <SelectContent>
                            {YEARS.map((y) => (
                                <SelectItem key={y.value} value={y.value}>
                                    {y.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Branch */}
                    {!isCoach && (
                        <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                            <SelectTrigger className="h-9 w-44 text-sm">
                                <SelectValue placeholder="Select Branch" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Branch</SelectItem>
                                {branches.map((b) => (
                                    <SelectItem key={b.id} value={String(b.id)}>
                                        {b.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}

                    {/* Filter status: klik lagi tombol yang aktif untuk kembali ke semua */}
                    <Button
                        type="button"
                        variant={statusFilter === 'overdue' ? 'default' : 'outline'}
                        onClick={() => setStatusFilter((v) => (v === 'overdue' ? 'all' : 'overdue'))}
                        className={`h-9 px-3 text-sm font-normal ${
                            statusFilter === 'overdue'
                                ? 'bg-red-600 text-white hover:bg-red-700'
                                : 'border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400'
                        }`}
                    >
                        <IconAlertTriangle size={16} />
                        <span className="ml-2">
                            Not Submitted{overdueCount > 0 ? ` (${overdueCount})` : ''}
                        </span>
                    </Button>
                    <Button
                        type="button"
                        variant={statusFilter === 'late' ? 'default' : 'outline'}
                        onClick={() => setStatusFilter((v) => (v === 'late' ? 'all' : 'late'))}
                        className={`h-9 px-3 text-sm font-normal ${
                            statusFilter === 'late'
                                ? 'bg-amber-500 text-white hover:bg-amber-600'
                                : 'border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 hover:text-amber-800 dark:hover:text-amber-400'
                        }`}
                    >
                        <IconClockExclamation size={16} />
                        <span className="ml-2">
                            Late{lateCount > 0 ? ` (${lateCount})` : ''}
                        </span>
                    </Button>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="outline" onClick={fetchAttendanceReports} disabled={isLoading}>
                                <IconReload size={16} className={isLoading ? 'animate-spin' : ''} />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>Refresh Data</TooltipContent>
                    </Tooltip>

                    {/* TODO(import-laporan): lihat IMPORT_ENABLED di atas file */}
                    {!isCoach && IMPORT_ENABLED && (
                        <>
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button variant="outline" onClick={downloadTemplate}>
                                        <IconDownload size={16} />
                                        <span className="ml-2">Template</span>
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent>Download Template Excel</TooltipContent>
                            </Tooltip>

                            <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <DialogTrigger asChild>
                                            <Button>
                                                <IconUpload size={16} />
                                                <span className="ml-2">Import Data</span>
                                            </Button>
                                        </DialogTrigger>
                                    </TooltipTrigger>
                                    <TooltipContent>Import Data</TooltipContent>
                                </Tooltip>
                                <DialogContent className="max-w-2xl">
                                    <DialogHeader>
                                        <DialogTitle>Import Data Reports</DialogTitle>
                                        <DialogDescription>
                                            Upload an Excel file to import attendance report data
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="space-y-4">
                                        <div>
                                            <Input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileSelect} />
                                            <p className="text-sm text-muted-foreground mt-1">
                                                Format: .xlsx, .xls, .csv (max. 10MB)
                                            </p>
                                        </div>
                                        {selectedFile && (
                                            <div className="p-3 border rounded-md bg-muted/50">
                                                <p className="text-sm font-medium">Selected file:</p>
                                                <p className="text-sm">
                                                    {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                                                </p>
                                            </div>
                                        )}
                                        {importLoading && (
                                            <p className="text-sm text-center">Importing data...</p>
                                        )}
                                        {importResult && (
                                            <div className="space-y-3">
                                                <div className="grid grid-cols-3 gap-2 text-sm">
                                                    <div className="text-center p-2 bg-green-50 dark:bg-green-500/10 rounded">
                                                        <p className="font-bold text-green-600 dark:text-green-400">{importResult.imported_count}</p>
                                                        <p>New</p>
                                                    </div>
                                                    <div className="text-center p-2 bg-blue-50 dark:bg-blue-500/10 rounded">
                                                        <p className="font-bold text-blue-600 dark:text-blue-400">{importResult.updated_count}</p>
                                                        <p>Updated</p>
                                                    </div>
                                                    <div className="text-center p-2 bg-red-50 dark:bg-red-500/10 rounded">
                                                        <p className="font-bold text-red-600 dark:text-red-400">{importResult.skipped_count}</p>
                                                        <p>Skipped</p>
                                                    </div>
                                                </div>
                                                {importResult.errors.length > 0 && (
                                                    <div>
                                                        <p className="text-sm font-medium text-red-600 dark:text-red-400 mb-2">Import errors:</p>
                                                        <div className="max-h-32 overflow-y-auto text-sm">
                                                            {importResult.errors.map((error, index) => (
                                                                <p key={index} className="text-red-600 dark:text-red-400 py-1">• {error}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                                {importResult.warnings.length > 0 && (
                                                    <div>
                                                        <p className="text-sm font-medium text-yellow-600 dark:text-yellow-400 mb-2">Warnings:</p>
                                                        <div className="max-h-32 overflow-y-auto text-sm">
                                                            {importResult.warnings.map((warning, index) => (
                                                                <p key={index} className="text-yellow-600 dark:text-yellow-400 py-1">• {warning}</p>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        <div className="flex gap-2 justify-end">
                                            <Button variant="outline" onClick={resetImport}>Reset</Button>
                                            <Button onClick={handleImport} disabled={!selectedFile || importLoading}>
                                                {importLoading ? 'Importing...' : 'Import Data'}
                                            </Button>
                                        </div>
                                    </div>
                                </DialogContent>
                            </Dialog>
                        </>
                    )}
                </div>
            </div>

            {/* Banner jumlah laporan belum submit */}
            {overdueCount > 0 && (
                <div className="flex items-center gap-2 rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-400">
                    <IconAlertTriangle size={16} className="shrink-0" />
                    <span>
                        <span className="font-semibold">{overdueCount}</span>{' '}
                        {overdueCount === 1 ? 'report has' : 'reports have'} not been submitted
                        for completed classes.
                    </span>
                </div>
            )}

            {/* Data Table */}
            <DataTable
                columns={columns}
                data={visibleReports}
                getRowClassName={(r: AttendanceReport) =>
                    isOverdue(r)
                        ? 'bg-red-50/70 dark:bg-red-500/10 hover:bg-red-50 dark:hover:bg-red-500/10 shadow-[inset_4px_0_0_0_#ef4444]'
                        : isLate(r)
                            ? 'bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-50 dark:hover:bg-amber-500/10 shadow-[inset_4px_0_0_0_#f59e0b]'
                            : ''
                }
            />
        </div>
    );
}

export default function AttendanceReportsPage() {
    return (
        <Suspense fallback={<div className="px-6 py-8">Loading...</div>}>
            <AttendanceReportsContent />
        </Suspense>
    );
}