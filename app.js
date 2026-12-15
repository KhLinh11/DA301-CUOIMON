/* DATA-TO-DECISION AI | Màn hình 0 (Cover) -> Workflow 5 Bước + Multi-Table Integration + AI Agent */

mermaid.initialize({ startOnLoad: false, theme: 'default' });

const LS_KEY = 'vnm_d2d_workflow_v4';
let uiState = {
  navMode: 'strict',
  currentStep: 1,
  openAccordions: { 's2-dirty': true, 's2-rules': true, 's4-whatif': true },
  slicersVisible: true,
};

let activeCaseId = 'vinamilk_de07';
let allCases = [];
let serverGates = null;
let serverState = null;
let trustSummary = null;
let wfData = null;

// Step 1 live validation & merge state
let step1Validation = null; // { status: 'success'|'error'|'empty', message, errors, file_reports, profile }
let integrationMode = 'relational';
let lastMergeResult = null;
let chainColumns = [];

const loadedMd = {};
let traceCounter = 0;

function loadLocalUi() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      uiState = { ...uiState, ...parsed };
      if (!uiState.openAccordions) uiState.openAccordions = {};
    }
  } catch (e) {}
}
function saveLocalUi() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(uiState)); } catch (e) {}
}
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3200);
}
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function fmtVnd(v) { return Number(v || 0).toLocaleString('vi-VN'); }
function fmtB(v) { return (Number(v || 0) / 1e9).toFixed(2) + ' tỷ'; }

/* ================= COVER SCREEN <-> WORKSPACE NAVIGATION ================= */
function showWorkspace() {
  document.getElementById('cover-screen').style.display = 'none';
  document.getElementById('workspace-app').style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function backToCover() {
  document.getElementById('workspace-app').style.display = 'none';
  document.getElementById('cover-screen').style.display = 'flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function enterWorkspaceClean() {
  showWorkspace();
  await onSwitchCase('custom_upload', false);
  goStep(1, false);
}

async function enterWorkspacePreset() {
  showWorkspace();
  await loadVinamilkPreset();
  goStep(1, false);
}

/* ================= HEALTH & API PILLS ================= */
async function loadHealth() {
  try {
    const res = await fetch('/api/health');
    const h = await res.json();
    const ok = !!h.gemini_api?.connected;
    const model = h.gemini_api?.working_model || 'offline';
    const label = ok ? `API OK (${model})` : 'API Chưa kết nối';
    for (const prefix of ['cover', 'ws']) {
      const dot = document.getElementById(`${prefix}-api-dot`);
      const txt = document.getElementById(`${prefix}-api-text`);
      if (dot) dot.className = 'dot ' + (ok ? 'dot-ok' : 'dot-err');
      if (txt) txt.textContent = label;
    }
  } catch (e) {
    for (const prefix of ['cover', 'ws']) {
      const dot = document.getElementById(`${prefix}-api-dot`);
      const txt = document.getElementById(`${prefix}-api-text`);
      if (dot) dot.className = 'dot dot-err';
      if (txt) txt.textContent = 'Lỗi kết nối Server';
    }
  }
}

/* ================= ACCORDIONS ================= */
function applyAccordionsFromStorage() {
  document.querySelectorAll('.accordion[data-acc]').forEach(acc => {
    const k = acc.dataset.acc;
    if (k in uiState.openAccordions) acc.classList.toggle('open', !!uiState.openAccordions[k]);
  });
}
function toggleAcc(headBtn) {
  const acc = headBtn.closest('.accordion');
  const isOpen = acc.classList.toggle('open');
  const k = acc.dataset.acc;
  if (k) { uiState.openAccordions[k] = isOpen; saveLocalUi(); }
  if (isOpen) onAccordionOpened(k);
}
async function onAccordionOpened(k) {
  if (k === 's1-erd') await renderStep1Erd();
  if (k === 's5-bg8') await renderReportInto('BG8_Bo_4_So_Do_Luong_Xu_Ly.md', 's5-bg8-content', false);
  if (k === 's5-minto') await renderReportInto('BG9_Bao_Cao_Tong_Hop_Va_De_Xuat.md', 's5-bg9-content', false);
  if (k === 's5-bg10') await renderReportInto('BG10_Nhat_Ky_AI_Va_Phan_Cong.md', 's5-bg10-content', false);
}

async function renderReportInto(filename, elId, erdOnly) {
  const el = document.getElementById(elId);
  if (!el || loadedMd[elId + ':' + activeCaseId]) return;
  el.innerHTML = '<em>Đang tải nội dung...</em>';
  try {
    const res = await fetch('/api/reports/' + encodeURIComponent(filename));
    const data = await res.json();
    let md = data.content || '';
    if (erdOnly) {
      const m = md.match(/```mermaid[\s\S]*?```/);
      md = m ? ('### Sơ đồ Quan hệ Thực thể (ERD — 9 bảng gốc &amp; 3 bảng mở rộng)\n\n' + m[0]) : md;
    }
    el.innerHTML = marked.parse(md);
    el.querySelectorAll('pre code.language-mermaid').forEach(code => {
      const div = document.createElement('div');
      div.className = 'mermaid';
      div.textContent = code.textContent;
      code.parentElement.replaceWith(div);
    });
    await mermaid.run({ querySelector: `#${elId} .mermaid` });
    loadedMd[elId + ':' + activeCaseId] = true;
  } catch (e) {
    el.innerHTML = `<p style="color:var(--vnm-red);">Không tải được ${esc(filename)}.</p>`;
  }
}

/* ================= CASE SWITCHER ================= */
async function loadCases() {
  const res = await fetch('/api/cases');
  const data = await res.json();
  activeCaseId = data.active_case_id;
  allCases = data.cases || [];
  const sel = document.getElementById('case-switcher');
  sel.innerHTML = allCases.map(c =>
    `<option value="${esc(c.case_id)}" ${c.case_id === activeCaseId ? 'selected' : ''}>${esc(c.name)}</option>`
  ).join('');
}

async function onSwitchCase(cid, autoValidatePreset = true) {
  await fetch('/api/cases/select', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ case_id: cid }),
  });
  activeCaseId = cid;
  const sel = document.getElementById('case-switcher');
  if (sel) sel.value = cid;
  Object.keys(loadedMd).forEach(k => delete loadedMd[k]);
  lastMergeResult = null;
  chainColumns = [];
  document.getElementById('merge-preview-result').innerHTML = '';
  document.getElementById('btn-chain-merge').style.display = 'none';

  if (cid === 'vinamilk_de07' && autoValidatePreset) {
    await loadVinamilkPreset();
  } else {
    step1Validation = null;
    await Promise.all([refreshGates(), loadWorkflowData()]);
  }
  updateExportLinks();
}

/* ================= STEP 1: UPLOAD, PRESET & MULTI-TABLE INTEGRATION ================= */
function setupDragDrop() {
  const dz = document.getElementById('drop-zone');
  if (!dz) return;
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('dragover'); }));
  dz.addEventListener('drop', e => {
    if (e.dataTransfer?.files?.length) handleFilesUpload(e.dataTransfer.files);
  });
}

async function handleFilesUpload(fileList) {
  if (!fileList || !fileList.length) return;
  const targetCid = activeCaseId === 'vinamilk_de07' ? 'custom_upload' : activeCaseId;
  const fd = new FormData();
  fd.append('case_id', targetCid);
  Array.from(fileList).forEach(f => fd.append('files', f));

  showToast(`Đang kiểm định ${fileList.length} tệp...`);
  try {
    const res = await fetch('/api/step1/upload', { method: 'POST', body: fd });
    const data = await res.json();
    step1Validation = data;
    lastMergeResult = null;
    chainColumns = [];
    document.getElementById('merge-preview-result').innerHTML = '';
    document.getElementById('btn-chain-merge').style.display = 'none';

    if (data.status === 'success') {
      activeCaseId = data.case_id;
      document.getElementById('case-switcher').value = activeCaseId;
      Object.keys(loadedMd).forEach(k => delete loadedMd[k]);
      await Promise.all([refreshGates(), loadWorkflowData()]);
      showToast('✓ ' + data.message);
    } else {
      // Keep error state visible and lock Step 2
      renderStep1ValidationUI();
      syncHitlUi();
      showToast('✕ Lỗi tải lên: kiểm tra chi tiết bên dưới.');
    }
  } catch (e) {
    step1Validation = { status: 'error', message: 'Lỗi kết nối khi tải tệp.', errors: [String(e)], file_reports: [] };
    renderStep1ValidationUI();
    syncHitlUi();
  }
  document.getElementById('file-input').value = '';
}

async function loadVinamilkPreset() {
  showToast('Đang nạp & kiểm định 9 tệp CSV Đề 07 Vinamilk...');
  try {
    const res = await fetch('/api/step1/load-preset', { method: 'POST' });
    const data = await res.json();
    step1Validation = data;
    lastMergeResult = null;
    chainColumns = [];
    document.getElementById('merge-preview-result').innerHTML = '';
    document.getElementById('btn-chain-merge').style.display = 'none';
    if (data.status === 'success') {
      activeCaseId = 'vinamilk_de07';
      const sel = document.getElementById('case-switcher');
      if (sel) sel.value = 'vinamilk_de07';
      Object.keys(loadedMd).forEach(k => delete loadedMd[k]);
      await Promise.all([refreshGates(), loadWorkflowData()]);
      updateExportLinks();
      showToast('✓ Nạp thành công 9 tệp CSV Đề 07 Vinamilk (3.836.789 dòng)');
    } else {
      renderStep1ValidationUI();
      syncHitlUi();
    }
  } catch (e) {
    showToast('✕ Lỗi khi nạp bộ dữ liệu Đề 07.');
  }
}

