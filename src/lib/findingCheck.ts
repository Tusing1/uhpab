// Screen specific contradictions, not factual truth. Reviewers still need the paper.
// Keep a percentage attached to its own result, rather than pooling whole abstracts.
const normalise = (text: string) => text.toLowerCase()
  .replace(/\bper\s*cent\b/g, '%').replace(/(\d)\s+%/g, '$1%')
  .replace(/(\d),(?=\d{3}\b)/g, '$1')
  .replace(/\bfrom (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?%)/g, 'from $1% to $2')
  .replace(/\b(\d+)\.0+%/g, '$1%');
export const findingNumbers = (text: string): string[] =>
  normalise(text).match(/\d+(?:\.\d+)?%?/g) || [];

const measures = [
  /\b(?:compliance|complied|comply|adher\w*|completed|completion|attended|contacts?|visits?)\b/,
  /\b(?:screened|underwent|undergone|uptake|utili[sz]ation|received|participated)\b/,
  /\b(?:knowledge|knew|aware\w*|recognised|recognized|heard)\b/,
  /\b(?:willing\w*|intent\w*|would agree)\b/,
];
const national = /\b(?:nationwide|nationally|national (?:rate|sample|survey|estimate|prevalence)|across (?:all of )?uganda|throughout uganda|all of uganda|all ugandan)\b/;
const negative = /\b(?:never|neither|not(?! only)|didn't|hadn't|weren't|wasn't|no (?:evidence|significant|association|difference|increase|decrease))\b/;
const rising = /\b(?:rose|risen|rising|increas\w*|improv\w*|grew|doubled|higher)\b/;
const falling = /\b(?:fell|fallen|falling|decreas\w*|declin\w*|dropp\w*|reduc\w*|lower)\b/;
// Scope checks are deliberately narrow. Do not generalise a subgroup to
// everyone, or count a procedure as the number of people receiving it.
const allSubjects = /\b(?:all|the entire|the whole)\s+(?:study\s+)?(?:respondents|participants|sample|population)\b/;
const subgroup = /\b(?:among|of|in)\s+(?:the\s+)?(?:female|male|adolescent|pregnant|postnatal|rural|urban)\b/;
const peopleRate = /%\s+of\s+(?:the\s+)?(?:nurses|women|mothers|midwives|patients|health workers|respondents|participants)\b/;
const eventsRate = /%\s+of\s+(?:the\s+)?(?:observed\s+)?(?:opportunities|shifts|visits|procedures|occasions)\b/;
const percent = (s: string) => findingNumbers(s).filter(v => v.endsWith('%'));

function consistent(claim: string, passage: string) {
  if (negative.test(claim) !== negative.test(passage)) return false;
  if ((rising.test(claim) && falling.test(passage)) ||
      (falling.test(claim) && rising.test(passage))) return false;
  const rates = percent(claim);
  if (allSubjects.test(claim) && subgroup.test(passage) && !allSubjects.test(passage)) return false;
  if ((peopleRate.test(claim) && eventsRate.test(passage)) ||
      (eventsRate.test(claim) && peopleRate.test(passage))) return false;
  if (rates.length > 1) {
    // A list without clear pairing (including "respectively") needs human review.
    const pair = /\bfrom\s+(\d+(?:\.\d+)?%)\s+to\s+(\d+(?:\.\d+)?%)/;
    const a = claim.match(pair), b = passage.match(pair);
    if (rates.length !== 2 || !a || !b || a[1] !== b[1] || a[2] !== b[2]) return false;
  }
  // Do not substitute a different outcome from the same paper.
  if (rates.length && measures.some(re => re.test(claim) && !re.test(passage))) return false;
  return true;
}

export function findingIssue(sentence: string, notes: string) {
  const claim = normalise(sentence);
  const source = normalise(notes);
  const numbers = findingNumbers(claim);
  if (national.test(claim) && !national.test(source))
    return 'Check the study area. The finding does not establish a national estimate.';
  if (!numbers.length) {
    // An exact statement with only its polarity reversed is not a paraphrase.
    // Leave other non-numerical paraphrases to the reviewer.
    const phrase = (v: string) => v.replace(/\b(?:not|never)\b/g, ' ')
      .replace(/[^a-z]+/g, ' ').trim();
    const key = phrase(claim);
    if (key.split(' ').length >= 5 &&
        source.split(/[.!?]\s+|\n+/).some(s => phrase(s) === key &&
          negative.test(s) !== negative.test(claim)))
      return 'This sentence reverses the finding. Check whether the event occurred.';
    return '';
  }
  const possible = source.split(/(?<!\bet al)[.!?]\s+|\n+|;\s+(?!\d+(?:\.\d+)?%\))/)
    .flatMap(line => percent(line).length < 2 ? [line] :
      line.split(/(?:,\s+|\s+(?:and|but|while|whereas)\s+)(?=(?:(?:and|but|while|whereas)\s+)?(?:only\s+)?\d+(?:\.\d+)?%)/))
    .filter(passage => {
      const saved = findingNumbers(passage);
      return numbers.every(n => saved.includes(n));
    });
  if (!possible.length)
    return 'Check the figures. Use one result from one study per sentence, with the original denominator.';
  if (!possible.some(passage => consistent(claim, passage)))
    return 'Check what was measured, who was studied and whether the result increased or decreased. Read the original finding before citing it.';
  return '';
}
