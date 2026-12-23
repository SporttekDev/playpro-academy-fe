'use client'

import { useCallback, useEffect, useRef, useState, Suspense } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Cookies from 'js-cookie'
import { toast } from 'sonner'
import { apiRequest, getErrorMessage } from '@/lib/api'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { IconArrowLeft } from '@tabler/icons-react'
import { Input } from '@/components/ui/input'

interface AttendanceReport {
    id: number
    schedule_id: number
    coach_id: number
    play_kid_id: number
    attendance: boolean
    motorik: string | null
    locomotor: string | null
    body_control: string | null
    overall: number | null
    submitted_at: string | null
    created_at: string
    updated_at: string
    schedule: {
        id: number
        class_id: number
        name: string
        date: string
        start_time: string
        end_time: string
        quota: number
        venue_id: number
        created_at: string | null
        updated_at: string | null
        class_model: {
            id: number
            name: string
            sport_id: number
            category_id: number
            branch_id: number
            created_at: string | null
            updated_at: string | null
        }
    }
    coach: {
        id: number
        user_id: number
        birth_date: string | null
        description: string | null
        photo: string | null
        created_at: string | null
        updated_at: string | null
        user: {
            name: string
        }
    }
    play_kid: {
        id: number
        parent_id: number
        name: string
        nick_name: string
        birth_date: string
        gender: string
        photo: string | null
        medical_history: string | null
        school_origin: string | null
        created_at: string | null
        updated_at: string | null
    }
}

interface Session {
    id: number
    coach: {
        id: number
    }
    name: string
    role: string
}

const MIN_CHARS = 200
const MAX_CHARS = 650

const getBasePath = (role?: string) => (role === 'coach' ? 'coach' : 'admin')

const isAdminRole = (role?: string) => role === 'admin' || role === 'superadmin'

