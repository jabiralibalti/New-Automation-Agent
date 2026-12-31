"""
Innovation Email Automation System (IEAS) — 7-Page Streamlit Admin Dashboard.
Run locally with:
    streamlit run app.py
"""

import io
import json
import pandas as pd
import plotly.express as px
import streamlit as st
import streamlit.components.v1 as components

from approval.approval_manager import ApprovalManager
from config.settings import ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_USERNAME, ALL_INDUSTRIES
from database.db import IEASDatabase
from email_service.sender import is_smtp_configured, send_test_email_to_admin
from email_service.templates import render_html_newsletter, render_plain_text_newsletter
from main import run_ieas_pipeline
from tools.source_registry import get_all_sources, seed_research_sources, set_source_active

st.set_page_config(
    page_title="Innovation Email Automation System",
    page_icon="📡",
    layout="wide",
)

db = IEASDatabase()
seed_research_sources(db)
approval_mgr = ApprovalManager(db)


def require_admin_login() -> bool:
    """Protect administrator-only dashboard actions with a session login."""
    if st.session_state.get("authenticated"):
        return True
    st.title("Innovation Email Automation System")
    st.subheader("Administrator Sign In")
    with st.form("login_form"):
        username = st.text_input("Username", value="admin")
        password = st.text_input("Password", type="password")
        submitted = st.form_submit_button("Sign In")
        if submitted:
            if username == ADMIN_USERNAME and password == ADMIN_PASSWORD:
                st.session_state["authenticated"] = True
                st.session_state["admin_user"] = username
                st.rerun()
            else:
                st.error("Invalid administrator credentials. Check ADMIN_USERNAME / ADMIN_PASSWORD in .env.")
    return False


if not require_admin_login():
    st.stop()

st.sidebar.title("IEAS Admin")
page = st.sidebar.radio(
    "Navigation",
    [
        "Dashboard",
        "Research Center",
        "Industry Intelligence",
        "Newsletter Generator",
        "Subscriber Management",
        "Email Approval Center",
        "Automation Settings",
    ],
)

settings = db.get_settings()
st.sidebar.divider()
st.sidebar.caption(f"Mode: {'Demo Simulation' if settings.get('demo_mode') else 'Live RSS + SMTP'}")
st.sidebar.caption(f"SMTP: {'Configured' if is_smtp_configured() else 'Not configured (simulation active)'}")
if st.sidebar.button("Sign Out"):
    st.session_state.clear()
    st.rerun()

# ── PAGE 1: DASHBOARD ───────────────────────────────────────────
if page == "Dashboard":
    st.title("Dashboard")
    innovations = db.get_innovations(limit=500)
    subscribers = db.get_all_subscribers()
    active_subs = [s for s in subscribers if s["subscription_status"] == "active"]
    pending = db.get_newsletters("PENDING_APPROVAL")
    verified = [i for i in innovations if i["verification_status"] in {"Verified Research", "Commercially Available"}]

    with db.connect() as conn:
        sent_count = conn.execute(
            "SELECT COUNT(*) FROM email_logs WHERE delivery_status IN ('SENT', 'SIMULATED')"
        ).fetchone()[0]

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Total Innovations", len(innovations))
    c2.metric("Industries Covered", len({i["industry"] for i in innovations}))
    c3.metric("Verified Innovations", len(verified))
    c4.metric("Pending Approval", len(pending))

    c5, c6, c7, c8 = st.columns(4)
    c5.metric("Active Subscribers", len(active_subs))
    c6.metric("Total Emails Logged", sent_count)
    c7.metric("Avg Trend Score", round(sum(i["trend_score"] for i in innovations) / len(innovations)) if innovations else 0)
    c8.metric("Last Research Run", (settings.get("last_successful_run") or "Never")[:10])

    st.divider()
    st.subheader("Recent Innovations")
    if innovations:
        df = pd.DataFrame(innovations)[["title", "industry", "source_name", "publication_date", "verification_status", "trend_score"]]
        st.dataframe(df.head(12), use_container_width=True, hide_index=True)
    else:
        st.info("No innovations collected yet. Open Research Center to start a run.")

