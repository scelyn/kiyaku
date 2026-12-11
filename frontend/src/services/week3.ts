const base = (import.meta.env.VITE_KIYAKU_BACKEND_URL ?? '').trim().replace(/\/+$/, '');
export const week3Enabled = Boolean(base);
let token: string | undefined;

export function clearOwnerToken() { token = undefined; }

type DailyReport = {
  date: string;
  hasTransactions: boolean;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
};

async function request<T>(path: string, options: RequestInit = {}, needsOwner = true): Promise<T> {
  if (needsOwner && !token) throw new Error('Masuk sebagai pemilik Kiyaku terlebih dahulu.');
  let response: Response;
  try {
    response = await fetch(base + path, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(16500),
      headers: { 'Content-Type': 'application/json', ...(needsOwner ? { Authorization: 'Bearer ' + token } : {}) },
    });
  } catch {
    throw new Error('Layanan Kiyaku belum bisa dihubungi. Coba lagi sebentar.');
  }
  if (response.status === 401) {
    clearOwnerToken();
    throw new Error(needsOwner ? 'Sesi habis. Keluar lalu masuk sebagai pemilik Kiyaku.' : 'Nama pengguna atau kata sandi tidak cocok.');
  }
  if (response.status === 403) throw new Error('Laporan ini hanya bisa diakses pemilik Kiyaku.');
  if (path === '/ai/ask' && response.status === 400) {
    throw new Error('Ketik pertanyaan 2–500 karakter. Contoh: “Laba hari ini berapa?”');
  }
  if (path === '/ai/ask' && response.status === 429) {
    const result = await response.json().catch(() => null);
    const error = result?.error;
    if (error?.code === 'ERR_AI_RATE_LIMIT' && typeof error.message === 'string') {
      throw new Error(error.message);
    }
    throw new Error('Batas pertanyaan Asisten Usaha tercapai. Tunggu sebentar lalu coba lagi.');
  }
  if (!response.ok) throw new Error('Layanan Kiyaku sedang tidak tersedia. Coba lagi sebentar.');
  const result = await response.json();
  if (result?.success !== true || result.data == null) throw new Error('Respons layanan Kiyaku tidak valid.');
  return result.data as T;
}

export async function loginOwner(username: string, password: string) {
  clearOwnerToken();
  const result = await request<{ token?: string; user?: { role?: string } }>(
    '/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }, false
  );
  if (result.user?.role !== 'owner' || typeof result.token !== 'string') {
    throw new Error('Untuk demo laporan dan asisten, gunakan akun pemilik Kiyaku.');
  }
  token = result.token;
}

export async function askWeek3(question: string): Promise<string> {
  const result = await request<{ answer?: string }>('/ai/ask', {
    method: 'POST', body: JSON.stringify({ question, source: 'express' }),
  });
  if (typeof result.answer !== 'string') throw new Error('Jawaban asisten belum tersedia.');
  return result.answer;
}

export async function getWeek3DailyReport(date: string): Promise<DailyReport> {
  const result = await request<DailyReport>('/reports/daily?' + new URLSearchParams({ date }));
  if (result.date !== date || typeof result.hasTransactions !== 'boolean' ||
      ![result.totalIncome, result.totalExpense, result.netProfit].every(Number.isSafeInteger)) {
    throw new Error('Data laporan harian belum tersedia.');
  }
  return result;
}

export function week3JakartaDate(offset = 0): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    year:'numeric', month:'2-digit', day:'2-digit', timeZone:'Asia/Jakarta',
  }).format(new Date());
  const day = new Date(parts + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}
