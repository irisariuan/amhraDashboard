'use client' // Error components must be Client Components

import { useEffect } from 'react'
import { useT } from '@/components/i18n/i18n-provider'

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
        <div>
            <h2>{t("error.title")}</h2>
            <button
                type='button'
                onClick={
                    // Attempt to recover by trying to re-render the segment
                    () => reset()
                }
            >
                {t("error.retry")}
            </button>
        </div>
    )
}