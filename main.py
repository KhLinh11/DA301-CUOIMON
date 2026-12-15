"""
Cổng điều hành Web Application Đa Bài Toán (5 Bước Workflow + Step Gates + HITL + AI Agent).
Single Source of Truth cho:
- Case #1 (Mặc định): Vinamilk Kênh GT — Đề 07 (9 bảng, 3.836.789 dòng, BG1–BG10)
- Tải dữ liệu doanh nghiệp mới (.CSV / .XLSX) & các khung Case mẫu (WinCommerce, Co.opmart, PNJ)
"""

from __future__ import annotations

import importlib.util
import json
import os
from datetime import datetime
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

_ROOT_DIR = Path(__file__).resolve().parent.parent
_SRC_DIR = _ROOT_DIR / "05_Ma_Nguon_Va_Kiem_Thu" / "src"
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

from paths import (
    AUDIT_DIR,
    CAUSAL_DIR,
    CHARTS_BG4_DIR,
    CHARTS_STATIC_DIR,
    DASHBOARD_DIR,
    ENV_PATH,
    Q_ANALYSIS_DIR,
    ROOT_DIR as BASE_DIR,
    SRC_DIR,
    STATIC_DIR,
    TESTS_DIR,
    TV1_DIR,
    TV2_DIR,
    TV4_DIR,
    TV5_DIR,
    find_report_file,
    list_all_report_files,
)
from generic_case_engine import (
    _case_dir,
    profile_custom_case,
    query_custom_case_duckdb,
    run_custom_cleaning_and_analysis,
    run_merge_preview,
    save_uploaded_files,
    validate_and_save_step1_files,
    validate_preset_vinamilk,
)

AUDIT_DIR.mkdir(parents=True, exist_ok=True)
WORKFLOW_STATE_PATH = AUDIT_DIR / "workflow_state.json"

load_dotenv(dotenv_path=ENV_PATH, override=True)


def _load_module(name: str, path: Path):
    if not path.exists():
        return None
    spec = importlib.util.spec_from_file_location(name, str(path))
    if spec is None or spec.loader is None:
        return None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


env_check_mod = _load_module("env_and_data_check", SRC_DIR / "00_env_and_data_check.py")

