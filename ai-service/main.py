"""FastAPI endpoint for the Kiyaku financial assistant."""
import os
import re
from datetime import date, datetime
from zoneinfo import ZoneInfo

import httpx
from typing import Annotated, Literal

from fastapi import FastAPI, Header, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from assistant import (DEMO_DATE, METRICS, Mode, ProviderUnavailable, Report, lookup_report,
                       read_fields, render_amounts, resolve_date, select_gemini, select_mock)

app = FastAPI(title="Kiyaku • Asisten Keuangan", version="0.1.0",
              description="Asisten laporan harian Express dengan mode simulasi untuk demo mandiri.")

class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid",
        json_schema_extra={"examples":[{"question":"Untung hari ini berapa?"},
          {"question":"Selisih tunai dan QRIS berapa?", "report_date":"2026-12-03"}]})
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    report_date: date | None = None
    source: Literal["express"] | None = None

class Reply(BaseModel):
    status: Literal["answered", "out_of_scope", "needs_clarification", "no_data", "unavailable"]
    answer: str
    report_date: date | None = None
    source: Literal["sample", "express"] | None = None
    mode: Mode
    tool: str | None = None
    amounts_idr: dict[str, int | None] | None = None

@app.get("/health", tags=["Status"])
def health():
    if os.getenv("KIYAKU_REPORTS_URL", "").strip():
        return {"status": "ok", "data_source": "express"}
    return {"status":"ok", "data_source":"sample", "demo_date":DEMO_DATE}

@app.post("/api/v1/assistant/chat", response_model=Reply, tags=["Asisten Keuangan"],
          summary="Jawab pertanyaan berdasarkan laporan harian",
          responses={503:{"model":Reply,"description":"Asisten atau laporan harian tidak tersedia."}})
def ask(body: Ask, response: Response, authorization: Annotated[str | None, Header()] = None) -> Reply:
    raw_mode = os.getenv("ASSISTANT_MODE", "mock").casefold().strip()
    mode: Mode = "gemini" if raw_mode == "gemini" else "mock"
    reports_url = os.getenv("KIYAKU_REPORTS_URL", "").strip()
    if body.source == "express" and not reports_url:
        response.status_code = 503
        return Reply(status="unavailable", mode=mode, answer="Laporan Kiyaku sedang tidak tersedia. Coba lagi sebentar.")
    if reports_url and (not authorization or not authorization.startswith("Bearer ")):
        response.status_code = 401
        return Reply(status="unavailable", mode=mode, answer="Masuk sebagai pemilik Kiyaku terlebih dahulu.")
    if raw_mode not in ("mock", "gemini"):
        response.status_code = 503
        return Reply(status="unavailable", mode=mode,
                     answer="Asisten sedang tidak tersedia. Angka tetap bisa dilihat di Laporan Harian.")
    # Only requests already approved by the local policy reach the model.
    tool = select_mock(body.question)
    if tool == "refuse":
        return Reply(status="out_of_scope", mode=mode,
                     answer="Aku hanya bisa membantu membaca pemasukan, pengeluaran, laba, dan selisih kas Jajanan Kiyaku.")
    if tool not in METRICS:
        return Reply(status="needs_clarification", mode=mode,
                     answer="Kamu mau cek pemasukan, pengeluaran, laba, selisih kas, atau ringkasan harian?")
    if tool in ("get_revenue", "get_expenses", "get_profit") and re.search(r"\b(qris|tunai|grabfood|whatsapp|outlet|cf[d])\b", body.question.casefold()):
        return Reply(status="needs_clarification", mode=mode,
                     answer="Demo hanya punya total harian untuk metrik itu, belum ada rincian metode bayar atau lokasi. Mau cek total harian?")
    today = datetime.now(ZoneInfo("Asia/Jakarta")).date() if reports_url else DEMO_DATE
    day = resolve_date(body.question, body.report_date, today)
    if day is None:
        return Reply(status="needs_clarification", mode=mode,
                     answer="Tentukan satu tanggal laporan (YYYY-MM-DD), misalnya 2026-12-03.")
    if mode == "gemini":
        try:
            decision = select_gemini(body.question, tool)
        except ProviderUnavailable:
            response.status_code = 503
            return Reply(status="unavailable", mode=mode,
                         answer="Asisten sedang tidak tersedia. Angka tetap bisa dilihat di Laporan Harian.")
        if decision == "refuse":
            return Reply(status="out_of_scope", mode=mode,
                         answer="Aku hanya bisa membantu membaca pemasukan, pengeluaran, laba, dan selisih kas Jajanan Kiyaku.")
        if decision == "clarify":
            return Reply(status="needs_clarification", mode=mode,
                         answer="Kamu mau cek pemasukan, pengeluaran, laba, selisih kas, atau ringkasan harian?")
    if reports_url:
        try:
            incoming = httpx.get(reports_url, params={"date":day.isoformat()},
                                 headers={"Authorization":authorization},timeout=4,trust_env=False)
            incoming.raise_for_status()
            data = incoming.json()["data"]
            if data["date"] != day.isoformat() or type(data["hasTransactions"]) is not bool:
                raise ValueError("invalid report date or availability")
            diffs = data["dailyDiscrepancy"]
            report = None
            if data["hasTransactions"] or any(v is not None for v in diffs.values()):
                report = Report(report_date=day, revenue_idr=data["totalIncome"],
                    expenses_idr=data["totalExpense"], profit_idr=data["netProfit"],
                    cash_variance_idr=diffs["cashDiscrepancy"], qris_variance_idr=diffs["qrisDiscrepancy"])
        except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError):
            response.status_code = 503
            return Reply(status="unavailable",mode=mode,answer="Laporan Kiyaku sedang tidak tersedia. Coba lagi sebentar.")
        if report is None or (tool in ("get_revenue","get_expenses","get_profit") and not data["hasTransactions"]):
            return Reply(status="no_data",report_date=day,source="express",mode=mode,
                         answer=f"Data laporan untuk {day.isoformat()} belum tersedia.")
        amounts = read_fields(tool, report)
        # A cash session without transactions is not evidence of zero revenue.
        if not data["hasTransactions"]:
            for metric in ("revenue_idr","expenses_idr","profit_idr"):
                if metric in amounts:
                    amounts[metric] = None
        return Reply(status="answered",report_date=day,source="express",mode=mode,tool=tool,
                     amounts_idr=amounts,answer=f"Laporan Kiyaku {day.isoformat()}. " + render_amounts(amounts))
    report = lookup_report(day)
    if report is None:
        return Reply(status="no_data", report_date=day, source="sample", mode=mode, tool=tool,
                     answer=f"Data simulasi untuk {day.isoformat()} tidak tersedia. Ini bukan berarti nilainya nol.")
    amounts = read_fields(tool, report)
    return Reply(status="answered", report_date=day, source="sample", mode=mode, tool=tool,
                 amounts_idr=amounts, answer=f"Data simulasi {day.isoformat()}. " + render_amounts(amounts))
