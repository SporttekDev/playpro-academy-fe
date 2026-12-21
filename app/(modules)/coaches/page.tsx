'use client';

import { useCallback, useEffect, useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/data-table';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/date-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MultiSelect } from '@/components/multi-select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { apiRequest, getErrorMessage } from '@/lib/api';
import { AlertDialogDelete } from '@/components/alert-dialog-delete';
import Image from 'next/image';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';


interface Branch {
    id: number;
    name: string;
}

interface Sport {
    id: number;
    name: string;
}

interface CoachLicense {
    id: number;
    sport_id: number;
    sport_name: string | null;
    license_type: string | null;
    license_number: string | null;
    license_expiry_date: string | null;
    is_expired: boolean;
}

interface Coach {
    id: number;
    name: string;
    birth_date: string | null;
    description: string | null;
    photo: string | null;
    /** True if the coach holds at least one license (kept in sync by the server). */
    has_license: boolean;
    /** Old single-license fields. Only used to prefill the form for coaches that have no per-sport license yet. */
    license_number: string | null;
    license_type: string | null;
    license_expiry_date: string | null;
    licenses: CoachLicense[];
    branch_ids: number[];
    branches: Branch[];
}

/** One editable license row in the form. `sport_id` is '' until a sport is chosen. */
interface LicenseRow {
    key: string;
    sport_id: string;
    license_type: string;
    license_number: string;
    license_expiry_date: string;
    /** Prefilled from the old license fields; the admin still has to choose the sport. */
    from_legacy: boolean;
}

interface CoachForm {
    birth_date: string;
    description: string;
    photo: File | null;
    branch_ids: string[];
    licenses: LicenseRow[];
}

const defaultForm: CoachForm = {
    birth_date: '',
    description: '',
    photo: null,
    branch_ids: [],
    licenses: [],
};

let licenseRowCounter = 0;

function newLicenseRow(values: Partial<LicenseRow> = {}): LicenseRow {
    licenseRowCounter += 1;

    return {
        key: `license-row-${licenseRowCounter}`,
        sport_id: '',
        license_type: '',
        license_number: '',
        license_expiry_date: '',
        from_legacy: false,
        ...values,
    };
}

/**
 * Rows for the edit form. A coach that was marked as licensed before licenses were tracked per sport
 * has no license rows yet, so the old type/number/expiry fill one row and the sport is left blank.
 */
function buildLicenseRows(coach: Coach): LicenseRow[] {
    if (coach.licenses.length > 0) {
        return coach.licenses.map((l) =>
            newLicenseRow({
                sport_id: String(l.sport_id),
                license_type: l.license_type ?? '',
                license_number: l.license_number ?? '',
                license_expiry_date: l.license_expiry_date ?? '',
            })
        );
    }

    if (coach.has_license) {
        return [
            newLicenseRow({
                license_type: coach.license_type ?? '',
                license_number: coach.license_number ?? '',
                license_expiry_date: coach.license_expiry_date ?? '',
                from_legacy: true,
            }),
        ];
    }

    return [];
}

function formatDateValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export default function CoachesPage() {

    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [coaches, setCoaches] = useState<Coach[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [sports, setSports] = useState<Sport[]>([]);
    // Licenses are only sent to the server once the admin changes them, so editing other fields never touches them.
    const [licensesDirty, setLicensesDirty] = useState(false);
    const [formData, setFormData] = useState<CoachForm>(defaultForm);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [removePhoto, setRemovePhoto] = useState(false);
    const [editId, setEditId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [currentPhoto, setCurrentPhoto] = useState<string | null>(null);

    const fetchCoaches = useCallback(async () => {
        try {
            const { data } = await apiRequest<Coach[]>('/admin/coach');
            const sorted = [...(data ?? [])].sort((a, b) => a.name.localeCompare(b.name));
            setCoaches(sorted);
        } catch (error) {
            console.error('Fetch coaches failed:', error);
            toast.error(getErrorMessage(error, 'Failed to fetch coach data'));
        }
    }, []);

    const fetchBranches = useCallback(async () => {
        try {
            const { data } = await apiRequest<Branch[]>('/admin/branch');
            setBranches(data ?? []);
        } catch (error) {
            console.error(error);
        }
    }, []);

    const fetchSports = useCallback(async () => {
        try {
            const { data } = await apiRequest<Sport[]>('/admin/sport');
            setSports([...(data ?? [])].sort((a, b) => a.name.localeCompare(b.name)));
        } catch (error) {
            console.error(error);
            toast.error(getErrorMessage(error, 'Failed to fetch sports'));
        }
    }, []);

    useEffect(() => {
        fetchCoaches();
        fetchBranches();
        fetchSports();
    }, [fetchCoaches, fetchBranches, fetchSports]);

    useEffect(() => {
        if (!isDialogOpen) {
            setFormData(defaultForm);
            setPhotoPreview(null);
            setCurrentPhoto(null);
            setRemovePhoto(false);
            setEditId(null);
            setLicensesDirty(false);
        }
    }, [isDialogOpen]);

    const handleSaveCoach = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();

        if (!formData.birth_date.trim() || !formData.description.trim()) {
            toast.error('Birth date and description are required');
            return;
        }

        if (licensesDirty && formData.licenses.some((l) => !l.sport_id)) {
            toast.error('Choose a sport for every license, or remove the empty license');
            return;
        }

        try {
            setIsLoading(true);
            const formDataToSend = new FormData();
            formDataToSend.append('_method', 'PUT');
            formDataToSend.append('birth_date', formData.birth_date);
            formDataToSend.append('description', formData.description);

            formData.branch_ids.forEach((id) => {
                formDataToSend.append('branch_ids[]', id);
            });

            // The whole license list replaces the old one on the server; an empty list removes all licenses.
            if (licensesDirty) {
                formDataToSend.append('sync_licenses', '1');
                formData.licenses.forEach((license, index) => {
                    formDataToSend.append(`licenses[${index}][sport_id]`, license.sport_id);
                    if (license.license_type.trim()) {
                        formDataToSend.append(`licenses[${index}][license_type]`, license.license_type.trim());
                    }
                    if (license.license_number.trim()) {
                        formDataToSend.append(`licenses[${index}][license_number]`, license.license_number.trim());
                    }
                    if (license.license_expiry_date) {
                        formDataToSend.append(`licenses[${index}][license_expiry_date]`, license.license_expiry_date);
                    }
                });
            }

            if (removePhoto) {
                formDataToSend.append('remove_photo', '1');
            } else if (formData.photo) {
                formDataToSend.append('photo', formData.photo);
            }

            // Laravel membaca _method=PUT dari POST multipart (diperlukan untuk upload foto).
            await apiRequest(`/admin/coach/${editId}`, { method: 'POST', body: formDataToSend });

            await fetchCoaches();
            setIsDialogOpen(false);
            setFormData(defaultForm);
            setPhotoPreview(null);
            setCurrentPhoto(null);
            setRemovePhoto(false);
            setLicensesDirty(false);
            toast.success('Coach updated successfully!');
        } catch (error) {
            console.error('Update coach error:', error);
            toast.error(getErrorMessage(error, 'Failed to update coach'));
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeleteCoach = async () => {
        try {
            if (deleteId === null) return;

            await apiRequest(`/admin/coach/${deleteId}`, { method: 'DELETE' });

            toast.success('Coach deleted successfully!');
            await fetchCoaches();
        } catch (error) {
            console.error('Delete error:', error);
            // 422 dari server menjelaskan alasannya (jadwal aktif, payroll final/paid, dll).
            toast.error(getErrorMessage(error, 'Failed to delete coach'));
        } finally {
            setIsDeleteDialogOpen(false);
            setDeleteId(null);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setFormData((prev) => ({ ...prev, photo: file }));
            const reader = new FileReader();
            reader.onloadend = () => {
                setPhotoPreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleDateChange = (date: Date | undefined) => {
        if (date) {
            setFormData((prev) => ({
                ...prev,
                birth_date: formatDateValue(date),
            }));
        }
    };

    const updateLicenseRow = (key: string, changes: Partial<LicenseRow>) => {
        setLicensesDirty(true);
        setFormData((prev) => ({
            ...prev,
            licenses: prev.licenses.map((l) => {
                if (l.key !== key) return l;

                const merged = { ...l, ...changes };

                // The "choose the sport" hint stays until a sport is actually chosen.
                return { ...merged, from_legacy: merged.sport_id ? false : l.from_legacy };
            }),
        }));
    };

    const addLicenseRow = () => {
        setLicensesDirty(true);
        setFormData((prev) => ({ ...prev, licenses: [...prev.licenses, newLicenseRow()] }));
    };

    const removeLicenseRow = (key: string) => {
        setLicensesDirty(true);
        setFormData((prev) => ({ ...prev, licenses: prev.licenses.filter((l) => l.key !== key) }));
    };

    const resetFileInput = () => {
        const input = document.querySelector('input[name="photo"]') as HTMLInputElement;
        if (input) input.value = '';
    };

    const handleRemovePhoto = () => {
        setPhotoPreview(null);
        setCurrentPhoto(null);
        setFormData((prev) => ({ ...prev, photo: null }));
        setRemovePhoto(true);
        resetFileInput();
    };

    const columns: ColumnDef<Coach>[] = [
        {
            accessorKey: 'photo',
            header: 'Photo',
            cell: ({ row }) => {
                const coach = row.original;
                return coach.photo ? (
                    <div className="w-12 h-12 rounded-full overflow-hidden flex items-center justify-center">
                        <Image
                            src={`${process.env.NEXT_PUBLIC_BACKEND_URL_STORAGE}/${coach.photo.replace('storage/', '')}`}
                            alt={coach.name || 'Coach'}
                            width={48}
                            height={48}
                            className="w-full h-full object-cover"
                            unoptimized={true}
                        />
                    </div>
                ) : (
                    <div className="w-12 h-12 flex items-center justify-center bg-muted rounded-full">
                        <span className="text-xs text-muted-foreground/70">No photo</span>
                    </div>
                );
            }
        },
        { accessorKey: 'name', header: 'Name' },
        { accessorKey: 'birth_date', header: 'Birth Date' },
        {
            header: 'License',
            cell: ({ row }) => {
                const { licenses, has_license } = row.original;

                if (licenses.length > 0) {
                    return (
                        <div className="flex flex-wrap gap-1">
                            {licenses.map((l) => (
                                <Badge
                                    key={l.id}
                                    className={
                                        l.is_expired
                                            ? 'rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400 hover:bg-rose-500/10'
                                            : 'rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10'
                                    }
                                    title={l.license_type ?? undefined}
                                >
                                    {l.sport_name ?? 'Unknown sport'}
                                    {l.is_expired ? ' (expired)' : ''}
                                </Badge>
                            ))}
                        </div>
                    );
                }

                // Marked as licensed before licenses were tracked per sport: no allowance until the sport is set.
                if (has_license) {
                    return (
                        <Badge className="rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10">
                            Sport not set
                        </Badge>
                    );
                }

                return (
                    <Badge className="rounded-full bg-muted text-muted-foreground hover:bg-muted">
                        No License
                    </Badge>
                );
            },
        },
        {
            header: 'Branches',
            cell: ({ row }) => {
                const names = row.original.branches.map((b) => b.name);
                if (names.length === 0) return <span className="text-xs text-muted-foreground">-</span>;
                return <span className="text-sm">{names.join(', ')}</span>;
            },
        },
        {
            id: 'actions',
            header: 'Actions',
            cell: ({ row }) => {
                const coach = row.original;
                return (
                    <div className="flex gap-2">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                        setEditId(coach.id);
                                        setFormData({
                                            birth_date: coach.birth_date || '',
                                            description: coach.description || '',
                                            photo: null,
                                            branch_ids: coach.branch_ids.map(String),
                                            licenses: buildLicenseRows(coach),
                                        });
                                        setLicensesDirty(false);
                                        setCurrentPhoto(
                                            coach.photo
                                                ? `${process.env.NEXT_PUBLIC_BACKEND_URL_STORAGE}/${coach.photo.replace('storage/', '')}`
                                                : null
                                        );
                                        setPhotoPreview(null);
                                        setRemovePhoto(false);
                                        setIsDialogOpen(true);
                                    }}
                                    aria-label={`Edit coach ${coach.name}`}
                                >
                                    <IconPencil className="w-4 h-4" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">Edit</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                        setDeleteId(coach.id);
                                        setIsDeleteDialogOpen(true);
                                    }}
                                    aria-label={`Delete coach ${coach.name}`}
                                >
                                    <IconTrash className="w-4 h-4 text-red-600 dark:text-red-400" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">Delete</TooltipContent>
                        </Tooltip>
                    </div>
                );
            },
        },
    ];



    return (
        <div className="px-6">
            <DataTable columns={columns} data={coaches} />

            <Dialog open={isDialogOpen} onOpenChange={(open) => {
                const datePickerPopover = document.querySelector('[data-state="open"]');
                const handleClick = (e: MouseEvent) => {
                    if (open === false && datePickerPopover?.contains(e.target as Node)) {
                        return;
                    }
                    setIsDialogOpen(open);
                };
                document.addEventListener('click', handleClick, { once: true });
            }}>
                <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Edit Coach</DialogTitle>
                        <DialogDescription>Update the coach details below.</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSaveCoach}>
                        <div className="grid gap-4">
                            <div className="space-y-1">
                                <Label>Birth Date</Label>
                                <DatePicker
                                    value={formData.birth_date ? new Date(formData.birth_date) : undefined}
                                    onChange={handleDateChange}
                                    modal={true}
                                />
                            </div>

                            <div className="space-y-1">
                                <Label>Description</Label>
                                <Input
                                    name="description"
                                    value={formData.description}
                                    onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                                    required
                                />
                            </div>

                            <div className="space-y-1">
                                <Label>Branches</Label>
                                <MultiSelect
                                    value={formData.branch_ids}
                                    onValueChange={(value) =>
                                        setFormData((prev) => ({ ...prev, branch_ids: value }))
                                    }
                                    options={branches.map((b) => ({
                                        value: b.id.toString(),
                                        label: b.name,
                                    }))}
                                    placeholder="Select branches"
                                    modalPopover={true}
                                />
                            </div>

                            {/* Licenses: one row per sport */}
                            <div className="space-y-3 rounded-lg border p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="space-y-0.5">
                                        <Label>Licenses</Label>
                                        <p className="text-xs text-muted-foreground">
                                            The license allowance is only paid for classes of the sport the license is
                                            for. A license without an expiry date never expires.
                                        </p>
                                    </div>
                                    <Button type="button" variant="outline" size="sm" onClick={addLicenseRow}>
                                        <IconPlus className="mr-1 h-4 w-4" />
                                        Add
                                    </Button>
                                </div>

                                {formData.licenses.length === 0 && (
                                    <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                                        No licenses
                                    </p>
                                )}

                                {formData.licenses.map((license) => {
                                    const takenByOthers = new Set(
                                        formData.licenses
                                            .filter((l) => l.key !== license.key && l.sport_id)
                                            .map((l) => l.sport_id)
                                    );
                                    const expired =
                                        !!license.license_expiry_date &&
                                        license.license_expiry_date < formatDateValue(new Date());

                                    return (
                                        <div key={license.key} className="space-y-3 rounded-lg bg-muted/40 p-3">
                                            <div className="flex items-end gap-2">
                                                <div className="min-w-0 flex-1 space-y-1">
                                                    <Label>Sport</Label>
                                                    <Select
                                                        value={license.sport_id}
                                                        onValueChange={(value) =>
                                                            updateLicenseRow(license.key, { sport_id: value })
                                                        }
                                                    >
                                                        <SelectTrigger className="w-full">
                                                            <SelectValue placeholder="Choose a sport" />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            {sports.map((sport) => (
                                                                <SelectItem
                                                                    key={sport.id}
                                                                    value={String(sport.id)}
                                                                    disabled={takenByOthers.has(String(sport.id))}
                                                                >
                                                                    {sport.name}
                                                                </SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeLicenseRow(license.key)}
                                                    aria-label="Remove license"
                                                >
                                                    <IconTrash className="h-4 w-4 text-red-600 dark:text-red-400" />
                                                </Button>
                                            </div>

                                            {license.from_legacy && (
                                                <p className="text-xs text-amber-600 dark:text-amber-400">
                                                    Filled in from the old license fields. Choose the sport this license
                                                    is for, otherwise no allowance is paid.
                                                </p>
                                            )}

                                            <div className="grid gap-3 sm:grid-cols-2">
                                                <div className="space-y-1">
                                                    <Label>License Type</Label>
                                                    <Input
                                                        value={license.license_type}
                                                        onChange={(e) =>
                                                            updateLicenseRow(license.key, { license_type: e.target.value })
                                                        }
                                                        maxLength={100}
                                                        placeholder="e.g. Level 1"
                                                    />
                                                </div>
                                                <div className="space-y-1">
                                                    <Label>License Number</Label>
                                                    <Input
                                                        value={license.license_number}
                                                        onChange={(e) =>
                                                            updateLicenseRow(license.key, { license_number: e.target.value })
                                                        }
                                                        maxLength={100}
                                                        placeholder="e.g. BWF-12345"
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-1">
                                                <div className="flex items-center justify-between">
                                                    <Label>Expiry Date</Label>
                                                    {license.license_expiry_date && (
                                                        <button
                                                            type="button"
                                                            className="text-xs text-muted-foreground underline"
                                                            onClick={() =>
                                                                updateLicenseRow(license.key, { license_expiry_date: '' })
                                                            }
                                                        >
                                                            Clear (never expires)
                                                        </button>
                                                    )}
                                                </div>
                                                <DatePicker
                                                    value={
                                                        license.license_expiry_date
                                                            ? new Date(license.license_expiry_date)
                                                            : undefined
                                                    }
                                                    onChange={(date: Date | undefined) => {
                                                        if (date) {
                                                            updateLicenseRow(license.key, {
                                                                license_expiry_date: formatDateValue(date),
                                                            });
                                                        }
                                                    }}
                                                    modal={true}
                                                />
                                                {expired && (
                                                    <p className="text-xs text-rose-600 dark:text-rose-400">
                                                        This license has expired. It still counts for sessions held on or
                                                        before the expiry date.
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Photo */}
                            <div className="space-y-1">
                                <Label>Photo</Label>
                                <Input
                                    type="file"
                                    name="photo"
                                    accept="image/*"
                                    onChange={(e) => {
                                        setRemovePhoto(false);
                                        handleFileChange(e);
                                    }}
                                />
                                <div className="mt-2">
                                    {!removePhoto && (photoPreview || currentPhoto) ? (
                                        <div className="flex flex-col items-start gap-1">
                                            <div className="relative inline-block">
                                                <Image
                                                    src={photoPreview ?? currentPhoto!}
                                                    alt="Photo preview"
                                                    width={80}
                                                    height={80}
                                                    className="object-cover rounded border"
                                                    unoptimized={true}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={handleRemovePhoto}
                                                    className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center text-xs leading-none transition-colors"
                                                    aria-label="Hapus foto"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                            {!photoPreview && currentPhoto && (
                                                <span className="text-xs text-muted-foreground">Current photo</span>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="w-20 h-20 flex items-center justify-center bg-muted rounded border text-sm text-muted-foreground/70">
                                            No photo
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading ? 'Saving...' : 'Save Changes'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <AlertDialogDelete
                isOpen={isDeleteDialogOpen}
                setIsOpen={setIsDeleteDialogOpen}
                onConfirm={handleDeleteCoach}
            />
        </div>
    );
}