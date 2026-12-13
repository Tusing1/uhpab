import { jsPDF } from "jspdf";

import { sanitizeFileName, triggerBrowserDownload } from "@/lib/download";
import {
  accent,
  cleanPdfText,
  createFormalReportId,
  drawFormalFooters,
  drawFormalHero,
  drawFormalReportPage,
  drawFormalStatsBar,
  formatFormalReportDate,
  page,
  reportFamily,
  sectionTitle,
  setRgb,
} from "@/lib/pdfReportTheme";
import type {
  SchoolCorrectionRequest,
  SchoolStudentRecord,
  SchoolSubmission,
  SchoolSupervisorComment,
  SchoolSupervisorReview,
  SchoolReviewTimelineEvent,
} from "@/lib/schoolWorkspaceStore";

type SupervisorReviewReportInput = {
  schoolName: string;
  supervisorName: string;
  student: SchoolStudentRecord;
  submission?: SchoolSubmission;
  review?: SchoolSupervisorReview;
  comments: SchoolSupervisorComment[];
  corrections: SchoolCorrectionRequest[];
  timeline: SchoolReviewTimelineEvent[];
};

const reportTitle = "Supervisor Review Report";

const statusLabel = (value?: string) => (value || "pending").replace(/-/g, " ");

const addPage = (doc: jsPDF) => {
  doc.addPage();
  drawFormalReportPage(doc, reportTitle);
  return 32;
};

const ensureSpace = (doc: jsPDF, y: number, neededHeight: number) =>
  y + neededHeight > page.contentBottom ? addPage(doc) : y;

const drawWrapped = (
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  width: number,
  size = 8,
  color = reportFamily.text
) => {
  setRgb(doc, color);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(size);
  const lines = doc.splitTextToSize(cleanPdfText(text), width);
  doc.text(lines, x, y);
  return y + lines.length * (size * 0.45) + 3;
};

const drawInfoRow = (doc: jsPDF, label: string, value: string, x: number, y: number, width = 84) => {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  const lines = doc.splitTextToSize(cleanPdfText(value || "Not provided"), width);
  y = ensureSpace(doc, y, 9 + lines.length * 3.5);
  setRgb(doc, reportFamily.muted);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.7);
  doc.text(label.toUpperCase(), x, y);
  setRgb(doc, reportFamily.text);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text(lines, x, y + 5);
  return y + 9 + lines.length * 3.5;
};

const drawCard = (
  doc: jsPDF,
  title: string,
  meta: string,
  body: string,
  y: number,
  tone = accent.blue
) => {
  const width = page.contentWidth - 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const titleLines = doc.splitTextToSize(cleanPdfText(title), width);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  const metaLines = doc.splitTextToSize(cleanPdfText(meta), width);
  doc.setFontSize(7.6);
  const bodyLines: string[] = doc.splitTextToSize(cleanPdfText(body), width);
  const headingHeight = 8 + titleLines.length * 4 + metaLines.length * 3.2;
  if (headingHeight > 100) throw new Error("This review heading is too long to export. Shorten its heading and keep details in the comment.");
  let offset = 0;
  do {
    y = ensureSpace(doc, y, headingHeight + 12);
    const count = Math.max(1, Math.floor((page.contentBottom - y - headingHeight - 7) / 4));
    const lines = bodyLines.slice(offset, offset + count);
    const height = headingHeight + Math.max(1, lines.length) * 4 + 5;
    setRgb(doc, reportFamily.card, "fill");
    setRgb(doc, reportFamily.border, "draw");
    doc.roundedRect(page.margin, y, page.contentWidth, height, 3, 3, "FD");
    setRgb(doc, tone, "fill");
    doc.roundedRect(page.margin, y, 3, height, 1.5, 1.5, "F");
    setRgb(doc, reportFamily.text);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(titleLines, page.margin + 8, y + 8);
    setRgb(doc, reportFamily.muted);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    const metaY = y + 8 + titleLines.length * 4;
    doc.text(metaLines, page.margin + 8, metaY);
    setRgb(doc, reportFamily.text);
    doc.setFontSize(7.6);
    doc.text(lines, page.margin + 8, y + headingHeight);
    offset += lines.length;
    y += height + 5;
    if (offset < bodyLines.length) y = addPage(doc);
  } while (offset < bodyLines.length);
  return y;
};