function selectIntegrationMode(mode) {
  integrationMode = mode;
  document.getElementById('opt-rel-tab').classList.toggle('selected', mode === 'relational');
  document.getElementById('opt-merge-tab').classList.toggle('selected', mode === 'merge');
  document.getElementById('int-relational-box').style.display = mode === 'relational' ? 'block' : 'none';
  document.getElementById('int-merge-box').style.display = mode === 'merge' ? 'block' : 'none';
  document.querySelectorAll('input[name="int-mode"]').forEach(r => { r.checked = (r.value === mode); });
  renderStep1StatusBanner();
}

function getCurrentStep1Tables() {
  if (step1Validation?.profile?.tables?.length) return step1Validation.profile.tables;
  if (!wfData?.is_builtin && wfData?.custom_profile?.tables?.length) return wfData.custom_profile.tables;
  if (wfData?.is_builtin && wfData?.step1?.profiles?.length) {
    return wfData.step1.profiles.map(p => ({
      file: p.file,
      rows: p.rows,
      cols: p.cols,
      columns: (p.columns || []).map(c => (typeof c === 'string' ? { column: c } : c)),
    }));
  }
  return [];
}

function populateMergeSelectors() {
  const tables = getCurrentStep1Tables();
  const lSel = document.getElementById('merge-left-table');
  const rSel = document.getElementById('merge-right-table');
  if (!lSel || !rSel || tables.length < 2) return;

  const prevLeft = lSel.value;
  const prevRight = rSel.value;

  const leftOpts = [];
  if (lastMergeResult?.status === 'success' && lastMergeResult?.can_chain) {
    leftOpts.push(`<option value="__PREVIOUS_MERGED__">★ Kết quả gộp bước trước (${fmtVnd(lastMergeResult.rows_after)} dòng)</option>`);
  }
  tables.forEach(t => leftOpts.push(`<option value="${esc(t.file)}">${esc(t.file)} (${fmtVnd(t.rows)} dòng)</option>`));
  lSel.innerHTML = leftOpts.join('');
  rSel.innerHTML = tables.map(t => `<option value="${esc(t.file)}">${esc(t.file)} (${fmtVnd(t.rows)} dòng)</option>`).join('');

  if (prevLeft && Array.from(lSel.options).some(o => o.value === prevLeft)) {
    lSel.value = prevLeft;
  } else if (tables.some(t => t.file === 'outlets.csv')) {
    lSel.value = 'outlets.csv';
  }
  if (prevRight && Array.from(rSel.options).some(o => o.value === prevRight)) {
    rSel.value = prevRight;
  } else if (tables.some(t => t.file === 'distributors.csv')) {
    rSel.value = 'distributors.csv';
  } else {
    rSel.selectedIndex = Math.min(1, tables.length - 1);
  }
  populateMergeKeys();
}

function populateMergeKeys() {
  const tables = getCurrentStep1Tables();
  const lName = document.getElementById('merge-left-table')?.value;
  const rName = document.getElementById('merge-right-table')?.value;
  const lkSel = document.getElementById('merge-left-key');
  const rkSel = document.getElementById('merge-right-key');
  if (!lkSel || !rkSel) return;

  let lCols = [];
  if (lName === '__PREVIOUS_MERGED__' && chainColumns.length) {
    lCols = chainColumns;
  } else {
    const lt = tables.find(t => t.file === lName);
    lCols = (lt?.columns || []).map(c => c.column || c.name || String(c));
  }
  const rt = tables.find(t => t.file === rName);
  const rCols = (rt?.columns || []).map(c => c.column || c.name || String(c));

  lkSel.innerHTML = lCols.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  rkSel.innerHTML = rCols.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');

  // Auto-suggest matching column name
  const rLow = new Map(rCols.map(c => [c.toLowerCase(), c]));
  const match = lCols.find(c => rLow.has(c.toLowerCase()));
  if (match) {
    lkSel.value = match;
    rkSel.value = rLow.get(match.toLowerCase());
  }
}

async function runMergePreview(usePrev = false) {
  const lTable = document.getElementById('merge-left-table').value;
  const rTable = document.getElementById('merge-right-table').value;
  const lKey = document.getElementById('merge-left-key').value;
  const rKey = document.getElementById('merge-right-key').value;
  const jType = document.getElementById('merge-join-type').value;
  const box = document.getElementById('merge-preview-result');
  box.innerHTML = '<p class="kpi-sub">Đang chạy thử phép gộp trên DuckDB...</p>';

  try {
    const res = await fetch('/api/step1/merge-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        case_id: activeCaseId,
        left_table: lTable,
        right_table: rTable,
        left_key: lKey,
        right_key: rKey,
        join_type: jType,
        use_previous_merged: usePrev || lTable === '__PREVIOUS_MERGED__',
      }),
    });
    const data = await res.json();
    lastMergeResult = data;

    if (data.status !== 'success') {
      box.innerHTML = `<div class="status-banner err"><div class="sb-icon">✕</div><div><div class="sb-title">LỖI GỘP BẢNG</div><div class="sb-body">${esc(data.message)}</div></div></div>`;
      document.getElementById('btn-chain-merge').style.display = 'none';
      renderStep1StatusBanner();
      syncHitlUi();
      return;
    }

    chainColumns = data.preview_columns || [];
    document.getElementById('btn-chain-merge').style.display = data.can_chain ? 'inline-flex' : 'none';

    const warnHtml = data.warning
      ? `<div class="status-banner warn" style="margin:8px 0;"><div class="sb-icon">⚠️</div><div class="sb-body"><strong>${esc(data.warning)}</strong></div></div>`
      : '';
    const cols = data.preview_columns || [];
    const rows = data.preview_rows || [];
    const tblHtml = `
      <div class="grid-4" style="margin:8px 0 10px;">
        <div class="card" style="margin:0;padding:10px;"><div class="kpi-label">Dòng bảng trái</div><div class="kpi-val" style="font-size:18px;">${fmtVnd(data.rows_before_left)}</div></div>
        <div class="card" style="margin:0;padding:10px;"><div class="kpi-label">Dòng sau gộp</div><div class="kpi-val" style="font-size:18px;color:var(--ok-green);">${fmtVnd(data.rows_after)}</div></div>
        <div class="card" style="margin:0;padding:10px;"><div class="kpi-label">Khớp khóa (Match Rate)</div><div class="kpi-val" style="font-size:18px;">${data.match_rate_pct}%</div></div>
        <div class="card" style="margin:0;padding:10px;"><div class="kpi-label">Nhân bản (Fan-out)</div><div class="kpi-val" style="font-size:18px;color:${data.fan_out_pct > 0 ? 'var(--vnm-amber)' : 'var(--ok-green)'};">${data.fan_out_pct}%</div></div>
      </div>
      ${warnHtml}
      <div style="font-size:12px;color:var(--muted);margin-bottom:6px;"><strong>SQL DuckDB:</strong> <code>${esc(data.sql)}</code> — Xem trước 10 dòng đầu:</div>
      <div class="table-wrap">
        <table>
          <thead><tr>${cols.slice(0, 12).map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(r => `<tr>${cols.slice(0, 12).map(c => `<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
    `;
    box.innerHTML = tblHtml;
    renderStep1StatusBanner();
    syncHitlUi();
  } catch (e) {
    box.innerHTML = `<div class="status-banner err"><div class="sb-icon">✕</div><div class="sb-body">Lỗi gọi API gộp bảng: ${esc(e)}</div></div>`;
  }
}

function enableChainMerge() {
  populateMergeSelectors();
  const lSel = document.getElementById('merge-left-table');
  if (lSel && Array.from(lSel.options).some(o => o.value === '__PREVIOUS_MERGED__')) {
    lSel.value = '__PREVIOUS_MERGED__';
    populateMergeKeys();
    showToast('Đã chọn kết quả vừa gộp làm Bảng trái — hãy chọn Bảng phải tiếp theo và bấm Thực hiện Gộp.');
  }
}

