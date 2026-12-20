/** Lowercase + strip diacritics so «tunel» matches «Túnel» (and «túnel» still matches). */
export function foldSearch(text: string): string {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
