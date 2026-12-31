"""
Professional HTML and plain-text email templates for IEAS newsletters.
Includes branding, executive summary, industry grouping, source links,
and a personalized unsubscribe placeholder.
"""

import html
from collections import defaultdict


def _safe_url(url: str) -> str:
    trimmed = (url or "").strip()
    if trimmed.startswith(("http://", "https://")):
        return html.escape(trimmed, quote=True)
    return "#"


def render_html_newsletter(
    title: str,
    subject: str,
    executive_summary: str,
    innovations: list[dict],
    publication_date: str,
) -> str:
    grouped: dict[str, list[dict]] = defaultdict(list)
    for item in innovations:
        grouped[item.get("industry", "Other Emerging Industries")].append(item)

    sections = []
    for industry, items in grouped.items():
        cards = []
        for item in items:
            cards.append(
                f"""
                <div style="margin:0 0 16px 0;padding:16px;border:1px solid #e2e8f0;border-radius:8px;background:#ffffff;">
                  <div style="font-size:12px;color:#475569;margin-bottom:6px;">
                    {html.escape(str(item.get('source_name', '')))} &middot;
                    {html.escape(str(item.get('publication_date', '')))} &middot;
                    Trend Score {int(item.get('trend_score', 50))}/100 &middot;
                    {html.escape(str(item.get('verification_status', 'Needs Review')))}
                  </div>
                  <h3 style="margin:0 0 8px 0;font-size:16px;color:#0f172a;">{html.escape(str(item.get('title', '')))}</h3>
                  <p style="margin:0 0 8px 0;font-size:14px;line-height:1.55;color:#334155;">{html.escape(str(item.get('description', '')))}</p>
                  <p style="margin:0 0 6px 0;font-size:13px;color:#1e293b;"><strong>Why it matters:</strong> {html.escape(str(item.get('potential_impact', '')))}</p>
                  <p style="margin:0 0 10px 0;font-size:13px;color:#334155;"><strong>Applications:</strong> {html.escape(str(item.get('applications', '')))}</p>
                  <a href="{_safe_url(str(item.get('source_url', '')))}" style="font-size:13px;color:#1d4ed8;text-decoration:none;font-weight:600;">
                    Read original source &rarr;
                  </a>
                </div>
                """
            )
        sections.append(
            f"""
            <div style="margin-top:22px;">
              <h2 style="margin:0 0 10px 0;padding-bottom:6px;border-bottom:1px solid #cbd5e1;font-size:15px;color:#0f4c81;">
                {html.escape(industry)}
              </h2>
              {"".join(cards)}
            </div>
            """
        )

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{html.escape(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;">
    <div style="background:#0f172a;padding:24px 28px;color:#f8fafc;">
      <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;">Innovation Email Automation System &middot; {html.escape(publication_date)}</div>
      <h1 style="margin:0;font-size:22px;line-height:1.25;">{html.escape(title)}</h1>
    </div>
    <div style="padding:24px 28px;">
      <div style="padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:16px;">
        <div style="font-size:12px;font-weight:600;color:#0f4c81;margin-bottom:4px;">Executive Summary</div>
        <p style="margin:0;font-size:14px;line-height:1.55;color:#334155;">{html.escape(executive_summary)}</p>
      </div>
      {"".join(sections)}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 16px 0;" />
      <p style="margin:0 0 8px 0;font-size:12px;color:#64748b;">
        Reviewed and approved by the administrator before distribution. Subscriber email addresses are never exposed.
      </p>
      <p style="margin:0;font-size:12px;color:#64748b;">
        <a href="{{{{UNSUBSCRIBE_URL}}}}" style="color:#1d4ed8;">Unsubscribe from IEAS newsletters</a>
      </p>
    </div>
  </div>
</body>
</html>"""


def render_plain_text_newsletter(
    title: str,
    executive_summary: str,
    innovations: list[dict],
    publication_date: str,
) -> str:
    lines = [
        "INNOVATION EMAIL AUTOMATION SYSTEM",
        title,
        f"Date: {publication_date}",
        "",
        "EXECUTIVE SUMMARY",
        executive_summary,
        "",
        "FEATURED INNOVATIONS",
        "--------------------",
    ]
    for item in innovations:
        lines.extend(
            [
                f"[{item.get('industry', '')}] {item.get('title', '')}",
                f"Score: {item.get('trend_score', 50)}/100 | Status: {item.get('verification_status', '')} | Date: {item.get('publication_date', '')}",
                f"Summary: {item.get('description', '')}",
                f"Why it matters: {item.get('potential_impact', '')}",
                f"Applications: {item.get('applications', '')}",
                f"Source ({item.get('source_name', '')}): {item.get('source_url', '')}",
                "",
            ]
        )
    lines.extend(["---", "Unsubscribe: {{UNSUBSCRIBE_URL}}"])
    return "\n".join(lines)
