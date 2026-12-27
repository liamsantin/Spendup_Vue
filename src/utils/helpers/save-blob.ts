/** Télécharge un blob sous un nom donné. */
export function saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    // Révocation différée : certains moteurs (Safari / WKWebView) lisent le blob après `click()`.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
