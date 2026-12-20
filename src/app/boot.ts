// Imported FIRST by main.ts: applies a queued backup import / reset before any other module
// reads the stores (some, like the alerts store, read localStorage when they are loaded).
import { runPendingBootAction } from './backup';

// Migration: workspaces saved before the pure-black dark theme may embed the old
// greenish background (#041111) in chart settings; force it to black on boot.
try {
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith('oc.')) continue;
        const value = localStorage.getItem(key);
        if (value && /#041111/i.test(value)) localStorage.setItem(key, value.replace(/#041111/gi, '#000000'));
    }
} catch {
    /* storage unavailable: theme defaults still apply */
}

export const bootNotice = runPendingBootAction();
