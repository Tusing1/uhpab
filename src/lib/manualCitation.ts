export const validCitationYear = (year: string) => /^(?:\d{4}[a-z]?|n\.d\.)$/i.test(year.trim());

export function appendManualCitation(html: string, author: string, year: string) {
  if (!author.trim() || !validCitationYear(year)) return html;
  const name = author.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const citation = '(' + name + ', ' + year.trim() + ')';
  if (!html.trim()) return '<p>' + citation + '</p>';
  return html.replace(/([.!?]?)(\s*(?:<\/(?:p|div|li|blockquote|ol|ul)>\s*)*)$/i,
    (_, punctuation, tags) => ' ' + citation + punctuation + tags);
}
