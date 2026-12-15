# Localhost Web Application — `VNM-GT-DA-07` (DATA-TO-DECISION AI)

Gói tổng hợp đầy đủ **các tệp cần thiết của ứng dụng Web Localhost (`http://localhost:8000`)** đã lọc sạch dữ liệu nặng (>100 MB) và khóa bí mật (`.env`) để tải thẳng lên GitHub.

## Thành phần trong gói
1. **Khởi chạy & Cấu hình:** `run_server.py`, `requirements.txt`, `.env.example`, `.gitignore`, `index.html` (GitHub Pages).
2. **Giao diện & Backend FastAPI (`04_Web_App_Localhost_Va_GitHub/`):** `main.py`, `static/index.html`, `static/app.js`, `static/hero_3d.jpg`.
3. **Động cơ DuckDB, AI Agent & Kiểm thử (`05_Ma_Nguon_Va_Kiem_Thu/`):** `paths.py`, `00_env_and_data_check.py`, `generic_case_engine.py`, `07_sales_supervisor_agent.py`, `metrics.py`, `tests/`.
4. **Dữ liệu nhẹ, Dashboard 3 Trang, Biểu đồ 300 DPI & 10 Báo cáo BG1–BG10 (`01_`–`03_`):** Tổng dung lượng ~10 MB, chạy được ngay giao diện 5 bước, Upload/Merge CSV/XLSX mới, Dashboard BG6, đọc BG1–BG10 và kiểm toán KPI.

## Cách chạy trên máy bất kỳ sau khi tải từ GitHub
```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Tạo file .env từ mẫu và điền GEMINI_API_KEY của bạn
cp .env.example .env

# Khởi chạy Web Localhost tại http://localhost:8000
uvicorn run_server:app --host 127.0.0.1 --port 8000
```
*(Tùy chọn: để chạy truy vấn trực tiếp trên 9 bảng gốc 3,84 triệu dòng của Đề 07 Vinamilk, tải 9 tệp CSV theo link trong `01_De_Bai_Va_Du_Lieu_Goc/datasets/README_DATA_SOURCE.md`.)*
