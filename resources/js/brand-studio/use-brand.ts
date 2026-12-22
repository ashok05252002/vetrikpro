import { useEffect, useState } from 'react';
import { loadFonts, loadManifest } from './engine';
import type { Manifest } from './types';

/** The manifest, once it and every brand font have loaded. Nothing is drawn before that. */
export function useBrandManifest(base: string) {
    const [manifest, setManifest] = useState<Manifest | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        loadManifest(base)
            .then(async (m) => {
                await loadFonts(m, base);
                if (live) setManifest(m);
            })
            .catch((e: Error) => live && setError(e.message || 'Could not load the brand templates.'));
        return () => {
            live = false;
        };
    }, [base]);

    return { manifest, error };
}
