// Screen specific contradictions, not factual truth. Reviewers still need the paper.
// Keep a percentage attached to its own result, rather than pooling whole abstracts.
const normalise = (text: string) => text.toLowerCase()
  .replace(/\bper\s*cent\b/g, '%').replace(/(\d)\s+%/g, '$1%')
  .replace(/(\d),(?=\d{3}\b)/g, '$1')
  .replace(/\bfrom (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?%)/g, 'from $1% to $2')
  .replace(/\b(\d+)\.0+%/g, '$1%');
export const findingNumbers = (text: string): string[] =>
  normalise(text).replace(/\b(?:dtp|dpt)[13]\b/g,'').match(/\d+(?:\.\d+)?%?/g) || [];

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
// Compare only explicit, unambiguous qualifiers on a numerical finding.
// A paper covering both groups needs a reader to interpret the comparison.
const groupPairs = [
  [/\b(?:among|of|in|for|and|or|versus)\s+(?:the\s+)?(?:female|females|women|girls)\b/, /\b(?:among|of|in|for|and|or|versus)\s+(?:the\s+)?(?:male|males|men|boys)\b/],
  [/\brural\b/, /\burban\b/],
];
const regions = (text: string) => new Set(Array.from(
  text.matchAll(/\b(?:north[- ]?eastern|north[- ]?western|south[- ]?eastern|south[- ]?western|northern|eastern|western|central|southern)(?= uganda\b| region of uganda\b)/g),
  match => match[0].replace(/[- ]/g,'')
));
function changedGroup(claim: string, passage: string) {
  for (const [left,right] of groupPairs) {
    if (left.test(claim) === right.test(claim) || left.test(passage) === right.test(passage)) continue;
    if (left.test(claim) !== left.test(passage)) return true;
  }
  const reported = regions(passage);
  return reported.size > 0 && [...regions(claim)].some(region => !reported.has(region));
}
const peopleRate = /%\s+of\s+(?:the\s+)?(?:nurses|women|mothers|midwives|patients|health workers|respondents|participants)\b/;
const eventsRate = /%\s+of\s+(?:the\s+)?(?:observed\s+)?(?:opportunities|shifts|visits|procedures|occasions)\b/;
const percent = (s: string) => findingNumbers(s).filter(v => v.endsWith('%'));
const ageBand=/\baged\s+(\d{1,3})\s*(?:to|[-\u2013])\s*(\d{1,3})\s+years\b/g;
const earlyVisit=/\b(?:first trimester|first three months|early (?:booking|attendance|initiation|anc|antenatal))\b/;

function consistent(claim: string, passage: string) {
  if (negative.test(claim) !== negative.test(passage)) return false;
  if ((rising.test(claim) && falling.test(passage)) ||
      (falling.test(claim) && rising.test(passage))) return false;
  const rates = percent(claim);
  if(rates.length&&earlyVisit.test(claim)&&!earlyVisit.test(passage))return false;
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
  let numbers = findingNumbers(claim);
  // One explicitly described study population can qualify its own percentage.
  // Do not pool numerical outcomes, or pool ages across multiple subgroups.
  const [band]=claim.matchAll(ageBand);
  if(band&&numbers.length===3&&percent(claim).length===1){
    const ranges=[...source.matchAll(ageBand)];
    if(ranges.length!==1||band[1]!==ranges[0][1]||band[2]!==ranges[0][2]||Number(band[1])>=Number(band[2]))
      return 'Check the age range against the study population.';
    const population=source.split(/[.!?]\s+/).find(s=>s.includes(ranges[0][0])&&!percent(s).length);
    if(population&&/\b(?:study|survey|recruited|participants|sample)\b/.test(population)&&
      !changedGroup(claim,population)&&!/\b(?:subgroup|compared|versus|groups)\b/.test(source)){
      const descriptors=(s:string)=>new Set((s.match(/\b(?:adolescents?|mothers?|women|nurses?|children|trainees?|refugees?|urban|rural)\b/g)||[]).map(w=>w.replace(/s$/,'')));
      const group=descriptors(population),reported=descriptors(claim);
      if(group.size>=2&&group.size===reported.size&&[...reported].every(w=>group.has(w)))numbers=percent(claim);
    }
  }
  if (national.test(claim) && !national.test(source))
    return 'Check the study area. The finding does not establish a national estimate.';
  if (!numbers.length) {
    // A phrase from the rationale or aim is not a measured outcome.
    const results=notes.split(/(?:^|[.!?]\s*|\n)Results\s*[:.]?\s*(?=[A-Z])/);
    if(results.length===2&&/\bawareness of past screening\b/.test(claim)&&
      !/\bawareness of past (?:screening|ccs)\b/i.test(results[1]))
      return 'Distinguish knowledge of screening from having undergone screening. Cite the measured result only.';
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
  const sameGroup = possible.filter(passage => !changedGroup(claim, passage));
  const doses = (s:string) => [...new Set(Array.from(s.matchAll(/\b(?:dtp|dpt)([13])\b/g),m=>m[1]))];
  const labels = doses(claim);
  if (labels.length && percent(claim).length && (labels.length!==1 || !sameGroup.some(line=>{
    const saved=doses(line);
    return saved.length===1 && saved[0]===labels[0] && consistent(claim,line);
  }))) return 'Check the vaccine dose against its own percentage. Give each dose and estimate in a separate source sentence.';
  if (!sameGroup.length)
    return 'The study group or region differs from the source. Check who was studied and where before using this figure.';
  if (!sameGroup.some(passage => consistent(claim, passage)))
    return 'Check what was measured, who was studied and whether the result increased or decreased. Read the original finding before citing it.';
  return '';
}