const drawCriterionTable = (doc: jsPDF, review: SchoolSupervisorReview | undefined, y: number) => {
  y = ensureSpace(doc, y, 45);
  y = sectionTitle(doc, "Marking Guide Decisions", y, "Criterion outcomes are recorded as Awarded, Partial, or Not awarded.");

  if (!review?.criteria?.length) {
    return drawWrapped(doc, "No criterion-level marks have been saved yet.", page.margin, y, page.contentWidth);
  }

  review.criteria.forEach((criterion) => {
    const body = [
      criterion.evidenceSnippet ? `Evidence: ${criterion.evidenceSnippet}` : "Evidence: Not recorded",
      criterion.note ? `Note: ${criterion.note}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const tone =
      criterion.status === "awarded"
        ? accent.green
        : criterion.status === "partial"
          ? accent.amber
          : accent.rose;
    y = drawCard(
      doc,
      `${criterion.criterion} (${criterion.awarded}/${criterion.total})`,
      `${criterion.section} - ${statusLabel(criterion.status)}${criterion.pageNumber ? ` - Page ${criterion.pageNumber}` : ""}`,
      body,
      y,
      tone
    );
  });

  return y;
};

export const createSupervisorReviewPdfDocument = ({
  schoolName,
  supervisorName,
  student,
  submission,
  review,
  comments,
  corrections,
  timeline,
}: SupervisorReviewReportInput) => {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const reportId = createFormalReportId(`${student.id}-${review?.updatedAt || student.lastActivity}`, "SUP");
  const awarded = review?.awarded ?? student.markingScore ?? 0;
  const total = review?.total ?? 100;
  const hasMark = Boolean(review && Number.isFinite(review.awarded) && Number.isFinite(review.total) && review.total > 0);
  const progress = Math.round((awarded / Math.max(1, total)) * 100);

  drawFormalHero(doc, {
    reportId,
    fileName: student.name,
    metaLines: [
      `${schoolName} | ${student.htin} | ${student.programme}`,
      `Supervisor: ${supervisorName} | Generated ${formatFormalReportDate()}`,
    ],
    chips: [
      { label: statusLabel(student.status), tone: student.status === "ready" ? "success" : student.status === "needs-correction" ? "warning" : "blue" },
      { label: submission ? 'Submission supplied' : "No file", tone: submission ? "blue" : "danger" },
      { label: statusLabel(review?.decision), tone: review?.decision === "needs-correction" ? "warning" : "neutral" },
    ],
    metric: {
      value: hasMark ? String(Math.round(awarded * 100) / 100) : '-',
      denominator: hasMark ? `/${total}` : '',
      label: hasMark ? "Recorded supervisor mark" : 'Not marked',
      caption: hasMark ? 'As recorded; not recalculated' : 'No saved assessment',
      progress: hasMark ? progress : 0,
      tone: progress >= 70 ? accent.green : progress >= 50 ? accent.amber : accent.rose,
    },
  });

  drawFormalStatsBar(
    doc,
    [
      { value: comments.filter((comment) => !comment.resolved).length, label: "open comments", tone: accent.amber },
      { value: corrections.filter((request) => request.status !== "resolved").length, label: "corrections", tone: accent.rose },
      { value: submission?.version || 0, label: "submission version", tone: accent.blue },
      { value: student.originalityAttention, label: "originality attention", tone: accent.slate },
    ],
    78
  );

  let y = sectionTitle(doc, "Student Summary", 118, "School-facing supervision record.");
  y = drawInfoRow(doc, "Research topic", student.topic || "Not provided", page.margin, y, page.contentWidth);
  y = drawInfoRow(doc, "Current stage", student.currentStage, page.margin, y, page.contentWidth);
  y = drawInfoRow(doc, "Latest submission", submission?.fileName || "No submission", page.margin, y, page.contentWidth);
  y = ensureSpace(doc, y + 4, 45);
  y = sectionTitle(doc, "Supervisor Decision", y, "Strengths and required corrections from the latest saved review.");
  y = drawCard(doc, "Strengths", statusLabel(review?.decision), review?.strengths || "No strengths recorded.", y, accent.green);
  y = drawCard(doc, "Required corrections", statusLabel(review?.decision), review?.requiredCorrections || "No required corrections recorded.", y, accent.amber);

  y = drawCriterionTable(doc, review, y + 4);

  y = ensureSpace(doc, y + 4, 35);
  y = sectionTitle(doc, "Correction Requests", y, "Student response status and supervisor follow-up.");
  if (corrections.length) {
    corrections.forEach((request) => {
      y = drawCard(
        doc,
        request.title,
        `${statusLabel(request.status)} - ${new Date(request.updatedAt).toLocaleDateString()}`,
        request.studentResponse ? `Student response: ${request.studentResponse}` : request.instructions,
        y,
        request.status === "resolved" ? accent.green : accent.amber
      );
    });
  } else {
    y = drawWrapped(doc, "No correction requests recorded.", page.margin, y, page.contentWidth);
  }

  y = ensureSpace(doc, y + 4, 35);
  y = sectionTitle(doc, "Review Timeline", y, "Submissions, reviews, comments, and correction activity.");
  timeline.slice(0, 12).forEach((event) => {
    y = drawCard(
      doc,
      event.title,
      `${event.type} - ${new Date(event.date).toLocaleString()} - ${statusLabel(event.status)}`,
      event.detail,
      y,
      event.type === "submission" ? accent.blue : event.type === "review" ? accent.green : accent.slate
    );
  });
  if (!timeline.length) y = drawWrapped(doc, "No timeline entries recorded.", page.margin, y, page.contentWidth);

  drawFormalFooters(doc, reportId, "UHPAB Supervisor Review");
  return doc;
};

export const downloadSupervisorReviewPdf = (input: SupervisorReviewReportInput) => {
  const doc = createSupervisorReviewPdfDocument(input);
  const blobUrl = URL.createObjectURL(doc.output("blob"));
  triggerBrowserDownload(blobUrl, sanitizeFileName(`${input.student.name}-supervisor-review.pdf`), {
    message: "Supervisor report export started",
  });
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
};
