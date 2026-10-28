// Pull request titles and descriptions must be written in English (course requirement).
// Used by .github/workflows/pr-english.yml; Vietnamese inside code, code blocks or
// HTML comments is allowed, since it can be a quoted UI string or a log line.

// Letters that only occur in Vietnamese (plus the accented vowels it shares with
// French/Spanish, which do not appear in English prose either).
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function stripAllowed(text) {
  return String(text || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/`[^`\n]*`/g, '');
}

/** Lines of the title/description that still contain Vietnamese, for the bot comment. */
export function findVietnamese({title, body}) {
  const lines = [];
  if (VIETNAMESE.test(stripAllowed(title))) lines.push(`Tiêu đề: ${title}`);
  for (const line of stripAllowed(body).split('\n')) if (VIETNAMESE.test(line)) lines.push(line.trim());
  return lines;
}