const toLocalInputValue = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function AttendanceReportFormContent() {
    const { id } = useParams()
    const router = useRouter()
    const searchParams = useSearchParams()

    const returnTo = searchParams.get('returnTo') ?? ''

    const [report, setReport] = useState<AttendanceReport | null>(null)
    const [defaultReport, setDefaultReport] = useState<AttendanceReport | null>(null)
    const [session, setSession] = useState<Session | null>(null)
    const [coaches, setCoaches] = useState<{ id: number; name: string }[]>([])
    const [isLoading, setIsLoading] = useState(false)
    const [submittedAtInput, setSubmittedAtInput] = useState('')
    const [submittedAtReason, setSubmittedAtReason] = useState('')

    const motorikRef = useRef<HTMLTextAreaElement | null>(null)
    const locomotorRef = useRef<HTMLTextAreaElement | null>(null)
    const bodyControlRef = useRef<HTMLTextAreaElement | null>(null)

    const [errors, setErrors] = useState({
        motorik: '' as string,
        locomotor: '' as string,
        body_control: '' as string,
    })

    const len = (s?: string | null) => (s ?? '').trim().length

    const validateField = (
        key: 'motorik' | 'locomotor' | 'body_control',
        value: string,
        isPresent: boolean
    ) => {
        if (!isPresent) return ''
        const trimmed = value.trim()
        if (!trimmed || trimmed.length === 0) {
            const label =
                key === 'motorik' ? 'Motorik' : key === 'locomotor' ? 'Locomotor' : 'Body Control'
            return `${label} is required.`
        }
        if (trimmed.length < MIN_CHARS) return `Minimum ${MIN_CHARS} characters.`
        if (trimmed.length > MAX_CHARS) return `Maximum ${MAX_CHARS} characters.`
        return ''
    }

    const fetchReport = useCallback(async (id: string) => {
        setIsLoading(true)
        try {
            const sessionString = Cookies.get('session_key')
            if (!sessionString) return null
            const sessionKey = JSON.parse(sessionString)
            const basePath = getBasePath(sessionKey.role)

            const { data } = await apiRequest<AttendanceReport>(`/${basePath}/attendance-report/${id}`)
            const reportData = {
                ...data,
                attendance: true
            }
            setReport(reportData)
            setDefaultReport(reportData)
            setSession(sessionKey)
            setSubmittedAtInput('')
            setSubmittedAtReason('')
        } catch (error) {
            console.error('Error : ', error)
            toast.error(getErrorMessage(error, 'Error fetching report'))
        } finally {
            setIsLoading(false)
        }
    }, [])

    useEffect(() => {
        if (id) fetchReport(String(id))
    }, [id, fetchReport])

    useEffect(() => {
        const fetchCoaches = async () => {
            try {
                const { data } = await apiRequest<{ coach: { id: number; name: string } }[]>(
                    `/admin/schedule/${report?.schedule_id}/coaches`
                )
                const coachList = data.map((cs) => ({
                    id: cs.coach.id,
                    name: cs.coach.name,
                }))
                setCoaches(coachList)
            } catch (error) {
                console.error(error)
                toast.error(getErrorMessage(error, 'Error fetching coaches'))
            }
        }

        if (isAdminRole(session?.role) && report?.schedule_id) {
            fetchCoaches()
        }
    }, [session, report?.schedule_id])

    const autoSize = (el?: HTMLTextAreaElement | null) => {
        if (!el) return
        el.style.height = 'auto'
        el.style.height = `${el.scrollHeight}px`
    }

    useEffect(() => {
        if (!report) return
        autoSize(motorikRef.current)
        autoSize(locomotorRef.current)
        autoSize(bodyControlRef.current)
    }, [report])

    // Validasi ulang hanya saat field yang divalidasi berubah, bukan setiap object report berganti
    const hasReport = Boolean(report)
    const reportIsPresent = Boolean(report?.attendance)
    const reportMotorik = report?.motorik ?? ''
    const reportLocomotor = report?.locomotor ?? ''
    const reportBodyControl = report?.body_control ?? ''

    useEffect(() => {
        if (!hasReport) return
        setErrors({
            motorik: validateField('motorik', reportMotorik, reportIsPresent),
            locomotor: validateField('locomotor', reportLocomotor, reportIsPresent),
            body_control: validateField('body_control', reportBodyControl, reportIsPresent),
        })
    }, [hasReport, reportIsPresent, reportMotorik, reportLocomotor, reportBodyControl])

    const fieldClass = (errorMsg: string, disabled: boolean) =>
        `min-h-[80px] resize-none rounded-md border px-3 py-2 focus:outline-none focus:ring-2 ${disabled
            ? 'border-border bg-muted text-muted-foreground cursor-not-allowed'
            : errorMsg
                ? 'border-red-500 ring-red-200'
                : 'border-border ring-emerald-300'
        }`

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        const isPresent = Boolean(report?.attendance)
        const vMotorik = validateField('motorik', report?.motorik ?? '', isPresent)
        const vLocomotor = validateField('locomotor', report?.locomotor ?? '', isPresent)
        const vBody = validateField('body_control', report?.body_control ?? '', isPresent)

        setErrors({ motorik: vMotorik, locomotor: vLocomotor, body_control: vBody })

        if (vMotorik || vLocomotor || vBody) {
            toast.error(`Please fix the form first (min ${MIN_CHARS} characters / max ${MAX_CHARS}).`)
            return
        }

        const canSetSubmittedAt = isAdminRole(session?.role)

        if (canSetSubmittedAt && submittedAtInput && new Date(submittedAtInput) > new Date()) {
            toast.error('Waktu submit tidak boleh di masa depan.')
            return
        }

        if (canSetSubmittedAt && submittedAtInput && !submittedAtReason.trim()) {
            toast.error('Alasan wajib diisi saat mengubah waktu submit.')
            return
        }

        try {
            const basePath = getBasePath(session?.role)

            const payload = {
                coach_id: session?.role === 'coach' ? session.coach.id : report?.coach_id,
                motorik: report?.motorik?.trim() || null,
                locomotor: report?.locomotor?.trim() || null,
                body_control: report?.body_control?.trim() || null,
                attendance: Boolean(report?.attendance),
                overall: report?.overall,
                ...(canSetSubmittedAt && submittedAtInput
                    ? { submitted_at: submittedAtInput, submitted_at_reason: submittedAtReason.trim() }
                    : {}),
            }
            await apiRequest(`/${basePath}/attendance-report/${id}`, {
                method: 'PUT',
                body: payload,
            })

            await fetchReport(String(id))
            toast.success('Report updated successfully')
        } catch (error) {
            console.error('Error : ', error)
            toast.error(getErrorMessage(error, 'Error updating report'))
        }
    }

    const handleReset = () => {
        setReport(defaultReport)
        setSubmittedAtInput('')
        setSubmittedAtReason('')
        toast.info('Changes reverted to last saved state')
    }

    const handleBack = () => {
        if (returnTo) {
            router.push(`/attendance-reports${returnTo}`)
        } else {
            router.push('/attendance-reports')
        }
    }

    if (isLoading) return <p className="px-6 py-8">Loading...</p>
    if (!report || !defaultReport) return <p className="px-6 py-8">No report found</p>

    const isPresent = Boolean(report.attendance)

    // Sama dengan backend (coachMayEdit): laporan terkunci begitu coach_id milik coach lain.
    const isFilledByOtherCoach =
        !isAdminRole(session?.role) &&
        report.coach_id !== null &&
        session?.coach?.id !== report.coach_id

    const ageOrBirth = (bd?: string) => {
        if (!bd) return '-'
        try {
            const birth = new Date(bd)
            const now = new Date()
            let age = now.getFullYear() - birth.getFullYear()
            const m = now.getMonth() - birth.getMonth()
            if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--
            return `${age} yrs`
        } catch {
            return bd
        }
    }

    const formatSubmittedAt = (iso?: string | null) => {
        if (!iso) return null
        return new Intl.DateTimeFormat('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Asia/Jakarta',
        }).format(new Date(iso))
    }

    return (
        <div className="px-6">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={handleBack}
                        aria-label="Back to attendance reports"
                    >
                        <IconArrowLeft size={16} />
                    </Button>
                    <h1 className="text-2xl font-semibold">Student Profile & Attendance Report</h1>
                </div>
                <div className="text-sm text-muted-foreground">
                    Schedule: <span className="font-medium">{report.schedule?.name}</span>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Left: Student Info */}
                <aside className="md:col-span-1">
                    <Card className="sticky top-6">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-3">
                                <Avatar className="h-12 w-12">
                                    {report.play_kid?.photo ? (
                                        <Image
                                            src={`${process.env.NEXT_PUBLIC_BACKEND_URL_STORAGE}/${report.play_kid.photo.replace('storage/', '')}`}
                                            alt={report.play_kid?.name}
                                            width={48}
                                            height={48}
                                            className="rounded-full object-cover"
                                            unoptimized={true}
                                        />
                                    ) : (
                                        <AvatarFallback>
                                            {(report.play_kid?.name || 'U').slice(0, 1)}
                                        </AvatarFallback>
                                    )}
                                </Avatar>
                                <div>
                                    <div className="text-lg font-semibold">{report.play_kid?.name}</div>
                                    <div className="text-sm text-muted-foreground">
                                        {report.play_kid?.nick_name ? `"${report.play_kid.nick_name}"` : null}
                                    </div>
                                </div>
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">Birth</span>
                                    <span className="text-sm font-medium">
                                        {report.play_kid?.birth_date ?? '-'}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">Age</span>
                                    <span className="text-sm font-medium">
                                        {ageOrBirth(report.play_kid?.birth_date)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">Gender</span>
                                    <Badge className="rounded-full">{report.play_kid?.gender ?? '-'}</Badge>
                                </div>
                                <Separator />
                                <div>
                                    <div className="text-sm text-muted-foreground">School</div>
                                    <div className="text-sm font-medium">
                                        {report.play_kid?.school_origin ?? '-'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-sm text-muted-foreground">Medical</div>
                                    <div className="text-sm">{report.play_kid?.medical_history ?? '—'}</div>
                                </div>
                                <Separator />
                                <div>
                                    <div className="text-sm text-muted-foreground">Coach</div>
                                    <div className="text-sm font-medium">
                                        {report.coach ? report.coach.user.name : '-'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-sm text-muted-foreground">Attendance</div>
                                    <div className="text-sm font-medium">
                                        {report?.attendance ? 'Present' : 'Absent'}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-sm text-muted-foreground">Submitted</div>
                                    <div className="text-sm font-medium">
                                        {formatSubmittedAt(report.submitted_at) ?? 'Belum disubmit coach'}
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </aside>

                {/* Right: Form */}
                <main className="md:col-span-2">
                    {isFilledByOtherCoach && (
                        <div className="mb-4 p-3 rounded-md bg-yellow-50 dark:bg-yellow-500/10 border border-yellow-200 dark:border-yellow-500/30 text-sm text-yellow-800 dark:text-yellow-400">
                            This report has already been submitted by{' '}
                            <span className="font-semibold">{report.coach?.user?.name}</span>. You cannot edit it.
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>Assesment</CardTitle>
                                <CardDescription>
                                    {isPresent
                                        ? 'Fill in Motorik, Locomotor, Body Control notes and Overall rating.'
                                        : 'Playkid is absent — assessment fields are not required.'}
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    {/* Coach — admin only */}
                                    {isAdminRole(session?.role) ? (
                                        <div className="lg:col-span-2 space-y-1">
                                            <Label htmlFor="coach">Coach</Label>
                                            <Select
                                                value={report.coach_id ? String(report.coach_id) : ''}
                                                onValueChange={(val) =>
                                                    setReport({ ...report, coach_id: Number(val) })
                                                }
                                            >
                                                <SelectTrigger id="coach" className="w-full">
                                                    <SelectValue placeholder="Select coach" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {coaches.map((c) => (
                                                        <SelectItem key={c.id} value={String(c.id)}>
                                                            {c.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <p className="text-xs text-muted-foreground">
                                                Choose the coach who filled this assessment.
                                            </p>
                                        </div>
                                    ) : null}

                                    {/* Motorik */}
                                    <div className="space-y-2">
                                        <Label htmlFor="motorik">
                                            Motorik{isPresent && !isFilledByOtherCoach && (
                                                <span className="text-red-500 ml-1">*</span>
                                            )}
                                        </Label>
                                        <Textarea
                                            id="motorik"
                                            ref={motorikRef}
                                            value={report.motorik ?? ''}
                                            maxLength={MAX_CHARS}
                                            disabled={!!isFilledByOtherCoach}
                                            onChange={(e) => {
                                                setReport({ ...report, motorik: e.target.value })
                                                autoSize(e.target)
                                            }}
                                            onInput={(e) => autoSize(e.currentTarget)}
                                            placeholder={
                                                isPresent
                                                    ? 'Write motorik notes...'
                                                    : 'Optional when absent...'
                                            }
                                            className={fieldClass(errors.motorik, !!isFilledByOtherCoach)}
                                            aria-invalid={!!errors.motorik}
                                        />
                                        <div className="flex justify-between text-xs">
                                            {errors.motorik ? (
                                                <p role="alert" className="text-red-600 dark:text-red-400">{errors.motorik}</p>
                                            ) : !isPresent ? (
                                                <p className="text-muted-foreground italic">Not required when absent.</p>
                                            ) : (
                                                <span />
                                            )}
                                            <span className={errors.motorik ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}>
                                                {len(report.motorik)}/{MAX_CHARS}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Locomotor */}
                                    <div className="space-y-2">
                                        <Label htmlFor="locomotor">
                                            Locomotor{isPresent && !isFilledByOtherCoach && (
                                                <span className="text-red-500 ml-1">*</span>
                                            )}
                                        </Label>
                                        <Textarea
                                            id="locomotor"
                                            ref={locomotorRef}
                                            value={report.locomotor ?? ''}
                                            maxLength={MAX_CHARS}
                                            disabled={!!isFilledByOtherCoach}
                                            onChange={(e) => {
                                                setReport({ ...report, locomotor: e.target.value })
                                                autoSize(e.target)
                                            }}
                                            onInput={(e) => autoSize(e.currentTarget)}
                                            placeholder={
                                                isPresent
                                                    ? 'Write locomotor notes...'
                                                    : 'Optional when absent...'
                                            }
                                            className={fieldClass(errors.locomotor, !!isFilledByOtherCoach)}
                                            aria-invalid={!!errors.locomotor}
                                        />
                                        <div className="flex justify-between text-xs">
                                            {errors.locomotor ? (
                                                <p role="alert" className="text-red-600 dark:text-red-400">{errors.locomotor}</p>
                                            ) : !isPresent ? (
                                                <p className="text-muted-foreground italic">Not required when absent.</p>
                                            ) : (
                                                <span />
                                            )}
                                            <span className={errors.locomotor ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}>
                                                {len(report.locomotor)}/{MAX_CHARS}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Body Control */}
                                    <div className="space-y-2 lg:col-span-2">
                                        <Label htmlFor="body_control">
                                            Body Control{isPresent && !isFilledByOtherCoach && (
                                                <span className="text-red-500 ml-1">*</span>
                                            )}
                                        </Label>
                                        <Textarea
                                            id="body_control"
                                            ref={bodyControlRef}
                                            value={report.body_control ?? ''}
                                            maxLength={MAX_CHARS}
                                            disabled={!!isFilledByOtherCoach}
                                            onChange={(e) => {
                                                setReport({ ...report, body_control: e.target.value })
                                                autoSize(e.target)
                                            }}
                                            onInput={(e) => autoSize(e.currentTarget)}
                                            placeholder={
                                                isPresent
                                                    ? 'Write body control notes...'
                                                    : 'Optional when absent...'
                                            }
                                            className={`min-h-[100px] resize-none ${fieldClass(errors.body_control, !!isFilledByOtherCoach)}`}
                                            aria-invalid={!!errors.body_control}
                                        />
                                        <div className="flex justify-between text-xs">
                                            {errors.body_control ? (
                                                <p role="alert" className="text-red-600 dark:text-red-400">{errors.body_control}</p>
                                            ) : !isPresent ? (
                                                <p className="text-muted-foreground italic">Not required when absent.</p>
                                            ) : (
                                                <span />
                                            )}
                                            <span className={errors.body_control ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'}>
                                                {len(report.body_control)}/{MAX_CHARS}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Attendance */}
                                    <div className="space-y-1">
                                        <Label htmlFor="attendance">Attendance</Label>
                                        <Select
                                            value={String(report?.attendance ? 1 : 0)}
                                            onValueChange={(val) =>
                                                setReport({ ...report, attendance: val === '1' })
                                            }
                                            disabled={!!isFilledByOtherCoach}
                                        >
                                            <SelectTrigger id="attendance" className="w-full">
                                                <SelectValue placeholder="Select attendance" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="1">Present</SelectItem>
                                                <SelectItem value="0">Absent</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <p className="text-xs text-muted-foreground">
                                            Mark whether the student was present for this session.
                                        </p>
                                    </div>

                                    {/* Overall */}
                                    <div className="space-y-1">
                                        <Label htmlFor="overall">Overall (1–5)</Label>
                                        <Select
                                            value={report.overall !== null ? String(report.overall) : ''}
                                            onValueChange={(val) =>
                                                setReport({ ...report, overall: val ? Number(val) : null })
                                            }
                                            disabled={!!isFilledByOtherCoach}
                                        >
                                            <SelectTrigger id="overall" className="w-full">
                                                <SelectValue placeholder="Select rating" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="1">1</SelectItem>
                                                <SelectItem value="2">2</SelectItem>
                                                <SelectItem value="3">3</SelectItem>
                                                <SelectItem value="4">4</SelectItem>
                                                <SelectItem value="5">5</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <p className="text-xs text-muted-foreground">
                                            Overall rating (1 = low, 5 = excellent).
                                        </p>
                                    </div>

                                    {/* Submitted At — admin only, alasan wajib bila waktu diisi (tercatat di audit log payroll) */}
                                    {isAdminRole(session?.role) && (
                                        <>
                                            <div className="space-y-1 lg:col-span-1">
                                                <Label htmlFor="submitted_at">Submitted At (optional)</Label>
                                                <Input
                                                    id="submitted_at"
                                                    type="datetime-local"
                                                    value={submittedAtInput}
                                                    max={toLocalInputValue(new Date())}
                                                    onChange={(e) => setSubmittedAtInput(e.target.value)}
                                                />
                                                <p className="text-xs text-muted-foreground">
                                                    {report.submitted_at
                                                        ? 'Leave empty to keep the recorded time.'
                                                        : 'Leave empty to use the current time (WIB).'}{' '}
                                                    Cannot be in the future, or changed once payroll is final.
                                                </p>
                                            </div>
                                            <div className="space-y-1 lg:col-span-1">
                                                <Label htmlFor="submitted_at_reason">
                                                    Reason{submittedAtInput && (
                                                        <span className="text-red-500 ml-1">*</span>
                                                    )}
                                                </Label>
                                                <Input
                                                    id="submitted_at_reason"
                                                    value={submittedAtReason}
                                                    maxLength={255}
                                                    disabled={!submittedAtInput}
                                                    placeholder="e.g. Coach was sick, report sent via WhatsApp"
                                                    onChange={(e) => setSubmittedAtReason(e.target.value)}
                                                />
                                                <p className="text-xs text-muted-foreground">
                                                    Required when setting the submit time manually.
                                                </p>
                                            </div>
                                        </>
                                    )}
                                </div>

                                {!isFilledByOtherCoach && (
                                    <div className="flex items-center justify-end gap-3 mt-4">
                                        <Button variant="ghost" type="button" onClick={handleReset}>
                                            Reset
                                        </Button>
                                        <Button type="submit">Save</Button>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </form>
                </main>
            </div>
        </div>
    )
}

export default function AttendanceReportForm() {
    return (
        <Suspense fallback={<p className="px-6 py-8">Loading...</p>}>
            <AttendanceReportFormContent />
        </Suspense>
    )
}