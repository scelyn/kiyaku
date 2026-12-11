import { env } from '../../shared/env.js';
import { AppError } from '../../shared/errors.js';
import { getDailyReport, getProductHppReport } from '../reports/reports.service.js';

/**
 * Ask the external Gemini API financial assistant grounded in recorded store data.
 * @param {string} question
 * @param {{ reportsRepo?: any, fetchImpl?: typeof fetch, apiKey?: string, model?: string }} [deps]
 */
export async function askFinancialAssistant(question, deps = {}) {
  const apiKey = deps.apiKey ?? env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError(503, 'ERR_AI_001', 'AI Assistant is not configured');
  }

  const dailyReport = await getDailyReport({}, deps.reportsRepo);
  const productsHpp = await getProductHppReport(deps.reportsRepo);

  const contextPayload = {
    dailyReport: {
      date: dailyReport.date,
      totalIncome: dailyReport.totalIncome,
      totalExpense: dailyReport.totalExpense,
      netProfit: dailyReport.netProfit,
      recentDiscrepancies: dailyReport.discrepancyHistory.slice(0, 5),
    },
    productsHpp: productsHpp.map((p) => ({
      name: p.name,
      sellingPrice: p.sellingPrice,
      hppCost: p.hppCost,
      marginAmount: p.marginAmount,
      marginPercent: p.marginPercent,
    })),
  };

  const prompt = [
    'You are the financial assistant for UMKM Jajanan Kiyaku.',
    'Answer concisely based ONLY on the recorded JSON data below.',
    `Data: ${JSON.stringify(contextPayload)}`,
    `Owner question: ${question}`,
  ].join('\n');

  const fetchImpl = deps.fetchImpl || fetch;
  const model = deps.model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new AppError(502, 'ERR_AI_002', 'External AI service is unavailable or timed out');
  }

  if (!response.ok) {
    throw new AppError(502, 'ERR_AI_002', 'External AI service returned an error');
  }

  const body = await response.json();
  const answer = body?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!answer) {
    throw new AppError(502, 'ERR_AI_002', 'External AI service returned an empty response');
  }

  return {
    answer,
    contextSummary: {
      date: dailyReport.date,
      totalIncome: dailyReport.totalIncome,
      totalExpense: dailyReport.totalExpense,
      netProfit: dailyReport.netProfit,
    },
  };
}