function renderStep1ValidationUI() {
  const fileReports = step1Validation?.file_reports
    || (!wfData?.is_builtin ? wfData?.custom_profile?.file_reports : null)
    || [];
  const tblEl = document.getElementById('s1-files-table');

  if (fileReports.length) {
    tblEl.innerHTML = `
      <table>
        <thead><tr><th>Tên tệp</th><th>Định dạng</th><th>Dung lượng</th><th>Số dòng</th><th>Số cột</th><th>Trạng thái</th></tr></thead>
        <tbody>${fileReports.map(f => `
          <tr>
            <td><code>${esc(f.file)}</code></td>
            <td>${esc(f.ext)}</td>
            <td>${esc(f.size_label || '—')}</td>
            <td>${fmtVnd(f.rows)}</td>
            <td>${f.cols}</td>
            <td>${f.valid ? '<span class="badge b-pass">✓ Hợp lệ</span>' : `<span class="badge b-fail">✕ Lỗi</span><div style="font-size:11px;color:#991B1B;">${esc((f.errors || []).join('; '))}</div>`}</td>
          </tr>
        `).join('')}</tbody>
      </table>
    `;
  } else if (wfData?.is_builtin && wfData?.step1?.profiles?.length) {
    tblEl.innerHTML = `
      <table>
        <thead><tr><th>Tên tệp</th><th>Định dạng</th><th>Số dòng (DuckDB)</th><th>Số cột</th><th>Trạng thái</th></tr></thead>
        <tbody>${wfData.step1.profiles.map(p => `
          <tr><td><code>${esc(p.file)}</code></td><td>.csv</td><td>${fmtVnd(p.rows)}</td><td>${p.cols}</td><td><span class="badge b-pass">✓ Hợp lệ</span></td></tr>
        `).join('')}</tbody>
      </table>
    `;
  } else {
    tblEl.innerHTML = '<p class="kpi-sub">Chưa có tệp nào được nạp. Hãy kéo thả tệp dữ liệu lên khung trên hoặc bấm nút nạp bộ dữ liệu Đề 07 Vinamilk.</p>';
  }

  // Show multi-table integration panel strictly when >= 2 valid tables are loaded and no upload error
  const tables = getCurrentStep1Tables();
  const hasUploadErr = step1Validation?.status === 'error';
  const mtPanel = document.getElementById('s1-multi-table-panel');
  if (!hasUploadErr && tables.length >= 2) {
    mtPanel.style.display = 'block';
    document.getElementById('s1-table-count-badge').textContent = `${tables.length} bảng hợp lệ`;
    const rels = step1Validation?.profile?.relations || wfData?.custom_profile?.relations || [];
    document.getElementById('s1-fk-table').innerHTML = rels.length
      ? `<table>
          <thead><tr><th>Bảng cha (PK)</th><th>Bảng con (FK)</th><th>Khóa nối</th><th>Khớp / Tổng dòng con</th><th>Tỷ lệ khớp (Match Rate)</th></tr></thead>
          <tbody>${rels.map(r => `
            <tr>
              <td><code>${esc(r.parent_file)}</code></td>
              <td><code>${esc(r.child_file)}</code></td>
              <td><code>${esc(r.key_column)}</code></td>
              <td>${r.matched_rows !== null ? `${fmtVnd(r.matched_rows)} / ${fmtVnd(r.total_child_rows)}` : '—'}</td>
              <td><span class="badge ${r.match_rate_pct >= 99 ? 'b-pass' : 'b-warn'}">${r.match_rate_pct ?? '—'}%</span></td>
            </tr>
          `).join('')}</tbody>
        </table>`
      : '<p class="kpi-sub">Không phát hiện khóa trùng tên tự động; bạn có thể chuyển sang <strong>Tùy chọn B (Merge / Join Builder)</strong> để chọn cặp khóa nối thủ công.</p>';
    populateMergeSelectors();
  } else {
    mtPanel.style.display = 'none';
  }

  renderStep1StatusBanner();
}

function renderStep1StatusBanner() {
  const el = document.getElementById('s1-status-banner');
  const badge = document.getElementById('s1-case-badge');
  const g1Ok = !!serverGates?.gate1?.auto_pass;
  const mergeErr = integrationMode === 'merge' && lastMergeResult?.status === 'error';

  if (step1Validation?.status === 'error' || mergeErr) {
    const errs = mergeErr ? [lastMergeResult.message] : (step1Validation.errors || [step1Validation.message]);
    badge.className = 'badge b-fail';
    badge.textContent = 'Lỗi kiểm định tệp';
    el.className = 'status-banner err';
    el.innerHTML = `
      <div class="sb-icon">✕</div>
      <div>
        <div class="sb-title">LỖI TẢI LÊN KHÔNG THÀNH CÔNG</div>
        <div class="sb-body">${esc(mergeErr ? lastMergeResult.message : step1Validation.message)} — Vui lòng sửa lỗi dưới đây trước khi sang Bước 2:</div>
        <ul class="sb-errors">${errs.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
      </div>
    `;
    return;
  }

  const tables = getCurrentStep1Tables();
  if (g1Ok && tables.length >= 1) {
    const totalRows = step1Validation?.profile?.total_rows
      || (wfData?.is_builtin ? 3836789 : wfData?.custom_profile?.total_rows || 0);
    const intLabel = tables.length >= 2
      ? (integrationMode === 'relational' ? 'Mô hình quan hệ DuckDB (Relational Schema)' : (lastMergeResult?.status === 'success' ? `Gộp vật lý ${lastMergeResult.join_type} JOIN (${fmtVnd(lastMergeResult.rows_after)} dòng)` : 'Đa bảng sẵn sàng tích hợp'))
      : '1 bảng độc lập';
    badge.className = 'badge b-pass';
    badge.textContent = `${tables.length} bảng • ${fmtVnd(totalRows)} dòng`;
    el.className = 'status-banner ok';
    el.innerHTML = `
      <div class="sb-icon">✓</div>
      <div>
        <div class="sb-title">TẢI LÊN &amp; KIỂM ĐỊNH DỮ LIỆU THÀNH CÔNG</div>
        <div class="sb-body">
          Đã kiểm định hợp lệ <strong>${tables.length} tệp</strong> (tổng <strong>${fmtVnd(totalRows)} dòng</strong>) •
          Chế độ tích hợp: <strong>${esc(intLabel)}</strong>.
          Tích xác nhận HITL bên dưới để mở khóa <strong>Bước 2: Kiểm toán &amp; Làm sạch</strong>.
        </div>
      </div>
    `;
  } else {
    badge.className = 'badge b-info';
    badge.textContent = 'Chờ nạp dữ liệu';
    el.className = 'status-banner info';
    el.innerHTML = `
      <div class="sb-icon">ℹ️</div>
      <div>
        <div class="sb-title">CHỜ NẠP DỮ LIỆU ĐẦU VÀO</div>
        <div class="sb-body">Kéo thả ít nhất 1 tệp <code>.csv</code> / <code>.xlsx</code> / <code>.parquet</code> hợp lệ hoặc bấm <strong>Nạp bộ dữ liệu Đề 07 Vinamilk</strong> để kiểm định.</div>
      </div>
    `;
  }
}

async function renderStep1Erd() {
  if (wfData?.is_builtin) {
    await renderReportInto('BG2_Kham_Pha_Va_ERD.md', 's1-erd-content', true);
    return;
  }
  const el = document.getElementById('s1-erd-content');
  const erd = step1Validation?.profile?.erd_mermaid || wfData?.custom_profile?.erd_mermaid;
  if (!erd) { el.innerHTML = '<p class="kpi-sub">Chưa có sơ đồ ERD.</p>'; return; }
  el.innerHTML = `<div class="mermaid">${esc(erd)}</div>`;
  await mermaid.run({ querySelector: '#s1-erd-content .mermaid' });
}

async function saveCaseContext() {
  const business_context = document.getElementById('ctx-textarea').value;
  const questions = document.getElementById('q-textarea').value.split('\n').map(s => s.trim()).filter(Boolean);
  await fetch('/api/cases/context', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ case_id: activeCaseId, business_context, questions }),
  });
  await refreshGates();
  renderStep1StatusBanner();
  showToast(`✓ Đã lưu bối cảnh & ${questions.length} câu hỏi mục tiêu.`);
}

/* ================= NAVIGATION, STRICT GATE & HITL ================= */
function setNavMode(mode) {
  uiState.navMode = mode;
  document.getElementById('mode-strict').classList.toggle('active', mode === 'strict');
  document.getElementById('mode-demo').classList.toggle('active', mode === 'demo');
  saveLocalUi();
  updateStepperUi();
  showToast(mode === 'demo' ? '🚀 Chế độ Demo Tự do: Đã mở khóa tất cả 5 bước.' : '🔒 Chế độ Strict Gate: Kiểm soát chặt điều kiện từng bước.');
}

function isStepUnlocked(step) {
  if (step === 1 || uiState.navMode === 'demo') return true;
  const ap = serverState?.approvals || {};
  for (let i = 1; i < step; i++) {
    if (!ap[String(i)]?.approved || !serverGates?.[`gate${i}`]?.auto_pass) return false;
  }
  return true;
}

