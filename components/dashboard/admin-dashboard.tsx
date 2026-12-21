"use client"

import * as React from "react"
import {
    ClipboardList,
    BadgeCheck,
    Building2,
    CalendarDays,
    Loader2,
    MapPin,
    School2,
    Sparkles,
    UserRound,
    Users,
} from "lucide-react"

import { Badge } from "../ui/badge"
import { Button } from "../ui/button"
import { Card, CardContent, CardHeader } from "../ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar"
import MetricCard from "./metric-card"
import { SectionTitle } from "./section-title"
import MembershipBranchChart from "../membership-branch-chart"
import ScheduleRow from "./schedule-row"
import { apiRequest, getErrorMessage } from "@/lib/api"

type AdminDashboardResponse = {
    message: string
    admin: {
        id: number
        name: string
        email: string
        phone: string | null
        address: string | null
        role: string
    }
    metrics: {
        playkids: number
        coaches: number
        branches: number
        venues: number
        classes: number
        schedules_today: number
        expiring_memberships: number
        low_sessions: number
    }
    ongoing_now: {
        id: number
        time: string
        end_time: string
        title: string
        meta: string
        coach: string
        students: number
        quota: number
        status: "ongoing" | "upcoming" | "completed"
    } | null
    today_schedules: Array<{
        id: number
        time: string
        end_time: string
        title: string
        meta: string
        coach: string
        students: number
        quota: number
        status: "ongoing" | "upcoming" | "completed"
    }>
    recent_registrations: Array<{
        id: number
        name: string
        full_name: string
        parent_name: string | null
        gender: string
        created_at: string
        photo: string | null
    }>
    membership_expiring_soon: Array<{
        membership_id: number
        playkid_name: string
        parent_name: string | null
        branch_name: string | null
        valid_until: string
        days_left: number
    }>
    sessions_running_low: Array<{
        membership_id: number
        playkid_name: string
        parent_name: string | null
        branch_name: string | null
        sessions_left: number
        expiry_date: string | null
    }>
    analytics: {
        weekly_schedule_trend: Array<{ label: string; value: number }>
        sport_breakdown: Array<{ label: string; value: number }>
        active_memberships_by_branch: Array<{ id: number; name: string; total_active_memberships: number }>
    }
}

function resolveAssetUrl(path?: string | null) {
    if (!path) return null
    if (path.startsWith("http")) return path

    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? ""
    const baseUrl = apiUrl.replace(/\/api\/?$/, "")

    return `${baseUrl}/${path.replace(/^\/+/, "")}`
}

function formatTime(time: string) {
    return time.slice(0, 5)
}

function formatDate(date: string) {
    return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
    }).format(new Date(date))
}

// Nama schedule dari backend biasanya sudah lengkap berisi venue + tanggal + jam,
// padahal jam & venue sudah ditampilkan terpisah di badge/meta. Ambil segmen
// pertama saja biar tidak dobel dan tidak makan banyak baris di layar sempit.
function shortenTitle(title: string) {
    return title.split(",")[0]?.trim() || title
}

