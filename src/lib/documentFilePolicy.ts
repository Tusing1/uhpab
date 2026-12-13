/** Shared working-file budget for research Word exports and checked reimports. */
export const RESEARCH_WORD_LIMITS={
  bytes:10_000_000,expanded:32_000_000,part:10_000_000,xmlPart:6_000_000,
  files:256,nodes:80_000,depth:40,
} as const;
export const RESEARCH_IMAGE_LIMITS={
  count:30,bytes:10_000_000,placedBytes:12_000_000,pixels:12_000_000,
  placedPixels:48_000_000,edge:8192,previewPixels:1_000_000,previewEdge:1280,
} as const;
export function assertResearchWordSize(bytes:number){
  if(!Number.isSafeInteger(bytes)||bytes<0||bytes>RESEARCH_WORD_LIMITS.bytes)throw new Error('The Word file exceeds 10 MB. Use smaller appendix images before downloading or reopening it. Your saved work is unchanged.');
}
