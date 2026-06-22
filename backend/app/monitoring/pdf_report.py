from io import BytesIO
from datetime import datetime, timezone

from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor, white
from reportlab.lib.units import cm
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Table, TableStyle, Spacer, HRFlowable,
)

GREEN  = HexColor('#1D9E75')
CARD   = HexColor('#1E293B')
MUTED  = HexColor('#64748B')
BORDER = HexColor('#E2E8F0')
LIGHT  = HexColor('#F8FAFC')
WHITE  = white

_STATUS_HEX = {
    'online':  '#1D9E75',
    'warning': '#F59E0B',
    'error':   '#EF4444',
    'offline': '#EF4444',
}

def _status_hex(status: str) -> str:
    return _STATUS_HEX.get(status, '#64748B')

def _toner_str(toner: dict) -> str:
    if not toner:
        return '—'
    order = ['black', 'cyan', 'magenta', 'yellow']
    abbr  = {'black': 'K', 'cyan': 'C', 'magenta': 'M', 'yellow': 'Y'}
    parts = [f"{abbr[k]}:{toner[k]}%" for k in order if k in toner and toner[k] >= 0]
    extra = [f"{k[0].upper()}:{v}%" for k, v in toner.items() if k not in order and v >= 0]
    joined = parts + extra
    return '  '.join(joined) if joined else '—'

