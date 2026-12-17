"""FastAPI endpoint for the Week 1–2 mock-data demo."""
import hmac
import os
import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo

import httpx
from typing import Annotated, Literal, Optional

from fastapi import FastAPI, Header, Response
from pydantic import BaseModel, ConfigDict, StringConstraints

from reports_adapter import adapt_integrated_report

from assistant import (DEMO_DATE, METRICS, Mode, ProviderUnavailable, Report, lookup_report, normalize,
                       read_fields, render_amounts, resolve_date, select_gemini, select_mock)

app = FastAPI(title="Kiyaku • Asisten Keuangan", version="0.1.0",
              description="Asisten keuangan berbasis laporan Kiyaku; simulasi tersedia untuk uji lokal.")

class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid",
        json_schema_extra={"examples":[{"question":"Untung hari ini berapa?"},
          {"question":"Selisih tunai dan QRIS berapa?", "report_date":"2026-12-03"}]})
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    report_date: Optional[date] = None
    source: Optional[Literal["express"]] = None
    outlet_id: Optional[Annotated[str, StringConstraints(pattern=r"^[1-9][0-9]{0,18}$")]] = None

class Reply(BaseModel):
    status: Literal["answered", "out_of_scope", "needs_clarification", "no_data", "unavailable"]
    answer: str
    report_date: Optional[date] = None
    source: Optional[Literal["sample", "express"]] = None
    mode: Mode
    tool: Optional[str] = None
    amounts_idr: Optional[dict[str, int | str | None]] = None

def json_amount(value):
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else format(value, ".2f")
    return value

@app.get("/health", tags=["Status"])
def health():
    if os.getenv("KIYAKU_REPORTS_URL", "").strip():
        return {"status": "ok", "data_source": "express"}
    return {"status": "ok", "data_source": "sample", "demo_date": DEMO_DATE}

@app.post("/api/v1/assistant/chat", response_model=Reply, tags=["Asisten Keuangan"],
          summary="Tanyakan isi laporan harian Kiyaku",
          responses={503:{"model":Reply,"description":"Pemilih fungsi tidak tersedia."}})
def ask(body: Ask, response: Response, authorization: Annotated[Optional[str], Header()] = None,
        x_kiyaku_service_token: Annotated[Optional[str], Header()] = None) -> Reply:
    raw_mode = os.getenv("ASSISTANT_MODE", "mock").casefold().strip()
    mode: Mode = "gemini" if raw_mode == "gemini" else "mock"
    reports_url = os.getenv("KIYAKU_REPORTS_URL", "").strip()
    if body.source == "express" and not reports_url:
        response.status_code = 503
        return Reply(status="unavailable", mode=mode, answer="Laporan Kiyaku sedang tidak tersedia. Coba lagi sebentar.")
    service_token = os.getenv("FASTAPI_SERVICE_TOKEN", "")
    if (reports_url or service_token) and (len(service_token) < 32 or not x_kiyaku_service_token or not hmac.compare_digest(
        x_kiyaku_service_token.encode(), service_token.encode()
    )):
        response.status_code = 401
        return Reply(status="unavailable", mode=mode, answer="Akses layanan asisten tidak sah.")
    if reports_url and (not authorization or not authorization.startswith("Bearer ")):
        response.status_code = 401
        return Reply(status="unavailable", mode=mode, answer="Masuk dengan akun yang memiliki akses laporan Kiyaku terlebih dahulu.")
    try:
        if raw_mode not in ("mock", "gemini"):
            raise ProviderUnavailable("unknown mode")
        # Refuse unsupported input before a provider call or any report lookup.
        question = normalize(body.question)
        local_intent = select_mock(question)
        tool = (
            select_gemini(question)
            if mode == "gemini" and local_intent != "refuse"
            else local_intent
        )
    except ProviderUnavailable:
        response.status_code = 503
        return Reply(status="unavailable", mode=mode,
                     answer="Asisten sedang tidak tersedia. Angka tetap bisa dilihat di Laporan Harian.")
    if tool == "refuse":
        return Reply(status="out_of_scope", mode=mode,
                     answer="Aku hanya bisa membantu membaca pemasukan, pengeluaran, laba, dan selisih kas Jajanan Kiyaku.")
    if tool not in METRICS:
        return Reply(status="needs_clarification", mode=mode,
                     answer="Kamu mau cek pemasukan, pengeluaran, laba, selisih kas, atau ringkasan harian?")
    if tool in ("get_revenue", "get_expenses", "get_profit") and re.search(r"\b(qris|tunai|grabfood|whatsapp|outlet|cf[d])\b", body.question.casefold()):
        return Reply(status="needs_clarification", mode=mode,
                     answer="Asisten hanya bisa menampilkan total harian untuk metrik tersebut. Mau cek total harian?")
    today = datetime.now(ZoneInfo("Asia/Jakarta")).date() if reports_url else DEMO_DATE
    day = resolve_date(body.question, body.report_date, today)
    if day is None:
        return Reply(status="needs_clarification", mode=mode,
                     answer="Sebutkan satu tanggal laporan, misalnya hari ini, kemarin, atau 2026-12-03.")
    if reports_url:
        try:
            filters = {"date": day.isoformat()}
            if body.outlet_id:
                filters["outletId"] = body.outlet_id
            incoming = httpx.get(reports_url, params=filters,
                                 headers={"Authorization":authorization}, timeout=5, trust_env=False)
            incoming.raise_for_status()
            data = adapt_integrated_report(incoming.json()["data"], day, body.outlet_id)
            diffs = data["dailyDiscrepancy"]
            report = None
            if data["hasTransactions"] or any(v is not None for v in diffs.values()):
                report = Report(report_date=day, revenue_idr=data["totalIncome"],
                    expenses_idr=data["totalExpense"], profit_idr=data["netProfit"],
                    cash_variance_idr=diffs["cashDiscrepancy"], qris_variance_idr=diffs["qrisDiscrepancy"])
        except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError, InvalidOperation):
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
        if tool == "get_cash_variances" and all(v is None for v in amounts.values()):
            return Reply(status="no_data", report_date=day, source="express", mode=mode,
                         answer=f"Belum ada selisih tutup kas yang tercatat untuk {day.isoformat()}.")
        scope = f"gerai {body.outlet_id}" if body.outlet_id else "semua gerai"
        return Reply(status="answered",report_date=day,source="express",mode=mode,tool=tool,
                     amounts_idr={k: json_amount(v) for k, v in amounts.items()},
                     answer=f"Laporan Kiyaku {day.isoformat()} ({scope}). " + render_amounts(amounts))
    report = lookup_report(day)
    if report is None:
        return Reply(status="no_data", report_date=day, source="sample", mode=mode, tool=tool,
                     answer=f"Data simulasi untuk {day.isoformat()} tidak tersedia. Ini bukan berarti nilainya nol.")
    amounts = read_fields(tool, report)
    return Reply(status="answered", report_date=day, source="sample", mode=mode, tool=tool,
                 amounts_idr=amounts, answer=f"Data simulasi {day.isoformat()}. " + render_amounts(amounts))
