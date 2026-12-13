import regularUrl from '@/assets/report-fonts/NotoSans-Regular.ttf?url';
import boldUrl from '@/assets/report-fonts/NotoSans-Bold.ttf?url';

export async function loadOriginalityReportFonts(signal: AbortSignal) {
  const load = async (url: string) => {
    const response = await fetch(url, { signal, credentials: 'same-origin' });
    if (!response.ok) throw new Error('The report font could not load. Reconnect and prepare the PDF again.');
    return response.arrayBuffer();
  };
  return { regularFont: await load(regularUrl), boldFont: await load(boldUrl) };
}