# ── PAGE 2: RESEARCH CENTER ─────────────────────────────────────
elif page == "Research Center":
    st.title("Research Center")
    col_a, col_b = st.columns([2, 1])
    with col_a:
        if st.button("Start Manual Research Run", type="primary"):
            with st.spinner("Running research pipeline and saving draft for approval..."):
                nl_id = run_ieas_pipeline(
                    use_crewai=not settings.get("demo_mode", True),
                    force_demo=bool(settings.get("demo_mode", True)),
                )
            if nl_id:
                st.success(f"Research complete! Newsletter #{nl_id} saved as PENDING_APPROVAL.")
            else:
                st.warning("No new unique articles found during this run.")

    innovations = db.get_innovations(limit=500)
    if innovations:
        df = pd.DataFrame(innovations)
        f1, f2, f3 = st.columns(3)
        search = f1.text_input("Search by title")
        selected_ind = f2.selectbox("Industry", ["All"] + sorted(df["industry"].unique().tolist()))
        sort_col = f3.selectbox("Sort by", ["trend_score", "publication_date"])
        if search:
            df = df[df["title"].str.contains(search, case=False, na=False)]
        if selected_ind != "All":
            df = df[df["industry"] == selected_ind]
        df = df.sort_values(sort_col, ascending=False)
        st.dataframe(
            df[["title", "industry", "source_name", "publication_date", "verification_status", "trend_score", "source_url"]],
            use_container_width=True,
            hide_index=True,
            column_config={"source_url": st.column_config.LinkColumn("Original Source")},
        )

# ── PAGE 3: INDUSTRY INTELLIGENCE ───────────────────────────────
elif page == "Industry Intelligence":
    st.title("Industry Intelligence")
    innovations = db.get_innovations(limit=500)
    if not innovations:
        st.info("Collect innovations first to inspect industry analytics.")
    else:
        df = pd.DataFrame(innovations)
        col1, col2 = st.columns(2)
        ind_counts = df.groupby("industry", as_index=False).size().rename(columns={"size": "Count"})
        fig1 = px.bar(ind_counts, x="Count", y="industry", orientation="h", title="Innovations by Industry")
        col1.plotly_chart(fig1, use_container_width=True)

        ind_scores = df.groupby("industry", as_index=False)["trend_score"].mean().round(1)
        fig2 = px.bar(ind_scores, x="trend_score", y="industry", orientation="h", title="Average Trend Score by Industry")
        col2.plotly_chart(fig2, use_container_width=True)

        timeline = df.groupby("publication_date", as_index=False).size().rename(columns={"size": "Count"})
        fig3 = px.line(timeline, x="publication_date", y="Count", markers=True, title="Collection Timeline")
        st.plotly_chart(fig3, use_container_width=True)

# ── PAGE 4: NEWSLETTER GENERATOR ────────────────────────────────
elif page == "Newsletter Generator":
    st.title("Newsletter Generator")
    innovations = db.get_innovations(limit=500)
    available_industries = sorted({i["industry"] for i in innovations})
    sel_inds = st.multiselect("Industries", available_industries, default=available_industries)
    max_n = st.slider("Max Innovations", 1, 15, int(settings.get("max_innovations_per_newsletter", 8)))
    min_score = st.slider("Minimum Trend Score", 0, 95, int(settings.get("min_trend_score", 60)))
    custom_title = st.text_input("Newsletter Title", value="Weekly Cross-Industry Innovation Briefing")
    custom_subject = st.text_input("Email Subject", value="IEAS Weekly Innovation Briefing")

    if st.button("Generate Draft for Approval", type="primary"):
        filtered = [i for i in innovations if i["industry"] in sel_inds and i["trend_score"] >= min_score][:max_n]
        if not filtered:
            st.error("No innovations match the selected filters.")
        else:
            pub_date = pd.Timestamp.utcnow().strftime("%Y-%m-%d")
            summary = f"Curated {len(filtered)} innovations across {len({i['industry'] for i in filtered})} industries."
            html_out = render_html_newsletter(custom_title, custom_subject, summary, filtered, pub_date)
            text_out = render_plain_text_newsletter(custom_title, summary, filtered, pub_date)
            nl_id = db.save_newsletter(custom_title, custom_subject, html_out, text_out, status="PENDING_APPROVAL")
            st.success(f"Draft #{nl_id} saved as PENDING_APPROVAL. Open Email Approval Center to review and send.")
            components.html(html_out, height=520, scrolling=True)

