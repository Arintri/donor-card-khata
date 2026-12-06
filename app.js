(() => {
  "use strict";

  const API_URL =
    "https://script.google.com/macros/s/AKfycbwgGvIUIS9tKflOdjmyLiwbRCfbDR8saT-VkR_D4HTqt3NtVwr0p5j18BJPxK3I4QAS/exec";
  const SESSION_KEY = "donor_card_khata_session";

  const CATEGORY_PRICES = {
    General: 500,
    VIP: 1000,
  };

  const CHECKMARK_SVG = `
    <span class="tile-check" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </span>
  `;

  // Application State
  const state = {
    session: null, // { pin, operator, role }
    cards: [],
    activeTab: "sell",

    searchDue: "",
    searchPaid: "",
    filterDue: "All",
    filterPaid: "All",
    settlingTarget: null, // { type: "group" | "serial", key: string, serialNos: string[], defaultAmount: number }
    activeGroupChip: null, // { mode: "due" | "paid", groupKey: string, serialNo: string }

    pendingReturnSerial: null,

    // Sell Card Picker State
    sellCategory: "General",
    sellPaymentStatus: "due",
    sellSelected: new Set(),
    isSellAgreedManual: false,

    isLoadingCards: false,
  };

  // DOM References
  const el = {
    toastContainer: document.getElementById("toast-container"),
    loginScreen: document.getElementById("login-screen"),
    loginForm: document.getElementById("login-form"),
    pinInput: document.getElementById("pin-input"),
    togglePinBtn: document.getElementById("toggle-pin-visibility"),
    loginError: document.getElementById("login-error"),
    loginSubmitBtn: document.getElementById("login-submit-btn"),

    appShell: document.getElementById("app-shell"),
    navOperatorName: document.getElementById("nav-operator-name"),
    navRoleBadge: document.getElementById("nav-role-badge"),
    refreshBtn: document.getElementById("refresh-btn"),
    openStockBtn: document.getElementById("open-stock-btn"),
    logoutBtn: document.getElementById("logout-btn"),

    kpiGenAvail: document.getElementById("kpi-gen-avail"),
    kpiGenSub: document.getElementById("kpi-gen-sub"),
    kpiVipAvail: document.getElementById("kpi-vip-avail"),
    kpiVipSub: document.getElementById("kpi-vip-sub"),
    kpiPaid: document.getElementById("kpi-paid"),
    kpiPaidSub: document.getElementById("kpi-paid-sub"),
    kpiDue: document.getElementById("kpi-due"),
    kpiDueSub: document.getElementById("kpi-due-sub"),
    kpiGate: document.getElementById("kpi-gate"),
    kpiGateSub: document.getElementById("kpi-gate-sub"),

    tabButtons: document.querySelectorAll(".tab-btn"),
    tabPanels: {
      sell: document.getElementById("tab-panel-sell"),
      due: document.getElementById("tab-panel-due"),
      paid: document.getElementById("tab-panel-paid"),
      reports: document.getElementById("tab-panel-reports"),
    },
    countDue: document.getElementById("count-due"),
    countPaid: document.getElementById("count-paid"),

    // Reports & Print
    reportCategoryTbody: document.getElementById("report-category-tbody"),
    reportOperatorTbody: document.getElementById("report-operator-tbody"),
    printSummaryBtn: document.getElementById("print-summary-btn"),
    printDueBtn: document.getElementById("print-due-btn"),
    printPaidBtn: document.getElementById("print-paid-btn"),
    printReportSheet: document.getElementById("print-report-sheet"),

    searchDue: document.getElementById("search-due"),
    searchPaid: document.getElementById("search-paid"),
    filterPills: document.querySelectorAll(".filter-pill"),
    dueShowingMeta: document.getElementById("due-showing-meta"),
    paidShowingMeta: document.getElementById("paid-showing-meta"),
    dueListContainer: document.getElementById("due-list-container"),
    paidListContainer: document.getElementById("paid-list-container"),

    // Sell Form & Picker
    sellForm: document.getElementById("sell-card-form"),
    sellPickerAvailPill: document.getElementById("sell-picker-avail-pill"),
    sellRangeFrom: document.getElementById("sell-range-from"),
    sellRangeTo: document.getElementById("sell-range-to"),
    sellRangeBtn: document.getElementById("sell-range-btn"),
    sellClearBtn: document.getElementById("sell-clear-btn"),
    sellSerialGrid: document.getElementById("sell-serial-grid"),
    sellCardCountPill: document.getElementById("sell-card-count-pill"),
    sellSummaryAuto: document.getElementById("sell-summary-auto"),
    sellSelectedChips: document.getElementById("sell-selected-chips"),
    sellDonorName: document.getElementById("sell-donor-name"),
    sellPhone: document.getElementById("sell-phone"),
    sellAgreed: document.getElementById("sell-agreed"),
    sellAgreedHint: document.getElementById("sell-agreed-hint"),
    resetAgreedBtn: document.getElementById("reset-agreed-btn"),
    sellStatusHint: document.getElementById("sell-status-hint"),
    sellGateEntry: document.getElementById("sell-gate-entry"),
    sellSubmitBtn: document.getElementById("sell-submit-btn"),

    catButtons: document.querySelectorAll(".cat-btn"),
    payStatusButtons: document.querySelectorAll(".pay-status-btn"),

    // Modals
    returnModal: document.getElementById("return-modal"),
    returnModalTitle: document.getElementById("return-modal-title"),
    returnModalDesc: document.getElementById("return-modal-desc"),
    cancelReturnBtn: document.getElementById("cancel-return-btn"),
    confirmReturnBtn: document.getElementById("confirm-return-btn"),

    editModal: document.getElementById("edit-modal"),
    closeEditModal: document.getElementById("close-edit-modal"),
    cancelEditBtn: document.getElementById("cancel-edit-btn"),
    editForm: document.getElementById("edit-form"),
    editSerial: document.getElementById("edit-serial"),
    editCategory: document.getElementById("edit-category"),
    editDonorName: document.getElementById("edit-donor-name"),
    editPhone: document.getElementById("edit-phone"),
    editAgreed: document.getElementById("edit-agreed"),
    editPaid: document.getElementById("edit-paid"),
    editBalancePreview: document.getElementById("edit-balance-preview"),
    saveEditBtn: document.getElementById("save-edit-btn"),

    stockModal: document.getElementById("stock-modal"),
    stockAvailableSummary: document.getElementById("stock-available-summary"),
    closeStockModal: document.getElementById("close-stock-modal"),
    cancelStockBtn: document.getElementById("cancel-stock-btn"),
    stockForm: document.getElementById("stock-form"),
    stockCategory: document.getElementById("stock-category"),
    stockStart: document.getElementById("stock-start"),
    stockEnd: document.getElementById("stock-end"),
    stockPreview: document.getElementById("stock-preview"),
    stockSubmitBtn: document.getElementById("stock-submit-btn"),
  };

  // ================================
  // API Helper (CORS-Safe POST)
  // ================================
  async function postApi(payload) {
    const response = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Network error (${response.status})`);
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error("Invalid JSON response from server.");
    }

    if (!data || data.success === false) {
      throw new Error((data && data.message) || "Request failed.");
    }

    return data;
  }

  // ================================
  // Formatting, Sorting & Helpers
  // ================================
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatCurrency(amount) {
    const num = Number(amount) || 0;
    return "₹" + num.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  }

  function formatTimestamp(rawTs) {
    if (!rawTs) return "";
    const str = String(rawTs).trim();
    const date = new Date(str);
    if (!Number.isNaN(date.getTime()) && /\d{4}-\d{2}-\d{2}/.test(str)) {
      return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
    return str;
  }

  function compareSerials(a, b) {
    return String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }

  function normalizeCard(raw) {
    const serialNo = String(
      raw.serialNo ?? raw.Serial_No ?? raw.serial_no ?? raw.serial ?? ""
    ).trim();
    const category = String(raw.category ?? raw.Category ?? "General").trim() || "General";
    const donorName = String(
      raw.donorName ?? raw.Donor_Name ?? raw.donor_name ?? ""
    ).trim();
    const phone = String(
      raw.phone ?? raw.Phone ?? raw.phoneNumber ?? raw.Phone_Number ?? ""
    ).trim();

    const agreedAmount =
      Number(raw.agreedAmount ?? raw.Agreed_Amount ?? raw.agreed_amount ?? raw.amount ?? 0) || 0;
    const paidAmount =
      Number(raw.paidAmount ?? raw.Paid_Amount ?? raw.paid_amount ?? 0) || 0;

    const rawDue = raw.dueAmount ?? raw.Due_Amount ?? raw.due_amount;
    const dueAmount =
      rawDue !== undefined && rawDue !== ""
        ? Number(rawDue) || 0
        : Math.max(0, agreedAmount - paidAmount);

    const gateEntry = String(
      raw.gateEntry ?? raw.Gate_Entry ?? raw.gate_entry ?? raw.gateStatus ?? ""
    ).trim();
    const status = String(raw.status ?? raw.Status ?? "").trim();
    const issuedBy = String(
      raw.issuedBy ?? raw.Issued_By ?? raw.issued_by ?? raw.operator ?? ""
    ).trim();
    const timestamp = raw.timestamp ?? raw.Timestamp ?? raw.updatedAt ?? raw.createdAt ?? "";

    return {
      serialNo,
      category,
      donorName,
      phone,
      agreedAmount,
      paidAmount,
      dueAmount,
      gateEntry,
      status,
      issuedBy,
      timestamp,
    };
  }

  function isCardSold(card) {
    const st = card.status.toLowerCase();
    return card.donorName !== "" && st !== "returned" && st !== "available";
  }

  function isCardDue(card) {
    if (!isCardSold(card)) return false;
    const st = card.status.toLowerCase();
    return card.dueAmount > 0 || st === "due" || st === "partial";
  }

  function isCardPaid(card) {
    if (!isCardSold(card)) return false;
    const st = card.status.toLowerCase();
    return card.dueAmount === 0 && st === "paid";
  }

  function isGateEntered(gateEntry) {
    const val = String(gateEntry || "").trim().toLowerCase();
    return val === "allowed" || val === "entered";
  }

  function isAdminRole(role) {
    return String(role || "").trim().toUpperCase() === "ADMIN";
  }

  // ================================
  // UI Helpers: Toast & Button Loading
  // ================================
  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
    el.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(-8px)";
      toast.style.transition = "opacity 0.18s ease, transform 0.18s ease";
      setTimeout(() => toast.remove(), 200);
    }, 3200);
  }

  function setButtonLoading(button, isLoading, loadingText) {
    if (!button) return;
    const label = button.querySelector(".btn-label");
    const spinner = button.querySelector(".spinner");

    if (isLoading) {
      if (label && !button.dataset.origLabel) {
        button.dataset.origLabel = label.textContent;
      }
      if (label && loadingText) {
        label.textContent = loadingText;
      }
      if (spinner) spinner.classList.remove("hidden");
      button.disabled = true;
    } else {
      if (label && button.dataset.origLabel) {
        label.textContent = button.dataset.origLabel;
      }
      if (spinner) spinner.classList.add("hidden");
      button.disabled = false;
    }
  }

  // ================================
  // Session Management
  // ================================
  function saveSession(session) {
    state.session = session;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    state.session = null;
    state.cards = [];
    state.settlingTarget = null;
    state.activeGroupChip = null;
    state.pendingReturnSerial = null;
    state.sellSelected.clear();
    sessionStorage.removeItem(SESSION_KEY);
  }

  function restoreSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.pin && parsed.operator) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }

  // ================================
  // View Switching & Data Loading
  // ================================
  function enterApp(session) {
    state.session = session;
    el.loginScreen.classList.add("hidden");
    el.appShell.classList.remove("hidden");

    const roleUpper = String(session.role || "OPERATOR").trim().toUpperCase();
    el.navOperatorName.textContent = session.operator;
    el.navRoleBadge.textContent = roleUpper;
    el.navRoleBadge.classList.toggle("role-admin", isAdminRole(roleUpper));
    el.openStockBtn.classList.toggle("hidden", !isAdminRole(roleUpper));

    switchTab("sell");
    loadCards();
  }

  function exitApp() {
    clearSession();
    closeReturnModal();
    closeEditModal();
    closeStockModal();
    el.appShell.classList.add("hidden");
    el.loginScreen.classList.remove("hidden");
    el.pinInput.value = "";
    el.loginError.classList.add("hidden");
    el.pinInput.focus();
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    el.tabButtons.forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    Object.entries(el.tabPanels).forEach(([key, panel]) => {
      const isActive = key === tabName;
      panel.classList.toggle("hidden", !isActive);
      panel.classList.toggle("active", isActive);
    });
  }

  async function loadCards(showRefreshToast = false) {
    if (state.isLoadingCards) return;
    state.isLoadingCards = true;
    const icon = el.refreshBtn.querySelector(".refresh-icon");
    if (icon) icon.classList.add("is-spinning");
    el.refreshBtn.disabled = true;

    try {
      const data = await postApi({ action: "getCards" });
      const rawList = Array.isArray(data.cards) ? data.cards : [];
      state.cards = rawList.map(normalizeCard).sort((a, b) => compareSerials(a.serialNo, b.serialNo));
      state.settlingTarget = null;
      if (state.activeGroupChip) {
        const exists = state.cards.some(
          (c) => c.serialNo === state.activeGroupChip.serialNo && isCardSold(c)
        );
        if (!exists) state.activeGroupChip = null;
      }

      // Prune selections that are no longer valid after refresh
      pruneSelectionToAvailable(state.sellSelected, state.sellCategory);

      renderAll();
      if (showRefreshToast) {
        showToast("Khata refreshed", "success");
      }
    } catch (err) {
      showToast(err.message || "Failed to load cards.", "error");
    } finally {
      state.isLoadingCards = false;
      if (icon) icon.classList.remove("is-spinning");
      el.refreshBtn.disabled = false;
    }
  }

  function pruneSelectionToAvailable(selectedSet, category) {
    const availableSet = new Set(
      state.cards
        .filter((c) => !isCardSold(c) && c.category.toLowerCase() === category.toLowerCase())
        .map((c) => c.serialNo)
    );
    Array.from(selectedSet).forEach((s) => {
      if (!availableSet.has(s)) selectedSet.delete(s);
    });
  }

  function renderAll() {
    renderDashboard();
    renderSellPicker();
    renderReports();
  }

  // ================================
  // Reports & Print Export
  // ================================
  function computeReportData() {
    const createBucket = (label) => ({
      label,
      totalStock: 0,
      sold: 0,
      available: 0,
      agreed: 0,
      collected: 0,
      due: 0,
      gateEntered: 0,
    });

    const gen = createBucket("General (₹500)");
    const vip = createBucket("VIP (₹1,000)");
    const grand = createBucket("Grand Total");

    const operatorMap = new Map();

    state.cards.forEach((c) => {
      const bucket = c.category.toLowerCase() === "vip" ? vip : gen;
      const sold = isCardSold(c);

      bucket.totalStock += 1;
      grand.totalStock += 1;

      if (sold) {
        bucket.sold += 1;
        bucket.agreed += c.agreedAmount;
        bucket.collected += c.paidAmount;
        bucket.due += c.dueAmount;

        grand.sold += 1;
        grand.agreed += c.agreedAmount;
        grand.collected += c.paidAmount;
        grand.due += c.dueAmount;

        if (isGateEntered(c.gateEntry)) {
          bucket.gateEntered += 1;
          grand.gateEntered += 1;
        }

        const opName = c.issuedBy || "Unassigned";
        let opRow = operatorMap.get(opName);
        if (!opRow) {
          opRow = {
            operator: opName,
            cardsSold: 0,
            collected: 0,
            pendingDue: 0,
            totalAgreed: 0,
          };
          operatorMap.set(opName, opRow);
        }
        opRow.cardsSold += 1;
        opRow.collected += c.paidAmount;
        opRow.pendingDue += c.dueAmount;
        opRow.totalAgreed += c.agreedAmount;
      } else {
        bucket.available += 1;
        grand.available += 1;
      }
    });

    const operators = Array.from(operatorMap.values()).sort(
      (a, b) => b.collected - a.collected || a.operator.localeCompare(b.operator)
    );

    return {
      categoryRows: [gen, vip, grand],
      operators,
      operatorTotals: {
        cardsSold: grand.sold,
        collected: grand.collected,
        pendingDue: grand.due,
        totalAgreed: grand.agreed,
      },
    };
  }

  function buildCategorySummaryRowsHtml(categoryRows) {
    return categoryRows
      .map((row, idx) => {
        const isTotal = idx === categoryRows.length - 1;
        return `
          <tr class="${isTotal ? "row-grand-total" : ""}">
            <td><strong>${escapeHtml(row.label)}</strong></td>
            <td class="num">${row.totalStock.toLocaleString("en-IN")}</td>
            <td class="num">${row.sold.toLocaleString("en-IN")}</td>
            <td class="num">${row.available.toLocaleString("en-IN")}</td>
            <td class="num">${formatCurrency(row.agreed)}</td>
            <td class="num text-emerald">${formatCurrency(row.collected)}</td>
            <td class="num text-rose">${formatCurrency(row.due)}</td>
            <td class="num">${row.gateEntered.toLocaleString("en-IN")}</td>
          </tr>
        `;
      })
      .join("");
  }

  function buildOperatorSummaryRowsHtml(operators, totals) {
    if (operators.length === 0) {
      return `<tr><td colspan="5" class="table-empty-cell">No sold cards recorded yet.</td></tr>`;
    }

    const rowsHtml = operators
      .map(
        (op) => `
          <tr>
            <td><strong>${escapeHtml(op.operator)}</strong></td>
            <td class="num">${op.cardsSold.toLocaleString("en-IN")}</td>
            <td class="num text-emerald">${formatCurrency(op.collected)}</td>
            <td class="num text-rose">${formatCurrency(op.pendingDue)}</td>
            <td class="num">${formatCurrency(op.totalAgreed)}</td>
          </tr>
        `
      )
      .join("");

    const totalRowHtml = `
      <tr class="row-grand-total">
        <td><strong>Grand Total</strong></td>
        <td class="num">${totals.cardsSold.toLocaleString("en-IN")}</td>
        <td class="num text-emerald">${formatCurrency(totals.collected)}</td>
        <td class="num text-rose">${formatCurrency(totals.pendingDue)}</td>
        <td class="num">${formatCurrency(totals.totalAgreed)}</td>
      </tr>
    `;

    return rowsHtml + totalRowHtml;
  }

  function renderReports() {
    const { categoryRows, operators, operatorTotals } = computeReportData();
    el.reportCategoryTbody.innerHTML = buildCategorySummaryRowsHtml(categoryRows);
    el.reportOperatorTbody.innerHTML = buildOperatorSummaryRowsHtml(operators, operatorTotals);
  }

  function printReport(mode) {
    const nowText = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const generatedBy = state.session ? state.session.operator : "Operator";

    const titles = {
      summary: "Full Stock & Financial Summary",
      due: "Pending Due Cards List",
      paid: "Paid Cards Collection List",
    };

    const headerHtml = `
      <header class="print-header">
        <div class="print-header-left">
          <img src="./club-logo.png" alt="Jateshwar Pragati Sangha" class="print-logo" />
          <div>
            <h1 class="print-club-title">Jateshwar Pragati Sangha — Official Donor Card Report</h1>
            <p class="print-club-sub">${escapeHtml(titles[mode] || "Official Report")}</p>
          </div>
        </div>
        <div class="print-meta">
          <div>Generated: ${escapeHtml(nowText)}</div>
          <div>By: ${escapeHtml(generatedBy)}</div>
        </div>
      </header>
    `;

    let bodyHtml = "";

    if (mode === "summary") {
      const { categoryRows, operators, operatorTotals } = computeReportData();
      bodyHtml = `
        <h2 class="print-section-title">Category-Wise Stock &amp; Finance Summary</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th>Category</th>
              <th class="num">Total Stock</th>
              <th class="num">Sold</th>
              <th class="num">Available</th>
              <th class="num">Agreed (₹)</th>
              <th class="num">Collected (₹)</th>
              <th class="num">Due (₹)</th>
              <th class="num">Gate Entered</th>
            </tr>
          </thead>
          <tbody>${buildCategorySummaryRowsHtml(categoryRows)}</tbody>
        </table>

        <h2 class="print-section-title">Operator-Wise Collection Summary (Cashier Handover)</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th>Operator</th>
              <th class="num">Cards Sold</th>
              <th class="num">Collected (₹)</th>
              <th class="num">Pending Due (₹)</th>
              <th class="num">Total Agreed (₹)</th>
            </tr>
          </thead>
          <tbody>${buildOperatorSummaryRowsHtml(operators, operatorTotals)}</tbody>
        </table>
      `;
    } else if (mode === "due") {
      const dueCards = state.cards.filter(isCardDue);
      let sumAgreed = 0;
      let sumPaid = 0;
      let sumDue = 0;

      const rowsHtml =
        dueCards.length === 0
          ? `<tr><td colspan="8" class="table-empty-cell">No pending due cards.</td></tr>`
          : dueCards
              .map((c) => {
                sumAgreed += c.agreedAmount;
                sumPaid += c.paidAmount;
                sumDue += c.dueAmount;
                return `
                  <tr>
                    <td>#${escapeHtml(c.serialNo)}</td>
                    <td>${escapeHtml(c.category)}</td>
                    <td>${escapeHtml(c.donorName)}</td>
                    <td>${escapeHtml(c.phone || "—")}</td>
                    <td class="num">${formatCurrency(c.agreedAmount)}</td>
                    <td class="num">${formatCurrency(c.paidAmount)}</td>
                    <td class="num"><strong>${formatCurrency(c.dueAmount)}</strong></td>
                    <td>${escapeHtml(c.issuedBy || "—")}</td>
                  </tr>
                `;
              })
              .join("") +
            `
              <tr class="row-grand-total">
                <td colspan="4">Total (${dueCards.length} Due Cards)</td>
                <td class="num">${formatCurrency(sumAgreed)}</td>
                <td class="num">${formatCurrency(sumPaid)}</td>
                <td class="num">${formatCurrency(sumDue)}</td>
                <td></td>
              </tr>
            `;

      bodyHtml = `
        <table class="print-table">
          <thead>
            <tr>
              <th>Serial</th>
              <th>Category</th>
              <th>Donor Name</th>
              <th>Phone</th>
              <th class="num">Agreed (₹)</th>
              <th class="num">Paid (₹)</th>
              <th class="num">Due (₹)</th>
              <th>Operator</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;
    } else if (mode === "paid") {
      const paidCards = state.cards.filter(isCardPaid);
      let sumAgreed = 0;
      let sumPaid = 0;

      const rowsHtml =
        paidCards.length === 0
          ? `<tr><td colspan="8" class="table-empty-cell">No paid cards recorded.</td></tr>`
          : paidCards
              .map((c) => {
                sumAgreed += c.agreedAmount;
                sumPaid += c.paidAmount;
                return `
                  <tr>
                    <td>#${escapeHtml(c.serialNo)}</td>
                    <td>${escapeHtml(c.category)}</td>
                    <td>${escapeHtml(c.donorName)}</td>
                    <td>${escapeHtml(c.phone || "—")}</td>
                    <td class="num">${formatCurrency(c.agreedAmount)}</td>
                    <td class="num"><strong>${formatCurrency(c.paidAmount)}</strong></td>
                    <td>${escapeHtml(isGateEntered(c.gateEntry) ? c.gateEntry : "Pending")}</td>
                    <td>${escapeHtml(c.issuedBy || "—")}</td>
                  </tr>
                `;
              })
              .join("") +
            `
              <tr class="row-grand-total">
                <td colspan="4">Total (${paidCards.length} Paid Cards)</td>
                <td class="num">${formatCurrency(sumAgreed)}</td>
                <td class="num">${formatCurrency(sumPaid)}</td>
                <td colspan="2"></td>
              </tr>
            `;

      bodyHtml = `
        <table class="print-table">
          <thead>
            <tr>
              <th>Serial</th>
              <th>Category</th>
              <th>Donor Name</th>
              <th>Phone</th>
              <th class="num">Agreed (₹)</th>
              <th class="num">Paid (₹)</th>
              <th>Gate</th>
              <th>Operator</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;
    }

    el.printReportSheet.innerHTML = headerHtml + bodyHtml;
    window.print();
  }

  // ================================
  // Dashboard, Due List & Paid List
  // ================================
  function renderDashboard() {
    let genAvail = 0;
    let genSold = 0;
    let vipAvail = 0;
    let vipSold = 0;

    state.cards.forEach((c) => {
      const isVip = c.category.toLowerCase() === "vip";
      const sold = isCardSold(c);
      if (isVip) {
        if (sold) vipSold += 1;
        else vipAvail += 1;
      } else {
        if (sold) genSold += 1;
        else genAvail += 1;
      }
    });

    const genTotal = genAvail + genSold;
    const vipTotal = vipAvail + vipSold;

    const soldCards = state.cards.filter(isCardSold);

    let totalPaid = 0;
    let totalDue = 0;
    let gateEnteredCount = 0;

    soldCards.forEach((c) => {
      totalPaid += c.paidAmount;
      totalDue += c.dueAmount;
      if (isGateEntered(c.gateEntry)) {
        gateEnteredCount += 1;
      }
    });

    const dueCards = soldCards.filter(isCardDue);
    const paidCards = soldCards.filter(isCardPaid);

    el.kpiGenAvail.textContent = `${genAvail.toLocaleString("en-IN")} Available`;
    el.kpiGenSub.textContent = `${genSold.toLocaleString("en-IN")} Sold / ${genTotal.toLocaleString("en-IN")} Total`;
    el.kpiVipAvail.textContent = `${vipAvail.toLocaleString("en-IN")} Available`;
    el.kpiVipSub.textContent = `${vipSold.toLocaleString("en-IN")} Sold / ${vipTotal.toLocaleString("en-IN")} Total`;

    el.kpiPaid.textContent = formatCurrency(totalPaid);
    el.kpiPaidSub.textContent = `${paidCards.length} settled`;
    el.kpiDue.textContent = formatCurrency(totalDue);
    el.kpiDueSub.textContent = `${dueCards.length} ${dueCards.length === 1 ? "card" : "cards"} due`;
    el.kpiGate.textContent = gateEnteredCount.toLocaleString("en-IN");
    el.kpiGateSub.textContent = `of ${soldCards.length} sold`;

    el.countDue.textContent = dueCards.length;
    el.countPaid.textContent = paidCards.length;

    renderCardList(dueCards, state.searchDue, state.filterDue, el.dueListContainer, el.dueShowingMeta, "due");
    renderCardList(paidCards, state.searchPaid, state.filterPaid, el.paidListContainer, el.paidShowingMeta, "paid");
  }

  function matchesFilters(card, query, categoryFilter) {
    if (categoryFilter !== "All") {
      if (card.category.toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
    }
    const q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    return (
      card.serialNo.toLowerCase().includes(q) ||
      card.donorName.toLowerCase().includes(q) ||
      card.phone.toLowerCase().includes(q)
    );
  }

  function getDonorGroupKey(card) {
    const nameKey = card.donorName.trim().toLowerCase();
    const phoneKey = card.phone.replace(/[^\d+]/g, "").toLowerCase();
    return `${nameKey}::${phoneKey}`;
  }

  function groupCardsByDonor(cards) {
    const groupMap = new Map();

    cards.forEach((card) => {
      const key = getDonorGroupKey(card);
      let group = groupMap.get(key);
      if (!group) {
        group = {
          key,
          donorName: card.donorName,
          phone: card.phone,
          cards: [],
          totalAgreed: 0,
          totalPaid: 0,
          totalDue: 0,
          operators: new Set(),
          latestTs: "",
        };
        groupMap.set(key, group);
      }
      if (!group.phone && card.phone) group.phone = card.phone;
      group.cards.push(card);
      group.totalAgreed += card.agreedAmount;
      group.totalPaid += card.paidAmount;
      group.totalDue += card.dueAmount;
      if (card.issuedBy) group.operators.add(card.issuedBy);
      if (card.timestamp && (!group.latestTs || String(card.timestamp) > String(group.latestTs))) {
        group.latestTs = card.timestamp;
      }
    });

    const groups = Array.from(groupMap.values());
    groups.forEach((g) => {
      g.cards.sort((a, b) => compareSerials(a.serialNo, b.serialNo));
    });
    groups.sort((a, b) => compareSerials(a.cards[0].serialNo, b.cards[0].serialNo));
    return groups;
  }

  function renderCardList(cards, query, categoryFilter, container, metaEl, mode) {
    const filtered = cards.filter((c) => matchesFilters(c, query, categoryFilter));
    const groups = groupCardsByDonor(filtered);

    if (cards.length === 0) {
      metaEl.textContent = "";
    } else if (filtered.length === cards.length) {
      metaEl.textContent = `${groups.length} ${groups.length === 1 ? "donor" : "donors"} (${cards.length} ${cards.length === 1 ? "card" : "cards"})`;
    } else {
      metaEl.textContent = `${groups.length} ${groups.length === 1 ? "donor" : "donors"} (${filtered.length} of ${cards.length})`;
    }

    if (groups.length === 0) {
      const hasFilters = String(query || "").trim() !== "" || categoryFilter !== "All";
      const title = hasFilters
        ? "No matching cards"
        : mode === "due"
          ? "No pending due cards"
          : "No paid cards yet";
      const sub = hasFilters
        ? "Try clearing your search or switching the category pill."
        : mode === "due"
          ? "All sold cards are settled."
          : "Settled cards will appear here.";

      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">${escapeHtml(title)}</p>
          <p class="empty-state-sub">${escapeHtml(sub)}</p>
        </div>
      `;
      return;
    }

    container.innerHTML = groups.map((group) => buildGroupCardHtml(group, mode)).join("");
  }

  function buildGroupCardHtml(group, mode) {
    const isSingle = group.cards.length === 1;
    const singleCard = isSingle ? group.cards[0] : null;

    const cleanTel = group.phone.replace(/[^\d+]/g, "");
    const phonePart = group.phone
      ? `<a class="donor-phone tabular" href="tel:${escapeHtml(cleanTel)}">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
             <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
           </svg>
           <span>${escapeHtml(group.phone)}</span>
         </a>`
      : "";

    const opsText = Array.from(group.operators).join(", ");
    const ts = formatTimestamp(group.latestTs);
    const metaPieces = [];
    if (opsText) metaPieces.push(`By ${escapeHtml(opsText)}`);
    if (ts) metaPieces.push(escapeHtml(ts));

    const countBadge =
      group.cards.length > 1
        ? `<span class="group-count-pill tabular">${group.cards.length} cards</span>`
        : "";

    // Active chip inside multi-card group
    const activeChipSerial =
      !isSingle &&
      state.activeGroupChip &&
      state.activeGroupChip.mode === mode &&
      state.activeGroupChip.groupKey === group.key
        ? state.activeGroupChip.serialNo
        : null;

    const serialChipsHtml = group.cards
      .map((c) => {
        const isDue = isCardDue(c);
        const gateDone = isGateEntered(c.gateEntry);
        const isActive = activeChipSerial === c.serialNo;
        const statusLabel = isDue ? "Due" : "Paid";
        const statusCls = isDue ? "chip-mini-due" : "chip-mini-paid";
        const gatePill = gateDone
          ? `<span class="chip-mini-pill chip-mini-gate">Gate In</span>`
          : "";

        return `
          <button
            type="button"
            class="serial-chip-btn${isActive ? " active" : ""}"
            data-mode="${escapeHtml(mode)}"
            data-group-key="${escapeHtml(group.key)}"
            data-serial="${escapeHtml(c.serialNo)}"
            aria-pressed="${String(isActive)}"
            title="Tap to manage #${escapeHtml(c.serialNo)}"
          >
            <span class="chip-serial-no tabular">#${escapeHtml(c.serialNo)}</span>
            <span class="chip-cat-tag">${escapeHtml(c.category)}</span>
            <span class="chip-mini-pill ${statusCls}">${statusLabel}</span>
            ${gatePill}
          </button>
        `;
      })
      .join("");

    // Payment Summary Side-by-Side
    const paidColor = group.totalPaid > 0 ? " text-emerald" : "";
    const dueColor = group.totalDue > 0 ? " text-rose" : " text-emerald";
    const paymentSummaryHtml = `
      <div class="payment-summary-bar tabular">
        <div class="pay-sum-cell">
          <span class="pay-sum-label">Agreed</span>
          <span class="pay-sum-val">${formatCurrency(group.totalAgreed)}</span>
        </div>
        <div class="pay-sum-cell">
          <span class="pay-sum-label">Paid</span>
          <span class="pay-sum-val${paidColor}">${formatCurrency(group.totalPaid)}</span>
        </div>
        <div class="pay-sum-cell">
          <span class="pay-sum-label">Due</span>
          <span class="pay-sum-val${dueColor}">${formatCurrency(group.totalDue)}</span>
        </div>
      </div>
    `;

    // Check if inline Settle drawer is open for this group (either whole group or one serial in it)
    const isSettlingThisGroup =
      mode === "due" &&
      state.settlingTarget &&
      ((state.settlingTarget.type === "group" && state.settlingTarget.key === group.key) ||
        (state.settlingTarget.type === "serial" &&
          group.cards.some((c) => c.serialNo === state.settlingTarget.key)));

    let settleDrawerHtml = "";
    if (isSettlingThisGroup) {
      const target = state.settlingTarget;
      const scopeLabel =
        target.type === "serial"
          ? `Received for #${target.key} (₹)`
          : target.serialNos.length > 1
            ? `Received for ${target.serialNos.length} cards (₹)`
            : "Received (₹)";
      settleDrawerHtml = `
        <div class="settle-drawer">
          <div class="settle-drawer-row">
            <label class="settle-drawer-label" for="active-settle-input">${escapeHtml(scopeLabel)}</label>
            <input
              type="number"
              id="active-settle-input"
              class="settle-input tabular"
              min="0"
              step="1"
              value="${escapeHtml(target.defaultAmount)}"
            />
          </div>
          <div class="settle-drawer-actions">
            <button type="button" class="btn btn-secondary btn-sm action-cancel-settle">Cancel</button>
            <button type="button" class="btn btn-emerald btn-sm action-confirm-settle">
              <span class="btn-label">Confirm Paid</span>
              <span class="spinner hidden" aria-hidden="true"></span>
            </button>
          </div>
        </div>
      `;
    }

    // Per-Serial Action Strip when a chip is selected in a multi-card group
    const activeCard = activeChipSerial
      ? group.cards.find((c) => c.serialNo === activeChipSerial)
      : null;

    let perSerialBarHtml = "";
    if (activeCard && !isSettlingThisGroup) {
      const gateDone = isGateEntered(activeCard.gateEntry);
      const chipSettleBtn =
        mode === "due"
          ? `<button type="button" class="btn btn-emerald btn-sm action-open-serial-settle" data-serial="${escapeHtml(activeCard.serialNo)}" data-due="${escapeHtml(activeCard.dueAmount)}">
               Settle #${escapeHtml(activeCard.serialNo)} (${formatCurrency(activeCard.dueAmount)})
             </button>`
          : "";
      const chipGateBtn = !gateDone
        ? `<button type="button" class="btn btn-outline-accent btn-sm action-gate-entry" data-serial="${escapeHtml(activeCard.serialNo)}">
             <span class="btn-label">Gate Entry</span>
             <span class="spinner spinner-dark hidden" aria-hidden="true"></span>
           </button>`
        : "";
      const chipEditBtn = `<button type="button" class="btn btn-outline-slate btn-sm action-open-edit" data-serial="${escapeHtml(activeCard.serialNo)}">Edit</button>`;
      const chipReturnBtn =
        mode === "due"
          ? `<button type="button" class="btn btn-outline-rose btn-sm action-open-return" data-serial="${escapeHtml(activeCard.serialNo)}">Return</button>`
          : "";

      perSerialBarHtml = `
        <div class="per-serial-bar">
          <div class="per-serial-head">
            <span class="tabular">Card #${escapeHtml(activeCard.serialNo)} • ${escapeHtml(activeCard.category)}</span>
            <button type="button" class="link-btn action-close-chip">Close</button>
          </div>
          <div class="per-serial-actions">
            ${chipSettleBtn}${chipGateBtn}${chipEditBtn}${chipReturnBtn}
          </div>
        </div>
      `;
    }

    // Bottom Actions Bar
    let actionsHtml = "";
    if (!isSettlingThisGroup) {
      if (isSingle && singleCard) {
        const gateDone = isGateEntered(singleCard.gateEntry);
        const settleBtn =
          mode === "due"
            ? `<button type="button" class="btn btn-emerald btn-sm action-open-group-settle" data-group-key="${escapeHtml(group.key)}" data-mode="${escapeHtml(mode)}">
                 Settle / Paid
               </button>`
            : "";
        const gateBtn = !gateDone
          ? `<button type="button" class="btn btn-outline-accent btn-sm action-gate-entry" data-serial="${escapeHtml(singleCard.serialNo)}">
               <span class="btn-label">Gate Entry</span>
               <span class="spinner spinner-dark hidden" aria-hidden="true"></span>
             </button>`
          : "";
        const editBtn = `<button type="button" class="btn btn-outline-slate btn-sm action-open-edit" data-serial="${escapeHtml(singleCard.serialNo)}">Edit</button>`;
        const returnBtn =
          mode === "due"
            ? `<button type="button" class="btn btn-outline-rose btn-sm action-open-return" data-serial="${escapeHtml(singleCard.serialNo)}">Return</button>`
            : "";

        actionsHtml = `<div class="card-actions">${settleBtn}${gateBtn}${editBtn}${returnBtn}</div>`;
      } else {
        // Multi-card group
        const groupSettleBtn =
          mode === "due"
            ? `<button type="button" class="btn btn-emerald btn-sm action-open-group-settle" data-group-key="${escapeHtml(group.key)}" data-mode="${escapeHtml(mode)}">
                 Settle All Due (${formatCurrency(group.totalDue)})
               </button>`
            : "";
        const hintText = !activeCard
          ? `<span class="chip-tap-hint">Tap any #serial chip for ${mode === "due" ? "Gate Entry, Edit, or Return" : "Gate Entry or Edit"}</span>`
          : "";
        if (groupSettleBtn || hintText) {
          actionsHtml = `<div class="card-actions">${groupSettleBtn}${hintText}</div>`;
        }
      }
    }

    return `
      <article class="donor-card" data-group-key="${escapeHtml(group.key)}">
        <div class="group-header-row">
          <div class="card-identity">
            <h3 class="donor-name">${escapeHtml(group.donorName)}</h3>
            <div class="donor-subline">
              ${phonePart}
              ${metaPieces.length ? `<span>${metaPieces.join(" • ")}</span>` : ""}
            </div>
          </div>
          ${countBadge}
        </div>

        <div class="serial-chips-wrap">
          ${serialChipsHtml}
        </div>

        ${paymentSummaryHtml}
        ${perSerialBarHtml}
        ${settleDrawerHtml}
        ${actionsHtml}
      </article>
    `;
  }

  // ================================
  // IRCTC-Style Serial Picker (+ Sell Card)
  // ================================
  function renderSellPicker() {
    const catLower = state.sellCategory.toLowerCase();
    const catCards = state.cards.filter((c) => c.category.toLowerCase() === catLower);
    const availableCards = catCards.filter((c) => !isCardSold(c));

    el.sellPickerAvailPill.textContent = `${availableCards.length} available`;

    // Populate Range dropdowns with available serials
    if (availableCards.length === 0) {
      el.sellRangeFrom.innerHTML = `<option value="">From</option>`;
      el.sellRangeTo.innerHTML = `<option value="">To</option>`;
      el.sellRangeFrom.disabled = true;
      el.sellRangeTo.disabled = true;
    } else {
      const prevFrom = el.sellRangeFrom.value;
      const prevTo = el.sellRangeTo.value;
      const optionsHtml = availableCards
        .map((c) => `<option value="${escapeHtml(c.serialNo)}">#${escapeHtml(c.serialNo)}</option>`)
        .join("");
      el.sellRangeFrom.innerHTML = optionsHtml;
      el.sellRangeTo.innerHTML = optionsHtml;
      el.sellRangeFrom.disabled = false;
      el.sellRangeTo.disabled = false;

      if (availableCards.some((c) => c.serialNo === prevFrom)) {
        el.sellRangeFrom.value = prevFrom;
      } else {
        el.sellRangeFrom.value = availableCards[0].serialNo;
      }

      if (availableCards.some((c) => c.serialNo === prevTo)) {
        el.sellRangeTo.value = prevTo;
      } else {
        const defaultIdx = Math.min(4, availableCards.length - 1);
        el.sellRangeTo.value = availableCards[defaultIdx].serialNo;
      }
    }

    // Render Serial Tiles Grid
    if (catCards.length === 0) {
      el.sellSerialGrid.innerHTML = `
        <div class="grid-empty-msg">
          No <strong>${escapeHtml(state.sellCategory)}</strong> stock found yet. An Admin can add serial ranges using <strong>+ Stock</strong> in the top bar.
        </div>
      `;
    } else {
      el.sellSerialGrid.innerHTML = catCards
        .map((c) => {
          const sold = isCardSold(c);
          const selected = !sold && state.sellSelected.has(c.serialNo);
          const tooltip = sold
            ? `Sold to ${c.donorName} (${c.status || (c.dueAmount > 0 ? "Due" : "Paid")})`
            : `Available #${c.serialNo} (${state.sellCategory})`;
          const cls = `serial-tile tabular${selected ? " selected" : ""}${sold ? " locked" : ""}`;
          return `
            <button
              type="button"
              class="${cls}"
              data-serial="${escapeHtml(c.serialNo)}"
              title="${escapeHtml(tooltip)}"
              aria-label="${escapeHtml(tooltip)}"
              aria-pressed="${String(selected)}"
              ${sold ? "disabled" : ""}
            >
              ${selected ? CHECKMARK_SVG : ""}
              <span>#${escapeHtml(c.serialNo)}</span>
            </button>
          `;
        })
        .join("");
    }

    updateSellPickerSummary();
  }

  function updateSellPickerSummary() {
    const selectedList = Array.from(state.sellSelected).sort(compareSerials);
    const count = selectedList.length;
    const unitPrice = CATEGORY_PRICES[state.sellCategory] || 500;
    const autoTotal = count * unitPrice;

    el.sellCardCountPill.textContent = `${count} selected`;
    el.sellSummaryAuto.textContent =
      count > 0 ? `Auto: ${count} × ${formatCurrency(unitPrice)} = ${formatCurrency(autoTotal)}` : "";
    el.sellAgreedHint.textContent = `Auto: ${count} × ${formatCurrency(unitPrice)} (freely editable)`;

    if (!state.isSellAgreedManual) {
      el.sellAgreed.value = String(autoTotal);
      el.resetAgreedBtn.classList.add("hidden");
    } else {
      el.resetAgreedBtn.classList.remove("hidden");
    }

    if (count === 0) {
      el.sellSelectedChips.innerHTML = `<span class="field-hint">Tap serial tiles above to select cards.</span>`;
    } else {
      el.sellSelectedChips.innerHTML = selectedList
        .map(
          (s) => `
            <span class="selected-chip tabular">
              #${escapeHtml(s)}
              <button type="button" class="chip-remove" data-serial="${escapeHtml(s)}" aria-label="Remove #${escapeHtml(s)}">&times;</button>
            </span>
          `
        )
        .join("");
    }

    updateSellStatusHint();
  }

  function updateSellStatusHint() {
    const agreed = Math.max(0, Number(el.sellAgreed.value) || 0);
    if (state.sellPaymentStatus === "paid") {
      el.sellStatusHint.textContent = `Recorded as Paid (${formatCurrency(agreed)} received)`;
      el.sellStatusHint.className = "field-hint text-emerald";
    } else {
      el.sellStatusHint.textContent = `Recorded as Due (${formatCurrency(agreed)} pending)`;
      el.sellStatusHint.className = "field-hint text-rose";
    }
  }

  function handleSellGridClick(event) {
    const tile = event.target.closest(".serial-tile");
    if (!tile || tile.disabled) return;

    const serialNo = tile.dataset.serial;
    if (state.sellSelected.has(serialNo)) {
      state.sellSelected.delete(serialNo);
    } else {
      state.sellSelected.add(serialNo);
    }
    renderSellPicker();
  }

  function handleSellChipRemove(event) {
    const btn = event.target.closest(".chip-remove");
    if (!btn) return;
    state.sellSelected.delete(btn.dataset.serial);
    renderSellPicker();
  }

  function handleSellSelectRange() {
    const fromVal = el.sellRangeFrom.value;
    const toVal = el.sellRangeTo.value;
    if (!fromVal || !toVal) {
      showToast("No available serial range to select.", "info");
      return;
    }

    const catLower = state.sellCategory.toLowerCase();
    const catCards = state.cards.filter((c) => c.category.toLowerCase() === catLower);

    const startSerial = compareSerials(fromVal, toVal) <= 0 ? fromVal : toVal;
    const endSerial = compareSerials(fromVal, toVal) <= 0 ? toVal : fromVal;

    let added = 0;
    let skippedSold = 0;

    catCards.forEach((c) => {
      if (compareSerials(c.serialNo, startSerial) >= 0 && compareSerials(c.serialNo, endSerial) <= 0) {
        if (isCardSold(c)) {
          skippedSold += 1;
        } else {
          if (!state.sellSelected.has(c.serialNo)) added += 1;
          state.sellSelected.add(c.serialNo);
        }
      }
    });

    renderSellPicker();
    if (skippedSold > 0) {
      showToast(`Selected ${added} available card(s); skipped ${skippedSold} already sold.`, "info");
    } else if (added > 0) {
      showToast(`Added ${added} card(s) (#${startSerial} to #${endSerial}).`, "success");
    }
  }

  function handleSellClear() {
    state.sellSelected.clear();
    state.isSellAgreedManual = false;
    renderSellPicker();
  }

  // ================================
  // Card Quick Actions (Due & Paid Lists)
  // ================================
  async function settleSerialsWithFallback(serialNos, receivedAmount) {
    if (serialNos.length === 1) {
      return postApi({
        action: "markPaid",
        serialNo: serialNos[0],
        receivedAmount,
        operator: state.session.operator,
      });
    }

    try {
      return await postApi({
        action: "bulkSettle",
        serialNos,
        receivedAmount,
        operator: state.session.operator,
      });
    } catch (err) {
      if (!/invalid action/i.test(String(err.message || ""))) {
        throw err;
      }

      // Fallback: distribute receivedAmount proportionally across individual markPaid calls
      const targetCards = serialNos.map((s) => state.cards.find((c) => c.serialNo === s)).filter(Boolean);
      const totalDue = targetCards.reduce((sum, c) => sum + c.dueAmount, 0);
      let remaining = receivedAmount;

      for (let i = 0; i < targetCards.length; i += 1) {
        const card = targetCards[i];
        const share =
          i === targetCards.length - 1
            ? remaining
            : totalDue > 0
              ? Math.round((receivedAmount * card.dueAmount) / totalDue)
              : Math.round(remaining / (targetCards.length - i));
        remaining = Math.max(0, remaining - share);
        await postApi({
          action: "markPaid",
          serialNo: card.serialNo,
          receivedAmount: share,
          operator: state.session.operator,
        });
      }
      return { success: true, message: `Settled ${serialNos.length} card(s).` };
    }
  }

  async function handleCardListClick(event) {
    const chipBtn = event.target.closest(".serial-chip-btn");
    if (chipBtn) {
      const mode = chipBtn.dataset.mode;
      const groupKey = chipBtn.dataset.groupKey;
      const serialNo = chipBtn.dataset.serial;
      const cardEl = chipBtn.closest(".donor-card");
      const chipCount = cardEl ? cardEl.querySelectorAll(".serial-chip-btn").length : 0;

      if (chipCount <= 1) return;

      const isSame =
        state.activeGroupChip &&
        state.activeGroupChip.mode === mode &&
        state.activeGroupChip.groupKey === groupKey &&
        state.activeGroupChip.serialNo === serialNo;

      state.activeGroupChip = isSame ? null : { mode, groupKey, serialNo };
      renderDashboard();
      return;
    }

    const closeChipBtn = event.target.closest(".action-close-chip");
    if (closeChipBtn) {
      state.activeGroupChip = null;
      renderDashboard();
      return;
    }

    const openGroupSettleBtn = event.target.closest(".action-open-group-settle");
    if (openGroupSettleBtn) {
      const groupKey = openGroupSettleBtn.dataset.groupKey;
      const groupDueCards = state.cards
        .filter(isCardDue)
        .filter((c) => matchesFilters(c, state.searchDue, state.filterDue) && getDonorGroupKey(c) === groupKey);

      if (groupDueCards.length === 0) return;

      const totalDue = groupDueCards.reduce((sum, c) => sum + c.dueAmount, 0);
      state.settlingTarget = {
        type: "group",
        key: groupKey,
        serialNos: groupDueCards.map((c) => c.serialNo),
        defaultAmount: totalDue,
      };
      renderDashboard();
      const input = document.getElementById("active-settle-input");
      if (input) {
        input.focus();
        input.select();
      }
      return;
    }

    const openSerialSettleBtn = event.target.closest(".action-open-serial-settle");
    if (openSerialSettleBtn) {
      const serialNo = openSerialSettleBtn.dataset.serial;
      const due = Number(openSerialSettleBtn.dataset.due) || 0;
      state.settlingTarget = {
        type: "serial",
        key: serialNo,
        serialNos: [serialNo],
        defaultAmount: due,
      };
      renderDashboard();
      const input = document.getElementById("active-settle-input");
      if (input) {
        input.focus();
        input.select();
      }
      return;
    }

    const cancelSettleBtn = event.target.closest(".action-cancel-settle");
    if (cancelSettleBtn) {
      state.settlingTarget = null;
      renderDashboard();
      return;
    }

    const confirmSettleBtn = event.target.closest(".action-confirm-settle");
    if (confirmSettleBtn && !confirmSettleBtn.disabled) {
      const target = state.settlingTarget;
      if (!target || !target.serialNos.length || !state.session) return;

      const drawer = confirmSettleBtn.closest(".settle-drawer");
      const input = drawer ? drawer.querySelector(".settle-input") : null;
      const receivedAmount = Number(input ? input.value : 0);

      if (Number.isNaN(receivedAmount) || receivedAmount < 0) {
        showToast("Enter a valid received amount.", "error");
        if (input) input.focus();
        return;
      }

      setButtonLoading(confirmSettleBtn, true, "Saving...");
      try {
        const res = await settleSerialsWithFallback(target.serialNos, receivedAmount);
        showToast(
          res.message ||
            `Settled ${target.serialNos.length} card(s) (${formatCurrency(receivedAmount)}).`,
          "success"
        );
        state.settlingTarget = null;
        state.activeGroupChip = null;
        await loadCards();
      } catch (err) {
        showToast(err.message || "Failed to settle card(s).", "error");
        setButtonLoading(confirmSettleBtn, false);
      }
      return;
    }

    const gateBtn = event.target.closest(".action-gate-entry");
    if (gateBtn && !gateBtn.disabled) {
      const serialNo = gateBtn.dataset.serial;
      if (!serialNo || !state.session) return;

      setButtonLoading(gateBtn, true, "Allowing...");
      try {
        const res = await postApi({
          action: "gateEntry",
          serialNo,
          operator: state.session.operator,
        });
        showToast(res.message || `Gate entry allowed for #${serialNo}.`, "success");
        await loadCards();
      } catch (err) {
        showToast(err.message || "Failed to update gate entry.", "error");
        setButtonLoading(gateBtn, false);
      }
      return;
    }

    const editBtn = event.target.closest(".action-open-edit");
    if (editBtn) {
      openEditModal(editBtn.dataset.serial);
      return;
    }

    const returnBtn = event.target.closest(".action-open-return");
    if (returnBtn) {
      openReturnModal(returnBtn.dataset.serial);
    }
  }

  function handleDueListKeydown(event) {
    const settleInput = event.target.closest(".settle-input");
    if (!settleInput) return;

    if (event.key === "Enter") {
      event.preventDefault();
      const drawer = settleInput.closest(".settle-drawer");
      const confirmBtn = drawer ? drawer.querySelector(".action-confirm-settle") : null;
      if (confirmBtn) confirmBtn.click();
    } else if (event.key === "Escape") {
      state.settlingTarget = null;
      renderDashboard();
    }
  }

  // ================================
  // Return Card Modal
  // ================================
  function openReturnModal(serialNo) {
    if (!serialNo) return;
    state.pendingReturnSerial = serialNo;
    el.returnModalTitle.textContent = "Return Unsold Card?";
    el.returnModalDesc.textContent = `Mark card #${serialNo} as returned unsold from the market?`;
    el.returnModal.classList.remove("hidden");
    el.confirmReturnBtn.focus();
  }

  function closeReturnModal() {
    state.pendingReturnSerial = null;
    el.returnModal.classList.add("hidden");
  }

  async function handleConfirmReturn() {
    const serialNo = state.pendingReturnSerial;
    if (!serialNo || !state.session) return;

    setButtonLoading(el.confirmReturnBtn, true, "Returning...");
    el.cancelReturnBtn.disabled = true;

    try {
      const res = await postApi({
        action: "returnCard",
        serialNo,
        operator: state.session.operator,
      });
      showToast(res.message || `Card #${serialNo} marked as returned.`, "success");
      closeReturnModal();
      await loadCards();
    } catch (err) {
      showToast(err.message || "Failed to return card.", "error");
    } finally {
      setButtonLoading(el.confirmReturnBtn, false);
      el.cancelReturnBtn.disabled = false;
    }
  }

  // ================================
  // Edit Sold Card Modal
  // ================================
  function updateEditBalancePreview() {
    const agreed = Math.max(0, Number(el.editAgreed.value) || 0);
    const paid = Math.max(0, Number(el.editPaid.value) || 0);
    const due = Math.max(0, agreed - paid);

    if (due === 0) {
      el.editBalancePreview.textContent = `Status after save: Paid (${formatCurrency(paid)} paid, ₹0 due)`;
      el.editBalancePreview.className = "edit-preview preview-paid tabular";
    } else {
      el.editBalancePreview.textContent = `Status after save: Due (${formatCurrency(due)} remaining)`;
      el.editBalancePreview.className = "edit-preview preview-due tabular";
    }
  }

  function openEditModal(serialNo) {
    const card = state.cards.find((c) => c.serialNo === serialNo);
    if (!card) return;

    el.editSerial.value = card.serialNo;
    el.editCategory.value = card.category.toLowerCase() === "vip" ? "VIP" : "General";
    el.editDonorName.value = card.donorName;
    el.editPhone.value = card.phone;
    el.editAgreed.value = String(card.agreedAmount);
    el.editPaid.value = String(card.paidAmount);
    updateEditBalancePreview();

    el.editModal.classList.remove("hidden");
    el.editDonorName.focus();
  }

  function closeEditModal() {
    el.editModal.classList.add("hidden");
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    if (!state.session) return;

    const serialNo = el.editSerial.value.trim();
    const category = el.editCategory.value;
    const donorName = el.editDonorName.value.trim();
    const phone = el.editPhone.value.trim();
    const agreedAmount = Number(el.editAgreed.value);
    const paidAmount = Number(el.editPaid.value);

    if (!donorName) {
      showToast("Please enter Donor Name.", "error");
      el.editDonorName.focus();
      return;
    }
    if (Number.isNaN(agreedAmount) || agreedAmount < 0) {
      showToast("Please enter a valid Agreed Amount.", "error");
      el.editAgreed.focus();
      return;
    }
    if (Number.isNaN(paidAmount) || paidAmount < 0) {
      showToast("Please enter a valid Paid Amount.", "error");
      el.editPaid.focus();
      return;
    }

    setButtonLoading(el.saveEditBtn, true, "Saving...");
    el.cancelEditBtn.disabled = true;

    try {
      const res = await postApi({
        action: "editCard",
        serialNo,
        category,
        donorName,
        phone,
        agreedAmount,
        paidAmount,
        operator: state.session.operator,
      });
      showToast(res.message || `Updated card #${serialNo}.`, "success");
      closeEditModal();
      await loadCards();
    } catch (err) {
      showToast(err.message || "Failed to update card.", "error");
    } finally {
      setButtonLoading(el.saveEditBtn, false);
      el.cancelEditBtn.disabled = false;
    }
  }

  // ================================
  // Admin Serial Stock Modal
  // ================================
  function updateStockSummary() {
    const unsold = state.cards.filter((c) => !isCardSold(c));
    const genCount = unsold.filter((c) => c.category.toLowerCase() === "general").length;
    const vipCount = unsold.filter((c) => c.category.toLowerCase() === "vip").length;
    if (unsold.length > 0) {
      el.stockAvailableSummary.textContent = `Available stock: ${genCount} General, ${vipCount} VIP`;
    } else {
      el.stockAvailableSummary.textContent = "Add sequential serial numbers to card inventory.";
    }
  }

  function updateStockPreview() {
    const start = Number(el.stockStart.value);
    const end = Number(el.stockEnd.value);
    const category = el.stockCategory.value;

    if (Number.isInteger(start) && Number.isInteger(end) && start > 0 && end >= start) {
      const total = end - start + 1;
      el.stockPreview.textContent = `Will generate ${total} ${category} card${total === 1 ? "" : "s"} (#${start} to #${end}).`;
      el.stockPreview.classList.remove("hidden");
    } else {
      el.stockPreview.classList.add("hidden");
    }
  }

  function openStockModal() {
    if (!state.session || !isAdminRole(state.session.role)) return;
    el.stockForm.reset();
    el.stockPreview.classList.add("hidden");
    updateStockSummary();
    el.stockModal.classList.remove("hidden");
    el.stockStart.focus();
  }

  function closeStockModal() {
    el.stockModal.classList.add("hidden");
  }

  async function handleStockSubmit(event) {
    event.preventDefault();
    if (!state.session || !isAdminRole(state.session.role)) return;

    const category = el.stockCategory.value;
    const start = Number(el.stockStart.value);
    const end = Number(el.stockEnd.value);

    if (!Number.isInteger(start) || start <= 0) {
      showToast("Enter a valid positive Start Serial.", "error");
      el.stockStart.focus();
      return;
    }
    if (!Number.isInteger(end) || end < start) {
      showToast("End Serial must be greater than or equal to Start Serial.", "error");
      el.stockEnd.focus();
      return;
    }

    setButtonLoading(el.stockSubmitBtn, true, "Generating...");
    el.cancelStockBtn.disabled = true;

    try {
      const res = await postApi({
        action: "generateStock",
        category,
        start,
        end,
      });
      showToast(res.message || `Generated ${end - start + 1} ${category} cards.`, "success");
      closeStockModal();
      await loadCards();
    } catch (err) {
      showToast(err.message || "Failed to generate stock.", "error");
    } finally {
      setButtonLoading(el.stockSubmitBtn, false);
      el.cancelStockBtn.disabled = false;
    }
  }

  // ================================
  // Sell Card Submit
  // ================================
  async function handleSellSubmit(event) {
    event.preventDefault();
    if (!state.session) return;

    const serialNos = Array.from(state.sellSelected).sort(compareSerials);
    const donorName = el.sellDonorName.value.trim();
    const phone = el.sellPhone.value.trim();
    const agreedAmount = Number(el.sellAgreed.value);
    const paidAmount = state.sellPaymentStatus === "paid" ? agreedAmount : 0;
    const gateEntry = el.sellGateEntry.checked;

    if (serialNos.length === 0) {
      showToast("Tap at least one serial tile above.", "error");
      return;
    }
    if (!donorName) {
      showToast("Please enter Donor Name.", "error");
      el.sellDonorName.focus();
      return;
    }
    if (Number.isNaN(agreedAmount) || agreedAmount < 0) {
      showToast("Please enter a valid Final / Agreed Amount.", "error");
      el.sellAgreed.focus();
      return;
    }

    setButtonLoading(el.sellSubmitBtn, true, "Saving...");
    try {
      const res = await postApi({
        action: "issueCards",
        category: state.sellCategory,
        serialNos,
        donorName,
        phone,
        agreedAmount,
        paidAmount,
        gateEntry,
        operator: state.session.operator,
      });

      showToast(res.message || `Saved ${serialNos.length} card(s) successfully.`, "success");

      const targetTab = state.sellPaymentStatus === "paid" ? "paid" : "due";
      el.sellForm.reset();
      state.sellSelected.clear();
      state.isSellAgreedManual = false;
      state.sellPaymentStatus = "due";
      document
        .querySelectorAll('.pay-status-btn[data-picker="sell"]')
        .forEach((b) => b.classList.toggle("active", b.dataset.status === "due"));

      await loadCards();
      switchTab(targetTab);
    } catch (err) {
      showToast(err.message || "Failed to save card sale.", "error");
    } finally {
      setButtonLoading(el.sellSubmitBtn, false);
    }
  }

  // ================================
  // Login Handler
  // ================================
  async function handleLoginSubmit(event) {
    event.preventDefault();
    const pin = el.pinInput.value.trim();

    if (!pin) {
      el.loginError.textContent = "Please enter your PIN.";
      el.loginError.classList.remove("hidden");
      el.pinInput.focus();
      return;
    }

    el.loginError.classList.add("hidden");
    setButtonLoading(el.loginSubmitBtn, true, "Unlocking...");

    try {
      const data = await postApi({ action: "login", pin });
      const operator = String(
        data.operator ?? data.name ?? (data.user && data.user.operator) ?? "Operator"
      ).trim();
      const role = String(
        data.role ?? (data.user && data.user.role) ?? "OPERATOR"
      ).trim();

      const session = { pin, operator, role };
      saveSession(session);
      showToast(`Welcome, ${operator}`, "success");
      enterApp(session);
    } catch (err) {
      const msg = err.message || "Invalid PIN. Please try again.";
      el.loginError.textContent = msg;
      el.loginError.classList.remove("hidden");
      showToast(msg, "error");
      el.pinInput.select();
    } finally {
      setButtonLoading(el.loginSubmitBtn, false);
    }
  }

  // ================================
  // Event Wiring & Bootstrap
  // ================================
  function initEventListeners() {
    // Login
    el.loginForm.addEventListener("submit", handleLoginSubmit);
    el.togglePinBtn.addEventListener("click", () => {
      const isMasked = el.pinInput.type === "password";
      el.pinInput.type = isMasked ? "text" : "password";
      el.togglePinBtn.setAttribute("aria-label", isMasked ? "Hide PIN" : "Show PIN");
    });

    // Navbar
    el.refreshBtn.addEventListener("click", () => loadCards(true));
    el.openStockBtn.addEventListener("click", openStockModal);
    el.logoutBtn.addEventListener("click", () => {
      exitApp();
      showToast("Logged out", "info");
    });

    // Main Tabs
    el.tabButtons.forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Reports Print / PDF
    el.printSummaryBtn.addEventListener("click", () => printReport("summary"));
    el.printDueBtn.addEventListener("click", () => printReport("due"));
    el.printPaidBtn.addEventListener("click", () => printReport("paid"));

    // Live Searches
    el.searchDue.addEventListener("input", (e) => {
      state.searchDue = e.target.value;
      renderDashboard();
    });
    el.searchPaid.addEventListener("input", (e) => {
      state.searchPaid = e.target.value;
      renderDashboard();
    });

    // Category Filter Pills (Due / Paid)
    el.filterPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        const list = pill.dataset.list;
        const cat = pill.dataset.cat;
        document
          .querySelectorAll(`.filter-pill[data-list="${list}"]`)
          .forEach((p) => p.classList.toggle("active", p === pill));

        if (list === "due") state.filterDue = cat;
        if (list === "paid") state.filterPaid = cat;
        renderDashboard();
      });
    });

    // Due & Paid Card Actions
    el.dueListContainer.addEventListener("click", handleCardListClick);
    el.dueListContainer.addEventListener("keydown", handleDueListKeydown);
    el.paidListContainer.addEventListener("click", handleCardListClick);

    // Category Toggle Buttons (+ Sell Card)
    el.catButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.category;
        el.catButtons.forEach((b) => b.classList.toggle("active", b === btn));
        state.sellCategory = cat;
        state.sellSelected.clear();
        state.isSellAgreedManual = false;
        renderSellPicker();
      });
    });

    // Payment Status Toggle (+ Sell Card)
    el.payStatusButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const status = btn.dataset.status;
        el.payStatusButtons.forEach((b) => b.classList.toggle("active", b === btn));
        state.sellPaymentStatus = status;
        updateSellStatusHint();
      });
    });

    // Sell Serial Picker Interactions
    el.sellSerialGrid.addEventListener("click", handleSellGridClick);
    el.sellSelectedChips.addEventListener("click", handleSellChipRemove);
    el.sellRangeBtn.addEventListener("click", handleSellSelectRange);
    el.sellClearBtn.addEventListener("click", handleSellClear);
    el.sellAgreed.addEventListener("input", () => {
      state.isSellAgreedManual = true;
      el.resetAgreedBtn.classList.remove("hidden");
      updateSellStatusHint();
    });
    el.resetAgreedBtn.addEventListener("click", () => {
      state.isSellAgreedManual = false;
      updateSellPickerSummary();
    });
    el.sellForm.addEventListener("submit", handleSellSubmit);

    // Return Modal
    el.cancelReturnBtn.addEventListener("click", closeReturnModal);
    el.confirmReturnBtn.addEventListener("click", handleConfirmReturn);
    el.returnModal.addEventListener("click", (e) => {
      if (e.target === el.returnModal && !el.confirmReturnBtn.disabled) {
        closeReturnModal();
      }
    });

    // Edit Modal
    el.closeEditModal.addEventListener("click", closeEditModal);
    el.cancelEditBtn.addEventListener("click", closeEditModal);
    el.editModal.addEventListener("click", (e) => {
      if (e.target === el.editModal && !el.saveEditBtn.disabled) {
        closeEditModal();
      }
    });
    el.editAgreed.addEventListener("input", updateEditBalancePreview);
    el.editPaid.addEventListener("input", updateEditBalancePreview);
    el.editForm.addEventListener("submit", handleEditSubmit);

    // Stock Modal
    el.closeStockModal.addEventListener("click", closeStockModal);
    el.cancelStockBtn.addEventListener("click", closeStockModal);
    el.stockModal.addEventListener("click", (e) => {
      if (e.target === el.stockModal && !el.stockSubmitBtn.disabled) {
        closeStockModal();
      }
    });
    el.stockCategory.addEventListener("change", updateStockPreview);
    el.stockStart.addEventListener("input", updateStockPreview);
    el.stockEnd.addEventListener("input", updateStockPreview);
    el.stockForm.addEventListener("submit", handleStockSubmit);

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!el.returnModal.classList.contains("hidden") && !el.confirmReturnBtn.disabled) {
        closeReturnModal();
      } else if (!el.editModal.classList.contains("hidden") && !el.saveEditBtn.disabled) {
        closeEditModal();
      } else if (!el.stockModal.classList.contains("hidden") && !el.stockSubmitBtn.disabled) {
        closeStockModal();
      }
    });
  }

  function init() {
    initEventListeners();
    renderAll();

    const saved = restoreSession();
    if (saved) {
      enterApp(saved);
    } else {
      el.pinInput.focus();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
