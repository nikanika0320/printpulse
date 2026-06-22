def _email_wrapper(subtitle: str, date_str: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>PrintPulse</title>
</head>
<body style="margin:0;padding:0;background-color:#0F172A;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0F172A;">
  <tr><td align="center" style="padding:32px 16px;">
    <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">

      <!-- Header -->
      <tr><td style="background-color:#1D9E75;border-radius:12px 12px 0 0;padding:24px 32px;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td>
              <p style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">PrintPulse</p>
              <p style="margin:5px 0 0;font-size:12px;color:rgba(255,255,255,0.85);">{subtitle}</p>
            </td>
            <td align="right">
              <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.7);">{date_str}</p>
            </td>
          </tr>
        </table>
      </td></tr>

      <!-- Body -->
      <tr><td style="background-color:#1E293B;padding:32px;border-left:1px solid #334155;border-right:1px solid #334155;">
        {body_html}
      </td></tr>

      <!-- Footer -->
      <tr><td style="background-color:#0F172A;border-radius:0 0 12px 12px;padding:20px 32px;text-align:center;border:1px solid #1E293B;">
        <p style="margin:0;font-size:11px;color:#475569;">
          <strong style="color:#1D9E75;">PrintPulse</strong>&nbsp;Printer Monitoring&nbsp;&nbsp;·&nbsp;&nbsp;Automated Report
        </p>
        <p style="margin:6px 0 0;font-size:10px;color:#334155;">This is an automated message — do not reply.</p>
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>"""


def alert_email_html(printer_name: str, printer_ip: str, event_type: str,
                     message: str, severity: str, date_str: str) -> str:
    severity_map = {
        'critical': ('#EF4444', '#450A0A'),
        'warning':  ('#F59E0B', '#451A03'),
        'info':     ('#1D9E75', '#022C22'),
    }
    color, bg = severity_map.get(severity, ('#64748B', '#0F172A'))

    body = f"""
<div style="background-color:{bg};border-left:3px solid {color};border-radius:6px;padding:14px 16px;margin-bottom:24px;">
  <p style="margin:0;font-size:15px;font-weight:700;color:{color};">{severity.upper()}: {printer_name}</p>
  <p style="margin:6px 0 0;font-size:13px;color:#CBD5E1;">{message}</p>
</div>

<table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
  <tr style="border-bottom:1px solid #334155;">
    <td style="padding:10px 0;font-size:12px;color:#64748B;width:38%;">Printer</td>
    <td style="padding:10px 0;font-size:12px;color:#F1F5F9;font-weight:600;">{printer_name}</td>
  </tr>
  <tr style="border-bottom:1px solid #334155;">
    <td style="padding:10px 0;font-size:12px;color:#64748B;">IP Address</td>
    <td style="padding:10px 0;font-size:12px;color:#F1F5F9;font-family:monospace;">{printer_ip}</td>
  </tr>
  <tr style="border-bottom:1px solid #334155;">
    <td style="padding:10px 0;font-size:12px;color:#64748B;">Event</td>
    <td style="padding:10px 0;font-size:12px;color:#F1F5F9;">{event_type}</td>
  </tr>
  <tr>
    <td style="padding:10px 0;font-size:12px;color:#64748B;">Severity</td>
    <td style="padding:10px 0;font-size:13px;color:{color};font-weight:700;text-transform:uppercase;">{severity}</td>
  </tr>
</table>
"""
    return _email_wrapper(subtitle='Printer Alert Notification', date_str=date_str, body_html=body)


def weekly_digest_html(rows: list, date_str: str) -> str:
    """
    rows: list of dicts — name, ip, status, toner_str, has_low_toner (bool)
    """
    total   = len(rows)
    online  = sum(1 for r in rows if r['status'] == 'online')
    offline = sum(1 for r in rows if r['status'] == 'offline')
    low_ct  = sum(1 for r in rows if r.get('has_low_toner'))
    low_rows = [r for r in rows if r.get('has_low_toner')]

    status_hex = {
        'online':  '#1D9E75',
        'offline': '#EF4444',
        'warning': '#F59E0B',
        'error':   '#EF4444',
    }

    stats_html = f"""
