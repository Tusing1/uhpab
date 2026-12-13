export const ORIGINALITY_EXPORT_DESIGN_VERSION = 'source-review-compact-2';
export const ORIGINALITY_EXPORT_DESIGN_VERSIONS = ['source-review-minimal-1', ORIGINALITY_EXPORT_DESIGN_VERSION] as const;
export type OriginalityExportDesignVersion = typeof ORIGINALITY_EXPORT_DESIGN_VERSIONS[number];