# ── PAGE 5: SUBSCRIBER MANAGEMENT ───────────────────────────────
elif page == "Subscriber Management":
    st.title("Subscriber Management")
    with st.expander("Add Subscriber Manually"):
        with st.form("add_sub"):
            name = st.text_input("Full Name")
            email = st.text_input("Email Address")
            prefs = st.multiselect("Preferred Industries", ALL_INDUSTRIES)
            consent = st.checkbox("I confirm this subscriber explicitly consented to receive IEAS newsletters.")
            if st.form_submit_button("Add Subscriber"):
                try:
                    db.add_subscriber(name, email, prefs, consent_confirmed=consent)
                    st.success(f"Added {email}.")
                    st.rerun()
                except Exception as exc:
                    st.error(str(exc))

    with st.expander("Import Subscribers from CSV"):
        st.caption("Expected columns: name,email,preferred_industries (semicolon separated)")
        csv_file = st.file_uploader("Upload CSV", type=["csv"])
        csv_consent = st.checkbox("Confirm all imported contacts gave explicit consent.")
        if csv_file and st.button("Import CSV"):
            if not csv_consent:
                st.error("Please confirm subscriber consent before importing.")
            else:
                df_csv = pd.read_csv(io.BytesIO(csv_file.read()))
                added = 0
                for _, row in df_csv.iterrows():
                    try:
                        prefs = [p.strip() for p in str(row.get("preferred_industries", "")).split(";") if p.strip()]
                        db.add_subscriber(str(row["name"]), str(row["email"]), prefs, consent_confirmed=True)
                        added += 1
                    except Exception:
                        continue
                st.success(f"Imported {added} subscribers.")
                st.rerun()

    subs = db.get_all_subscribers()
    if subs:
        st.dataframe(
            pd.DataFrame(subs)[["id", "name", "email", "subscription_status", "subscription_date"]],
            use_container_width=True,
            hide_index=True,
        )

