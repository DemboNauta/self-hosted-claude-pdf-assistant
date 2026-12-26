/** Downloads a file the server sends as an attachment, without leaving the page. */
export function downloadUrl(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  document.body.append(a);
  a.click();
  a.remove();
}

/** The PDF exactly as it was uploaded, named after its title. */
export const downloadPdf = (docId: string) =>
  downloadUrl(`/api/documents/${docId}/file?download=1`);

/** A copy of the PDF with highlights and notes as standard annotations (F-ANN-06). */
export const downloadAnnotatedPdf = (docId: string) =>
  downloadUrl(`/api/documents/${docId}/export-annotated`);
