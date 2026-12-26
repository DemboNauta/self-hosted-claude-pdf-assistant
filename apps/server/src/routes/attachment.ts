/** `content-disposition` that downloads a PDF named after its title (any script). */
export function pdfAttachment(title: string, suffix = ''): string {
  const base = title
    .replace(/\.pdf$/i, '')
    .replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, '')
    .trim();
  const name = `${base || 'documento'}${suffix}.pdf`;
  return `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
}
