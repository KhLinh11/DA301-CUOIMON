"""
Điểm khởi chạy gọn cho Web Application Localhost (http://localhost:8000).
Cách chạy:
  - .venv/bin/uvicorn run_server:app --host 127.0.0.1 --port 8000
  - hoặc: .venv/bin/python3 run_server.py
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
SRC_DIR = ROOT_DIR / "05_Ma_Nguon_Va_Kiem_Thu" / "src"
WEB_MAIN = ROOT_DIR / "04_Web_App_Localhost_Va_GitHub" / "main.py"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

_spec = importlib.util.spec_from_file_location("vnm_webapp_main", str(WEB_MAIN))
assert _spec is not None and _spec.loader is not None
_mod = importlib.util.module_from_spec(_spec)
sys.modules["vnm_webapp_main"] = _mod
_spec.loader.exec_module(_mod)

app = _mod.app

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
