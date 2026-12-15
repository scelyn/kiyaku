from pathlib import Path
import sys
import joblib
import numpy as np
import pandas as pd
import sklearn
import statsmodels
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, r2_score, root_mean_squared_error
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from statsmodels.tsa.statespace.sarimax import SARIMAX

HARI_INDONESIA = {
    0: "Senin",
    1: "Selasa",
    2: "Rabu",
    3: "Kamis",
    4: "Jumat",
    5: "Sabtu",
    6: "Minggu",
}


def load_artifact(artifact_path: str | Path = "model_forecasting_kiyaku.joblib") -> dict:
    """Memuat artifak model .joblib satu kali ke memori."""
    return joblib.load(artifact_path)


def _siapkan_timeseries(df_raw: pd.DataFrame) -> pd.DataFrame:
    """Mengubah data transaksi bersih menjadi deret waktu harian kontinu beserta fitur engineering."""
    df = df_raw.copy()
    df["TANGGAL_DT"] = pd.to_datetime(df["TANGGAL"], errors="coerce")

    if "FLAG_PENDAPATAN_PENJUALAN" in df.columns:
        sales = df[df["FLAG_PENDAPATAN_PENJUALAN"] == True].copy()
    else:
        sales = df[df["PEMASUKAN_ANALISIS"] > 0].copy()

    full_idx = pd.date_range(sales["TANGGAL_DT"].min(), sales["TANGGAL_DT"].max(), freq="D")
    daily_omzet = (
        sales.groupby("TANGGAL_DT")["PEMASUKAN_ANALISIS"]
        .sum()
        .reindex(full_idx, fill_value=0.0)
    )

    ts_df = pd.DataFrame({"omzet": daily_omzet}, index=full_idx)
    ts_df.index.name = "TANGGAL"

    ts_df["day_of_week"] = ts_df.index.dayofweek
    ts_df["is_weekend"] = (ts_df["day_of_week"] >= 5).astype(int)

    lokasi_series = sales["LOKASI_PENJUALAN"].astype(str)
    kerkof_days = sales[lokasi_series.str.contains("Kerkof", case=False, na=False)]["TANGGAL_DT"].unique()
    event_days = sales[lokasi_series.str.contains("Bazar|Event", case=False, na=False)]["TANGGAL_DT"].unique()

    ts_df["is_kerkof"] = ts_df.index.isin(kerkof_days).astype(int)
    ts_df["is_event"] = ts_df.index.isin(event_days).astype(int)

    ts_df["lag_1"] = ts_df["omzet"].shift(1)
    ts_df["lag_7"] = ts_df["omzet"].shift(7)
    ts_df["rolling_mean_7"] = ts_df["omzet"].shift(1).rolling(7, min_periods=1).mean()
    ts_df["rolling_std_7"] = ts_df["omzet"].shift(1).rolling(7, min_periods=1).std().fillna(0.0)
    return ts_df


def _hitung_metrik(y_true, y_pred) -> dict:
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.clip(np.asarray(y_pred, dtype=float), 0.0, None)
    mae = mean_absolute_error(y_true, y_pred)
    rmse = root_mean_squared_error(y_true, y_pred)
    denom = np.abs(y_true) + np.abs(y_pred)
    smape = np.mean(np.where(denom == 0, 0.0, 2.0 * np.abs(y_pred - y_true) / denom)) * 100
    r2 = r2_score(y_true, y_pred)
    return {"MAE (Rp)": mae, "RMSE (Rp)": rmse, "sMAPE (%)": smape, "R2": r2}


