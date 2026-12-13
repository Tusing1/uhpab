/** Remove a leading judgement only for common research behaviours, not clinical terms such as low birth weight. */
export function neutralTopicSubject(value: string) {
  return value.replace(/^(?:low|high|poor|inadequate)\s+(?=(?:uptake|use|utilization|adherence|practice(?:s)?|hand hygiene|screening|attendance|compliance|awareness|knowledge)\b)/i, '').trim();
}

export const isBarrierTopicSubject = (subject: string) => /^(?:[\p{L}-]+\s+){0,4}barriers?\s+to\s+\S/iu.test(subject);

export function topicSubjectWithPrefix(patternId: string, prefix: string, subject: string) {
  if (patternId === 'barriers' && isBarrierTopicSubject(subject)) return subject;
  if (patternId === 'utilization' && /^(uptake|utilization|use|adherence|compliance|screening)\b/i.test(subject)) return `Level of ${subject}`;
  return `${prefix} ${subject}`;
}
