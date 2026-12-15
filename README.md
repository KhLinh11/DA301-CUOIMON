# DA301 — Dự án Cuối Môn `VNM-GT-DA-07`
### **"Đến đúng cửa hàng, đúng lúc, đúng chương trình"** — Khối Bán hàng Kênh Truyền thống (Vinamilk, 2024–2025)

[![GitHub Pages Ready](https://img.shields.io/badge/GitHub%20Pages-index.html%20Ready-8F60BF)](./index.html)
[![DuckDB Deterministic](https://img.shields.io/badge/Engine-100%25%20DuckDB%20%2B%20Python-079DD9)](./05_Ma_Nguon_Va_Kiem_Thu/src/)
[![Hallucination Rate](https://img.shields.io/badge/AI%20Agent-30%2F30%20PASS%20%7C%200%25%20Hallucination-16803C)](./02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_G_H_TV5_BG7_BG8_BG9_BG10/BG7_Thiet_Ke_Va_Kiem_Thu_Agent.md)

---

## 1. Cấu trúc Thư mục theo Nhiệm vụ Đề bài (5 Nhóm Chính)

```text
DA301-CUOIMON/
├── index.html                                ← Cổng Web tĩnh GitHub Pages (Trang Bìa 3D + Dashboard 3 Trang + 10 Báo cáo BG1–BG10 + Biểu đồ + Kiểm toán)
├── README.md                                 ← Tài liệu tổng quan dự án & hướng dẫn chạy
├── run_server.py                             ← Điểm khởi chạy Web App Localhost (http://localhost:8000)
├── requirements.txt                          ← Danh sách thư viện Python
├── .gitignore                                ← Bảo vệ .env & loại trừ file dữ liệu >100MB khi đẩy lên GitHub
│
├── 01_De_Bai_Va_Du_Lieu_Goc/                 ← [NHIỆM VỤ 0] Đề bài gốc & 9 tệp CSV nguồn (3.836.789 dòng)
│   ├── DA301_De07_Vinamilk_Ho_so_yeu_cau_du_an.docx
│   ├── proposal_extracted.md
│   ├── PROJECT_BRIEF.md
│   └── datasets/                             ← 9 tệp CSV gốc (xem README_DATA_SOURCE.md để tải từ Google Drive)
│
├── 02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/       ← [10 SẢN PHẨM BÀN GIAO THEO BẢNG 15 ĐỀ BÀI]
│   ├── Hang_Muc_A_B_TV1_BG1_BG2/             ← TV1 (Trang): BG1 Kế hoạch, BG2 Khám phá & ERD, profiling 9 tệp
│   ├── Hang_Muc_C_TV2_BG3_Lam_Sach/          ← TV2 (Hà): BG3 Báo cáo 5 chiều DQ, gộp mã trùng, data_clean/ (12 Parquet)
│   ├── Hang_Muc_D_TV3_BG4_Nhan_Qua/          ← TV3 (Bắc): BG4 Báo cáo PSM+DiD+Placebo+Phân nhóm, causal_results/, charts_bg4/
│   ├── Hang_Muc_E_F_TV4_BG5_BG6_Dashboard/   ← TV4 (Vân Anh): BG5 (.md/.docx), BG6 (.md/.docx), Dashboard 3 trang offline, Q1–Q8, 6 biểu đồ 300 DPI
│   └── Hang_Muc_G_H_TV5_BG7_BG8_BG9_BG10/    ← TV5 (Linh): BG7 AI Agent + 30 câu kiểm thử, BG8 4 sơ đồ, BG9 Báo cáo Minto (.md/.docx), BG10 Nhật ký AI
│
├── 03_Outputs_Va_Kiem_Toan/                  ← [OUTPUTS DÙNG CHUNG & KIỂM TOÁN]
│   ├── audit/                                ← gate0_report.md, verification_log.md, near_misses.md, ai_usage_log.md, cross_check_TV3.md, final_qa_TV4.md
│   ├── base_tables/                          ← Bảng tổng hợp nền dùng chung
│   └── findings_register.csv                 ← Sổ truy vết phát hiện F-Q1..F-Q8
│
├── 04_Web_App_Localhost_Va_GitHub/           ← [WEB APP LOCALHOST & STATIC ASSETS]
│   ├── main.py                               ← FastAPI Backend (Workflow 5 Bước + Upload/Merge DuckDB + AI Agent Gemini)
│   └── static/                               ← index.html (Localhost), app.js, hero_3d.jpg
│
└── 05_Ma_Nguon_Va_Kiem_Thu/                  ← [MÃ NGUỒN PYTHON SANDBOX & PYTEST]
    ├── src/                                  ← paths.py, 00..08 scripts, metrics.py, generic_case_engine.py
    └── tests/                                ← test_metrics.py, test_dashboard_numbers.py, run_30_agent_tests.py
```

---

## 2. Danh mục 10 Sản phẩm Bàn giao (`BG1–BG10`)

| Mã | Hạng mục | Thành viên | Sản phẩm bàn giao chính | Thư mục lưu trữ |
|---|---|---|---|---|
| **BG1** | A | TV1 (Trang) | Kế hoạch phân tích Q1–Q8, định nghĩa chỉ số, nghiên cứu thị trường | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_A_B_TV1_BG1_BG2/` |
| **BG2** | B | TV1 (Trang) | Hồ sơ 9 tệp CSV, ERD Mermaid, Từ điển dữ liệu & dữ liệu ngoại sinh | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_A_B_TV1_BG1_BG2/` |
| **BG3** | C | TV2 (Hà) | Báo cáo chất lượng 5 chiều DQ, gộp 733 cặp trùng mã, 12 Parquet sạch | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_C_TV2_BG3_Lam_Sach/` |
| **BG4** | D | TV3 (Bắc) | PSM (`SMD < 0,1`), DiD, Placebo (`p > 0,05`), Phân nhóm (`ARI = 0,977`), Tối ưu tuyến | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_D_TV3_BG4_Nhan_Qua/` |
| **BG5** | E | TV4 (Vân Anh) | Báo cáo chẩn đoán Q1–Q8 & 7 nhận định Mục 3 (`.md` + `.docx`) | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_E_F_TV4_BG5_BG6_Dashboard/` |
| **BG6** | F | TV4 (Vân Anh) | Dashboard 3 trang offline (`vinamilk_gt_dashboard.html`) & đối soát 10/10 KPI | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_E_F_TV4_BG5_BG6_Dashboard/` |
| **BG7** | G | TV5 (Linh) | AI Agent 3 lớp chống bịa số & Bộ 30 câu kiểm thử (`30/30 PASS`, `0%` Hallucination) | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_G_H_TV5_BG7_BG8_BG9_BG10/` |
| **BG8** | H | TV5 (Linh) | Bộ 4 sơ đồ luồng xử lý (Mermaid) & 2 kịch bản mô phỏng dữ liệu thật | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_G_H_TV5_BG7_BG8_BG9_BG10/` |
| **BG9** | H | TV5 (Linh) | Báo cáo tổng hợp Minto Pyramid + 5 đề xuất + What-if + 12 Slide (`.md` + `.docx`) | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_G_H_TV5_BG7_BG8_BG9_BG10/` |
| **BG10** | Tất cả | TV5 (Linh) | Nhật ký sử dụng AI chung 5 thành viên & Bảng phân công đóng góp | `02_Ban_Giao_Theo_Hang_Muc_BG1_BG10/Hang_Muc_G_H_TV5_BG7_BG8_BG9_BG10/` |

---

## 3. Hướng dẫn Xuất bản lên GitHub & Bật GitHub Pages (`index.html`)

1. **Đẩy mã nguồn lên GitHub** (`.gitignore` đã tự động loại trừ `.env`, `.venv/`, và các file dữ liệu > 100 MB nên dung lượng repo chỉ ~17 MB):
   ```bash
   git init
   git add .
   git commit -m "DA301 VNM-GT-DA-07: Complete 5-task structure, BG1-BG10 & GitHub Pages portal"
   git branch -M main
   git remote add origin <URL_REPO_CUA_BAN>
   git push -u origin main
   ```
2. **Bật GitHub Pages:** Vào **Settings → Pages → Source: Deploy from a branch → Branch: `main`, Folder: `/ (root)` → Save**.
3. Sau 1–2 phút, truy cập URL GitHub Pages để xem ngay **Trang Bìa 3D + Dashboard 3 Trang tương tác + Trình đọc 10 Báo cáo BG1–BG10 + Biểu đồ 300 DPI + Kiểm toán 30 câu Agent** từ tệp [`index.html`](./index.html).

---

## 4. Hướng dẫn Chạy Bản Đầy Đủ trên Localhost (`http://localhost:8000`)

Để dùng đầy đủ tính năng **Upload/Merge đa bảng bằng DuckDB**, **Workflow 5 Bước có phê duyệt HITL** và **Chat trực tiếp với AI Agent (Gemini API)**:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Tạo tệp .env chứa GEMINI_API_KEY của bạn (tuyệt đối không đẩy .env lên Git)
echo "GEMINI_API_KEY=<YOUR_KEY>" > .env

# Khởi chạy ứng dụng web
uvicorn run_server:app --host 127.0.0.1 --port 8000
```

Chạy kiểm thử tự động KPI & đối soát Dashboard:
```bash
pytest 05_Ma_Nguon_Va_Kiem_Thu/tests/test_metrics.py 05_Ma_Nguon_Va_Kiem_Thu/tests/test_dashboard_numbers.py -v
```