def train_from_dataframe(
    df_raw: pd.DataFrame,
    save_path: str | Path = "model_forecasting_kiyaku.joblib",
) -> dict:
    """
    Melatih ulang seluruh model (SARIMAX, Ridge, Random Forest) dari DataFrame transaksi terbaru,
    menghitung metrik evaluasi 80/20 terkini, dan menyimpan hasilnya ke file .joblib.
    """
    ts_df = _siapkan_timeseries(df_raw)
    exog_cols = ["is_weekend", "is_kerkof", "is_event"]
    fitur_lengkap = [
        "day_of_week", "is_weekend", "is_kerkof", "is_event",
        "lag_1", "lag_7", "rolling_mean_7", "rolling_std_7",
    ]

    # Evaluasi cepat 80/20 untuk memperbarui tabel metrik di dashboard
    split_idx = int(len(ts_df) * 0.80)
    train_df = ts_df.iloc[:split_idx].copy()
    test_df = ts_df.iloc[split_idx:].copy()

    tabel_evaluasi = []
    if len(test_df) >= 3:
        m_sarimax_eval = SARIMAX(
            train_df["omzet"],
            exog=train_df[exog_cols],
            order=(1, 0, 1),
            seasonal_order=(1, 0, 1, 7),
            enforce_stationarity=False,
            enforce_invertibility=False,
        ).fit(disp=False)
        pred_eval = np.clip(
            m_sarimax_eval.forecast(steps=len(test_df), exog=test_df[exog_cols]).values,
            0.0,
            None,
        )
        tabel_evaluasi.append({
            "Model": "SARIMAX (1,0,1)(1,0,1,7)",
            "Skenario Fitur": "Sesudah Feature Engineering",
            **_hitung_metrik(test_df["omzet"], pred_eval),
        })

    #  Latih ulang model produksi pada 100% data historis terbaru
    sarimax_final = SARIMAX(
        ts_df["omzet"],
        exog=ts_df[exog_cols],
        order=(1, 0, 1),
        seasonal_order=(1, 0, 1, 7),
        enforce_stationarity=False,
        enforce_invertibility=False,
    ).fit(disp=False)

    full_ml = ts_df.dropna(subset=["lag_7"]).copy()
    ridge_final = make_pipeline(StandardScaler(), Ridge(alpha=10.0)).fit(
        full_ml[fitur_lengkap], full_ml["omzet"]
    )
    rf_final = RandomForestRegressor(n_estimators=200, max_depth=5, random_state=42).fit(
        full_ml[fitur_lengkap], full_ml["omzet"]
    )

    artifact = {
        "nama_proyek": "Forecasting Omzet Harian — Jajanan Kiyaku",
        "model_final_nama": "SARIMAX (1,0,1)(1,0,1,7)",
        "model_final": sarimax_final,
        "model_sarimax": sarimax_final,
        "model_ridge": ridge_final,
        "model_rf": rf_final,
        "fitur_exog_sarimax": exog_cols,
        "fitur_lengkap": fitur_lengkap,
        "tanggal_terakhir_training": str(ts_df.index.max().date()),
        "total_hari_training": int(len(ts_df)),
        "riwayat_7_hari_terakhir": ts_df["omzet"].tail(7).tolist(),
        "tabel_evaluasi_test": tabel_evaluasi,
        "versi_library": {
            "python": sys.version.split()[0],
            "scikit-learn": sklearn.__version__,
            "statsmodels": statsmodels.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "joblib": joblib.__version__,
        },
    }

    joblib.dump(artifact, save_path)
    return artifact


def prediksi_n_hari(
    artifact: dict,
    n_hari: int = 7,
    jadwal_khusus: dict | None = None,
) -> pd.DataFrame:
    """Meramal omzet harian secara rekursif untuk n_hari ke depan menggunakan artifak yang sudah dimuat."""
    jadwal_khusus = jadwal_khusus or {}

    tgl_mulai = pd.to_datetime(artifact["tanggal_terakhir_training"]) + pd.Timedelta(days=1)
    future_dates = pd.date_range(tgl_mulai, periods=n_hari, freq="D")

    rows = []
    for dt in future_dates:
        tgl_str = dt.strftime("%Y-%m-%d")
        info = jadwal_khusus.get(tgl_str, {})
        rows.append({
            "TANGGAL": dt,
            "is_weekend": int(dt.dayofweek >= 5),
            "is_kerkof": int(info.get("is_kerkof", 0)),
            "is_event": int(info.get("is_event", 0)),
        })
    future_df = pd.DataFrame(rows).set_index("TANGGAL")

    exog_future = future_df[artifact["fitur_exog_sarimax"]]
    pred_sarimax = np.clip(
        artifact["model_final"].forecast(steps=n_hari, exog=exog_future).values,
        0.0,
        None,
    )

    hist_ridge = list(artifact["riwayat_7_hari_terakhir"])
    hist_rf = list(artifact["riwayat_7_hari_terakhir"])
    pred_ridge, pred_rf = [], []

    for dt, r in future_df.iterrows():
        for hist_list, model_ml, out_list in [
            (hist_ridge, artifact["model_ridge"], pred_ridge),
            (hist_rf, artifact["model_rf"], pred_rf),
        ]:
            last_7 = hist_list[-7:]
            X_step = pd.DataFrame([{
                "day_of_week": dt.dayofweek,
                "is_weekend": int(r["is_weekend"]),
                "is_kerkof": int(r["is_kerkof"]),
                "is_event": int(r["is_event"]),
                "lag_1": hist_list[-1],
                "lag_7": hist_list[-7],
                "rolling_mean_7": float(np.mean(last_7)),
                "rolling_std_7": float(np.std(last_7, ddof=1)) if len(last_7) > 1 else 0.0,
            }])[artifact["fitur_lengkap"]]
            y_hat = float(np.clip(model_ml.predict(X_step)[0], 0.0, None))
            out_list.append(y_hat)
            hist_list.append(y_hat)

    hasil = future_df.reset_index()
    hasil["HARI"] = hasil["TANGGAL"].dt.dayofweek.map(HARI_INDONESIA)
    hasil["PREDIKSI_SARIMAX_FINAL"] = np.round(pred_sarimax, 0)
    hasil["PREDIKSI_RIDGE_REKURSIF"] = np.round(pred_ridge, 0)
    hasil["PREDIKSI_RF_REKURSIF"] = np.round(pred_rf, 0)
    return hasil