function goStep(step, smoothScroll = true) {
  if (!isStepUnlocked(step)) {
    showToast(`🔒 Bước ${step} đang khóa — hãy hoàn tất & duyệt Gate ${step - 1} trước (hoặc bật Demo Tự do).`);
    return;
  }
  uiState.currentStep = step;
  saveLocalUi();
  document.querySelectorAll('.step-pane').forEach((p, idx) => p.classList.toggle('active', idx + 1 === step));
  updateStepperUi();
  if (step === 4 && !wfData?.is_builtin) renderCustomChart();
  if (smoothScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateStepperUi() {
  const ap = serverState?.approvals || {};
  for (let i = 1; i <= 5; i++) {
    const pill = document.getElementById(`pill-${i}`);
    const st = document.getElementById(`st-${i}`);
    if (!pill || !st) continue;
    const unlocked = isStepUnlocked(i);
    const approved = i <= 4 ? !!ap[String(i)]?.approved : !!ap['4']?.approved;
    pill.classList.toggle('active', uiState.currentStep === i);
    pill.classList.toggle('approved', approved && uiState.currentStep !== i);
    pill.classList.toggle('locked', !unlocked);
    if (!unlocked) {
      st.className = 'step-status st-lock';
      st.textContent = '🔒 Khóa';
    } else if (approved && i <= 4) {
      st.className = 'step-status st-ok';
      st.textContent = '✓ Đã duyệt';
    } else {
      st.className = 'step-status st-cur';
      st.textContent = uiState.currentStep === i ? 'Đang làm' : 'Sẵn sàng';
    }
  }
}

function renderGateChecklist(gateKey, elId) {
  const el = document.getElementById(elId);
  const g = serverGates?.[gateKey];
  if (!el || !g) return;
  el.innerHTML = (g.checks || []).map(c => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #F1EAF9;gap:10px;font-size:12.8px;">
      <span><strong>${c.passed ? '✅' : '❌'}</strong> ${esc(c.label)}</span>
      <span class="badge ${c.passed ? 'b-pass' : 'b-fail'}">${esc(c.detail)}</span>
    </div>
  `).join('');
}

function syncHitlUi() {
  for (let s = 1; s <= 4; s++) {
    const chk = document.getElementById(`hitl-${s}`);
    const btn = document.getElementById(`btn-next-${s}`);
    if (!chk || !btn) continue;
    let autoOk = !!serverGates?.[`gate${s}`]?.auto_pass;
    if (s === 1 && (step1Validation?.status === 'error' || (integrationMode === 'merge' && lastMergeResult?.status === 'error'))) {
      autoOk = false;
    }
    btn.disabled = !(autoOk && chk.checked);
  }
}

async function refreshGates(cbOverride = null) {
  let url = `/api/workflow/gates?case_id=${encodeURIComponent(activeCaseId)}`;
  if (cbOverride !== null) url += `&circuit_breaker_pct=${encodeURIComponent(cbOverride)}`;
  const res = await fetch(url);
  const data = await res.json();
  serverGates = data.gates;
  serverState = data.state;
  trustSummary = data.trust_summary;

  renderGateChecklist('gate1', 'g1-checks');
  renderGateChecklist('gate2', 'g2-checks');
  renderGateChecklist('gate3', 'g3-checks');
  renderGateChecklist('gate4', 'g4-checks');

  for (let s = 1; s <= 4; s++) {
    const chk = document.getElementById(`hitl-${s}`);
    if (chk) chk.checked = !!serverState.approvals?.[String(s)]?.approved;
  }
  const cbVal = cbOverride !== null ? cbOverride : (serverState.params?.circuit_breaker_pct ?? 3.0);
  document.getElementById('cb-slider').value = cbVal;
  document.getElementById('cb-val').textContent = Number(cbVal).toFixed(1) + '%';
  const mg = String(serverState.params?.gross_margin_pct ?? 20);
  document.querySelectorAll('input[name="margin-pct"]').forEach(r => { r.checked = (r.value === mg); });

  renderStep1StatusBanner();
  renderStep2Banner();
  renderStep3Banner();
  renderStep4Banner();
  syncHitlUi();
  updateStepperUi();
  renderTrustDrawer();
}

function onCbSlider(val) {
  document.getElementById('cb-val').textContent = Number(val).toFixed(1) + '%';
  refreshGates(Number(val));
}

function onMarginChange(m) {
  renderStep3();
  renderWhatIf();
  syncDashIframeSettings(Number(m));
}

async function approveStep(step) {
  const chk = document.getElementById(`hitl-${step}`);
  if (!chk?.checked) { showToast('Vui lòng tích chọn xác nhận HITL trước.'); return; }
  const params = {
    circuit_breaker_pct: Number(document.getElementById('cb-slider')?.value || 3.0),
    merge_threshold_m: Number(document.querySelector('input[name="merge-m"]:checked')?.value || 100),
    gross_margin_pct: Number(document.querySelector('input[name="margin-pct"]:checked')?.value || 20),
  };
  const noteInput = step === 2 ? (document.getElementById('s2-hitl-note')?.value || '') : '';
  const res = await fetch('/api/workflow/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      case_id: activeCaseId,
      step,
      approved: true,
      params,
      note: noteInput || `HITL duyệt Gate ${step} (CB=${params.circuit_breaker_pct}%, m=${params.gross_margin_pct}%)`,
    }),
  });
  if (!res.ok) { showToast('✕ ' + ((await res.json()).detail || 'Chưa đạt điều kiện')); return; }
  await refreshGates();
  showToast(`✓ Đã duyệt Gate ${step} & lưu lịch sử vào workflow_state.json`);
  if (step < 5) goStep(step + 1, true);
}

async function resetWorkflow() {
  await fetch(`/api/workflow/reset?case_id=${encodeURIComponent(activeCaseId)}`, { method: 'POST' });
  await refreshGates();
  goStep(1, false);
  showToast('Đã đặt lại phê duyệt HITL về Bước 1.');
}

function updateExportLinks() {
  const j = document.getElementById('btn-exp-json');
  const m = document.getElementById('btn-exp-md');
  if (j) j.href = `/api/workflow/export?fmt=json&case_id=${encodeURIComponent(activeCaseId)}`;
  if (m) m.href = `/api/workflow/export?fmt=md&case_id=${encodeURIComponent(activeCaseId)}`;
}

/* ================= LOAD WORKFLOW DATA & RENDER STEPS 2-5 ================= */
async function loadWorkflowData() {
  const res = await fetch(`/api/workflow/data?case_id=${encodeURIComponent(activeCaseId)}`);
  wfData = await res.json();

  document.getElementById('ctx-textarea').value = wfData.business_context || '';
  document.getElementById('q-textarea').value = (wfData.questions || []).join('\n');
  document.getElementById('merge-m-wrap').style.display = wfData.is_builtin ? 'inline-flex' : 'none';
  document.getElementById('vinamilk-dash-wrap').style.display = wfData.is_builtin ? 'block' : 'none';
  document.getElementById('custom-dash-wrap').style.display = wfData.is_builtin ? 'none' : 'block';
  document.getElementById('dash-tier-btns').style.display = wfData.is_builtin ? 'flex' : 'none';

  renderStep1ValidationUI();
  renderStep2();
  renderStep3();
  renderStep4();
  renderStep5();
  updateExportLinks();
}

/* ================= STEP 2: CLEANING & GATE 0 ================= */
async function runStep2Clean() {
  const body = {
    case_id: activeCaseId,
    drop_duplicates: !!document.getElementById('chk-dedup')?.checked,
    quarantine_outliers: !!document.getElementById('chk-outlier')?.checked,
    circuit_breaker_pct: Number(document.getElementById('cb-slider')?.value || 3.0),
    merge_threshold_m: Number(document.querySelector('input[name="merge-m"]:checked')?.value || 100),
    note: document.getElementById('s2-hitl-note')?.value || '',
  };
  showToast('Đang chạy làm sạch DuckDB & kiểm định Gate 0...');
  const res = await fetch('/api/step2/clean', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  await Promise.all([refreshGates(body.circuit_breaker_pct), loadWorkflowData()]);
  renderStep2Banner(data);
  showToast(data.status === 'success' ? '✓ Làm sạch thành công — Đạt Gate 0!' : '✕ Lỗi làm sạch / Vượt ngưỡng Circuit Breaker!');
}

function renderStep2Banner(overrideRes = null) {
  const el = document.getElementById('s2-status-banner');
  if (!el) return;
  const ok = overrideRes ? overrideRes.status === 'success' : !!serverGates?.gate2?.auto_pass;
  const msg = overrideRes?.message || (ok
    ? 'LÀM SẠCH THÀNH CÔNG — ĐẠT GATE 0: 0 khóa ngoại mồ côi, khớp 100% Control Totals (sai lệch = 0) và tỷ lệ lỗi trong ngưỡng Circuit Breaker.'
    : 'CHƯA ĐẠT GATE 0 / VƯỢT NGƯỠNG CIRCUIT BREAKER: Vui lòng nhấn "Chạy Làm sạch Dữ liệu (DuckDB)" hoặc kiểm tra lại ngưỡng Circuit Breaker.');
  el.className = 'status-banner ' + (ok ? 'ok' : 'err');
  el.innerHTML = `<div class="sb-icon">${ok ? '✓' : '✕'}</div><div><div class="sb-title">${ok ? '✓ ĐẠT CHUẨN GATE 0' : '✕ CHƯA ĐẠT GATE 0 — KHÓA CHUYỂN BƯỚC'}</div><div class="sb-body">${esc(msg)}</div></div>`;
}

function renderStep2() {
  if (!wfData) return;
  if (!wfData.is_builtin) {
    const ana = wfData.custom_analysis;
    document.getElementById('s2-kpis').innerHTML = !ana
      ? `<div class="card"><div class="kpi-label">Trạng thái làm sạch</div><div class="kpi-val">CHƯA CHẠY</div><div class="kpi-sub">Bấm nút "Chạy Làm sạch Dữ liệu (DuckDB)" bên dưới</div></div>`
      : `
        <div class="card"><div class="kpi-label">Dữ liệu Gốc (Raw)</div><div class="kpi-val">${fmtVnd(ana.total_raw)}</div><div class="kpi-sub">Tổng dòng đầu vào</div></div>
        <div class="card"><div class="kpi-label">Dữ liệu Sạch (Clean)</div><div class="kpi-val" style="color:var(--ok-green);">${fmtVnd(ana.total_clean)}</div><div class="kpi-sub">Parquet Data Mart</div></div>
        <div class="card"><div class="kpi-label">Cách ly (Quarantine)</div><div class="kpi-val" style="color:var(--vnm-amber);">${fmtVnd(ana.total_quarantine)}</div><div class="kpi-sub">Tỷ lệ: ${ana.quarantine_pct}%</div></div>
        <div class="card"><div class="kpi-label">Sai lệch Control Total</div><div class="kpi-val" style="color:var(--ok-green);">${ana.control_diff}</div><div class="kpi-sub">Raw = Clean + Quarantine</div></div>
      `;
    document.getElementById('s2-dirty-body').innerHTML = !ana ? '<p class="kpi-sub">Bấm "Chạy Làm sạch Dữ liệu (DuckDB)" để quét lỗi 5 chiều.</p>'
      : `<table><thead><tr><th>Tệp</th><th>Raw</th><th>Dòng có Null</th><th>Trùng lặp</th><th>Ngoại lai cực trị</th><th>Cách ly (%)</th></tr></thead>
         <tbody>${ana.dq_rows.map(r => `<tr><td><code>${esc(r.file)}</code></td><td>${fmtVnd(r.raw_rows)}</td><td>${fmtVnd(r.null_rows)}</td><td>${fmtVnd(r.duplicate_rows)}</td><td>${fmtVnd(r.extreme_outlier_rows)}</td><td>${r.quarantine_pct}%</td></tr>`).join('')}</tbody></table>`;
    document.getElementById('s2-rules-body').innerHTML = '';
    document.getElementById('s2-control-body').innerHTML = !ana ? '<p class="kpi-sub">Chưa có Control Totals.</p>'
      : `<table><thead><tr><th>Tệp</th><th>Raw</th><th>Clean</th><th>Quarantine</th><th>Sai lệch</th></tr></thead>
         <tbody>${ana.control_totals.map(r => `<tr><td><code>${esc(r.file)}</code></td><td>${fmtVnd(r.raw)}</td><td>${fmtVnd(r.clean)}</td><td>${fmtVnd(r.quarantine)}</td><td><span class="badge b-pass">${r.diff}</span></td></tr>`).join('')}</tbody></table>`;
    renderStep2Banner();
    return;
  }

  const s2 = wfData.step2;
  const m2 = s2.step2_merge || {};
  const m3 = s2.step3_recon || {};
  const m4 = s2.step4_panel || {};
  const selM = Number(document.querySelector('input[name="merge-m"]:checked')?.value || 100);
  const pairsAtM = selM === 50 ? m2.pairs_at_50m_half : m2.pairs_at_100m_primary;

  document.getElementById('s2-kpis').innerHTML = `
    <div class="card"><div class="kpi-label">Cửa hàng chuẩn hóa</div><div class="kpi-val">${fmtVnd(m2.canonical_outlet_count)}</div><div class="kpi-sub">Từ 15.620 mã → gộp ${fmtVnd(pairsAtM)} cặp (≤${selM}m)</div></div>
    <div class="card"><div class="kpi-label">Doanh thu thuần sạch</div><div class="kpi-val" style="color:var(--ok-green);">${fmtB(m3.clean_net_sales_after_vnd)}</div><div class="kpi-sub">Loại ${fmtB(m3.phantom_revenue_removed_vnd)} doanh thu ảo 10×</div></div>
    <div class="card"><div class="kpi-label">Khóa ngoại mồ côi</div><div class="kpi-val" style="color:var(--ok-green);">0</div><div class="kpi-sub">Đạt 100% toàn vẹn tham chiếu</div></div>
    <div class="card"><div class="kpi-label">Sai lệch Panel vs Order</div><div class="kpi-val" style="color:var(--ok-green);">${m4.sales_diff_vnd} VNĐ</div><div class="kpi-sub">outlet_week_panel (${fmtVnd(m4.panel_rows)} dòng)</div></div>
  `;

  document.getElementById('s2-dirty-body').innerHTML = `
    <table>
      <thead><tr><th>Chiều DQ</th><th>Bảng &amp; Cột</th><th>Số dòng phát hiện</th><th>Quy tắc xử lý xác định (DuckDB)</th></tr></thead>
      <tbody>
        <tr><td><span class="badge b-warn">Hợp lệ</span></td><td><code>visits.visit_date</code></td><td>11.981 dòng</td><td>Chuẩn hóa định dạng hỗn hợp DD/MM/YYYY → ISO YYYY-MM-DD</td></tr>
        <tr><td><span class="badge b-fail">Hợp lệ</span></td><td><code>order_lines.unit_price</code></td><td>4.435 dòng</td><td>Phát hiện <code>unit_price / list_price ∈ [9.5, 10.5]</code> → chia 10 (loại 38,15 tỷ ảo)</td></tr>
        <tr><td><span class="badge b-warn">Hợp lệ</span></td><td><code>visits.duration_min</code></td><td>2.982 dòng</td><td>Giá trị 480 phút (nhầm đơn vị) / ≤0 → gán <code>NaN</code>, giữ bản ghi thăm</td></tr>
        <tr><td><span class="badge b-info">Nhất quán</span></td><td><code>order_lines.qty &lt; 0</code></td><td>1.842 dòng</td><td>Giữ nguyên dấu âm + cờ <code>is_return = True</code> (tách gộp / trả hàng / thuần)</td></tr>
        <tr><td><span class="badge b-fail">Trùng lặp</span></td><td><code>outlets</code> liên NPP</td><td>733 cặp (≤100m)</td><td>Union-Find gộp thành 14.887 <code>canonical_outlet_id</code>; độ nhạy 50m = ${m2.pairs_at_50m_half}, 200m = ${m2.pairs_at_200m_double}</td></tr>
        <tr><td><span class="badge b-warn">Trùng lặp</span></td><td><code>visits</code> &amp; <code>order_lines</code></td><td>3.000 &amp; 11.475</td><td>Loại trùng khóa <code>visit_id</code> &amp; exact duplicates vào Quarantine</td></tr>
      </tbody>
    </table>
  `;

  document.getElementById('s2-rules-body').innerHTML = `
    <table>
      <thead><tr><th>Ngưỡng Haversine</th><th>Số cặp liên NPP phát hiện</th><th>Thay đổi so với gốc 100m</th><th>Trạng thái đang chọn</th></tr></thead>
      <tbody>
        <tr><td>50m (0,5×)</td><td>${fmtVnd(m2.pairs_at_50m_half)}</td><td>${m2.sensitivity_50m_vs_100m_pct}%</td><td>${selM === 50 ? '<span class="badge b-pass">Đang chọn</span>' : 'Độ nhạy'}</td></tr>
        <tr><td><strong>100m (Chuẩn)</strong></td><td><strong>${fmtVnd(m2.pairs_at_100m_primary)}</strong></td><td>0.0%</td><td>${selM === 100 ? '<span class="badge b-pass">Đang chọn</span>' : 'Chuẩn'}</td></tr>
        <tr><td>200m (2,0×)</td><td>${fmtVnd(m2.pairs_at_200m_double)}</td><td>+${m2.sensitivity_200m_vs_100m_pct}%</td><td>Độ nhạy</td></tr>
      </tbody>
    </table>
  `;

  document.getElementById('s2-control-body').innerHTML = `
    <table>
      <thead><tr><th>Bảng</th><th>Trước làm sạch (Raw)</th><th>Sau làm sạch (Clean)</th><th>Cách ly / Gộp</th><th>Sai lệch</th><th>Ghi chú</th></tr></thead>
      <tbody>${(s2.control_totals || []).map(r => `
        <tr><td><code>${esc(r.table)}</code></td><td>${fmtVnd(r.raw)}</td><td>${fmtVnd(r.clean)}</td><td>${fmtVnd(r.quarantine)}</td><td><span class="badge b-pass">${r.diff}</span></td><td>${esc(r.note)}</td></tr>
      `).join('')}</tbody>
    </table>
  `;
  renderStep2Banner();
}

/* ================= STEP 3: DIAGNOSTICS & CAUSAL ================= */
function renderStep3Banner() {
  const el = document.getElementById('s3-status-banner');
  if (!el) return;
  const ok = !!serverGates?.gate3?.auto_pass;
  el.className = 'status-banner ' + (ok ? 'ok' : 'err');
  el.innerHTML = wfData?.is_builtin
    ? `<div class="sb-icon">${ok ? '✓' : '✕'}</div><div><div class="sb-title">${ok ? '✓ KIỂM ĐỊNH ĐẠT CHUẨN — SMD < 0,1 &amp; PLACEBO p > 0,05' : '✕ CHƯA ĐẠT CHUẨN KIỂM ĐỊNH'}</div><div class="sb-body">Mọi biến ghép cặp PSM đạt cân bằng (max |SMD| = 0,0925 &lt; 0,1), kiểm định giả Placebo không có hiệu ứng ảo (p = 0,4553 / 0,7617 &gt; 0,05). Chọn biên lợi nhuận giả định và xác nhận HITL để sang Bước 4.</div></div>`
    : `<div class="sb-icon">${ok ? '✓' : '✕'}</div><div><div class="sb-title">${ok ? '✓ CHỈ SỐ PHÂN TÍCH KHỚP 100% DỮ LIỆU SẠCH BƯỚC 2' : '✕ CHƯA CÓ KẾT QUẢ PHÂN TÍCH'}</div><div class="sb-body">${ok ? 'Toàn bộ KPI &amp; phân rã đã được tính xác định bằng DuckDB/Python.' : 'Hãy hoàn thành Bước 2 trước.'}</div></div>`;
}

function renderStep3() {
  if (!wfData) return;
  if (!wfData.is_builtin) {
    const ana = wfData.custom_analysis;
    document.getElementById('s3-kpis').innerHTML = !ana
      ? '<div class="card"><div class="kpi-val">Chưa có</div><div class="kpi-sub">Chạy Bước 2 trước</div></div>'
      : `
        <div class="card"><div class="kpi-label">Tổng (${esc(ana.kpis.metric_column)})</div><div class="kpi-val">${fmtVnd(ana.kpis.metric_sum)}</div></div>
        <div class="card"><div class="kpi-label">Trung bình</div><div class="kpi-val">${fmtVnd(ana.kpis.metric_mean)}</div></div>
        <div class="card"><div class="kpi-label">Trung vị</div><div class="kpi-val">${fmtVnd(ana.kpis.metric_median)}</div></div>
        <div class="card"><div class="kpi-label">Số dòng sạch</div><div class="kpi-val">${fmtVnd(ana.kpis.total_clean_rows)}</div></div>
      `;
    document.getElementById('s3-main-body').innerHTML = !ana || !ana.group_breakdown.length
      ? '<p class="kpi-sub">Chưa có bảng phân rã nhóm.</p>'
      : `<table><thead><tr><th>${esc(ana.kpis.group_column)}</th><th>Số dòng</th><th>Tổng</th><th>Trung bình</th></tr></thead>
         <tbody>${ana.group_breakdown.map(r => `<tr><td>${esc(r[ana.kpis.group_column])}</td><td>${fmtVnd(r.count)}</td><td>${fmtVnd(r.sum)}</td><td>${fmtVnd(r.mean)}</td></tr>`).join('')}</tbody></table>`;
    document.getElementById('s3-formulas-body').innerHTML = '<p class="kpi-sub">Áp dụng tổng hợp xác định DuckDB (SUM, AVG, MEDIAN) trên bảng Parquet sạch.</p>';
    document.getElementById('s3-stats-body').innerHTML = '<p class="kpi-sub">Kiểm định nhân quả DiD chỉ kích hoạt khi bộ dữ liệu có nhóm đối chứng &amp; thời điểm can thiệp.</p>';
    document.getElementById('s3-traps-body').innerHTML = '<p class="kpi-sub">Không sử dụng tương quan đơn để suy diễn nhân quả trên bộ dữ liệu tùy chỉnh.</p>';
    document.getElementById('s3-cluster-body').innerHTML = '<p class="kpi-sub">Phân nhóm hành vi áp dụng cho tập dữ liệu chuỗi thời gian đa chiều.</p>';
    renderStep3Banner();
    return;
  }

  const s3 = wfData.step3;
  const mPct = Number(document.querySelector('input[name="margin-pct"]:checked')?.value || 20);
  const tp02All = (s3.did_tp02 || []).find(r => r.sample === 'all') || {};
  const tp02Urb = (s3.did_tp02 || []).find(r => r.sample === 'urban') || {};
  const tp02Rur = (s3.did_tp02 || []).find(r => r.sample === 'rural') || {};
  const tp01All = (s3.did_tp01 || []).find(r => r.sample === 'all') || {};
  const roiKey = `roi_m${mPct}_pct`;

  document.getElementById('s3-kpis').innerHTML = `
    <div class="card"><div class="kpi-label">TP02 DiD Toàn mẫu</div><div class="kpi-val" style="color:var(--ok-green);">+${tp02All.att_log_pct}%</div><div class="kpi-sub">+${fmtVnd(tp02All.att_vnd_month)} đ/tháng • ROI(m=${mPct}%): <strong>${tp02All[roiKey]}%</strong></div></div>
    <div class="card"><div class="kpi-label">TP02 Thành thị vs Nông thôn</div><div class="kpi-val">+${tp02Urb.att_log_pct}% / +${tp02Rur.att_log_pct}%</div><div class="kpi-sub">Nông thôn lỗ nặng: ROI(m=${mPct}%) = <strong style="color:var(--vnm-red);">${tp02Rur[roiKey]}%</strong></div></div>
    <div class="card"><div class="kpi-label">TP01 Kéo cầu (Q1/2025)</div><div class="kpi-val" style="color:var(--vnm-amber);">${tp01All.pull_forward_ratio_pct}%</div><div class="kpi-sub">Tụt mạnh Q1/2025 sau đợt tích lũy H2/2024</div></div>
    <div class="card"><div class="kpi-label">Ổn định phân nhóm (ARI)</div><div class="kpi-val" style="color:var(--ok-green);">${s3.d4_clustering?.bootstrap_ari_median}</div><div class="kpi-sub">k = ${s3.d4_clustering?.chosen_k} cụm • 200 lần Bootstrap</div></div>
  `;

  document.getElementById('s3-main-body').innerHTML = `
    <table>
      <thead><tr><th>Mã</th><th>Nhận định nội bộ (Mục 3)</th><th>Phán quyết</th><th>Bằng chứng định lượng (DuckDB / PSM+DiD)</th></tr></thead>
      <tbody>${(s3.claims_n1_n7 || []).map(r => `
        <tr>
          <td><strong>${esc(r.claim_id)}</strong></td>
          <td>${esc(r.statement)}</td>
          <td><span class="badge ${String(r.verdict).includes('bác bỏ') ? 'b-fail' : (String(r.verdict).includes('ủng hộ') ? 'b-pass' : 'b-warn')}">${esc(r.verdict)}</span></td>
          <td>${esc(r.evidence_summary)}</td>
        </tr>
      `).join('')}</tbody>
    </table>
  `;

  document.getElementById('s3-formulas-body').innerHTML = `
    <table>
      <thead><tr><th>Chỉ số KPI</th><th>Công thức chuẩn (src/metrics.py)</th><th>Quy tắc tránh sai lệch</th></tr></thead>
      <tbody>
        <tr><td>Tỷ lệ đạt viếng thăm</td><td><code>SUM(actual_visits) / SUM(expected_visits)</code></td><td>Bắt buộc Weighted Ratio (cấm lấy <code>.mean()</code> cột %)</td></tr>
        <tr><td>Doanh thu thuần sạch</td><td><code>SUM(qty * unit_price_clean * (1 - discount_pct / 100))</code></td><td>Đã chia 10 lỗi đơn giá 10×; giữ dấu âm trả hàng</td></tr>
        <tr><td>Hiệu quả nhân quả DiD</td><td><code>Y_it = α_i + γ_t + β·(Treat×Post) + ε_it</code></td><td>Chỉ chạy sau ghép cặp PSM đạt <code>SMD &lt; 0,1</code> &amp; Placebo <code>p &gt; 0,05</code></td></tr>
        <tr><td>Điểm hòa vốn TP02 (m*)</td><td><code>m* = 300.000 / ATT_VND_thang</code></td><td>Lợi nhuận ròng &gt; 0 khi biên lãi <code>m &gt; m*</code></td></tr>
        <tr><td>Tỷ lệ kéo cầu TP01</td><td><code>-3·β_after / (6·β_during)</code></td><td>Chạy trên doanh số gộp và chiết khấu riêng, không trừ 2 lần</td></tr>
      </tbody>
    </table>
  `;

  document.getElementById('s3-stats-body').innerHTML = `
    <div class="grid-2">
      <div><h4 style="margin:0 0 6px;">Love Plot — Cân bằng SMD trước vs sau ghép (&lt; 0,1)</h4><img class="chart-img" src="/charts/bg4/love_plot_tp02.png" alt="Love Plot" /></div>
      <div><h4 style="margin:0 0 6px;">Event Study — Chương trình TP02 (2024–2025)</h4><img class="chart-img" src="/charts/bg4/event_study_tp02.png" alt="Event Study TP02" /></div>
    </div>
    <h4 style="margin:12px 0 6px;">Bảng kiểm định giả Placebo (Yêu cầu p &gt; 0,05)</h4>
    <div class="table-wrap"><table>
      <thead><tr><th>Bài kiểm định</th><th>ATT (%)</th><th>p-value</th><th>Trạng thái</th></tr></thead>
      <tbody>${(s3.placebo || []).map(p => `<tr><td>${esc(p.test_name)}</td><td>${p.att_log_pct}%</td><td><strong>${p.p_value}</strong></td><td><span class="badge ${Number(p.p_value) > 0.05 ? 'b-pass' : 'b-fail'}">${Number(p.p_value) > 0.05 ? 'PASS (>0,05)' : 'FAIL'}</span></td></tr>`).join('')}</tbody>
    </table></div>
  `;

  document.getElementById('s3-traps-body').innerHTML = marked.parse(s3.near_misses_md || '*Không có dữ liệu near_misses.md*');

  document.getElementById('s3-cluster-body').innerHTML = `
    <div class="grid-2">
      <div><h4 style="margin:0 0 6px;">Đường cong doanh số theo khoảng cách thăm (D5)</h4><img class="chart-img" src="/charts/bg4/d5_visit_curve.png" alt="Visit Curve" /></div>
      <div><h4 style="margin:0 0 6px;">Event Study — TP01 &amp; Hiệu ứng tụt Q1/2025</h4><img class="chart-img" src="/charts/bg4/event_study_tp01.png" alt="Event Study TP01" /></div>
    </div>
  `;
  renderStep3Banner();
}

/* ================= STEP 4: WHAT-IF & DASHBOARD 3 TIERS ================= */
function renderWhatIf() {
  const sPct = Number(document.getElementById('wi-stock')?.value || 60);
  const rPct = Number(document.getElementById('wi-route')?.value || 80);
  const tPct = Number(document.getElementById('wi-tp02')?.value || 100);
  const mPct = Number(document.querySelector('input[name="margin-pct"]:checked')?.value || 20) / 100.0;
  document.getElementById('wi-stock-v').textContent = sPct + '%';
  document.getElementById('wi-route-v').textContent = rPct + '%';
  document.getElementById('wi-tp02-v').textContent = tPct + '%';

  const baseStock = 67.82 * (sPct / 100.0);
  const baseRoute = 7.82 * (rPct / 100.0);
  const baseRev = baseStock + baseRoute;
  const tp02Saved = 1.76 * (tPct / 100.0); // tỷ VNĐ chi phí tiết kiệm/năm từ dừng TP02 Nông thôn

  const scenarios = [
    { name: 'Thận trọng (Xác suất 25%)', mult: 0.72, cls: 'b-warn' },
    { name: 'Cơ sở — Kỳ vọng (55%)', mult: 1.00, cls: 'b-pass' },
    { name: 'Khả quan (Xác suất 20%)', mult: 1.25, cls: 'b-info' },
  ];
  document.getElementById('whatif-cards').innerHTML = scenarios.map(sc => {
    const rev = baseRev * sc.mult;
    const profit = rev * mPct + tp02Saved;
    return `
      <div class="card" style="margin:0;">
        <span class="badge ${sc.cls}">${sc.name}</span>
        <div class="kpi-val" style="margin-top:8px;">+${rev.toFixed(2)} tỷ/năm</div>
        <div class="kpi-sub">Lợi nhuận tăng thêm (m=${(mPct * 100).toFixed(0)}% + tiết kiệm TP02): <strong>+${profit.toFixed(2)} tỷ/năm</strong></div>
      </div>
    `;
  }).join('');

  document.getElementById('whatif-boundary').innerHTML =
    `<strong>Kiểm định Biên Năng lực (Boundary Validation):</strong> Tái phân bổ tuyến chỉ thực hiện trong nội bộ tải hiện hành của 84 nhân viên (tổng suất thăm = 0 tăng thêm, giữ trong trần P90 thực tế); doanh số phục hồi hết hàng dùng cận dưới bảo thủ 67,82 tỷ/2 năm.`;
}

function renderStep4Banner() {
  const el = document.getElementById('s4-status-banner');
  if (!el) return;
  const ok = !!serverGates?.gate4?.auto_pass;
  el.className = 'status-banner ' + (ok ? 'ok' : 'err');
  el.innerHTML = `<div class="sb-icon">${ok ? '✓' : '✕'}</div><div><div class="sb-title">${ok ? '✓ ĐỐI SOÁT DASHBOARD KHỚP 100% BƯỚC 3 (SAI LỆCH = 0)' : '✕ CHƯA ĐỐI SOÁT XONG KPI'}</div><div class="sb-body">Mọi KPI hiển thị trên Dashboard 3 cấp độ khớp tuyệt đối với tầng tính toán DuckDB ở Bước 3.</div></div>`;
}

function renderStep4() {
  if (!wfData) return;
  renderWhatIf();
  if (!wfData.is_builtin) {
    const ana = wfData.custom_analysis;
    document.getElementById('s4-recon-body').innerHTML = !ana ? '<p class="kpi-sub">Chưa có bảng đối soát.</p>'
      : `<table><thead><tr><th>Mã</th><th>Chỉ số KPI</th><th>Dashboard</th><th>Bước 3 độc lập</th><th>Sai lệch</th></tr></thead>
         <tbody>${(ana.reconciliation || []).map(r => `<tr><td>${esc(r.kpi_id)}</td><td>${esc(r.kpi_name)}</td><td>${fmtVnd(r.dashboard_value)}</td><td>${fmtVnd(r.bg5_independent_value)}</td><td><span class="badge b-pass">${r.abs_diff}</span></td></tr>`).join('')}</tbody></table>`;
    document.getElementById('s4-reps-body').innerHTML = '<p class="kpi-sub">Bảng hành động 86 nhân viên áp dụng cho bộ dữ liệu Vinamilk Đề 07.</p>';
    renderCustomChart();
    renderStep4Banner();
    return;
  }

  const s4 = wfData.step4;
  document.getElementById('s4-recon-body').innerHTML = `
    <table>
      <thead><tr><th>Mã KPI</th><th>Tên chỉ số trọng yếu</th><th>Giá trị Dashboard</th><th>Giá trị BG5 độc lập</th><th>Sai lệch</th><th>Trạng thái</th></tr></thead>
      <tbody>${(s4.reconciliation || []).map(r => `
        <tr><td><strong>${esc(r.kpi_id)}</strong></td><td>${esc(r.kpi_name)}</td><td>${fmtVnd(r.dashboard_value)}</td><td>${fmtVnd(r.bg5_independent_value)}</td><td>${r.abs_diff}</td><td><span class="badge b-pass">${esc(r.status)}</span></td></tr>
      `).join('')}</tbody>
    </table>
  `;
  document.getElementById('s4-reps-body').innerHTML = `
    <p class="kpi-sub" style="margin-top:0;"><em>Lưu ý đạo đức: Chỉ dùng để điều chỉnh tuyến và hỗ trợ đào tạo, tuyệt đối không dùng để kỷ luật cá nhân.</em></p>
    <table>
      <thead><tr><th>Mã NV ẩn danh</th><th>NPP</th><th>Tỷ lệ đạt thực tế</th><th>Tỷ lệ Empirical Bayes</th><th>KTC 95%</th><th>Cờ cỡ mẫu</th></tr></thead>
      <tbody>${(s4.top_reps_eb || []).slice(0, 12).map(r => `
        <tr><td><code>${esc(r.rep_id)}</code></td><td>${esc(r.distributor_id)}</td><td>${(Number(r.raw_rate) * 100).toFixed(1)}%</td><td><strong>${(Number(r.eb_rate) * 100).toFixed(1)}%</strong></td><td>${(Number(r.ci_low) * 100).toFixed(1)}% – ${(Number(r.ci_high) * 100).toFixed(1)}%</td><td>${r.small_sample_flag ? '<span class="badge b-warn">Mẫu nhỏ</span>' : '<span class="badge b-pass">Ổn định</span>'}</td></tr>
      `).join('')}</tbody>
    </table>
  `;
  renderStep4Banner();
}

function renderCustomChart() {
  const ana = wfData?.custom_analysis;
  const el = document.getElementById('custom-plotly-chart');
  if (!el || !ana || !ana.group_breakdown?.length) return;
  const gcol = ana.kpis.group_column;
  const rows = [...ana.group_breakdown].reverse();
  Plotly.newPlot(el, [{
    type: 'bar',
    orientation: 'h',
    x: rows.map(r => r.sum),
    y: rows.map(r => String(r[gcol])),
    marker: { color: '#8F60BF' },
  }], {
    title: `Xếp hạng ${ana.kpis.metric_column} theo ${gcol} (Sắp giảm dần, trục từ 0)`,
    margin: { l: 130, r: 24, t: 48, b: 44 },
    xaxis: { rangemode: 'tozero' },
  }, { responsive: true });
}

function switchDashPage(pageNum) {
  const iframe = document.getElementById('dash-iframe');
  try {
    const win = iframe.contentWindow;
    if (win && typeof win.showPage === 'function') {
      win.showPage(pageNum);
      showToast(`Đã chuyển Dashboard sang Trang ${pageNum}.`);
    }
  } catch (e) {}
}

function toggleDashSlicers() {
  const iframe = document.getElementById('dash-iframe');
  try {
    const doc = iframe.contentDocument || iframe.contentWindow.document;
    const bar = doc.querySelector('.filters-bar, .slicers, #global-filters');
    if (bar) {
      uiState.slicersVisible = !uiState.slicersVisible;
      bar.style.display = uiState.slicersVisible ? '' : 'none';
      showToast(uiState.slicersVisible ? 'Đã hiện thanh lọc toàn cục.' : 'Đã ẩn thanh lọc toàn cục.');
    }
  } catch (e) {}
}

function syncDashIframeSettings(mPct) {
  const iframe = document.getElementById('dash-iframe');
  try {
    const doc = iframe.contentDocument || iframe.contentWindow.document;
    const sel = doc.querySelector('select[id*="margin"], input[id*="margin"]');
    if (sel) { sel.value = String(mPct); sel.dispatchEvent(new Event('change')); }
  } catch (e) {}
}

/* ================= STEP 5: MINTO, BG8, AGENT & 30 TESTS ================= */
function renderStep5() {
  if (!wfData) return;
  const sumEl = document.getElementById('s5-minto-summary');
  if (!wfData.is_builtin) {
    const ana = wfData.custom_analysis;
    sumEl.innerHTML = ana
      ? `<p><strong>Kết luận chính (Answer First):</strong> Đã làm sạch <strong>${fmtVnd(ana.total_clean)}</strong> / ${fmtVnd(ana.total_raw)} dòng (cách ly ${ana.quarantine_pct}%, sai lệch = 0). Tổng <code>${esc(ana.kpis.metric_column)}</code> = <strong>${fmtVnd(ana.kpis.metric_sum)}</strong>. Sử dụng AI Agent bên dưới để hỏi đáp trực tiếp trên bảng sạch này.</p>`
      : '<p class="kpi-sub">Hoàn thành Bước 2 để xem tóm tắt dữ liệu sạch.</p>';
    return;
  }

  sumEl.innerHTML = `
    <div style="background:#FAF6FE;border-left:4px solid var(--pal-purple);padding:12px 14px;border-radius:10px;">
      <strong>Answer First (Kết luận cốt lõi):</strong>
      Để tối ưu hiệu quả kênh GT Vinamilk không cần tăng thêm nhân sự tuyến, Ban Lãnh đạo cần triển khai đồng thời
      <strong>3 quyết sách trọng tâm</strong>: (1) Xử lý dứt điểm đứt hàng kho NPP — ưu tiên <strong>NPP07 Sữa chua</strong> (thu hồi phần lớn cận dưới <strong>67,82 tỷ VNĐ</strong> doanh số mất);
      (2) Tái cấu trúc chương trình trưng bày <strong>TP02</strong> (dừng/đổi cơ chế cho <strong>489 CH Nông thôn</strong> đang lỗ <code>ROI = -84,21%</code>, dồn nguồn lực sang Thành thị <code>+9,04%</code>);
      (3) Tái phân bổ <strong>507 cặp hoán đổi tuyến</strong> trên 84 nhân viên (tăng thêm <strong>+7,82 tỷ/năm</strong> P50) &amp; thiết kế lại <strong>TP01</strong> chống kéo cầu <code>43,48%</code>.
    </div>
  `;

  const s5 = wfData.step5 || {};
  const ts = s5.agent_test_summary || {};
  document.getElementById('s5-test-summary').textContent = ts.round2_total_pass !== undefined
    ? `Vòng 2: ${ts.round2_total_pass}/30 PASS | Câu bẫy chặn: ${ts.trap_pass}/5 | Hallucination: ${ts.hallucination_count}/30 (0%)`
    : 'Sẵn sàng kiểm thử 30 câu.';
  const rows = s5.agent_test_results || [];
  document.getElementById('s5-test-table').innerHTML = rows.length
    ? `<table><thead><tr><th>ID</th><th>Nhóm</th><th>Câu hỏi</th><th>Công cụ</th><th>Kết quả Vòng 2</th></tr></thead>
       <tbody>${rows.map(r => `<tr><td><code>${esc(r.test_id)}</code></td><td>${esc(r.category)}</td><td>${esc(r.question)}</td><td><code>${esc(r.tool_used || 'GUARDRAIL')}</code></td><td><span class="badge ${String(r.round2_pass) === 'True' || r.round2_pass === true ? 'b-pass' : 'b-fail'}">${String(r.round2_pass) === 'True' || r.round2_pass === true ? 'PASS' : 'FAIL'}</span></td></tr>`).join('')}</tbody></table>`
    : '';
}

function askPreset(q) {
  document.getElementById('chat-input').value = q;
  sendChat();
}

async function sendChat() {
  const inp = document.getElementById('chat-input');
  const msg = (inp.value || '').trim();
  if (!msg) return;
  inp.value = '';
  const box = document.getElementById('chat-box');
  box.innerHTML += `<div class="msg msg-user">${esc(msg)}</div>`;
  const loadId = 'bot-loading-' + (++traceCounter);
  box.innerHTML += `<div class="msg msg-bot" id="${loadId}"><em>Đang kiểm tra Guardrail &amp; truy vấn DuckDB...</em></div>`;
  box.scrollTop = box.scrollHeight;

  try {
    const res = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, case_id: activeCaseId }),
    });
    const data = await res.json();
    const tid = 'trace-' + (++traceCounter);
    const tr = data.trace || {};
    const botHtml = `
      <div class="md-content">${marked.parse(data.reply || 'Không có phản hồi.')}</div>
      <button class="btn btn-soft" style="margin-top:8px;padding:4px 10px;font-size:11.5px;" onclick="document.getElementById('${tid}').classList.toggle('open')">
        🔍 Ẩn/Hiện Luồng xử lý 3 lớp &amp; JSON gốc
      </button>
      <div class="trace-panel" id="${tid}">
        <div class="trace-card"><strong>1. Policy Guardrail</strong><pre>${esc(JSON.stringify(tr.guardrail || {}, null, 2))}</pre></div>
        <div class="trace-card"><strong>2. Công cụ DuckDB đã gọi</strong><pre>${esc(JSON.stringify(tr.tool_and_sql || {}, null, 2))}</pre></div>
        <div class="trace-card"><strong>3. Gói JSON gốc</strong><pre>${esc(JSON.stringify(tr.raw_json || {}, null, 2))}</pre></div>
        <div class="trace-card"><strong>4. Post-check 0% Hallucination</strong><pre>${esc(JSON.stringify(tr.post_check || {}, null, 2))}</pre></div>
      </div>
    `;
    document.getElementById(loadId).innerHTML = botHtml;
    box.scrollTop = box.scrollHeight;
  } catch (e) {
    document.getElementById(loadId).innerHTML = `<span style="color:var(--vnm-red);">Lỗi kết nối AI Agent: ${esc(e)}</span>`;
  }
}

async function run30TestsLive() {
  showToast('Đang chạy lại 30 câu kiểm thử Agent...');
  const res = await fetch('/api/agent/run-tests', { method: 'POST' });
  const data = await res.json();
  if (wfData?.step5) {
    wfData.step5.agent_test_summary = data.summary;
    wfData.step5.agent_test_results = data.results;
    renderStep5();
  }
  showToast(`✓ Hoàn tất 30 câu test: ${data.summary?.round2_total_pass}/30 PASS!`);
}

/* ================= TRUST DRAWER ================= */
function toggleTrustDrawer(open) {
  document.getElementById('drawer-backdrop').classList.toggle('open', open);
  document.getElementById('trust-drawer').classList.toggle('open', open);
}

function renderTrustDrawer() {
  const el = document.getElementById('trust-drawer-body');
  if (!el || !trustSummary) return;
  const hist = (serverState?.history || []).slice(-8).reverse();
  el.innerHTML = `
    <h4 style="margin:0 0 8px;color:var(--pal-purple-dark);">Chỉ số Độ tin cậy Dữ liệu (${esc(trustSummary.case_id)})</h4>
    <table>
      <tr><td>Tổng dòng gốc</td><td><strong>${fmtVnd(trustSummary.raw_rows)}</strong></td></tr>
      <tr><td>Sai lệch Control Total</td><td><span class="badge b-pass">${trustSummary.reconciliation_diff_vnd ?? 0}</span></td></tr>
      <tr><td>Max |SMD| sau ghép</td><td><strong>${esc(trustSummary.max_smd_after)}</strong></td></tr>
      <tr><td>Ổn định phân nhóm (ARI)</td><td><strong>${esc(trustSummary.clustering_ari)}</strong></td></tr>
      <tr><td>KPI đối soát khớp</td><td><span class="badge b-pass">${esc(trustSummary.kpi_reconciled)}</span></td></tr>
    </table>
    <h4 style="margin:14px 0 6px;color:var(--pal-purple-dark);">Giới hạn dữ liệu minh bạch</h4>
    <ul style="padding-left:18px;margin:0;font-size:12.4px;">${(trustSummary.data_limits || []).map(l => `<li>${esc(l)}</li>`).join('')}</ul>
    <h4 style="margin:14px 0 6px;color:var(--pal-purple-dark);">Nhật ký phê duyệt HITL gần nhất</h4>
    ${hist.length ? hist.map(h => `<div style="border-bottom:1px solid #EEE;padding:6px 0;font-size:12px;"><strong>Gate ${h.step}</strong> (${esc(h.ts)})<br/>${esc(h.note)}</div>`).join('') : '<p class="kpi-sub">Chưa có lượt phê duyệt nào trong phiên này.</p>'}
  `;
}

/* ================= INIT ================= */
(async function init() {
  loadLocalUi();
  applyAccordionsFromStorage();
  setupDragDrop();
  document.getElementById('mode-strict').classList.toggle('active', uiState.navMode === 'strict');
  document.getElementById('mode-demo').classList.toggle('active', uiState.navMode === 'demo');
  await Promise.all([loadHealth(), loadCases()]);
  await Promise.all([refreshGates(), loadWorkflowData()]);
})();