<table width="100%" cellpadding="0" cellspacing="0" border="0"
       style="margin-bottom:24px;background-color:#0F172A;border-radius:8px;overflow:hidden;">
  <tr>
    <td align="center" style="padding:16px 8px;border-right:1px solid #1E293B;">
      <p style="margin:0;font-size:24px;font-weight:700;color:#94A3B8;">{total}</p>
      <p style="margin:4px 0 0;font-size:11px;color:#475569;">Total</p>
    </td>
    <td align="center" style="padding:16px 8px;border-right:1px solid #1E293B;">
      <p style="margin:0;font-size:24px;font-weight:700;color:#1D9E75;">{online}</p>
      <p style="margin:4px 0 0;font-size:11px;color:#475569;">Online</p>
    </td>
    <td align="center" style="padding:16px 8px;border-right:1px solid #1E293B;">
      <p style="margin:0;font-size:24px;font-weight:700;color:#EF4444;">{offline}</p>
      <p style="margin:4px 0 0;font-size:11px;color:#475569;">Offline</p>
    </td>
    <td align="center" style="padding:16px 8px;">
      <p style="margin:0;font-size:24px;font-weight:700;color:#F59E0B;">{low_ct}</p>
      <p style="margin:4px 0 0;font-size:11px;color:#475569;">Low Toner</p>
    </td>
  </tr>
</table>
"""

    if rows:
        table_rows_html = ''
        for i, r in enumerate(rows):
            sc  = status_hex.get(r['status'], '#64748B')
            bg  = '#0F172A' if i % 2 == 0 else '#1E293B'
            table_rows_html += f"""
<tr style="background-color:{bg};">
  <td style="padding:10px 12px;font-size:12px;color:#F1F5F9;font-weight:500;">{r['name']}</td>
  <td style="padding:10px 12px;font-size:11px;color:#64748B;font-family:monospace;">{r['ip']}</td>
  <td style="padding:10px 12px;font-size:11px;color:{sc};font-weight:600;text-transform:uppercase;">{r['status']}</td>
  <td style="padding:10px 12px;font-size:11px;color:#94A3B8;">{r['toner_str']}</td>
</tr>"""

        table_html = f"""
<p style="margin:0 0 12px;font-size:13px;font-weight:600;color:#CBD5E1;">All Printers</p>
<table width="100%" cellpadding="0" cellspacing="0" border="0"
       style="border-radius:8px;overflow:hidden;border:1px solid #334155;">
  <thead>
    <tr style="background-color:#0F172A;">
      <th style="padding:10px 12px;text-align:left;font-size:10px;color:#475569;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Printer</th>
      <th style="padding:10px 12px;text-align:left;font-size:10px;color:#475569;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">IP</th>
      <th style="padding:10px 12px;text-align:left;font-size:10px;color:#475569;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Status</th>
      <th style="padding:10px 12px;text-align:left;font-size:10px;color:#475569;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">Toner</th>
    </tr>
  </thead>
  <tbody>
    {table_rows_html}
  </tbody>
</table>"""
    else:
        table_html = '<p style="color:#64748B;font-size:13px;">No printers configured.</p>'

    low_html = ''
    if low_rows:
        low_items = ''.join(
            f'<p style="margin:0 0 6px;font-size:12px;color:#FDE68A;">'
            f'&#8226; <strong>{r["name"]}</strong> ({r["ip"]}) &mdash; {r["toner_str"]}</p>'
            for r in low_rows
        )
        low_html = f"""
<div style="margin-top:24px;background-color:#451A03;border:1px solid #92400E;border-radius:8px;padding:16px;">
  <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#F59E0B;">&#9888; Low Toner &mdash; Action Required</p>
  {low_items}
</div>"""

    return _email_wrapper(
        subtitle='Weekly Toner Report',
        date_str=date_str,
        body_html=stats_html + table_html + low_html,
    )
