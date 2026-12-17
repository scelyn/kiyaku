"""Adapt team daily reports only after Express authenticates and scopes them."""
import re
from decimal import Decimal

MONEY = re.compile(r"-?[0-9]{1,18}(?:\.[0-9]{1,2})?\Z")

def amount(value):
    if isinstance(value, bool) or not MONEY.fullmatch(str(value)):
        raise ValueError("invalid amount")
    return Decimal(str(value))

def reconcile(rows, metric):
    values = [row[metric + "Exact"] for row in rows]
    if not values or any(v is None for v in values):
        return None
    return sum((amount(v) for v in values), Decimal(0))

def adapt_integrated_report(data, day, outlet_id):
    if data["date"] != day.isoformat() or data["outletId"] != outlet_id:
        raise ValueError("wrong report date or outlet")
    counts = [data["saleCount"], data["expenseCount"]]
    if any(type(n) is not int or n < 0 for n in counts):
        raise ValueError("invalid transaction count")
    rows = data["discrepancyHistory"]
    if not isinstance(rows, list) or len({row["id"] for row in rows}) != len(rows):
        raise ValueError("invalid closed session history")
    if outlet_id and any(row["outletId"] != outlet_id for row in rows):
        raise ValueError("wrong session outlet")
    incoming, outgoing = amount(data["totalIncomeExact"]), amount(data["totalExpenseExact"])
    return {"hasTransactions": sum(counts) > 0, "totalIncome": incoming, "totalExpense": outgoing,
            "netProfit": incoming - outgoing,
            "dailyDiscrepancy": {k: reconcile(rows, k) for k in ("cashDiscrepancy", "qrisDiscrepancy")}}