# ── PAGE 6: EMAIL APPROVAL CENTER ───────────────────────────────
elif page == "Email Approval Center":
    st.title("Email Approval Center")
    st.warning("MANDATORY RULE: No newsletter is ever sent to subscribers without explicit administrator approval and final confirmation.")

    newsletters = db.get_newsletters()
    active_count = len(db.get_active_subscribers())
    pending = [n for n in newsletters if n["approval_status"] in {"PENDING_APPROVAL", "APPROVED"}]

    if not pending:
        st.info("No newsletters are currently waiting for approval.")
    for nl in pending:
        with st.expander(f"#{nl['id']} — {nl['subject']} ({nl['approval_status']})", expanded=True):
            st.caption(f"Created: {nl['created_at']} · Intended active recipients: {active_count} · Hash: {nl['content_hash'][:12]}")
            tab_html, tab_text, tab_edit = st.tabs(["HTML Preview", "Plain-Text Preview", "Edit Draft"])
            with tab_html:
                components.html(nl["html_content"], height=460, scrolling=True)
            with tab_text:
                st.text_area("Plain Text", value=nl["plain_text_content"], height=300, disabled=True, key=f"txt_{nl['id']}")
            with tab_edit:
                new_subj = st.text_input("Subject", value=nl["subject"], key=f"es_{nl['id']}")
                new_html = st.text_area("HTML", value=nl["html_content"], height=260, key=f"eh_{nl['id']}")
                if st.button("Save Edits (Resets Approval)", key=f"save_{nl['id']}"):
                    db.update_newsletter_content(nl["id"], new_subj, new_html, nl["plain_text_content"])
                    st.success("Draft updated and previous approval invalidated.")
                    st.rerun()

            if ADMIN_EMAIL and st.button("Send Admin Test Preview", key=f"test_{nl['id']}"):
                st.info(send_test_email_to_admin(nl["subject"], nl["html_content"], nl["plain_text_content"], ADMIN_EMAIL))

            confirm = st.checkbox(
                f"I have reviewed newsletter #{nl['id']} and explicitly approve sending it to {active_count} active consenting subscribers.",
                key=f"chk_{nl['id']}",
            )
            b1, b2 = st.columns(2)
            if b1.button("APPROVE AND SEND", type="primary", disabled=not confirm, key=f"send_{nl['id']}"):
                try:
                    result = approval_mgr.approve_and_send(
                        newsletter_id=nl["id"],
                        admin_username=st.session_state.get("admin_user", "admin"),
                        expected_content_hash=nl["content_hash"],
                        final_confirmation=confirm,
                    )
                    st.success(f"Dispatch complete: {json.dumps(result)}")
                    st.rerun()
                except Exception as exc:
                    st.error(str(exc))
            if b2.button("Reject Newsletter", key=f"rej_{nl['id']}"):
                approval_mgr.reject(nl["id"])
                st.warning(f"Newsletter #{nl['id']} marked REJECTED.")
                st.rerun()

# ── PAGE 7: AUTOMATION SETTINGS ─────────────────────────────────
elif page == "Automation Settings":
    st.title("Automation Settings")
    demo_mode = st.toggle("Demo Mode (Sample data & simulated email sending)", value=bool(settings.get("demo_mode", True)))
    auto_enabled = st.toggle("Enable Scheduled Research (draft-only, never sends emails)", value=bool(settings.get("auto_research_enabled", True)))
    freq = st.selectbox("Research Frequency", ["daily", "weekly", "manual"], index=["daily", "weekly", "manual"].index(settings.get("research_frequency", "daily")))
    min_score = st.slider("Default Minimum Trend Score", 0, 95, int(settings.get("min_trend_score", 60)))
    max_nl = st.slider("Max Innovations per Newsletter", 1, 20, int(settings.get("max_innovations_per_newsletter", 8)))
    enabled_inds = st.multiselect("Enabled Industries", ALL_INDUSTRIES, default=settings.get("enabled_industries", ALL_INDUSTRIES))

    if st.button("Save Automation Settings", type="primary"):
        db.update_setting("demo_mode", demo_mode)
        db.update_setting("auto_research_enabled", auto_enabled)
        db.update_setting("research_frequency", freq)
        db.update_setting("min_trend_score", min_score)
        db.update_setting("max_innovations_per_newsletter", max_nl)
        db.update_setting("enabled_industries", enabled_inds)
        st.success("Automation settings saved.")

    st.divider()
    st.subheader("Research Platform Registry")
    for src in get_all_sources(db):
        cols = st.columns([3, 3, 2, 1])
        cols[0].write(f"**{src['source_name']}**")
        cols[1].write(src["rss_url"] or "No official RSS feed configured")
        cols[2].write(src["industry"])
        if src["rss_url"]:
            active = cols[3].checkbox("Active", value=bool(src["is_active"]), key=f"src_{src['id']}")
            if active != bool(src["is_active"]):
                set_source_active(db, src["id"], active)
                st.rerun()
        else:
            cols[3].caption("Web only")
