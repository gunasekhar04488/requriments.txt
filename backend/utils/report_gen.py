"""ReportLab PDF report generator for EMETS screening results."""
import base64
import io
from PIL import Image as PILImage
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.units import inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image as RLImage, KeepTogether, HRFlowable
)
from backend.schemas.analysis import AnalysisResponse


def _b64_to_rl_image(b64_str: str, max_width: float, max_height: float) -> RLImage:
    """Helper to convert data URI base64 to ReportLab Image element."""
    if not b64_str or not b64_str.startswith("data:image"):
        return None

    raw_data = b64_str.split(",", 1)[1]
    img_bytes = base64.b64decode(raw_data)
    buf = io.BytesIO(img_bytes)

    pil_img = PILImage.open(buf)
    w, h = pil_img.size
    aspect = h / float(w)

    target_w = max_width
    target_h = max_width * aspect
    if target_h > max_height:
        target_h = max_height
        target_w = max_height / aspect

    buf.seek(0)
    return RLImage(buf, width=target_w, height=target_h)


def generate_pdf_report(analysis: AnalysisResponse) -> bytes:
    """Builds a complete multi-section clinical PDF report for the given analysis."""
    pdf_buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        pdf_buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )

    styles = getSampleStyleSheet()

    # Custom styles
    primary_color = colors.HexColor("#1d4ed8")
    navy_color = colors.HexColor("#0f172a")
    text_dark = colors.HexColor("#1e293b")
    text_muted = colors.HexColor("#64748b")
    danger_color = colors.HexColor("#ef4444")
    success_color = colors.HexColor("#10b981")

    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=primary_color
    )
    subtitle_style = ParagraphStyle(
        "DocSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10,
        leading=13,
        textColor=text_muted
    )
    section_heading = ParagraphStyle(
        "SectionHeading",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=16,
        textColor=navy_color,
        spaceAfter=6
    )
    body_style = ParagraphStyle(
        "BodyStyle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=text_dark
    )
    bold_body = ParagraphStyle(
        "BoldBody",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=13,
        textColor=text_dark
    )
    disclaimer_style = ParagraphStyle(
        "DisclaimerStyle",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8,
        leading=11,
        textColor=colors.HexColor("#b91c1c")
    )

    story = []

    # 1. Header Banner
    header_table_data = [
        [
            Paragraph("<b>EMETS</b> — Fundus Image Research Screening", title_style),
            Paragraph(f"<b>Report ID:</b> {analysis.id[:8]}...<br/><b>Date:</b> {analysis.timestamp}", subtitle_style)
        ]
    ]
    header_table = Table(header_table_data, colWidths=[4.2 * inch, 3.0 * inch])
    header_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ALIGN', (1, 0), (1, 0), 'RIGHT'),
    ]))
    story.append(header_table)
    story.append(Spacer(1, 8))
    story.append(HRFlowable(width="100%", thickness=1.5, color=primary_color, spaceBefore=0, spaceAfter=10))

    # 2. Key Metadata & Patient Summary Box
    diag_badge_color = danger_color if analysis.classification.predicted_class != "Normal" else success_color
    summary_box_data = [
        [
            Paragraph("<b>Patient / Client Name:</b>", bold_body),
            Paragraph(f"<b><font color='#1d4ed8'>{analysis.client_name}</font></b>", bold_body),
            Paragraph("<b>Model class suggestion:</b>", bold_body),
            Paragraph(f"<font color='{diag_badge_color}'><b>{analysis.classification.predicted_class.upper()}</b></font>", bold_body),
        ],
        [
            Paragraph("<b>Model Score:</b>", body_style),
            Paragraph(f"<b>{analysis.classification.confidence_percentage}% model score</b>", body_style),
            Paragraph("<b>Tumor Location:</b>", body_style),
            Paragraph(f"<b>{analysis.localization.quadrant}</b>", body_style),
        ],
        [
            Paragraph("<b>Input File:</b>", body_style),
            Paragraph(analysis.filename, body_style),
            Paragraph("<b>Resolution:</b>", body_style),
            Paragraph(analysis.resolution, body_style),
        ],
        [
            Paragraph("<b>Quality Status:</b>", body_style),
            Paragraph("<font color='green'>Pass</font>" if analysis.quality.passed else "<font color='red'>Check Quality</font>", body_style),
            Paragraph("<b>Stability / Uncertainty:</b>", body_style),
            Paragraph(f"{analysis.uncertainty.prediction_stability} (±{analysis.uncertainty.uncertainty_percentage}%)", body_style),
        ],
        [
            Paragraph("<b>Age:</b>", body_style),
            Paragraph(str(analysis.age) if analysis.age is not None else "Not provided", body_style),
            Paragraph("<b>Gender:</b>", body_style),
            Paragraph(analysis.gender or "Not provided", body_style),
        ]
    ]
    summary_table = Table(summary_box_data, colWidths=[1.8 * inch, 2.2 * inch, 1.6 * inch, 1.6 * inch])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(summary_table)
    story.append(Spacer(1, 14))

    # 3. Visual Multimodal Triple Comparison
    story.append(Paragraph("Visual Evidence & Explainability Maps", section_heading))

    img_w, img_h = 2.25 * inch, 2.0 * inch
    orig_rl = _b64_to_rl_image(analysis.original_image_b64, img_w, img_h)
    tumor_rl = _b64_to_rl_image(analysis.localization.tumor_image_b64, img_w, img_h)
    cam_rl = _b64_to_rl_image(analysis.explainability.gradcam_b64, img_w, img_h)

    images_row = [
        [orig_rl or Paragraph("No Image", body_style),
         tumor_rl or Paragraph("No Image", body_style),
         cam_rl or Paragraph("No Image", body_style)],
        [Paragraph("<b>1. Original Fundus</b>", body_style),
         Paragraph("<b>2. Model Attention Estimate</b>", body_style),
         Paragraph("<b>3. Grad-CAM Activation</b>", body_style)],
        [Paragraph(f"Quality: {analysis.quality.sharpness_status}", subtitle_style),
         Paragraph(f"Region: {analysis.localization.quadrant}", subtitle_style),
         Paragraph("Jet Colormap (High saliency)", subtitle_style)]
    ]
    images_table = Table(images_row, colWidths=[2.4 * inch, 2.4 * inch, 2.4 * inch])
    images_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 4),
        ('TOPPADDING', (0, 1), (-1, -1), 2),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 2),
    ]))
    story.append(images_table)
    story.append(Spacer(1, 12))

    # 4. Classification Probabilities & Quality Table
    story.append(Paragraph("Image Quality & Model Class Scores", section_heading))

    prob_rows = [
        [Paragraph("<b>Pathology Class</b>", bold_body), Paragraph("<b>Probability Score</b>", bold_body), Paragraph("<b>Confidence Gauge</b>", bold_body)]
    ]
    for p in analysis.classification.probabilities:
        prob_rows.append([
            Paragraph(p.class_name, body_style),
            Paragraph(f"{round(p.probability, 4)}", body_style),
            Paragraph(f"<b>{p.percentage}%</b>", bold_body)
        ])

    metrics_rows = [
        [Paragraph("<b>Quality Metric</b>", bold_body), Paragraph("<b>Observed Value</b>", bold_body), Paragraph("<b>Evaluation</b>", bold_body)],
        [Paragraph("Sharpness (Laplacian)", body_style), Paragraph(str(analysis.quality.sharpness), body_style), Paragraph(analysis.quality.sharpness_status, body_style)],
        [Paragraph("Mean Illumination", body_style), Paragraph(str(analysis.quality.illumination), body_style), Paragraph(analysis.quality.illumination_status, body_style)],
        [Paragraph("Contrast (σ intensity)", body_style), Paragraph(str(analysis.quality.contrast), body_style), Paragraph(analysis.quality.contrast_status, body_style)],
        [Paragraph("Artifact Detection", body_style), Paragraph(analysis.quality.artifacts, body_style), Paragraph("Pass" if analysis.quality.passed else "Review", body_style)]
    ]

    prob_table = Table(prob_rows, colWidths=[1.8 * inch, 1.0 * inch, 0.8 * inch])
    prob_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#f1f5f9")),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
    ]))

    metrics_table = Table(metrics_rows, colWidths=[1.6 * inch, 1.0 * inch, 1.0 * inch])
    metrics_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#f1f5f9")),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
    ]))

    two_col_table = Table([[prob_table, metrics_table]], colWidths=[3.7 * inch, 3.7 * inch])
    two_col_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
    ]))
    story.append(two_col_table)
    story.append(Spacer(1, 12))

    # 5. Clinical Etiology & Treatment Strategy
    story.append(Paragraph(f"General Class Context (not medical advice): {analysis.treatment.disease_name}", section_heading))
    story.append(Paragraph(f"<b>Overview:</b> {analysis.treatment.what_is_it}", body_style))
    story.append(Spacer(1, 4))

    options_text = "<br/>• ".join([""] + analysis.treatment.treatment_options)
    story.append(Paragraph(f"<b>Educational context only:</b>{options_text}", body_style))
    story.append(Spacer(1, 4))

    story.append(Paragraph(f"<b>Prognosis:</b> {analysis.treatment.prognosis}", body_style))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"<b>Review note:</b> {analysis.treatment.recommendation}", bold_body))
    story.append(Spacer(1, 14))

    # 6. Medical Disclaimer Callout Box
    disclaimer_box = Table(
        [[Paragraph(f"<b>LEGAL & CLINICAL DISCLAIMER:</b> {analysis.disclaimer}", disclaimer_style)]],
        colWidths=[7.2 * inch]
    )
    disclaimer_box.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#fef2f2")),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#f87171")),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('RIGHTPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(disclaimer_box)

    doc.build(story)
    return pdf_buffer.getvalue()