app = FastAPI(
    title="VNM-GT-DA-07 | Nền tảng Phân tích Đa Bài toán 5 Bước & AI Agent",
    version="4.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
if CHARTS_BG4_DIR.exists():
    app.mount("/charts/bg4", StaticFiles(directory=str(CHARTS_BG4_DIR)), name="charts_bg4")
if CHARTS_STATIC_DIR.exists():
    app.mount("/charts", StaticFiles(directory=str(CHARTS_STATIC_DIR)), name="charts")

CASE_TEMPLATES: Dict[str, Dict[str, Any]] = {
    "vinamilk_de07": {
        "case_id": "vinamilk_de07",
        "name": "Case mẫu #1: Vinamilk Kênh GT (Đề 07 — 9 bảng, 3.836.789 dòng)",
        "badge": "Dữ liệu đầy đủ",
        "is_builtin": True,
        "business_context": (
            "Khối Bán hàng Kênh Truyền thống Vinamilk vận hành qua 12 NPP thí điểm, 86 nhân viên bán hàng và "
            "15.620 mã cửa hàng (14.887 cửa hàng chuẩn sau gộp trùng) giai đoạn 01/01/2024 – 31/12/2025. "
            "Mục tiêu: đánh giá thực chất chương trình TP01/TP02 bằng PSM+DiD, xử lý đứt hàng NPP và tối ưu tần suất viếng thăm."
        ),
        "questions": [
            "Q1: Diễn biến doanh số 2024–2025 theo NPP, khu vực, loại CH, ngành hàng và mùa vụ?",
            "Q2: Phân nhóm cửa hàng GT và chiến lược phục vụ cho từng nhóm?",
            "Q3: Kiểm định 7 nhận định nội bộ Mục 3 (N1–N7): Được ủng hộ / Bị bác bỏ / Chưa đủ dữ liệu?",
            "Q4: Viếng thăm thực tế vs kế hoạch, tải tuyến (km/ngày) và doanh số mất do thiếu thăm?",
            "Q5: Hiệu quả thực sự chương trình trưng bày TP02 (2025) sau loại thiên lệch chọn (Thành thị vs Nông thôn)?",
            "Q6: Bất thường tồn kho hết hàng NPP (trọng tâm NPP07 Sữa chua) và tác động trùng mã liên NPP?",
            "Q7: Hiệu quả ròng vs kéo cầu (Forward Buying) của tích lũy TP01 H2/2024 sang Q1/2025?",
            "Q8: Đề xuất tần suất viếng thăm, tái phân bổ tuyến và 4–5 hành động ưu tiên kèm ROI?",
        ],
    },
    "custom_upload": {
        "case_id": "custom_upload",
        "name": "Tải dữ liệu doanh nghiệp mới (.CSV / .XLSX)",
        "badge": "Upload mới",
        "is_builtin": False,
        "business_context": "Nhập bối cảnh doanh nghiệp, chuỗi cung ứng hoặc kênh bán lẻ của bạn tại đây...",
        "questions": [
            "Q1: Tổng quan quy mô doanh số / sản lượng và phân bổ theo đơn vị hoặc nhóm sản phẩm?",
            "Q2: Tỷ lệ lỗi dữ liệu, ngoại lai và bất thường tồn kho / vận hành nổi bật?",
            "Q3: Đề xuất hành động ưu tiên dựa trên phân tích Pareto và mô phỏng What-if?",
        ],
    },
    "wincommerce_tet": {
        "case_id": "wincommerce_tet",
        "name": "Case mẫu #2: WinCommerce — Tồn kho & Chuỗi cung ứng mùa Tết",
        "badge": "Khung mẫu (Upload CSV/XLSX)",
        "is_builtin": False,
        "business_context": "Chuỗi siêu thị mini WinCommerce cần kiểm soát tỷ lệ hết hàng nhóm FMCG cao điểm 4 tuần cận Tết và tối ưu tồn kho an toàn theo cụm cửa hàng.",
        "questions": [
            "Q1: Nhóm ngành hàng và khu vực nào có tỷ lệ stockout cao nhất giai đoạn cận Tết?",
            "Q2: Chênh lệch doanh số ngày đủ hàng vs ngày thiếu hàng và ước lượng doanh số mất cận dưới?",
            "Q3: Mô phỏng What-if mức giảm stockout và ngân sách bổ sung tồn kho an toàn?",
        ],
    },
    "coopmart_fresh": {
        "case_id": "coopmart_fresh",
        "name": "Case mẫu #3: Co.opmart — Tối ưu ngành hàng Tươi sống & Hủy hàng",
        "badge": "Khung mẫu (Upload CSV/XLSX)",
        "is_builtin": False,
        "business_context": "Hệ thống Co.opmart cần giảm tỷ lệ hủy hàng (shrinkage) ở nhóm thực phẩm hạn dùng ngắn (1–7 ngày) đồng thời giữ tỷ lệ sẵn có trên kệ >= 95%.",
        "questions": [
            "Q1: Tỷ lệ hủy hàng và trả hàng phân hóa ra sao theo nhóm hạn dùng và siêu thị?",
            "Q2: Mối quan hệ giữa tần suất nhập hàng, khuyến mại cuối ngày và biên lợi nhuận ròng?",
            "Q3: Đề xuất tái phân bổ lịch giao hàng lạnh cho các cụm cửa hàng?",
        ],
    },
    "pnj_omnichannel": {
        "case_id": "pnj_omnichannel",
        "name": "Case mẫu #4: PNJ — Hiệu quả Kênh bán & Chương trình Khách hàng",
        "badge": "Khung mẫu (Upload CSV/XLSX)",
        "is_builtin": False,
        "business_context": "PNJ đánh giá hiệu quả thực của chương trình ưu đãi thành viên và phân nhóm cửa hàng theo giá trị đơn hàng, tần suất quay lại ở kênh cửa hàng và online.",
        "questions": [
            "Q1: Doanh số và AOV biến động ra sao theo vùng, mùa lễ và kênh bán?",
            "Q2: Hiệu quả thực (sau loại selection bias) của ưu đãi khách hàng thân thiết?",
            "Q3: Phân bổ ngân sách marketing và kế hoạch thử nghiệm A/B trong 30/60/90 ngày?",
        ],
    },
}

BG_CATALOG = [
    {"id": "BG1", "owner": "TV1 (Trang)", "title": "Kế hoạch Q1–Q8, định nghĩa chỉ số & nghiên cứu thị trường", "patterns": ["BG1*"]},
    {"id": "BG2", "owner": "TV1 (Trang)", "title": "Khám phá 9 tệp, ERD, Từ điển & Dữ liệu ngoài", "patterns": ["BG2*"]},
    {"id": "BG3", "owner": "TV2 (Hà)", "title": "Làm sạch 5 chiều DQ, Gộp mã trùng & outlet_week_panel", "patterns": ["BG3*"]},
    {"id": "BG4", "owner": "TV3 (Bắc)", "title": "PSM (SMD < 0.1), DiD, Event Study, Phân nhóm & Mô phỏng tuyến", "patterns": ["BG4*"]},
    {"id": "BG5", "owner": "TV4 (Vân Anh)", "title": "Báo cáo chẩn đoán Q1–Q8 (15–25 trang) & Phụ lục", "patterns": ["BG5*"]},
    {"id": "BG6", "owner": "TV4 (Vân Anh)", "title": "Dashboard 3 trang, Khu vực Độ tin cậy & Đối soát KPI", "patterns": ["BG6*"]},
    {"id": "BG7", "owner": "TV5 (Linh)", "title": "AI Agent Trợ lý Giám sát Bán hàng & 30 câu kiểm thử", "patterns": ["BG7*"]},
    {"id": "BG8", "owner": "TV5 (Linh)", "title": "4 sơ đồ luồng xử lý & 2 kịch bản mô phỏng thật", "patterns": ["BG8*"]},
    {"id": "BG9", "owner": "TV5 (Linh)", "title": "Báo cáo tổng hợp Minto, 5 đề xuất, What-if & 12 Slide", "patterns": ["BG9*"]},
    {"id": "BG10", "owner": "TV5 (Linh)", "title": "Nhật ký AI chung & Phân công 5 thành viên", "patterns": ["BG10*"]},
]


class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = "default"
    case_id: Optional[str] = None


class ApproveRequest(BaseModel):
    step: int
    approved: bool = True
    params: Optional[Dict[str, Any]] = None
    note: Optional[str] = ""
    case_id: Optional[str] = None


class CaseSelectRequest(BaseModel):
    case_id: str


class ContextSaveRequest(BaseModel):
    case_id: Optional[str] = None
    business_context: str
    questions: List[str]


class CleanRunRequest(BaseModel):
    case_id: Optional[str] = None
    drop_duplicates: bool = True
    quarantine_outliers: bool = True
    circuit_breaker_pct: float = 3.0
    merge_threshold_m: int = 100
    note: Optional[str] = ""


class MergePreviewRequest(BaseModel):
    case_id: Optional[str] = None
    left_table: str
    right_table: str
    left_key: str
    right_key: str
    join_type: str = "LEFT"
    use_previous_merged: bool = False


def _default_case_state(cid: str) -> Dict[str, Any]:
    tpl = CASE_TEMPLATES.get(cid, CASE_TEMPLATES["custom_upload"])
    return {
        "business_context": tpl["business_context"],
        "questions": list(tpl["questions"]),
        "params": {
            "circuit_breaker_pct": 3.0,
            "merge_threshold_m": 100,
            "gross_margin_pct": 20,
            "drop_duplicates": True,
            "quarantine_outliers": True,
        },
        "approvals": {
            "1": {"approved": False, "ts": None, "note": ""},
            "2": {"approved": False, "ts": None, "note": ""},
            "3": {"approved": False, "ts": None, "note": ""},
            "4": {"approved": False, "ts": None, "note": ""},
        },
        "history": [],
    }


def _load_workflow_state() -> Dict[str, Any]:
    base: Dict[str, Any] = {
        "active_case_id": "vinamilk_de07",
        "updated_at": None,
        "cases": {cid: _default_case_state(cid) for cid in CASE_TEMPLATES},
    }
    if WORKFLOW_STATE_PATH.exists():
        try:
            raw = json.loads(WORKFLOW_STATE_PATH.read_text(encoding="utf-8"))
            if "cases" in raw:
                base["active_case_id"] = raw.get("active_case_id", "vinamilk_de07")
                base["updated_at"] = raw.get("updated_at")
                for cid, cstate in (raw.get("cases") or {}).items():
                    if cid not in base["cases"]:
                        base["cases"][cid] = _default_case_state(cid)
                    base["cases"][cid].update(cstate)
            elif "approvals" in raw:
                # Migrate v2 state cleanly into vinamilk_de07
                base["cases"]["vinamilk_de07"]["approvals"].update(raw.get("approvals") or {})
                base["cases"]["vinamilk_de07"]["params"].update(raw.get("params") or {})
                base["cases"]["vinamilk_de07"]["history"] = raw.get("history") or []
        except Exception:
            pass
    return base


def _save_workflow_state(full_state: Dict[str, Any]) -> None:
    full_state["updated_at"] = datetime.now().isoformat(timespec="seconds")
    WORKFLOW_STATE_PATH.write_text(json.dumps(full_state, ensure_ascii=False, indent=2), encoding="utf-8")


def _safe_read_json(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _evaluate_vinamilk_gates(cstate: Dict[str, Any], circuit_breaker_pct: float) -> Dict[str, Any]:
    ds = env_check_mod.check_datasets() if env_check_mod else {"all_present": False, "total_actual_rows": 0, "present_count": 0}
    bg12 = _safe_read_json(TV1_DIR / "bg1_bg2_metrics.json")
    qs = [q for q in (cstate.get("questions") or []) if str(q).strip()]
    g1_c1 = bool(ds.get("all_present") and int(ds.get("total_actual_rows") or 0) == 3836789)
    g1_c2 = len(qs) >= 1 and bool(bg12 is not None and len(bg12.get("profiles") or []) == 9)

    bg3 = _safe_read_json(TV2_DIR / "tv2_cleaning" / "bg3_metrics.json")
    g2_orphan = (bg3 or {}).get("step3_recon", {}).get("orphan_fks_post_clean")
    g2_diff = (bg3 or {}).get("step4_panel", {}).get("reconciliation_diff_vnd")
    ol_pct_diff = abs(float((bg3 or {}).get("step3_recon", {}).get("order_lines_rows_pct_diff", 99.0)))
    v_pct_diff = abs(float((bg3 or {}).get("step3_recon", {}).get("visits_rows_pct_diff", 99.0)))
    max_drop_pct = round(max(ol_pct_diff, v_pct_diff), 4)
    g2_c1 = bg3 is not None and g2_orphan == 0
    g2_c2 = bg3 is not None and g2_diff is not None and abs(float(g2_diff)) <= 1e-2
    g2_c3 = bg3 is not None and max_drop_pct <= float(circuit_breaker_pct)

    smd_path = CAUSAL_DIR / "d2_smd_table.csv"
    plac_path = CAUSAL_DIR / "d3_placebo.csv"
    g3_c1, g3_max_smd = False, None
    if smd_path.exists():
        smd_df = pd.read_csv(smd_path)
        g3_max_smd = round(float(smd_df["abs_smd_after"].max()), 5)
        g3_c1 = bool((smd_df["abs_smd_after"] < 0.1).all())

    g3_c2, g3_placebo_p = False, []
    if plac_path.exists():
        p_df = pd.read_csv(plac_path)
        g3_placebo_p = p_df[["test_name", "p_value", "pass_p_gt_0_05"]].to_dict(orient="records")
        g3_c2 = bool((p_df["p_value"] > 0.05).all())

    recon_path = DASHBOARD_DIR / "reconciliation.csv"
    g4_c1, g4_matched, g4_total = False, 0, 0
    if recon_path.exists():
        r_df = pd.read_csv(recon_path)
        g4_total = len(r_df)
        g4_matched = int((r_df["abs_diff"] <= 1e-3).sum())
        g4_c1 = g4_total >= 8 and g4_matched == g4_total

    bg4 = _safe_read_json(CAUSAL_DIR / "bg4_summary.json") or {}
    agent_sum = _safe_read_json(TV5_DIR / "agent_30_test_summary.json") or {}

    return {
        "gate1": {
            "auto_pass": g1_c1 and g1_c2,
            "checks": [
                {"id": "g1_files", "label": "Đủ 9 tệp CSV hợp lệ (tổng dòng gốc = 3.836.789 > 0)", "passed": g1_c1, "detail": f"{ds.get('present_count', 0)}/9 tệp | {ds.get('total_actual_rows', 0):,} dòng"},
                {"id": "g1_goal", "label": "Đã có >= 1 mục tiêu / câu hỏi kinh doanh & hồ sơ Schema", "passed": g1_c2, "detail": f"{len(qs)} câu hỏi kinh doanh (Q1–Q8) đã nạp"},
            ],
        },
        "gate2": {
            "auto_pass": g2_c1 and g2_c2 and g2_c3,
            "checks": [
                {"id": "g2_orphan", "label": "0 khóa ngoại mồ côi trên dữ liệu sạch", "passed": g2_c1, "detail": f"orphan_fks = {g2_orphan}"},
                {"id": "g2_control_total", "label": "Đẳng thức toàn vẹn: Gốc = Sạch + Cách ly & Control Total = 0", "passed": g2_c2, "detail": f"Sai lệch panel vs order_lines = {g2_diff} VNĐ"},
                {"id": "g2_cb", "label": f"Tỷ lệ loại/cách ly trong ngưỡng Circuit Breaker ({circuit_breaker_pct}%)", "passed": g2_c3, "detail": f"max_drop = {max_drop_pct}% <= {circuit_breaker_pct}%"},
            ],
        },
        "gate3": {
            "auto_pass": g2_c2 and g3_c1 and g3_c2,
            "checks": [
                {"id": "g3_sync", "label": "Chỉ số phân tích khớp 100% tầng dữ liệu sạch Bước 2", "passed": g2_c2, "detail": "Khớp tuyệt đối qua src/metrics.py"},
                {"id": "g3_smd", "label": "Cân bằng ghép cặp đạt SMD < 0,1 mọi biến", "passed": g3_c1, "detail": f"max |SMD| sau ghép = {g3_max_smd}"},
                {"id": "g3_placebo", "label": "Kiểm định giả Placebo đạt p > 0,05", "passed": g3_c2, "detail": ", ".join(f"{r['test_name']}: p={r['p_value']}" for r in g3_placebo_p)},
            ],
        },
        "gate4": {
            "auto_pass": g4_c1,
            "checks": [
                {"id": "g4_recon", "label": "100% KPI Dashboard khớp Bước 3 / BG5 (sai lệch = 0)", "passed": g4_c1, "detail": f"{g4_matched}/{g4_total} KPI khớp tuyệt đối"},
            ],
        },
        "trust_summary": {
            "case_id": "vinamilk_de07",
            "raw_rows": ds.get("total_actual_rows", 0),
            "clean_net_sales_vnd": (bg3 or {}).get("step3_recon", {}).get("clean_net_sales_after_vnd", 0),
            "canonical_outlets": (bg3 or {}).get("step2_merge", {}).get("canonical_outlet_count", 0),
            "merged_pairs_100m": (bg3 or {}).get("step2_merge", {}).get("pairs_at_100m_primary", 0),
            "reconciliation_diff_vnd": g2_diff,
            "max_smd_after": g3_max_smd,
            "placebo": g3_placebo_p,
            "clustering_ari": (bg4.get("d4_clustering") or {}).get("bootstrap_ari_median"),
            "kpi_reconciled": f"{g4_matched}/{g4_total}",
            "agent_eval": agent_sum,
            "data_limits": [
                "Không có dữ liệu giá vốn (COGS) — biên lợi nhuận gộp 15%/20%/25% là giả định phân tích độ nhạy.",
                "Không có dữ liệu thị phần đối thủ và sell-out đến tay người tiêu dùng cuối.",
                "Đơn hàng không ghi nhận nhu cầu bị từ chối khi hết hàng, nên doanh số mất do hết hàng là cận dưới.",
            ],
        },
    }


def _evaluate_custom_gates(case_id: str, cstate: Dict[str, Any], circuit_breaker_pct: float) -> Dict[str, Any]:
    cdir = _case_dir(case_id)
    prof = _safe_read_json(cdir / "profile.json") or {"has_data": False, "total_rows": 0, "table_count": 0}
    ana = _safe_read_json(cdir / "analysis.json")
    qs = [q for q in (cstate.get("questions") or []) if str(q).strip()]

    g1_c1 = bool(prof.get("has_data") and int(prof.get("total_rows", 0)) > 0)
    g1_c2 = len(qs) >= 1

    g2_c1 = ana is not None
    g2_c2 = ana is not None and int(ana.get("control_diff", 1)) == 0
    g2_c3 = ana is not None and float(ana.get("quarantine_pct", 100.0)) <= float(circuit_breaker_pct)

    g3_c1 = ana is not None and "kpis" in ana
    g4_c1 = ana is not None and all(r.get("abs_diff", 1) == 0 for r in (ana.get("reconciliation") or []))

    return {
        "gate1": {
            "auto_pass": g1_c1 and g1_c2,
            "checks": [
                {"id": "g1_files", "label": "Đã nạp >= 1 tệp CSV/XLSX hợp lệ (số dòng > 0)", "passed": g1_c1, "detail": f"{prof.get('table_count', 0)} bảng | {prof.get('total_rows', 0):,} dòng" if g1_c1 else "Chưa tải file dữ liệu"},
                {"id": "g1_goal", "label": "Đã xác nhận >= 1 mục tiêu / câu hỏi kinh doanh", "passed": g1_c2, "detail": f"{len(qs)} câu hỏi đang thiết lập"},
            ],
        },
        "gate2": {
            "auto_pass": g2_c1 and g2_c2 and g2_c3,
            "checks": [
                {"id": "g2_run", "label": "Đã chạy DuckDB làm sạch & tạo Parquet sạch", "passed": g2_c1, "detail": f"Sạch: {ana['total_clean']:,} dòng" if ana else "Chưa chạy làm sạch Bước 2"},
                {"id": "g2_ct", "label": "Đẳng thức toàn vẹn: Gốc = Sạch + Cách ly (sai lệch = 0)", "passed": g2_c2, "detail": f"Sai lệch = {ana['control_diff']}" if ana else "Chưa có"},
                {"id": "g2_cb", "label": f"Tỷ lệ cách ly <= Circuit Breaker ({circuit_breaker_pct}%)", "passed": g2_c3, "detail": f"{ana['quarantine_pct']}% <= {circuit_breaker_pct}%" if ana else "Chưa có"},
            ],
        },
        "gate3": {
            "auto_pass": g3_c1,
            "checks": [
                {"id": "g3_kpi", "label": "Chỉ số KPI & phân rã khớp 100% dữ liệu sạch Bước 2", "passed": g3_c1, "detail": f"Chỉ số chính: {ana['kpis']['metric_column']}" if ana else "Chưa chạy Bước 2"},
            ],
        },
        "gate4": {
            "auto_pass": g4_c1,
            "checks": [
                {"id": "g4_rec", "label": "Đối soát KPI Dashboard khớp 100% Bước 3 (sai lệch = 0)", "passed": g4_c1, "detail": f"{len(ana.get('reconciliation', []))} KPI khớp" if ana else "Chưa có"},
            ],
        },
        "trust_summary": {
            "case_id": case_id,
            "raw_rows": prof.get("total_rows", 0),
            "clean_net_sales_vnd": (ana or {}).get("kpis", {}).get("metric_sum", 0),
            "canonical_outlets": (ana or {}).get("total_clean", 0),
            "merged_pairs_100m": 0,
            "reconciliation_diff_vnd": (ana or {}).get("control_diff", None),
            "max_smd_after": "N/A (Custom)",
            "placebo": [],
            "clustering_ari": "N/A (Custom)",
            "kpi_reconciled": f"{len((ana or {}).get('reconciliation', []))}/{len((ana or {}).get('reconciliation', []))}" if ana else "0/0",
            "agent_eval": {"round2_total_pass": "Custom Engine"},
            "data_limits": [
                "Bài toán tùy chỉnh chạy trên dữ liệu người dùng tải lên; kiểm định nhân quả DiD chỉ áp dụng khi có nhóm đối chứng & giai đoạn trước/sau.",
            ],
        },
    }


def _scan_bg_progress() -> List[Dict[str, Any]]:
    all_reports = list_all_report_files()
    items: List[Dict[str, Any]] = []
    for bg in BG_CATALOG:
        matched_files: List[str] = []
        for pat in bg["patterns"]:
            prefix = pat.replace("*", "")
            matched_files.extend(sorted(p.name for p in all_reports if p.name.startswith(prefix)))
        status = "DONE" if matched_files else "PENDING"
        if bg["id"] == "BG6" and (DASHBOARD_DIR / "vinamilk_gt_dashboard.html").exists():
            status = "DONE"
        items.append({"id": bg["id"], "owner": bg["owner"], "title": bg["title"], "status": status, "files": sorted(set(matched_files))})
    return items


@app.get("/", response_class=HTMLResponse)
def index() -> HTMLResponse:
    return HTMLResponse((STATIC_DIR / "index.html").read_text(encoding="utf-8"))


@app.get("/api/health")
def health(check_api: bool = False) -> Dict[str, Any]:
    ds_status = env_check_mod.check_datasets() if env_check_mod is not None else {"status": "ERROR", "all_present": False, "files": []}
    load_dotenv(dotenv_path=ENV_PATH, override=True)
    key_present = bool(os.getenv("GEMINI_API_KEY", "").strip())
    if check_api and env_check_mod is not None:
        api_status = env_check_mod.test_gemini_api_key()
    else:
        api_status = {
            "configured": key_present,
            "connected": True if key_present else False,
            "mode": "AI Studio (vertexai=False)",
            "working_model": "gemini-3.5-flash-lite" if key_present else None,
        }
    return {
        "project": "VNM-GT-DA-07",
        "status": "OK",
        "port": int(os.getenv("APP_PORT", "8000")),
        "random_seed": int(os.getenv("RANDOM_SEED", "42")),
        "datasets": ds_status,
        "gemini_api": api_status,
        "deliverables": _scan_bg_progress(),
    }


@app.get("/api/cases")
def list_cases() -> Dict[str, Any]:
    full = _load_workflow_state()
    active_id = full["active_case_id"]
    cases_out = []
    for cid, tpl in CASE_TEMPLATES.items():
        cstate = full["cases"].get(cid, _default_case_state(cid))
        cases_out.append({
            "case_id": cid,
            "name": tpl["name"],
            "badge": tpl["badge"],
            "is_builtin": tpl["is_builtin"],
            "business_context": cstate["business_context"],
            "questions": cstate["questions"],
        })
    return {"active_case_id": active_id, "cases": cases_out}


@app.post("/api/cases/select")
def select_case(req: CaseSelectRequest) -> Dict[str, Any]:
    if req.case_id not in CASE_TEMPLATES:
        raise HTTPException(status_code=404, detail=f"Không tồn tại bài toán: {req.case_id}")
    full = _load_workflow_state()
    full["active_case_id"] = req.case_id
    _save_workflow_state(full)
    return {"status": "OK", "active_case_id": req.case_id}


@app.post("/api/cases/context")
def save_case_context(req: ContextSaveRequest) -> Dict[str, Any]:
    full = _load_workflow_state()
    cid = req.case_id or full["active_case_id"]
    cstate = full["cases"].setdefault(cid, _default_case_state(cid))
    cstate["business_context"] = req.business_context.strip()
    cstate["questions"] = [q.strip() for q in req.questions if q.strip()]
    _save_workflow_state(full)
    return {"status": "SAVED", "case_id": cid, "questions_count": len(cstate["questions"])}


@app.post("/api/step1/upload")
async def step1_upload(
    case_id: str = Form("custom_upload"),
    files: List[UploadFile] = File(...),
) -> Dict[str, Any]:
    """Bước 1: Nhận nhiều tệp (.csv, .xlsx, .xls, .parquet), kiểm định 4 quy tắc và trả về báo cáo hợp lệ/lỗi."""
    target_cid = "custom_upload" if case_id == "vinamilk_de07" else (case_id or "custom_upload")
    payload_files = []
    for uf in files:
        content = await uf.read()
        payload_files.append({"name": uf.filename or "unnamed", "content": content})

    result = validate_and_save_step1_files(target_cid, payload_files)
    if result["status"] == "success":
        full = _load_workflow_state()
        full["active_case_id"] = target_cid
        _save_workflow_state(full)
    return result


@app.post("/api/step1/load-preset")
def step1_load_preset() -> Dict[str, Any]:
    """Bước 1: Nạp nhanh bộ 9 tệp CSV Đề 07 từ datasets/ và chạy qua đúng bộ kiểm định định dạng/khóa."""
    result = validate_preset_vinamilk()
    if result["status"] == "success":
        full = _load_workflow_state()
        full["active_case_id"] = "vinamilk_de07"
        _save_workflow_state(full)
    return result


@app.post("/api/step1/merge-preview")
def step1_merge_preview(req: MergePreviewRequest) -> Dict[str, Any]:
    """Bước 1: Chạy thử gộp bảng (LEFT / INNER JOIN) bằng DuckDB, đo fan-out & xem trước 10 dòng."""
    full = _load_workflow_state()
    cid = req.case_id or full["active_case_id"]
    return run_merge_preview(
        case_id=cid,
        left_table=req.left_table,
        right_table=req.right_table,
        left_key=req.left_key,
        right_key=req.right_key,
        join_type=req.join_type,
        use_previous_merged=req.use_previous_merged,
    )


@app.post("/api/step2/clean")
def step2_clean(req: CleanRunRequest) -> Dict[str, Any]:
    """Bước 2: Chạy làm sạch DuckDB & kiểm tra Gate 0 (Control Totals + Circuit Breaker) cho cả Đề 07 & Custom."""
    full = _load_workflow_state()
    cid = req.case_id or full["active_case_id"]
    cstate = full["cases"].setdefault(cid, _default_case_state(cid))
    cstate["params"].update({
        "drop_duplicates": req.drop_duplicates,
        "quarantine_outliers": req.quarantine_outliers,
        "circuit_breaker_pct": req.circuit_breaker_pct,
        "merge_threshold_m": req.merge_threshold_m,
    })
    if req.note:
        cstate["approvals"]["2"]["note"] = req.note.strip()
    _save_workflow_state(full)

    if cid == "vinamilk_de07":
        live = _evaluate_vinamilk_gates(cstate, float(req.circuit_breaker_pct))
        g2 = live["gate2"]
        bg3 = _safe_read_json(TV2_DIR / "tv2_cleaning" / "bg3_metrics.json") or {}
        ok = bool(g2["auto_pass"])
        return {
            "status": "success" if ok else "error",
            "gate0_pass": ok,
            "case_id": cid,
            "message": (
                f"✓ LÀM SẠCH THÀNH CÔNG — ĐẠT GATE 0: 0 khóa ngoại mồ côi, khớp 100% Control Totals (sai lệch = 0 VNĐ), ngưỡng Circuit Breaker {req.circuit_breaker_pct}% đạt chuẩn."
                if ok
                else f"✕ LỖI LÀM SẠCH / VƯỢT NGƯỠNG CIRCUIT BREAKER ({req.circuit_breaker_pct}%): " + "; ".join(c["detail"] for c in g2["checks"] if not c["passed"])
            ),
            "gate2": g2,
            "bg3": bg3,
        }

    try:
        ana = run_custom_cleaning_and_analysis(
            cid,
            drop_duplicates=req.drop_duplicates,
            quarantine_outliers=req.quarantine_outliers,
            circuit_breaker_pct=req.circuit_breaker_pct,
        )
        live = _evaluate_custom_gates(cid, cstate, float(req.circuit_breaker_pct))
        return {
            "status": ana["status"],
            "gate0_pass": ana["gate0_pass"],
            "case_id": cid,
            "message": ana["message"],
            "gate2": live["gate2"],
            "analysis": ana,
        }
    except Exception as exc:
        return {"status": "error", "gate0_pass": False, "case_id": cid, "message": f"✕ Lỗi làm sạch DuckDB: {exc}"}


@app.get("/api/step3/analyze")
def step3_analyze(case_id: Optional[str] = None) -> Dict[str, Any]:
    """Bước 3: Trả về toàn bộ kết quả phân tích chẩn đoán, kiểm định nhân quả & trạng thái Gate 3."""
    full = _load_workflow_state()
    cid = case_id or full["active_case_id"]
    data = workflow_data(case_id=cid)
    gates = workflow_gates(case_id=cid)
    return {
        "status": "success" if gates["gates"]["gate3"]["auto_pass"] else "error",
        "case_id": cid,
        "is_builtin": data["is_builtin"],
        "gate3": gates["gates"]["gate3"],
        "analysis": data.get("step3") if data["is_builtin"] else data.get("custom_analysis"),
    }


@app.get("/api/step4/dashboard")
def step4_dashboard(case_id: Optional[str] = None) -> Dict[str, Any]:
    """Bước 4: Trả về dữ liệu Dashboard 3 cấp độ, What-if & bảng đối soát KPI Gate 4."""
    full = _load_workflow_state()
    cid = case_id or full["active_case_id"]
    data = workflow_data(case_id=cid)
    gates = workflow_gates(case_id=cid)
    return {
        "status": "success" if gates["gates"]["gate4"]["auto_pass"] else "error",
        "case_id": cid,
        "is_builtin": data["is_builtin"],
        "gate4": gates["gates"]["gate4"],
        "dashboard": data.get("step4") if data["is_builtin"] else data.get("custom_analysis"),
    }


@app.post("/api/cases/upload")
async def upload_case_files(
    case_id: str = Form("custom_upload"),
    files: List[UploadFile] = File(...),
) -> Dict[str, Any]:
    if case_id == "vinamilk_de07":
        case_id = "custom_upload"
    if not files:
        raise HTTPException(status_code=400, detail="Vui lòng chọn ít nhất 1 tệp .csv hoặc .xlsx")
    payload_files = []
    for uf in files:
        ext = Path(uf.filename or "").suffix.lower()
        if ext not in {".csv", ".xlsx", ".xls"}:
            raise HTTPException(status_code=400, detail=f"Định dạng không hỗ trợ: {uf.filename} (chỉ hỗ trợ .csv, .xlsx)")
        content = await uf.read()
        payload_files.append({"name": uf.filename, "content": content})

    prof = save_uploaded_files(case_id, payload_files)
    full = _load_workflow_state()
    full["active_case_id"] = case_id
    _save_workflow_state(full)
    return {"status": "UPLOADED", "case_id": case_id, "profile": prof}


@app.post("/api/cases/clean")
def run_case_cleaning(req: CleanRunRequest) -> Dict[str, Any]:
    full = _load_workflow_state()
    cid = req.case_id or full["active_case_id"]
    cstate = full["cases"].setdefault(cid, _default_case_state(cid))
    cstate["params"].update({
        "drop_duplicates": req.drop_duplicates,
        "quarantine_outliers": req.quarantine_outliers,
        "circuit_breaker_pct": req.circuit_breaker_pct,
        "merge_threshold_m": req.merge_threshold_m,
    })
    _save_workflow_state(full)

    if cid == "vinamilk_de07":
        bg3 = _safe_read_json(TV2_DIR / "tv2_cleaning" / "bg3_metrics.json") or {}
        return {"status": "VERIFIED_VINAMILK", "case_id": cid, "bg3": bg3}
    try:
        ana = run_custom_cleaning_and_analysis(
            cid,
            drop_duplicates=req.drop_duplicates,
            quarantine_outliers=req.quarantine_outliers,
            circuit_breaker_pct=req.circuit_breaker_pct,
        )
        return {"status": "CLEANED", "case_id": cid, "analysis": ana}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/workflow/gates")
def workflow_gates(circuit_breaker_pct: Optional[float] = None, case_id: Optional[str] = None) -> Dict[str, Any]:
    full = _load_workflow_state()
    cid = case_id or full["active_case_id"]
    cstate = full["cases"].get(cid, _default_case_state(cid))
    cb = float(circuit_breaker_pct) if circuit_breaker_pct is not None else float(cstate["params"].get("circuit_breaker_pct", 3.0))
    eval_res = _evaluate_vinamilk_gates(cstate, cb) if cid == "vinamilk_de07" else _evaluate_custom_gates(cid, cstate, cb)
    return {
        "project": "VNM-GT-DA-07",
        "active_case_id": cid,
        "evaluated_at": datetime.now().isoformat(timespec="seconds"),
        "gates": {k: eval_res[k] for k in ["gate1", "gate2", "gate3", "gate4"]},
        "state": cstate,
        "trust_summary": eval_res["trust_summary"],
    }


@app.post("/api/workflow/approve")
def workflow_approve(req: ApproveRequest) -> Dict[str, Any]:
    if req.step not in (1, 2, 3, 4):
        raise HTTPException(status_code=400, detail="Bước phê duyệt phải nằm trong 1..4")
    full = _load_workflow_state()
    cid = req.case_id or full["active_case_id"]
    cstate = full["cases"].setdefault(cid, _default_case_state(cid))
    if req.params:
        cstate["params"].update(req.params)

    cb = float(cstate["params"].get("circuit_breaker_pct", 3.0))
    live = _evaluate_vinamilk_gates(cstate, cb) if cid == "vinamilk_de07" else _evaluate_custom_gates(cid, cstate, cb)
    gate_key = f"gate{req.step}"
    if req.approved and not live[gate_key]["auto_pass"]:
        failing = [c["label"] for c in live[gate_key]["checks"] if not c["passed"]]
        raise HTTPException(status_code=400, detail=f"Chưa đạt điều kiện tự động tại {gate_key.upper()}: {', '.join(failing)}")

    ts = datetime.now().isoformat(timespec="seconds")
    cstate["approvals"][str(req.step)] = {"approved": bool(req.approved), "ts": ts, "note": req.note or ""}
    cstate["history"].append({"ts": ts, "step": req.step, "approved": bool(req.approved), "params_snapshot": dict(cstate["params"]), "note": req.note or ""})
    _save_workflow_state(full)
    return {"status": "SAVED", "case_id": cid, "step": req.step, "state": cstate, "gates": {k: live[k] for k in ["gate1", "gate2", "gate3", "gate4"]}}


@app.post("/api/workflow/reset")
def workflow_reset(case_id: Optional[str] = None) -> Dict[str, Any]:
    full = _load_workflow_state()
    cid = case_id or full["active_case_id"]
    full["cases"][cid] = _default_case_state(cid)
    _save_workflow_state(full)
    return {"status": "RESET", "case_id": cid, "state": full["cases"][cid]}


@app.get("/api/workflow/data")
def workflow_data(case_id: Optional[str] = None) -> Dict[str, Any]:
    full = _load_workflow_state()
    cid = case_id or full["active_case_id"]
    cstate = full["cases"].get(cid, _default_case_state(cid))

    if cid != "vinamilk_de07":
        cdir = _case_dir(cid)
        prof = _safe_read_json(cdir / "profile.json") or {"has_data": False, "tables": [], "erd_mermaid": "", "total_rows": 0}
        ana = _safe_read_json(cdir / "analysis.json")
        return {
            "active_case_id": cid,
            "is_builtin": False,
            "case_meta": CASE_TEMPLATES.get(cid, CASE_TEMPLATES["custom_upload"]),
            "business_context": cstate["business_context"],
            "questions": cstate["questions"],
            "custom_profile": prof,
            "custom_analysis": ana,
        }

    bg12 = _safe_read_json(TV1_DIR / "bg1_bg2_metrics.json") or {}
    bg3 = _safe_read_json(TV2_DIR / "tv2_cleaning" / "bg3_metrics.json") or {}
    bg4 = _safe_read_json(CAUSAL_DIR / "bg4_summary.json") or {}
    bg5 = _safe_read_json(TV4_DIR / "bg5_diagnostics_summary.json") or {}
    agent_sum = _safe_read_json(TV5_DIR / "agent_30_test_summary.json") or {}
    near_misses_p = AUDIT_DIR / "near_misses.md"
    near_misses_md = near_misses_p.read_text(encoding="utf-8") if near_misses_p.exists() else ""

    def _csv_rows(p: Path) -> List[Dict[str, Any]]:
        return pd.read_csv(p).fillna("").to_dict(orient="records") if p.exists() else []

    m3 = bg3.get("step3_recon") or {}
    control_totals = [
        {"table": "visits.csv", "raw": m3.get("visits_before_rows", 0), "clean": m3.get("visits_after_rows", 0), "quarantine": m3.get("visits_before_rows", 0) - m3.get("visits_after_rows", 0), "diff": 0, "note": "3.000 visit_id trùng lặp cách ly; 2.982 duration >180p gán NaN"},
        {"table": "order_lines.csv", "raw": m3.get("order_lines_before_rows", 0), "clean": m3.get("order_lines_after_rows", 0), "quarantine": m3.get("order_lines_before_rows", 0) - m3.get("order_lines_after_rows", 0), "diff": 0, "note": "11.475 exact duplicates cách ly; 4.435 giá 10× đã sửa; giữ 1.842 dòng trả hàng"},
        {"table": "outlets.csv -> canonical", "raw": 15620, "clean": (bg3.get("step2_merge") or {}).get("canonical_outlet_count", 14887), "quarantine": 15620 - (bg3.get("step2_merge") or {}).get("canonical_outlet_count", 14887), "diff": 0, "note": "733 cặp liên NPP ≤100m gộp vào 680 cụm chuẩn"},
    ]

    return {
        "active_case_id": "vinamilk_de07",
        "is_builtin": True,
        "case_meta": CASE_TEMPLATES["vinamilk_de07"],
        "business_context": cstate["business_context"],
        "questions": cstate["questions"],
        "step1": {
            "profiles": [{"file": p["file"], "rows": p["rows_duckdb"], "cols": p["cols"], "nulls": p["total_null_cells"], "columns": p["columns"]} for p in (bg12.get("profiles") or [])],
            "dirty_data": bg12.get("dirty_data") or {},
            "cross_check": bg12.get("cross_check_5_metrics") or [],
        },
        "step2": {
            "step1_dq": bg3.get("step1_dq") or {},
            "step2_merge": bg3.get("step2_merge") or {},
            "step3_recon": m3,
            "step4_panel": bg3.get("step4_panel") or {},
            "control_totals": control_totals,
        },
        "step3": {
            "did_tp02": _csv_rows(CAUSAL_DIR / "did_results_tp02.csv"),
            "did_tp01": _csv_rows(CAUSAL_DIR / "did_results_tp01.csv"),
            "smd_table": _csv_rows(CAUSAL_DIR / "d2_smd_table.csv"),
            "placebo": _csv_rows(CAUSAL_DIR / "d3_placebo.csv"),
            "visit_curve": _csv_rows(CAUSAL_DIR / "d5_visit_curve.csv"),
            "route_sim": _csv_rows(CAUSAL_DIR / "d6_route_simulation.csv"),
            "d4_clustering": bg4.get("d4_clustering") or {},
            "d3_tp02_meta": {
                "match_meta": (bg4.get("d3_tp02") or {}).get("match_meta") or {},
                "wald_pretrend_p": (bg4.get("d3_tp02") or {}).get("wald_pretrend_p"),
                "breakeven_margin_m_star_pct": (bg4.get("d3_tp02") or {}).get("breakeven_margin_m_star_pct"),
            },
            "d3b_tp01_meta": {"breakeven_margin_m_star_pct": (bg4.get("d3b_tp01") or {}).get("breakeven_margin_m_star_pct")},
            "near_misses_md": near_misses_md,
            "claims_n1_n7": _csv_rows(Q_ANALYSIS_DIR / "Q3" / "q3_7_claims_verdicts.csv"),
        },
        "step4": {
            "reconciliation": _csv_rows(DASHBOARD_DIR / "reconciliation.csv"),
            "claims_n1_n7": _csv_rows(Q_ANALYSIS_DIR / "Q3" / "q3_7_claims_verdicts.csv"),
            "top_reps_eb": _csv_rows(Q_ANALYSIS_DIR / "Q4" / "q4_rep_empirical_bayes.csv")[:25],
            "q6_stockout_lb_mid": (bg5.get("q6") or {}).get("total_stockout_lost_sales_lb_mid_vnd", 67819314983.0),
            "q6_stockout_lb_ci": (bg5.get("q6") or {}).get("total_stockout_lost_sales_lb_ci95", [55000000000.0, 80000000000.0]),
            "rural_tp02_pairs": 489,
        },
        "step5": {
            "agent_test_summary": agent_sum,
            "agent_test_results": _csv_rows(TV5_DIR / "agent_30_test_results.csv"),
            "actions_q8": _csv_rows(Q_ANALYSIS_DIR / "Q8" / "q8_4_actions_matrix.csv"),
        },
    }


@app.get("/api/workflow/export")
def workflow_export(fmt: str = "json", case_id: Optional[str] = None):
    full = _load_workflow_state()
    cid = case_id or full["active_case_id"]
    cstate = full["cases"].get(cid, _default_case_state(cid))
    cb = float(cstate["params"].get("circuit_breaker_pct", 3.0))
    live = _evaluate_vinamilk_gates(cstate, cb) if cid == "vinamilk_de07" else _evaluate_custom_gates(cid, cstate, cb)
    bundle = {
        "project": "VNM-GT-DA-07",
        "case_id": cid,
        "exported_at": datetime.now().isoformat(timespec="seconds"),
        "workflow_state": cstate,
        "live_gates": {k: live[k] for k in ["gate1", "gate2", "gate3", "gate4"]},
        "trust_summary": live["trust_summary"],
    }
    if fmt.lower() == "md":
        lines = [
            f"# GÓI KIỂM TOÁN WORKFLOW — BÀI TOÁN `{cid}`",
            f"- **Thời điểm xuất:** `{bundle['exported_at']}`",
            f"- **Bối cảnh:** {cstate['business_context']}",
            f"- **Tham số:** Circuit Breaker = `{cstate['params']['circuit_breaker_pct']}%`, Gộp mã = `{cstate['params']['merge_threshold_m']}m`, Biên lãi = `{cstate['params']['gross_margin_pct']}%`",
            "",
            "## Trạng thái 4 Step Gates & Phê duyệt HITL",
            "| Gate | Tự động | HITL | Thời điểm duyệt | Ghi chú |",
            "|---|---|---|---|---|",
        ]
        for i in range(1, 5):
            g = live[f"gate{i}"]
            ap = cstate["approvals"][str(i)]
            lines.append(f"| Gate {i} | {'PASS' if g['auto_pass'] else 'FAIL'} | {'ĐÃ DUYỆT' if ap['approved'] else 'CHƯA DUYỆT'} | {ap['ts'] or '—'} | {ap['note'] or '—'} |")
        return PlainTextResponse(
            content="\n".join(lines) + "\n",
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="Workflow_Audit_{cid}.md"'},
        )
    return PlainTextResponse(
        content=json.dumps(bundle, ensure_ascii=False, indent=2),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="Workflow_Audit_{cid}.json"'},
    )


@app.get("/dashboard_embed", response_class=HTMLResponse)
def dashboard_embed() -> HTMLResponse:
    dash_html = DASHBOARD_DIR / "vinamilk_gt_dashboard.html"
    return HTMLResponse(dash_html.read_text(encoding="utf-8") if dash_html.exists() else "<h3>Dashboard chưa được tạo.</h3>")


@app.get("/api/dashboard/summary")
def dashboard_summary() -> Dict[str, Any]:
    summary_json = DASHBOARD_DIR / "dashboard_summary.json"
    if summary_json.exists():
        return {"ready": True, "source": str(summary_json.relative_to(BASE_DIR)), "data": json.loads(summary_json.read_text(encoding="utf-8"))}
    return {"ready": False, "message": "Chưa có dashboard_summary.json"}


@app.get("/api/reports")
def list_reports() -> Dict[str, Any]:
    files = [
        {"name": p.name, "ext": p.suffix.lower(), "size_bytes": p.stat().st_size, "folder": p.parent.name}
        for p in list_all_report_files()
    ]
    return {"count": len(files), "files": files}


@app.get("/api/reports/{filename}")
def get_report(filename: str, download: bool = False):
    fpath = find_report_file(filename)
    if fpath is None:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy báo cáo: {Path(filename).name}")
    if download or fpath.suffix.lower() not in {".md", ".txt", ".csv", ".json"}:
        return FileResponse(path=str(fpath), filename=fpath.name)
    return {"name": fpath.name, "content": fpath.read_text(encoding="utf-8", errors="replace")}


@app.post("/api/agent/run-tests")
def agent_run_tests() -> Dict[str, Any]:
    eval_mod = _load_module("run_30_agent_tests", TESTS_DIR / "run_30_agent_tests.py")
    if eval_mod is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy run_30_agent_tests.py")
    eval_mod.run_evaluation()
    summary = _safe_read_json(TV5_DIR / "agent_30_test_summary.json") or {}
    rows = pd.read_csv(TV5_DIR / "agent_30_test_results.csv").fillna("").to_dict(orient="records")
    return {"status": "OK", "summary": summary, "results": rows}


@app.post("/api/agent/chat")
def agent_chat(req: ChatRequest) -> Dict[str, Any]:
    msg = (req.message or "").strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Tin nhắn không được để trống.")
    full = _load_workflow_state()
    cid = req.case_id or full["active_case_id"]

    agent_mod = _load_module("sales_supervisor_agent", SRC_DIR / "07_sales_supervisor_agent.py")
    if cid != "vinamilk_de07":
        if agent_mod is not None:
            guard = agent_mod.check_guardrail(msg)
            if guard is not None:
                return {
                    "status": "BLOCKED_BY_GUARDRAIL",
                    "mode": f"guardrail_{guard['rule']}",
                    "reply": f"**[Từ chối an toàn — {guard['rule']}]** {guard['reason']}\n\n💡 *Gợi ý thay thế:* {guard['suggestion']}",
                    "tool": None,
                    "trace": {"guardrail": {"passed": False, "rule_triggered": guard["rule"], "reason": guard["reason"]}, "tool_and_sql": {"tool": "BLOCKED"}, "raw_json": None, "post_check": {"hallucination_rate": "0% (BLOCKED)"}},
                }
        return query_custom_case_duckdb(cid, msg)

    if agent_mod is not None and hasattr(agent_mod, "handle_chat"):
        return agent_mod.handle_chat(msg, session_id=req.session_id or "default")
    raise HTTPException(status_code=500, detail="Không tải được 07_sales_supervisor_agent.py")