function MiniChart({
    title,
    description,
    data,
}: {
    title: string
    description: string
    data: Array<{ label: string; value: number }>
}) {
    const max = Math.max(...data.map((item) => item.value), 1)

    return (
        <Card className="rounded-3xl border-border bg-card shadow-sm">
            <CardHeader className="p-6">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h3 className="text-xl font-bold text-foreground">{title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                            {description}
                        </p>
                    </div>
                    <Badge className="rounded-full bg-primary/10 text-primary hover:bg-primary/10">
                        Analytics
                    </Badge>
                </div>
            </CardHeader>

            <CardContent className="p-6 pt-0">
                <div className="flex h-52 items-end gap-3">
                    {data.map((item) => {
                        const height = Math.max(12, Math.round((item.value / max) * 100))

                        return (
                            <div key={item.label} className="flex flex-1 flex-col items-center gap-3">
                                <div className="flex h-40 w-full items-end rounded-2xl bg-muted p-2">
                                    <div
                                        className="w-full rounded-2xl bg-gradient-to-t from-primary to-secondary"
                                        style={{ height: `${height}%` }}
                                    />
                                </div>
                                <span className="text-xs font-medium text-muted-foreground">
                                    {item.label}
                                </span>
                                <span className="text-xs font-semibold text-foreground">
                                    {item.value}
                                </span>
                            </div>
                        )
                    })}
                </div>
            </CardContent>
        </Card>
    )
}

function WarningListCard({
    title,
    description,
    items,
    type,
}: {
    title: string
    description: string
    items: Array<{
        membership_id: number
        playkid_name: string
        parent_name: string | null
        branch_name: string | null
        valid_until?: string
        days_left?: number
        sessions_left?: number
        expiry_date?: string | null
    }>
    type: "membership" | "session"
}) {

    return (
        <Card className="rounded-3xl border-border bg-card shadow-sm">
            <CardHeader className="p-6">
                <SectionTitle
                    eyebrow="Attention"
                    title={title}
                    description={description}
                />
            </CardHeader>

            <CardContent className="p-6 pt-0">
                <div className="max-h-[26rem] space-y-3 overflow-y-auto pr-1">
                    {items.length > 0 ? (
                        items.map((item) => (
                            <div
                                key={item.membership_id}
                                className="rounded-2xl border border-border bg-card p-4"
                            >
                                <div className="flex items-start justify-between gap-4">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-foreground">
                                            {item.playkid_name}
                                        </p>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            Parent: {item.parent_name ?? "-"}
                                        </p>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            Branch: {item.branch_name ?? "-"}
                                        </p>

                                        {type === "membership" ? (
                                            <p className="mt-2 text-xs text-muted-foreground/70">
                                                Valid until{" "}
                                                {item.valid_until ? formatDate(item.valid_until) : "-"}
                                            </p>
                                        ) : (
                                            <p className="mt-2 text-xs text-muted-foreground/70">
                                                Latest session expiry:{" "}
                                                {item.expiry_date ? formatDate(item.expiry_date) : "-"}
                                            </p>
                                        )}
                                    </div>

                                    <Badge
                                        className={
                                            type === "membership"
                                                ? "shrink-0 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400"
                                                : "shrink-0 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                        }
                                    >
                                        {type === "membership"
                                            ? `${item.days_left ?? 0} days left`
                                            : `${item.sessions_left ?? 0} left`}
                                    </Badge>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                            No items to show
                        </div>
                    )}
                </div>

                {/* {items.length > 4 ? (
                    <p className="mt-3 text-center text-xs text-muted-foreground/70">
                        Showing 4 of {items.length} items
                    </p>
                ) : null} */}
            </CardContent>
        </Card>
    )
}

export default function AdminDashboard({ name }: { name: string }) {
    const [data, setData] = React.useState<AdminDashboardResponse | null>(null)
    const [loading, setLoading] = React.useState(true)
    const [error, setError] = React.useState("")

    React.useEffect(() => {
        const controller = new AbortController()

        async function fetchDashboard() {
            try {
                setLoading(true)
                setError("")

                // Endpoint dashboard tidak memakai envelope { data }, jadi pakai body utuh.
                const { raw } = await apiRequest("/dashboard/admin", {
                    signal: controller.signal,
                })
                const result = raw as AdminDashboardResponse
                setData(result)
            } catch (err) {
                if (err instanceof DOMException && err.name === "AbortError") {
                    return
                }

                console.error(err)
                setError(getErrorMessage(err, "Failed to load dashboard"))
            } finally {
                setLoading(false)
            }
        }

        fetchDashboard()

        return () => controller.abort()
    }, [])

    if (loading) {
        return (
            <div className="flex min-h-[50vh] items-center justify-center">
                <div className="flex items-center gap-3 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Loading admin dashboard...
                </div>
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="rounded-3xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-400">
                {error || "Failed to load admin dashboard"}
            </div>
        )
    }

    const ongoing = data.ongoing_now

    return (
        <div className="space-y-6">
            <Card className="overflow-hidden rounded-3xl border-border bg-gradient-to-br from-slate-950 via-slate-900 to-primary text-white shadow-[0_20px_60px_rgba(15,23,42,0.18)]">
                <CardHeader className="p-5 sm:p-6 md:p-8">
                    <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
                        <div className="min-w-0">
                            <Badge className="inline-flex w-fit rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white sm:px-4 sm:py-2 sm:text-sm">
                                <UserRound className="mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4" />
                                Admin Dashboard
                            </Badge>

                            <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:mt-5 sm:text-3xl md:text-4xl lg:text-5xl">
                                Good morning, {data.admin.name}
                            </h1>

                            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground/50 sm:mt-4 sm:text-base md:text-lg">
                                Monitor playkids, coaches, classes, branches, venues, and today&apos;s
                                operational flow in one clean workspace.
                            </p>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Button size="lg" variant="secondary" className="rounded-2xl">
                                Manage PlayKids
                            </Button>
                            <Button
                                size="lg"
                                variant="outline"
                                className="rounded-2xl border-white/20 bg-white/10 text-white hover:bg-card hover:text-foreground"
                            >
                                View Reports
                            </Button>
                        </div>
                    </div>
                </CardHeader>
            </Card>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
                <MetricCard
                    title="Total PlayKids"
                    value={`${data.metrics.playkids}`}
                    note="Registered children"
                    icon={Users}
                    trend="Live"
                />
                <MetricCard
                    title="Active Coaches"
                    value={`${data.metrics.coaches}`}
                    note="Coach accounts"
                    icon={BadgeCheck}
                    trend="Active"
                />
                <MetricCard
                    title="Branches"
                    value={`${data.metrics.branches}`}
                    note="Operating branches"
                    icon={Building2}
                    trend="Stable"
                />
                <MetricCard
                    title="Venues"
                    value={`${data.metrics.venues}`}
                    note="Training venues"
                    icon={MapPin}
                    trend="Ready"
                />
                <MetricCard
                    title="Classes"
                    value={`${data.metrics.classes}`}
                    note="Available classes"
                    icon={School2}
                    trend="Managed"
                />
                <MetricCard
                    title="Schedules Today"
                    value={`${data.metrics.schedules_today}`}
                    note="Classes for today"
                    icon={CalendarDays}
                    trend="Today"
                />
                <MetricCard
                    title="Expiring Memberships"
                    value={`${data.metrics.expiring_memberships}`}
                    note="Within 14 days"
                    icon={Sparkles}
                    trend="Attention"
                />
                <MetricCard
                    title="Low Sessions"
                    value={`${data.metrics.low_sessions}`}
                    note="2 sessions or less"
                    icon={ClipboardList}
                    trend="Attention"
                />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
                <div className="space-y-6">
                    <Card className="rounded-3xl border-border bg-card shadow-sm">
                        <CardHeader className="p-6">
                            <SectionTitle
                                eyebrow="Live"
                                title="Ongoing Session"
                                description="Current class that is happening right now."
                            />
                        </CardHeader>

                        <CardContent className="p-6 pt-0">
                            {ongoing ? (
                                <div className="rounded-3xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-5">
                                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                                {formatTime(ongoing.time)} - {formatTime(ongoing.end_time)}
                                            </p>
                                            <h3 className="mt-2 line-clamp-2 text-xl font-extrabold text-foreground sm:text-2xl">
                                                {shortenTitle(ongoing.title)}
                                            </h3>
                                            <p className="mt-2 text-sm text-muted-foreground">
                                                {ongoing.meta}
                                            </p>
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                {ongoing.coach} • {ongoing.students}/{ongoing.quota} students
                                            </p>
                                        </div>

                                        <div className="flex flex-wrap gap-3 sm:shrink-0">
                                            <Button className="flex-1 rounded-2xl sm:flex-none">Open Class</Button>
                                            <Button variant="outline" className="flex-1 rounded-2xl sm:flex-none">
                                                View Roster
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-3xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                                    No ongoing session right now
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="rounded-3xl border-border bg-card shadow-sm">
                        <CardHeader className="p-6">
                            <SectionTitle
                                eyebrow="Today"
                                title="Today's Schedule"
                                description="All schedules created for today."
                            />
                        </CardHeader>

                        <CardContent className="space-y-4 p-6 pt-0">
                            {data.today_schedules.length > 0 ? (
                                data.today_schedules.map((item) => (
                                    <ScheduleRow
                                        key={item.id}
                                        time={`${item.time} - ${item.end_time}`}
                                        title={shortenTitle(item.title)}
                                        meta={item.meta}
                                        coach={item.coach}
                                        students={item.students}
                                        status={item.status}
                                    />
                                ))
                            ) : (
                                <div className="rounded-3xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                                    No schedules available today
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="grid gap-6 2xl:grid-cols-2">
                        <WarningListCard
                            type="membership"
                            title="Membership Expiring Soon"
                            description="Active memberships that will expire within 14 days."
                            items={data.membership_expiring_soon}
                        />

                        <WarningListCard
                            type="session"
                            title="Sessions Running Low"
                            description="Active memberships with 2 sessions or less."
                            items={data.sessions_running_low}
                        />
                    </div>
                </div>

                <div className="space-y-6">
                    <MembershipBranchChart data={data.analytics.active_memberships_by_branch} />
                    <Card className="rounded-3xl border-border bg-card shadow-sm">
                        <CardHeader className="p-6">
                            <SectionTitle
                                eyebrow="Live Feed"
                                title="Recent Registrations"
                                description="Latest children registered in the system."
                            />
                        </CardHeader>

                        <CardContent className="space-y-3 p-6 pt-0">
                            {data.recent_registrations.length > 0 ? (
                                data.recent_registrations.map((item) => {
                                    const photo = resolveAssetUrl(item.photo)

                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-card p-4"
                                        >
                                            <div className="flex min-w-0 items-start gap-3">
                                                <Avatar className="h-11 w-11 shrink-0">
                                                    {photo ? <AvatarImage src={photo} /> : null}
                                                    <AvatarFallback className="bg-primary/10 text-primary">
                                                        {item.name.slice(0, 1)}
                                                    </AvatarFallback>
                                                </Avatar>

                                                <div className="min-w-0">
                                                    <p className="truncate font-semibold text-foreground">
                                                        {item.name}
                                                    </p>
                                                    <p className="mt-1 truncate text-sm text-muted-foreground">
                                                        Parent: {item.parent_name ?? "-"}
                                                    </p>
                                                </div>
                                            </div>

                                            <Badge className="shrink-0 rounded-full bg-muted text-foreground/80">
                                                New
                                            </Badge>
                                        </div>
                                    )
                                })
                            ) : (
                                <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                                    No recent registrations
                                </div>
                            )}
                        </CardContent>
                    </Card>
                    <MiniChart
                        title="Weekly Schedule Trend"
                        description="How many schedules are set across this week."
                        data={data.analytics.weekly_schedule_trend}
                    />

                    <MiniChart
                        title="Sports Distribution"
                        description="Sport variety used across this week."
                        data={data.analytics.sport_breakdown}
                    />

                </div>
            </div>
        </div>
    )
}