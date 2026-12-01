//! Financial cashflow, budget category meters, savings rate, net worth,
//! and investment portfolio P/L & allocation statistics in Rust.

use crate::json::JsonValue;

pub fn compute_finance_report(root: &JsonValue, month_prefix: &str) -> JsonValue {
    let fin = root.get("finance").unwrap_or(root);
    let mut income = 0.0_f64;
    let mut expense = 0.0_f64;
    let mut all_income = 0.0_f64;
    let mut all_expense = 0.0_f64;
    let mut cat_spend: Vec<(String, f64)> = Vec::new();

    if let Some(txs) = fin.get("transactions").and_then(|v| v.as_array()) {
        for tx in txs {
            let amt = tx.f64_or("amount", 0.0).max(0.0);
            let kind = tx.str_or("type", "expense");
            let date = tx.str_or("date", "");
            let cat = tx.str_or("category", "Other");
            let in_month = month_prefix.is_empty() || date.starts_with(month_prefix);

            if kind == "income" {
                all_income += amt;
                if in_month {
                    income += amt;
                }
            } else {
                all_expense += amt;
                if in_month {
                    expense += amt;
                    if let Some(entry) = cat_spend.iter_mut().find(|(c, _)| c == &cat) {
                        entry.1 += amt;
                    } else {
                        cat_spend.push((cat, amt));
                    }
                }
            }
        }
    }

    // Fallback to all-time totals if current month has no rows yet
    let display_income = if income > 0.0 || expense > 0.0 { income } else { all_income };
    let display_expense = if income > 0.0 || expense > 0.0 { expense } else { all_expense };
    let net_cashflow = display_income - display_expense;
    let savings_rate = if display_income > 0.0 {
        (((display_income - display_expense) / display_income) * 100.0).clamp(-100.0, 100.0)
    } else {
        0.0
    };

    // Budgets
    let mut budgets_out = Vec::new();
    let mut total_budget = 0.0_f64;
    if let Some(budgets) = fin.get("budgets").and_then(|v| v.as_array()) {
        for b in budgets {
            let cat = b.str_or("category", "General");
            let limit = b.f64_or("limit", 0.0).max(0.0);
            total_budget += limit;
            let spent = cat_spend
                .iter()
                .find(|(c, _)| c.eq_ignore_ascii_case(&cat))
                .map(|(_, v)| *v)
                .unwrap_or(0.0);
            let pct = if limit > 0.0 { (spent / limit) * 100.0 } else { 0.0 };
            let tone = if pct >= 100.0 {
                "bad"
            } else if pct >= 80.0 {
                "warn"
            } else {
                "good"
            };
            budgets_out.push(JsonValue::obj(vec![
                ("category", JsonValue::s(cat)),
                ("limit", JsonValue::n(limit)),
                ("spent", JsonValue::n(spent)),
                ("remaining", JsonValue::n((limit - spent).max(0.0))),
                ("pct", JsonValue::n(pct.round())),
                ("tone", JsonValue::s(tone)),
            ]));
        }
    }

    // Investments & Savings holdings
    let mut total_cost = 0.0_f64;
    let mut total_value = 0.0_f64;
    let mut holdings_out = Vec::new();
    let mut type_alloc: Vec<(String, f64)> = Vec::new();

    if let Some(invs) = fin.get("investments").and_then(|v| v.as_array()) {
        for inv in invs {
            let name = inv.str_or("name", "Asset");
            let kind = inv.str_or("type", "Savings");
            let cost = inv.f64_or("cost", 0.0).max(0.0);
            let val = inv.f64_or("value", cost).max(0.0);
            let pnl = val - cost;
            let pnl_pct = if cost > 0.0 { (pnl / cost) * 100.0 } else { 0.0 };
            total_cost += cost;
            total_value += val;

            if let Some(e) = type_alloc.iter_mut().find(|(k, _)| k == &kind) {
                e.1 += val;
            } else {
                type_alloc.push((kind.clone(), val));
            }

            holdings_out.push(JsonValue::obj(vec![
                ("id", JsonValue::s(inv.str_or("id", ""))),
                ("name", JsonValue::s(name)),
                ("type", JsonValue::s(kind)),
                ("cost", JsonValue::n(cost)),
                ("value", JsonValue::n(val)),
                ("pnl", JsonValue::n(pnl)),
                ("pnlPct", JsonValue::n((pnl_pct * 10.0).round() / 10.0)),
            ]));
        }
    }

    let total_pnl = total_value - total_cost;
    let total_pnl_pct = if total_cost > 0.0 {
        ((total_pnl / total_cost) * 100.0 * 10.0).round() / 10.0
    } else {
        0.0
    };

    let liquid_cash = (all_income - all_expense).max(0.0);
    let net_worth = liquid_cash + total_value;

    let alloc_out: Vec<JsonValue> = type_alloc
        .into_iter()
        .map(|(k, v)| {
            let pct = if total_value > 0.0 {
                ((v / total_value) * 100.0).round()
            } else {
                0.0
            };
            JsonValue::obj(vec![
                ("type", JsonValue::s(k)),
                ("value", JsonValue::n(v)),
                ("pct", JsonValue::n(pct)),
            ])
        })
        .collect();

    JsonValue::obj(vec![
        ("income", JsonValue::n(display_income.round())),
        ("expense", JsonValue::n(display_expense.round())),
        ("netCashflow", JsonValue::n(net_cashflow.round())),
        ("savingsRate", JsonValue::n(savings_rate.round())),
        ("liquidCash", JsonValue::n(liquid_cash.round())),
        ("totalBudget", JsonValue::n(total_budget.round())),
        ("portfolioCost", JsonValue::n(total_cost.round())),
        ("portfolioValue", JsonValue::n(total_value.round())),
        ("portfolioPnl", JsonValue::n(total_pnl.round())),
        ("portfolioPnlPct", JsonValue::n(total_pnl_pct)),
        ("netWorth", JsonValue::n(net_worth.round())),
        ("budgets", JsonValue::Array(budgets_out)),
        ("holdings", JsonValue::Array(holdings_out)),
        ("allocation", JsonValue::Array(alloc_out)),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::parse;

    #[test]
    fn computes_cashflow_savings_and_net_worth() {
        let state = parse(r#"{
            "finance": {
                "transactions": [
                    {"type":"income","amount":10000,"category":"Allowance","date":"2026-11-01"},
                    {"type":"expense","amount":3000,"category":"Food","date":"2026-11-05"}
                ],
                "budgets": [{"category":"Food","limit":4000}],
                "investments": [{"id":"i1","name":"MP2","type":"Savings","cost":5000,"value":5500}]
            }
        }"#).unwrap();
        let rep = compute_finance_report(&state, "2026-11");
        assert_eq!(rep.f64_or("netCashflow", 0.0), 7000.0);
        assert_eq!(rep.f64_or("savingsRate", 0.0), 70.0);
        assert_eq!(rep.f64_or("netWorth", 0.0), 12500.0);
        assert_eq!(rep.f64_or("portfolioPnlPct", 0.0), 10.0);
    }
}
