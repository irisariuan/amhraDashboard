'use client' // Error components must be Client Components

import { useEffect } from 'react'
import { useT } from '@/components/i18n/i18n-provider'
import { Button } from '@/components/ui/button'

export default function CustomError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    const t = useT()
    useEffect(() => {
        // Log the error to an error reporting service
        console.error(error)
    }, [error])

    return (
        <div className='flex min-h-[60vh] w-full items-center justify-center p-6'>
            <div
                role='alert'
                className='amhra-ring flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl bg-zinc-950/80 px-6 py-8 text-center shadow-[0_0_40px_-12px_rgba(163,92,255,0.45)] backdrop-blur-md'
            >
                <h2 className='text-lg font-semibold text-zinc-50'>{t("error.title")}</h2>
                <Button
                    type='button'
                    onClick={
                        // Attempt to recover by trying to re-render the segment
                        () => reset()
                    }
                >
                    {t("error.retry")}
                </Button>
            </div>
        </div>
    )
}