def generate_status_pdf(printers: list) -> bytes:
    """
    printers: list of dicts — name, ip_address, brand, model,
              status, toner (dict cartridge→pct), last_seen
    """
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=1.5*cm, rightMargin=1.5*cm,
        topMargin=2*cm, bottomMargin=2*cm,
    )

    TH = ParagraphStyle('th', fontName='Helvetica-Bold', fontSize=8,
                         textColor=WHITE, alignment=TA_LEFT)
    TD = ParagraphStyle('td', fontName='Helvetica', fontSize=8,
                         textColor=CARD, alignment=TA_LEFT, leading=11)
    TD_MONO = ParagraphStyle('tdm', fontName='Courier', fontSize=7.5,
                              textColor=CARD, alignment=TA_LEFT, leading=11)
    SMALL = ParagraphStyle('sm', fontName='Helvetica', fontSize=7,
                            textColor=MUTED, alignment=TA_LEFT, leading=10)
    FOOTER = ParagraphStyle('ft', fontName='Helvetica', fontSize=8,
                             textColor=MUTED, alignment=TA_CENTER)

    now_str = datetime.now(timezone.utc).strftime('%B %d, %Y  ·  %H:%M UTC')
    story   = []

    # ── Header ────────────────────────────────────────────────
    hdr = Table(
        [[
            Paragraph(
                '<font name="Helvetica-Bold" size="20" color="white">PrintPulse</font>',
                ParagraphStyle('hl', fontName='Helvetica-Bold', alignment=TA_LEFT),
            ),
            Paragraph(
                '<font name="Helvetica-Bold" size="10" color="#1D9E75">Printer Status Report</font><br/>'
                f'<font name="Helvetica" size="9" color="#94A3B8">{now_str}</font>',
                ParagraphStyle('hr', fontName='Helvetica', fontSize=9, alignment=TA_RIGHT),
            ),
        ]],
        colWidths=['55%', '45%'],
    )
    hdr.setStyle(TableStyle([
        ('BACKGROUND',    (0, 0), (-1, -1), CARD),
        ('TOPPADDING',    (0, 0), (-1, -1), 16),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 16),
        ('LEFTPADDING',   (0, 0), (0, 0),   16),
        ('RIGHTPADDING',  (-1, 0), (-1, -1), 16),
        ('VALIGN',        (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(hdr)
    story.append(Spacer(1, 0.4 * cm))

    # ── Summary stats ─────────────────────────────────────────
    total   = len(printers)
    online  = sum(1 for p in printers if p['status'] == 'online')
    warning = sum(1 for p in printers if p['status'] in ('warning', 'error'))
    offline = sum(1 for p in printers if p['status'] == 'offline')
    low_ct  = sum(1 for p in printers if any(0 <= v <= 20 for v in p['toner'].values()))

    def stat_cell(val, label, hex_color):
        return Paragraph(
            f'<font name="Helvetica-Bold" size="18" color="{hex_color}">{val}</font><br/>'
            f'<font name="Helvetica" size="8" color="#64748B">{label}</font>',
            ParagraphStyle('sc', fontName='Helvetica', alignment=TA_CENTER, leading=22),
        )

    stats = Table(
        [[
            stat_cell(total,   'Total',     '#94A3B8'),
            stat_cell(online,  'Online',    '#1D9E75'),
            stat_cell(warning, 'Warning',   '#F59E0B'),
            stat_cell(offline, 'Offline',   '#EF4444'),
            stat_cell(low_ct,  'Low Toner', '#F59E0B'),
        ]],
        colWidths=['20%'] * 5,
    )
    stats.setStyle(TableStyle([
        ('BACKGROUND',    (0, 0), (-1, -1), LIGHT),
        ('BOX',           (0, 0), (-1, -1), 0.5, BORDER),
        ('INNERGRID',     (0, 0), (-1, -1), 0.5, BORDER),
        ('TOPPADDING',    (0, 0), (-1, -1), 12),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 12),
        ('VALIGN',        (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(stats)
    story.append(Spacer(1, 0.5 * cm))

    # ── Printer table ──────────────────────────────────────────
    rows = [[
        Paragraph('PRINTER',   TH),
        Paragraph('IP',        TH),
        Paragraph('MODEL',     TH),
        Paragraph('STATUS',    TH),
        Paragraph('TONER',     TH),
        Paragraph('LAST SEEN', TH),
    ]]

    for p in printers:
        sc = _status_hex(p['status'])
        ls = '—'
        if p.get('last_seen'):
            try:
                raw = p['last_seen']
                ls = raw.strftime('%Y-%m-%d %H:%M') if hasattr(raw, 'strftime') else str(raw)[:16]
            except Exception:
                pass

        rows.append([
            Paragraph(p['name'], TD),
            Paragraph(p['ip_address'], TD_MONO),
            Paragraph(f"{p.get('brand','').upper()}  {p.get('model') or '—'}", TD),
            Paragraph(f'<font name="Helvetica-Bold" color="{sc}">{p["status"].upper()}</font>', TD),
            Paragraph(_toner_str(p['toner']), SMALL),
            Paragraph(ls, SMALL),
        ])

    col_w = [3.8*cm, 3.0*cm, 3.2*cm, 2.0*cm, 4.0*cm, 2.8*cm]
    pt = Table(rows, colWidths=col_w, repeatRows=1)

    ts = [
        ('BACKGROUND',    (0, 0), (-1, 0),  CARD),
        ('TEXTCOLOR',     (0, 0), (-1, 0),  WHITE),
        ('TOPPADDING',    (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('LEFTPADDING',   (0, 0), (-1, -1), 8),
        ('RIGHTPADDING',  (0, 0), (-1, -1), 8),
        ('BOX',           (0, 0), (-1, -1), 0.5, BORDER),
        ('INNERGRID',     (0, 0), (-1, -1), 0.5, BORDER),
        ('VALIGN',        (0, 0), (-1, -1), 'MIDDLE'),
    ]
    for i in range(1, len(rows)):
        ts.append(('BACKGROUND', (0, i), (-1, i), LIGHT if i % 2 == 0 else WHITE))
    pt.setStyle(TableStyle(ts))
    story.append(pt)

    # ── Low toner callout ──────────────────────────────────────
    low_list = [p for p in printers if any(0 <= v <= 20 for v in p['toner'].values())]
    if low_list:
        story.append(Spacer(1, 0.5 * cm))
        story.append(Paragraph(
            '<font name="Helvetica-Bold" size="10" color="#F59E0B">Low Toner Alert</font>',
            ParagraphStyle('wh', fontName='Helvetica-Bold', leading=16),
        ))
        story.append(Spacer(1, 0.2 * cm))
        for p in low_list:
            carts = [f"{k}:{v}%" for k, v in p['toner'].items() if 0 <= v <= 20]
            story.append(Paragraph(
                f"<b>{p['name']}</b> ({p['ip_address']}) — {', '.join(carts)} below 20%",
                ParagraphStyle('wi', fontName='Helvetica', fontSize=9,
                               textColor=HexColor('#92400E'), leading=13),
            ))

    # ── Footer ────────────────────────────────────────────────
    story.append(Spacer(1, 0.8 * cm))
    story.append(HRFlowable(color=BORDER, thickness=0.5, width='100%'))
    story.append(Spacer(1, 0.2 * cm))
    story.append(Paragraph(
        f'Generated by <font color="#1D9E75"><b>PrintPulse</b></font>'
        f'  ·  {now_str}  ·  Confidential',
        FOOTER,
    ))

    doc.build(story)
    buf.seek(0)
    return buf.read()
