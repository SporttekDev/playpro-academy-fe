'use client'

import * as React from 'react'
import { ChevronDownIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface DatePickerProps {
    value: Date | undefined
    onChange: (date: Date | undefined) => void
    modal?: boolean // Optional modal property
    defaultValue?: Date // Optional default value property
    // Batas bulan pada dropdown kalender. Tanpa endMonth, react-day-picker (captionLayout
    // "dropdown") hanya menampilkan tahun sampai tahun berjalan, jadi tahun depan tidak bisa dipilih.
    startMonth?: Date
    endMonth?: Date
}

const YEARS_AHEAD = 5;

export function DatePicker({ value, onChange, modal, defaultValue, startMonth, endMonth }: DatePickerProps) {
    const [open, setOpen] = React.useState(false);
    const resolvedEndMonth = React.useMemo(
        () => endMonth ?? new Date(new Date().getFullYear() + YEARS_AHEAD, 11, 31),
        [endMonth]
    );

    return (
        <div className="flex flex-col gap-3">
            <Popover open={open} onOpenChange={setOpen} modal={modal}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        id="date"
                        className="w-full justify-between font-normal"
                    >
                        {value ? value.toLocaleDateString() : defaultValue ? defaultValue.toLocaleDateString() : "Select date"}
                        <ChevronDownIcon />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 z-[1000]" align="start">
                    <Calendar
                        mode="single"
                        selected={value? value : defaultValue}
                        defaultMonth={value || new Date()}
                        captionLayout="dropdown"
                        startMonth={startMonth}
                        endMonth={resolvedEndMonth}
                        onSelect={(date) => {
                            console.log("Date selected:", date);
                            onChange(date);
                            setOpen(false);
                        }}
                    />
                </PopoverContent>
            </Popover>
        </div>
    );
}