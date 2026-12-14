(() => {
  "use strict";

  const API_URL =
    "https://script.google.com/macros/s/AKfycbwgGvIUIS9tKflOdjmyLiwbRCfbDR8saT-VkR_D4HTqt3NtVwr0p5j18BJPxK3I4QAS/exec";
  const SESSION_KEY = "donor_card_khata_session";

  const CATEGORY_PRICES = {
    General: 500,
    VIP: 1000,
    Diamond: 0,
  };

  function normalizeCategory(category) {
    const lower = String(category || "").trim().toLowerCase();
    if (lower === "diamond") return "Diamond";
    if (lower === "vip") return "VIP";
    return "General";
  }

  const CHECKMARK_SVG = `
    <span class="tile-check" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </span>
  `;

  const ICONS = {
    settle: `<svg class="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></svg>`,
    gate: `<svg class="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></svg>`,
    edit: `<svg class="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>`,
    returnCard: `<svg class="btn-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>`,
    note: `<svg class="note-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>`,
    userMini: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>`,
  };

  // Application State
  const state = {
    session: null, // { pin, operator, role }
    cards: [],
    activeTab: "sell",

    searchDue: "",
    searchPaid: "",
    filterDue: "All",
    filterDueUrgent: false,
    filterPaid: "All",
    settlingTarget: null, // { type: "group" | "serial", key: string, serialNos: string[], defaultAmount: number }
    activeGroupChip: null, // { mode: "due" | "paid", groupKey: string, serialNo: string }

    pendingReturn: null, // { mode: "single" | "memberReturn", serialNos: [] }

    // Sell Card Picker State
    sellCategory: "General",
    sellPaymentStatus: "due",
    sellSelected: new Set(),
    isSellAgreedManual: false,

    // With Members State
    allotPanelOpen: false,
    allotCategory: "General",
    allotSelected: new Set(),
    memberSearch: "",
    activeMemberKey: null,
    memberHandSelected: new Set(),
    memberSellOpen: false,
    memberSellPayStatus: "paid",
    isMemberSellAgreedManual: false,

    isStockPrefixAuto: false,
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
    kpiDiaAvail: document.getElementById("kpi-dia-avail"),
    kpiDiaSub: document.getElementById("kpi-dia-sub"),
    kpiPaid: document.getElementById("kpi-paid"),
    kpiPaidSub: document.getElementById("kpi-paid-sub"),
    kpiDue: document.getElementById("kpi-due"),
    kpiDueSub: document.getElementById("kpi-due-sub"),
    kpiGate: document.getElementById("kpi-gate"),
    kpiGateSub: document.getElementById("kpi-gate-sub"),

    tabButtons: document.querySelectorAll(".tab-btn"),
    tabPanels: {
      sell: document.getElementById("tab-panel-sell"),
      members: document.getElementById("tab-panel-members"),
      due: document.getElementById("tab-panel-due"),
      paid: document.getElementById("tab-panel-paid"),
      reports: document.getElementById("tab-panel-reports"),
    },
    countMembers: document.getElementById("count-members"),
    countDue: document.getElementById("count-due"),
    countPaid: document.getElementById("count-paid"),

    // With Members DOM
    toggleAllotBtn: document.getElementById("toggle-allot-btn"),
    allotPanel: document.getElementById("allot-panel"),
    allotPickerAvailPill: document.getElementById("allot-picker-avail-pill"),
    allotRangeFrom: document.getElementById("allot-range-from"),
    allotRangeTo: document.getElementById("allot-range-to"),
    allotRangeList: document.getElementById("allot-range-list"),
    allotRangeBtn: document.getElementById("allot-range-btn"),
    allotClearBtn: document.getElementById("allot-clear-btn"),
    allotSerialGrid: document.getElementById("allot-serial-grid"),
    allotCountPill: document.getElementById("allot-count-pill"),
    allotSummaryNote: document.getElementById("allot-summary-note"),
    allotSelectedChips: document.getElementById("allot-selected-chips"),
    allotMemberName: document.getElementById("allot-member-name"),
    memberNamesDatalist: document.getElementById("member-names-datalist"),
    cancelAllotBtn: document.getElementById("cancel-allot-btn"),
    allotSubmitBtn: document.getElementById("allot-submit-btn"),

    membersDirectoryView: document.getElementById("members-directory-view"),
    searchMembers: document.getElementById("search-members"),
    membersListContainer: document.getElementById("members-list-container"),

    memberDetailView: document.getElementById("member-detail-view"),
    backToMembersBtn: document.getElementById("back-to-members-btn"),
    memberDetailName: document.getElementById("member-detail-name"),
    memberDetailStats: document.getElementById("member-detail-stats"),
    memberInhandBadge: document.getElementById("member-inhand-badge"),
    memberSelectAllBtn: document.getElementById("member-select-all-btn"),
    memberClearSelBtn: document.getElementById("member-clear-sel-btn"),
    memberHandGrid: document.getElementById("member-hand-grid"),
    memberHandActions: document.getElementById("member-hand-actions"),
    memberSelCountPill: document.getElementById("member-sel-count-pill"),
    openMemberSellBtn: document.getElementById("open-member-sell-btn"),
    memberReturnStockBtn: document.getElementById("member-return-stock-btn"),

    memberSellForm: document.getElementById("member-sell-form"),
    memberSellFromName: document.getElementById("member-sell-from-name"),
    closeMemberSellBtn: document.getElementById("close-member-sell-btn"),
    memberSellChips: document.getElementById("member-sell-chips"),
    memberSellDonor: document.getElementById("member-sell-donor"),
    memberSellPhone: document.getElementById("member-sell-phone"),
    memberSellAgreed: document.getElementById("member-sell-agreed"),
    memberSellResetAgreed: document.getElementById("member-sell-reset-agreed"),
    memberSellPartialGroup: document.getElementById("member-sell-partial-group"),
    memberSellPaidNow: document.getElementById("member-sell-paid-now"),
    memberSellExpectedDate: document.getElementById("member-sell-expected-date"),
    memberSellDuePreview: document.getElementById("member-sell-due-preview"),
    memberSellRemarks: document.getElementById("member-sell-remarks"),
    memberSellGate: document.getElementById("member-sell-gate"),
    memberSellSubmitBtn: document.getElementById("member-sell-submit-btn"),

    memberSoldHeadingName: document.getElementById("member-sold-heading-name"),
    memberSoldList: document.getElementById("member-sold-list"),

    // Reports & Print
    reportCategoryTbody: document.getElementById("report-category-tbody"),
    reportMemberTbody: document.getElementById("report-member-tbody"),
    reportOperatorTbody: document.getElementById("report-operator-tbody"),
    printSummaryBtn: document.getElementById("print-summary-btn"),
    printDueBtn: document.getElementById("print-due-btn"),
    printPaidBtn: document.getElementById("print-paid-btn"),
    printReportSheet: document.getElementById("print-report-sheet"),

    searchDue: document.getElementById("search-due"),
    searchPaid: document.getElementById("search-paid"),
    filterPills: document.querySelectorAll(".filter-pill[data-list]"),
    filterDueUrgentBtn: document.getElementById("filter-due-urgent"),
    dueShowingMeta: document.getElementById("due-showing-meta"),
    paidShowingMeta: document.getElementById("paid-showing-meta"),
    dueListContainer: document.getElementById("due-list-container"),
    paidListContainer: document.getElementById("paid-list-container"),

    // Sell Form & Picker
    sellForm: document.getElementById("sell-card-form"),
    sellPickerAvailPill: document.getElementById("sell-picker-avail-pill"),
    sellRangeFrom: document.getElementById("sell-range-from"),
    sellRangeTo: document.getElementById("sell-range-to"),
    sellRangeList: document.getElementById("sell-range-list"),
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
    sellExpectedDateGroup: document.getElementById("sell-expected-date-group"),
    sellExpectedDate: document.getElementById("sell-expected-date"),
    sellRemarks: document.getElementById("sell-remarks"),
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
    editExpectedDateGroup: document.getElementById("edit-expected-date-group"),
    editExpectedDate: document.getElementById("edit-expected-date"),
    editRemarks: document.getElementById("edit-remarks"),
    editBalancePreview: document.getElementById("edit-balance-preview"),
    saveEditBtn: document.getElementById("save-edit-btn"),

    stockModal: document.getElementById("stock-modal"),
    stockAvailableSummary: document.getElementById("stock-available-summary"),
    closeStockModal: document.getElementById("close-stock-modal"),
    cancelStockBtn: document.getElementById("cancel-stock-btn"),
    stockForm: document.getElementById("stock-form"),
    stockCategory: document.getElementById("stock-category"),
    stockPrefix: document.getElementById("stock-prefix"),
    stockStart: document.getElementById("stock-start"),
    stockEnd: document.getElementById("stock-end"),
    stockPadZeros: document.getElementById("stock-pad-zeros"),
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

  function getLocalTodayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function normalizeDateYMD(rawVal) {
    if (!rawVal) return "";
    const str = String(rawVal).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const date = new Date(str);
    if (Number.isNaN(date.getTime())) return "";
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatShortDate(ymd) {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || "";
    const [y, m, d] = ymd.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  }

  function buildPayDateBadgeHtml(ymd) {
    if (!ymd) return "";
    const today = getLocalTodayStr();
    if (ymd < today) {
      return `<span class="pay-date-pill pay-date-overdue tabular">Overdue &bull; ${escapeHtml(formatShortDate(ymd))}</span>`;
    }
    if (ymd === today) {
      return `<span class="pay-date-pill pay-date-today">Due Today</span>`;
    }
    return `<span class="pay-date-pill pay-date-future tabular">Pay by ${escapeHtml(formatShortDate(ymd))}</span>`;
  }

  function isUrgentPayDate(ymd) {
    if (!ymd) return false;
    return ymd <= getLocalTodayStr();
  }

  function compareSerials(a, b) {
    return String(a).localeCompare(String(b), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }

  function parsePrefixedSerial(raw) {
    const clean = String(raw || "").trim().replace(/^#/, "");
    const match = clean.match(/^(.*?)(\d+)$/);
    if (!match) {
      return { clean, prefixLower: clean.toLowerCase(), num: NaN };
    }
    return { clean, prefixLower: match[1].toLowerCase(), num: Number(match[2]) };
  }

  function formatStockSerialSample(prefix, num, padWidth, padZeros) {
    const numStr = padZeros ? String(num).padStart(padWidth, "0") : String(num);
    return `${prefix}${numStr}`;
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
    const allottedTo = String(
      raw.allottedTo ?? raw.Allotted_To ?? raw.allotted_to ?? ""
    ).trim();
    const issuedBy = String(
      raw.issuedBy ?? raw.Issued_By ?? raw.issued_by ?? raw.operator ?? ""
    ).trim();
    const expectedPayDate = normalizeDateYMD(
      raw.expectedPayDate ?? raw.Expected_Pay_Date ?? raw.expected_pay_date ?? ""
    );
    const remarks = String(
      raw.remarks ?? raw.Remarks ?? raw.notes ?? raw.Notes ?? ""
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
      allottedTo,
      issuedBy,
      expectedPayDate,
      remarks,
      timestamp,
    };
  }

  function isCardAllotted(card) {
    return card.status.toLowerCase() === "allotted";
  }

  function isCardSold(card) {
    if (isCardAllotted(card)) return false;
    const st = card.status.toLowerCase();
    return card.donorName !== "" && st !== "returned" && st !== "available";
  }

  function isCardAvailable(card) {
    return !isCardSold(card) && !isCardAllotted(card);
  }

  function isCardDue(card) {
    if (!isCardSold(card)) return false;
    const st = card.status.toLowerCase();
    return (
      card.dueAmount > 0 ||
      st === "due" ||
      st === "partial" ||
      (card.agreedAmount === 0 && card.paidAmount === 0 && st !== "paid")
    );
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
    state.pendingReturn = null;
    state.sellSelected.clear();
    state.allotSelected.clear();
    state.memberHandSelected.clear();
    state.activeMemberKey = null;
    state.allotPanelOpen = false;
    state.memberSellOpen = false;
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
      pruneSelectionToAvailable(state.allotSelected, state.allotCategory);
      pruneMemberHandSelection();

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
        .filter((c) => isCardAvailable(c) && c.category.toLowerCase() === category.toLowerCase())
        .map((c) => c.serialNo)
    );
    Array.from(selectedSet).forEach((s) => {
      if (!availableSet.has(s)) selectedSet.delete(s);
    });
  }

  function pruneMemberHandSelection() {
    if (!state.activeMemberKey) {
      state.memberHandSelected.clear();
      return;
    }
    const inHandSet = new Set(
      state.cards
        .filter(
          (c) =>
            isCardAllotted(c) &&
            c.allottedTo.trim().toLowerCase() === state.activeMemberKey
        )
        .map((c) => c.serialNo)
    );
    Array.from(state.memberHandSelected).forEach((s) => {
      if (!inHandSet.has(s)) state.memberHandSelected.delete(s);
    });
    if (state.memberHandSelected.size === 0) {
      state.memberSellOpen = false;
    }
  }

  function renderAll() {
    renderDashboard();
    renderStockGrid("sell");
    renderStockGrid("allot");
    renderMembersModule();
    renderReports();
  }

  // ================================
  // Member Grouping Helpers
  // ================================
  function getMemberGroups() {
    const memberMap = new Map();

    state.cards.forEach((c) => {
      if (!c.allottedTo) return;
      const allotted = isCardAllotted(c);
      const sold = isCardSold(c);
      if (!allotted && !sold) return;

      const key = c.allottedTo.trim().toLowerCase();
      let grp = memberMap.get(key);
      if (!grp) {
        grp = {
          key,
          memberName: c.allottedTo.trim(),
          inHandCards: [],
          soldCards: [],
          totalAllotted: 0,
          collected: 0,
          donorDue: 0,
        };
        memberMap.set(key, grp);
      }

      grp.totalAllotted += 1;
      if (allotted) {
        grp.inHandCards.push(c);
      } else if (sold) {
        grp.soldCards.push(c);
        grp.collected += c.paidAmount;
        grp.donorDue += c.dueAmount;
      }
    });

    return Array.from(memberMap.values()).sort(
      (a, b) =>
        b.inHandCards.length - a.inHandCards.length ||
        a.memberName.localeCompare(b.memberName)
    );
  }

  // ================================
  // Reports & Print Export
  // ================================
  function computeReportData() {
    const createBucket = (label) => ({
      label,
      totalStock: 0,
      sold: 0,
      withMembers: 0,
      available: 0,
      agreed: 0,
      collected: 0,
      due: 0,
      gateEntered: 0,
    });

    const gen = createBucket("General (₹500)");
    const vip = createBucket("VIP (₹1,000)");
    const dia = createBucket("Diamond (Custom ₹)");
    const grand = createBucket("Grand Total");

    const operatorMap = new Map();

    state.cards.forEach((c) => {
      const normCat = normalizeCategory(c.category);
      const bucket = normCat === "Diamond" ? dia : normCat === "VIP" ? vip : gen;
      const sold = isCardSold(c);
      const allotted = isCardAllotted(c);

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
      } else if (allotted) {
        bucket.withMembers += 1;
        grand.withMembers += 1;
      } else {
        bucket.available += 1;
        grand.available += 1;
      }
    });

    const operators = Array.from(operatorMap.values()).sort(
      (a, b) => b.collected - a.collected || a.operator.localeCompare(b.operator)
    );

    const members = getMemberGroups();
    const memberTotals = members.reduce(
      (acc, m) => {
        acc.totalAllotted += m.totalAllotted;
        acc.inHand += m.inHandCards.length;
        acc.sold += m.soldCards.length;
        acc.collected += m.collected;
        acc.donorDue += m.donorDue;
        return acc;
      },
      { totalAllotted: 0, inHand: 0, sold: 0, collected: 0, donorDue: 0 }
    );

    return {
      categoryRows: [gen, vip, dia, grand],
      members,
      memberTotals,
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
            <td class="num">${row.withMembers.toLocaleString("en-IN")}</td>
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

  function buildMemberSummaryRowsHtml(members, totals) {
    if (members.length === 0) {
      return `<tr><td colspan="6" class="table-empty-cell">No member allotments recorded yet.</td></tr>`;
    }

    const rowsHtml = members
      .map(
        (m) => `
          <tr>
            <td><strong>${escapeHtml(m.memberName)}</strong></td>
            <td class="num">${m.totalAllotted.toLocaleString("en-IN")}</td>
            <td class="num">${m.inHandCards.length.toLocaleString("en-IN")}</td>
            <td class="num">${m.soldCards.length.toLocaleString("en-IN")}</td>
            <td class="num text-emerald">${formatCurrency(m.collected)}</td>
            <td class="num text-rose">${formatCurrency(m.donorDue)}</td>
          </tr>
        `
      )
      .join("");

    const totalRowHtml = `
      <tr class="row-grand-total">
        <td><strong>Grand Total</strong></td>
        <td class="num">${totals.totalAllotted.toLocaleString("en-IN")}</td>
        <td class="num">${totals.inHand.toLocaleString("en-IN")}</td>
        <td class="num">${totals.sold.toLocaleString("en-IN")}</td>
        <td class="num text-emerald">${formatCurrency(totals.collected)}</td>
        <td class="num text-rose">${formatCurrency(totals.donorDue)}</td>
      </tr>
    `;

    return rowsHtml + totalRowHtml;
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
    const { categoryRows, members, memberTotals, operators, operatorTotals } = computeReportData();
    el.reportCategoryTbody.innerHTML = buildCategorySummaryRowsHtml(categoryRows);
    el.reportMemberTbody.innerHTML = buildMemberSummaryRowsHtml(members, memberTotals);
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
      const { categoryRows, members, memberTotals, operators, operatorTotals } = computeReportData();
      bodyHtml = `
        <h2 class="print-section-title">Category-Wise Stock &amp; Finance Summary</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th>Category</th>
              <th class="num">Total Stock</th>
              <th class="num">Sold</th>
              <th class="num">With Members</th>
              <th class="num">Available</th>
              <th class="num">Agreed (₹)</th>
              <th class="num">Collected (₹)</th>
              <th class="num">Due (₹)</th>
              <th class="num">Gate Entered</th>
            </tr>
          </thead>
          <tbody>${buildCategorySummaryRowsHtml(categoryRows)}</tbody>
        </table>

        <h2 class="print-section-title">Member Allotment &amp; Handover Summary</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th>Member</th>
              <th class="num">Total Allotted</th>
              <th class="num">In Hand</th>
              <th class="num">Sold</th>
              <th class="num">Collected (₹)</th>
              <th class="num">Donor Due (₹)</th>
            </tr>
          </thead>
          <tbody>${buildMemberSummaryRowsHtml(members, memberTotals)}</tbody>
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
          ? `<tr><td colspan="10" class="table-empty-cell">No pending due cards.</td></tr>`
          : dueCards
              .map((c) => {
                sumAgreed += c.agreedAmount;
                sumPaid += c.paidAmount;
                sumDue += c.dueAmount;
                const expDateText = c.expectedPayDate ? formatShortDate(c.expectedPayDate) : "—";
                const isTbd = c.agreedAmount === 0 && c.dueAmount === 0;
                return `
                  <tr>
                    <td>#${escapeHtml(c.serialNo)}</td>
                    <td>${escapeHtml(c.category)}</td>
                    <td>${escapeHtml(c.donorName)}</td>
                    <td>${escapeHtml(c.phone || "—")}</td>
                    <td class="num">${isTbd ? "TBD" : formatCurrency(c.agreedAmount)}</td>
                    <td class="num">${formatCurrency(c.paidAmount)}</td>
                    <td class="num"><strong>${isTbd ? "Amount TBD" : formatCurrency(c.dueAmount)}</strong></td>
                    <td>${escapeHtml(expDateText)}</td>
                    <td>${escapeHtml(c.remarks || "—")}</td>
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
                <td colspan="3"></td>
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
              <th>Expected Date</th>
              <th>Remarks</th>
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
    let genAllotted = 0;
    let vipAvail = 0;
    let vipSold = 0;
    let vipAllotted = 0;
    let diaAvail = 0;
    let diaSold = 0;
    let diaAllotted = 0;

    state.cards.forEach((c) => {
      const normCat = normalizeCategory(c.category);
      const sold = isCardSold(c);
      const allotted = isCardAllotted(c);
      if (normCat === "Diamond") {
        if (sold) diaSold += 1;
        else if (allotted) diaAllotted += 1;
        else diaAvail += 1;
      } else if (normCat === "VIP") {
        if (sold) vipSold += 1;
        else if (allotted) vipAllotted += 1;
        else vipAvail += 1;
      } else {
        if (sold) genSold += 1;
        else if (allotted) genAllotted += 1;
        else genAvail += 1;
      }
    });

    const genTotal = genAvail + genSold + genAllotted;
    const vipTotal = vipAvail + vipSold + vipAllotted;
    const diaTotal = diaAvail + diaSold + diaAllotted;
    const totalAllotted = genAllotted + vipAllotted + diaAllotted;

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
    el.kpiGenSub.textContent = `${genSold.toLocaleString("en-IN")} Sold • ${genAllotted.toLocaleString("en-IN")} With Members / ${genTotal.toLocaleString("en-IN")} Total`;
    el.kpiVipAvail.textContent = `${vipAvail.toLocaleString("en-IN")} Available`;
    el.kpiVipSub.textContent = `${vipSold.toLocaleString("en-IN")} Sold • ${vipAllotted.toLocaleString("en-IN")} With Members / ${vipTotal.toLocaleString("en-IN")} Total`;
    el.kpiDiaAvail.textContent = `${diaAvail.toLocaleString("en-IN")} Available`;
    el.kpiDiaSub.textContent = `${diaSold.toLocaleString("en-IN")} Sold • ${diaAllotted.toLocaleString("en-IN")} With Members / ${diaTotal.toLocaleString("en-IN")} Total`;

    el.kpiPaid.textContent = formatCurrency(totalPaid);
    el.kpiPaidSub.textContent = `${paidCards.length} settled`;
    el.kpiDue.textContent = formatCurrency(totalDue);
    el.kpiDueSub.textContent = `${dueCards.length} ${dueCards.length === 1 ? "card" : "cards"} due`;
    el.kpiGate.textContent = gateEnteredCount.toLocaleString("en-IN");
    el.kpiGateSub.textContent = `of ${soldCards.length} sold`;

    el.countMembers.textContent = totalAllotted;
    el.countDue.textContent = dueCards.length;
    el.countPaid.textContent = paidCards.length;

    const urgentGroupCount = groupCardsByDonor(dueCards).filter((g) =>
      isUrgentPayDate(g.earliestPayDate)
    ).length;
    el.filterDueUrgentBtn.textContent =
      urgentGroupCount > 0
        ? `Overdue / Due Today (${urgentGroupCount})`
        : "Overdue / Due Today";
    el.filterDueUrgentBtn.classList.toggle("active", state.filterDueUrgent);
    el.filterDueUrgentBtn.setAttribute("aria-pressed", String(state.filterDueUrgent));

    renderCardList(
      dueCards,
      state.searchDue,
      state.filterDue,
      el.dueListContainer,
      el.dueShowingMeta,
      "due",
      state.filterDueUrgent
    );
    renderCardList(
      paidCards,
      state.searchPaid,
      state.filterPaid,
      el.paidListContainer,
      el.paidShowingMeta,
      "paid",
      false
    );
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
      card.phone.toLowerCase().includes(q) ||
      card.remarks.toLowerCase().includes(q)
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
          viaMembers: new Set(),
          remarksSet: new Set(),
          earliestPayDate: "",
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
      if (card.allottedTo) group.viaMembers.add(card.allottedTo);
      if (card.remarks) group.remarksSet.add(card.remarks);
      if (
        card.expectedPayDate &&
        (!group.earliestPayDate || card.expectedPayDate < group.earliestPayDate)
      ) {
        group.earliestPayDate = card.expectedPayDate;
      }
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

  function renderCardList(cards, query, categoryFilter, container, metaEl, mode, urgentOnly = false) {
    const filtered = cards.filter((c) => matchesFilters(c, query, categoryFilter));
    let groups = groupCardsByDonor(filtered);
    if (urgentOnly) {
      groups = groups.filter((g) => isUrgentPayDate(g.earliestPayDate));
    }

    const visibleCardCount = groups.reduce((sum, g) => sum + g.cards.length, 0);

    if (cards.length === 0) {
      metaEl.textContent = "";
    } else if (visibleCardCount === cards.length) {
      metaEl.textContent = `${groups.length} ${groups.length === 1 ? "donor" : "donors"} (${cards.length} ${cards.length === 1 ? "card" : "cards"})`;
    } else {
      metaEl.textContent = `${groups.length} ${groups.length === 1 ? "donor" : "donors"} (${visibleCardCount} of ${cards.length})`;
    }

    if (groups.length === 0) {
      const hasFilters =
        String(query || "").trim() !== "" || categoryFilter !== "All" || urgentOnly;
      const title = hasFilters
        ? "No matching cards"
        : mode === "due"
          ? "No pending due cards"
          : "No paid cards yet";
      const sub = hasFilters
        ? "Try clearing your search or switching the filter chips."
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
    const isDueMode = mode === "due";
    const isSingle = group.cards.length === 1;
    const singleCard = isSingle ? group.cards[0] : null;
    const cardToneClass = isDueMode ? "ticket-card-due" : "ticket-card-paid";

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
    const viaText = Array.from(group.viaMembers).join(", ");
    const ts = formatTimestamp(group.latestTs);
    const metaPieces = [];
    if (opsText) metaPieces.push(`By ${escapeHtml(opsText)}`);
    if (ts) metaPieces.push(escapeHtml(ts));

    const viaBadge = viaText
      ? `<span class="via-pill">Via ${escapeHtml(viaText)}</span>`
      : "";

    const payDateBadge =
      isDueMode && group.earliestPayDate
        ? buildPayDateBadgeHtml(group.earliestPayDate)
        : "";

    const remarksText = Array.from(group.remarksSet).join(" • ");
    const remarksStripHtml = remarksText
      ? `<div class="ticket-remarks-strip">${ICONS.note}<span>${escapeHtml(remarksText)}</span></div>`
      : "";

    const countBadge =
      group.cards.length > 1
        ? `<span class="group-count-pill tabular">${group.cards.length} cards</span>`
        : "";

    const isAmountTbd = isDueMode && group.totalAgreed === 0 && group.totalDue === 0;
    const headerPrimaryAmount = isAmountTbd
      ? "Amount TBD"
      : isDueMode
        ? formatCurrency(group.totalDue)
        : formatCurrency(group.totalPaid);
    const headerAmountClass = isAmountTbd
      ? "text-amber ticket-amount-tbd"
      : isDueMode
        ? "text-rose"
        : "text-emerald";
    const headerAmountTag = isAmountTbd ? "UNFINALIZED" : isDueMode ? "DUE" : "PAID";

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
        const gateDone = isGateEntered(c.gateEntry);
        const isActive = activeChipSerial === c.serialNo;
        const gateClass = gateDone ? "chip-gate-in" : "chip-gate-pending";
        const gateText = gateDone ? "Gate In" : "Gate Pending";
        const normChipCat = normalizeCategory(c.category);
        const catTagCls =
          normChipCat === "Diamond"
            ? "chip-cat-tag chip-cat-diamond"
            : normChipCat === "VIP"
              ? "chip-cat-tag chip-cat-vip"
              : "chip-cat-tag chip-cat-general";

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
            <span class="${catTagCls}">${escapeHtml(c.category)}</span>
            <span class="chip-gate-badge ${gateClass}">
              <i class="chip-gate-dot" aria-hidden="true"></i>${gateText}
            </span>
          </button>
        `;
      })
      .join("");

    // Compact 3-Item Inline Payment Strip
    const paidColor = group.totalPaid > 0 ? " text-emerald" : "";
    const dueColor = isAmountTbd
      ? " text-amber"
      : group.totalDue > 0
        ? " text-rose"
        : " text-emerald";
    const agreedDisplay = isAmountTbd ? "TBD" : formatCurrency(group.totalAgreed);
    const dueDisplay = isAmountTbd ? "TBD" : formatCurrency(group.totalDue);
    const financeStripHtml = `
      <div class="ticket-finance-strip tabular">
        <div class="finance-item">
          <span class="finance-label">Agreed:</span>
          <span class="finance-val${isAmountTbd ? " text-amber" : ""}">${agreedDisplay}</span>
        </div>
        <div class="finance-item">
          <span class="finance-label">Paid:</span>
          <span class="finance-val${paidColor}">${formatCurrency(group.totalPaid)}</span>
        </div>
        <div class="finance-item">
          <span class="finance-label">Due:</span>
          <span class="finance-val${dueColor}">${dueDisplay}</span>
        </div>
      </div>
    `;

    // Inline Settle Drawer
    const isSettlingThisGroup =
      isDueMode &&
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
              placeholder="Enter final amount (₹)"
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
      const isCardTbd = isDueMode && activeCard.agreedAmount === 0 && activeCard.dueAmount === 0;
      const chipSettleBtn = isDueMode
        ? `<button type="button" class="btn btn-emerald btn-sm action-open-serial-settle" data-serial="${escapeHtml(activeCard.serialNo)}" data-due="${escapeHtml(activeCard.dueAmount)}" data-tbd="${isCardTbd ? "1" : "0"}">
             ${ICONS.settle}<span>Settle #${escapeHtml(activeCard.serialNo)} (${isCardTbd ? "TBD" : formatCurrency(activeCard.dueAmount)})</span>
           </button>`
        : "";
      const chipGateBtn = !gateDone
        ? `<button type="button" class="btn btn-outline-accent btn-sm action-gate-entry" data-serial="${escapeHtml(activeCard.serialNo)}">
             ${ICONS.gate}<span class="btn-label">Gate Entry</span>
             <span class="spinner spinner-dark hidden" aria-hidden="true"></span>
           </button>`
        : "";
      const chipEditBtn = `<button type="button" class="btn btn-outline-slate btn-sm action-open-edit" data-serial="${escapeHtml(activeCard.serialNo)}">${ICONS.edit}<span>Edit</span></button>`;
      const chipReturnBtn = isDueMode
        ? `<button type="button" class="btn btn-outline-rose btn-sm action-open-return" data-serial="${escapeHtml(activeCard.serialNo)}">${ICONS.returnCard}<span>Return</span></button>`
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

    // Ticket Card Footer
    let footerHtml = "";
    if (!isSettlingThisGroup) {
      if (isSingle && singleCard) {
        const gateDone = isGateEntered(singleCard.gateEntry);
        if (isDueMode) {
          const settleBtn = `<button type="button" class="btn btn-emerald btn-sm action-open-group-settle" data-group-key="${escapeHtml(group.key)}" data-mode="due">
              ${ICONS.settle}<span>Settle / Paid</span>
            </button>`;
          const gateBtn = !gateDone
            ? `<button type="button" class="btn btn-outline-accent btn-sm action-gate-entry" data-serial="${escapeHtml(singleCard.serialNo)}">
                 ${ICONS.gate}<span class="btn-label">Gate Entry</span>
                 <span class="spinner spinner-dark hidden" aria-hidden="true"></span>
               </button>`
            : "";
          const editBtn = `<button type="button" class="btn btn-outline-slate btn-sm action-open-edit" data-serial="${escapeHtml(singleCard.serialNo)}">${ICONS.edit}<span>Edit</span></button>`;
          const returnBtn = `<button type="button" class="btn btn-outline-rose btn-sm action-open-return" data-serial="${escapeHtml(singleCard.serialNo)}">${ICONS.returnCard}<span>Return</span></button>`;

          footerHtml = `<div class="ticket-footer">${settleBtn}${gateBtn}${editBtn}${returnBtn}</div>`;
        } else {
          const gateControl = !gateDone
            ? `<button type="button" class="btn btn-outline-accent btn-sm action-gate-entry" data-serial="${escapeHtml(singleCard.serialNo)}">
                 ${ICONS.gate}<span class="btn-label">Gate Entry</span>
                 <span class="spinner spinner-dark hidden" aria-hidden="true"></span>
               </button>`
            : `<span class="gate-verified-pill">${ICONS.gate}<span>Gate Entered</span></span>`;
          const editBtn = `<button type="button" class="btn btn-outline-slate btn-sm action-open-edit" data-serial="${escapeHtml(singleCard.serialNo)}">${ICONS.edit}<span>Edit</span></button>`;

          footerHtml = `<div class="ticket-footer">${gateControl}${editBtn}</div>`;
        }
      } else {
        // Multi-card ticket group
        if (isDueMode) {
          const settleLabel = isAmountTbd
            ? "Settle / Enter Amount"
            : `Settle All Due (${formatCurrency(group.totalDue)})`;
          const groupSettleBtn = `<button type="button" class="btn btn-emerald btn-sm action-open-group-settle" data-group-key="${escapeHtml(group.key)}" data-mode="due">
              ${ICONS.settle}<span>${settleLabel}</span>
            </button>`;
          const hintText = !activeCard
            ? `<span class="chip-tap-hint">Tap #serial for Gate Entry, Edit, or Return</span>`
            : "";
          footerHtml = `<div class="ticket-footer">${groupSettleBtn}${hintText}</div>`;
        } else {
          const allGateEntered = group.cards.every((c) => isGateEntered(c.gateEntry));
          const gatePill = allGateEntered
            ? `<span class="gate-verified-pill">&#10003; Gate Entered</span>`
            : "";
          const hintText = !activeCard
            ? `<span class="chip-tap-hint">Tap #serial for ${allGateEntered ? "Edit" : "Gate Entry or Edit"}</span>`
            : "";
          if (gatePill || hintText) {
            footerHtml = `<div class="ticket-footer">${gatePill}${hintText}</div>`;
          }
        }
      }
    }

    return `
      <article class="donor-card ${cardToneClass}" data-group-key="${escapeHtml(group.key)}">
        <div class="ticket-header">
          <div class="card-identity">
            <div class="ticket-title-row">
              <h3 class="ticket-donor-name">${escapeHtml(group.donorName)}</h3>
              ${countBadge}
            </div>
            <div class="donor-subline">
              ${phonePart}
              ${payDateBadge}
              ${viaBadge}
              ${metaPieces.length ? `<span>${metaPieces.join(" • ")}</span>` : ""}
            </div>
          </div>
          <div class="ticket-amount-box tabular">
            <span class="ticket-amount-val ${headerAmountClass}">${headerPrimaryAmount}</span>
            <span class="ticket-amount-tag">${headerAmountTag}</span>
          </div>
        </div>

        <div class="serial-tray">
          <div class="serial-chips-wrap">
            ${serialChipsHtml}
          </div>
        </div>

        ${remarksStripHtml}
        ${financeStripHtml}
        ${perSerialBarHtml}
        ${settleDrawerHtml}
        ${footerHtml}
      </article>
    `;
  }

  // ================================
  // IRCTC-Style Stock Grid (Shared: + Sell Card & Allot to Member)
  // ================================
  function getStockPickerCfg(mode) {
    if (mode === "allot") {
      return {
        mode: "allot",
        category: state.allotCategory,
        selectedSet: state.allotSelected,
        availPill: el.allotPickerAvailPill,
        rangeFrom: el.allotRangeFrom,
        rangeTo: el.allotRangeTo,
        rangeList: el.allotRangeList,
        grid: el.allotSerialGrid,
      };
    }
    return {
      mode: "sell",
      category: state.sellCategory,
      selectedSet: state.sellSelected,
      availPill: el.sellPickerAvailPill,
      rangeFrom: el.sellRangeFrom,
      rangeTo: el.sellRangeTo,
      rangeList: el.sellRangeList,
      grid: el.sellSerialGrid,
    };
  }

  function renderStockGrid(mode) {
    const cfg = getStockPickerCfg(mode);
    const isDiamond = cfg.category === "Diamond";
    cfg.grid.classList.toggle("serial-grid-diamond", isDiamond);

    const catLower = cfg.category.toLowerCase();
    const catCards = state.cards
      .filter((c) => c.category.toLowerCase() === catLower)
      .sort((a, b) => compareSerials(a.serialNo, b.serialNo));
    const availableCards = catCards.filter(isCardAvailable);

    cfg.availPill.textContent = `${availableCards.length} available`;

    const catChanged = cfg.rangeFrom.dataset.cat !== cfg.category;
    cfg.rangeFrom.dataset.cat = cfg.category;

    if (availableCards.length === 0) {
      cfg.rangeList.innerHTML = "";
      cfg.rangeFrom.value = "";
      cfg.rangeTo.value = "";
      cfg.rangeFrom.placeholder = "From";
      cfg.rangeTo.placeholder = "To";
      cfg.rangeFrom.disabled = true;
      cfg.rangeTo.disabled = true;
    } else {
      cfg.rangeList.innerHTML = availableCards
        .map((c) => `<option value="${escapeHtml(c.serialNo)}"></option>`)
        .join("");
      cfg.rangeFrom.disabled = false;
      cfg.rangeTo.disabled = false;
      cfg.rangeFrom.placeholder = `From (${availableCards[0].serialNo})`;
      cfg.rangeTo.placeholder = `To (${availableCards[availableCards.length - 1].serialNo})`;

      if (catChanged || (!cfg.rangeFrom.value.trim() && !cfg.rangeTo.value.trim())) {
        const defaultIdx = Math.min(4, availableCards.length - 1);
        cfg.rangeFrom.value = availableCards[0].serialNo;
        cfg.rangeTo.value = availableCards[defaultIdx].serialNo;
      }
    }

    if (catCards.length === 0) {
      cfg.grid.innerHTML = `
        <div class="grid-empty-msg">
          No <strong>${escapeHtml(cfg.category)}</strong> stock found yet. An Admin can add serial ranges using <strong>+ Stock</strong> in the top bar.
        </div>
      `;
    } else {
      cfg.grid.innerHTML = catCards
        .map((c) => {
          const sold = isCardSold(c);
          const allotted = isCardAllotted(c);
          const locked = sold || allotted;
          const selected = !locked && cfg.selectedSet.has(c.serialNo);

          let tooltip = `Available #${c.serialNo} (${cfg.category})`;
          if (allotted) {
            tooltip = `With ${c.allottedTo || "Member"}`;
          } else if (sold) {
            tooltip = `Sold to ${c.donorName} (${c.status || (c.dueAmount > 0 ? "Due" : "Paid")})`;
          }

          let cls = "serial-tile tabular";
          if (selected) cls += " selected";
          else if (allotted) cls += " allotted-locked";
          else if (sold) cls += " locked";

          return `
            <button
              type="button"
              class="${cls}"
              data-serial="${escapeHtml(c.serialNo)}"
              title="${escapeHtml(tooltip)}"
              aria-label="${escapeHtml(tooltip)}"
              aria-pressed="${String(selected)}"
              ${locked ? "disabled" : ""}
            >
              ${selected ? CHECKMARK_SVG : ""}
              ${allotted ? `<span class="tile-allot-dot" aria-hidden="true">${ICONS.userMini}</span>` : ""}
              <span>#${escapeHtml(c.serialNo)}</span>
            </button>
          `;
        })
        .join("");
    }

    if (mode === "allot") updateAllotSummary();
    else updateSellPickerSummary();
  }

  function handleStockGridClick(mode, event) {
    const tile = event.target.closest(".serial-tile");
    if (!tile || tile.disabled) return;
    const serialNo = tile.dataset.serial;
    const cfg = getStockPickerCfg(mode);

    if (cfg.selectedSet.has(serialNo)) cfg.selectedSet.delete(serialNo);
    else cfg.selectedSet.add(serialNo);
    renderStockGrid(mode);
  }

  function handleStockRangeSelect(mode) {
    const cfg = getStockPickerCfg(mode);
    const rawFrom = cfg.rangeFrom.value.trim().replace(/^#/, "");
    const rawTo = (cfg.rangeTo.value.trim() || rawFrom).replace(/^#/, "");
    if (!rawFrom) {
      showToast("Enter a valid From/To serial range (e.g. 1 to 10 or D-1 to D-10).", "info");
      cfg.rangeFrom.focus();
      return;
    }

    const catLower = cfg.category.toLowerCase();
    const catCards = state.cards
      .filter((c) => c.category.toLowerCase() === catLower)
      .sort((a, b) => compareSerials(a.serialNo, b.serialNo));

    const fromParsed = parsePrefixedSerial(rawFrom);
    const toParsed = parsePrefixedSerial(rawTo);
    const bothNumericEnd = !Number.isNaN(fromParsed.num) && !Number.isNaN(toParsed.num);
    const prefixesCompatible =
      fromParsed.prefixLower === toParsed.prefixLower ||
      !fromParsed.prefixLower ||
      !toParsed.prefixLower;

    const minNum = bothNumericEnd ? Math.min(fromParsed.num, toParsed.num) : NaN;
    const maxNum = bothNumericEnd ? Math.max(fromParsed.num, toParsed.num) : NaN;
    const targetPrefix = fromParsed.prefixLower || toParsed.prefixLower;

    const startSerial = compareSerials(rawFrom, rawTo) <= 0 ? rawFrom : rawTo;
    const endSerial = compareSerials(rawFrom, rawTo) <= 0 ? rawTo : rawFrom;

    let added = 0;
    let skippedLocked = 0;
    let matchedCount = 0;

    catCards.forEach((c) => {
      let inRange = false;
      if (bothNumericEnd && prefixesCompatible) {
        const cardParsed = parsePrefixedSerial(c.serialNo);
        if (!Number.isNaN(cardParsed.num) && cardParsed.num >= minNum && cardParsed.num <= maxNum) {
          inRange = !targetPrefix || cardParsed.prefixLower === targetPrefix;
        }
      } else {
        inRange =
          compareSerials(c.serialNo, startSerial) >= 0 && compareSerials(c.serialNo, endSerial) <= 0;
      }

      if (inRange) {
        matchedCount += 1;
        if (!isCardAvailable(c)) {
          skippedLocked += 1;
        } else {
          if (!cfg.selectedSet.has(c.serialNo)) added += 1;
          cfg.selectedSet.add(c.serialNo);
        }
      }
    });

    renderStockGrid(mode);
    if (matchedCount === 0) {
      showToast(`No ${cfg.category} serials matched range "${rawFrom}" to "${rawTo}".`, "info");
    } else if (skippedLocked > 0) {
      showToast(`Selected ${added} available card(s); skipped ${skippedLocked} sold/allotted.`, "info");
    } else if (added > 0) {
      showToast(`Added ${added} card(s) (#${startSerial} to #${endSerial}).`, "success");
    } else {
      showToast("All available cards in that range are already selected.", "info");
    }
  }

  function renderChipList(container, serialList, emptyText) {
    if (serialList.length === 0) {
      container.innerHTML = `<span class="field-hint">${escapeHtml(emptyText)}</span>`;
      return;
    }
    container.innerHTML = serialList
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

  function updateSellPickerSummary() {
    const isDiamond = state.sellCategory === "Diamond";
    const selectedList = Array.from(state.sellSelected).sort(compareSerials);
    const count = selectedList.length;

    el.sellCardCountPill.textContent = `${count} selected`;

    if (isDiamond) {
      el.sellSummaryAuto.textContent = count > 0 ? `${count} × Diamond (Custom ₹)` : "";
      el.sellAgreedHint.textContent = "Optional — leave blank if customer hasn't finalized amount yet";
      el.sellAgreed.placeholder = "Optional — leave blank if not finalized";

      if (!state.isSellAgreedManual) {
        el.sellAgreed.value = "";
        el.resetAgreedBtn.classList.add("hidden");
      } else {
        el.resetAgreedBtn.classList.remove("hidden");
      }

      renderChipList(el.sellSelectedChips, selectedList, "Tap serial tiles above to select cards.");
      updateSellStatusHint();
      return;
    }

    const unitPrice = CATEGORY_PRICES[state.sellCategory] || 500;
    const autoTotal = count * unitPrice;

    el.sellAgreed.placeholder = "0";
    el.sellSummaryAuto.textContent =
      count > 0 ? `Auto: ${count} × ${formatCurrency(unitPrice)} = ${formatCurrency(autoTotal)}` : "";
    el.sellAgreedHint.textContent = `Auto: ${count} × ${formatCurrency(unitPrice)} (freely editable)`;

    if (!state.isSellAgreedManual) {
      el.sellAgreed.value = String(autoTotal);
      el.resetAgreedBtn.classList.add("hidden");
    } else {
      el.resetAgreedBtn.classList.remove("hidden");
    }

    renderChipList(el.sellSelectedChips, selectedList, "Tap serial tiles above to select cards.");
    updateSellStatusHint();
  }

  function updateSellStatusHint() {
    const rawVal = el.sellAgreed.value.trim();
    const agreed = Math.max(0, Number(rawVal) || 0);
    const isPaid = state.sellPaymentStatus === "paid";
    el.sellExpectedDateGroup.classList.toggle("hidden", isPaid);

    if (isPaid) {
      el.sellStatusHint.textContent = `Recorded as Paid (${formatCurrency(agreed)} received)`;
      el.sellStatusHint.className = "field-hint text-emerald";
    } else if (rawVal === "" || (state.sellCategory === "Diamond" && agreed === 0)) {
      el.sellStatusHint.textContent = "Recorded as Due (Amount TBD)";
      el.sellStatusHint.className = "field-hint text-amber";
    } else {
      el.sellStatusHint.textContent = `Recorded as Due (${formatCurrency(agreed)} pending)`;
      el.sellStatusHint.className = "field-hint text-rose";
    }
  }

  function updateAllotSummary() {
    const isDiamond = state.allotCategory === "Diamond";
    const selectedList = Array.from(state.allotSelected).sort(compareSerials);
    const count = selectedList.length;

    el.allotCountPill.textContent = `${count} selected`;

    if (isDiamond) {
      el.allotSummaryNote.textContent = count > 0 ? `${count} × Diamond (Custom ₹)` : "";
      renderChipList(el.allotSelectedChips, selectedList, "Tap available serial tiles above to allot.");
      return;
    }

    const unitPrice = CATEGORY_PRICES[state.allotCategory] || 500;

    el.allotSummaryNote.textContent =
      count > 0 ? `${count} × ${state.allotCategory} (${formatCurrency(count * unitPrice)} face value)` : "";
    renderChipList(el.allotSelectedChips, selectedList, "Tap available serial tiles above to allot.");
  }

  // ================================
  // With Members Module
  // ================================
  function renderMembersModule() {
    const members = getMemberGroups();

    // Update datalist for member allotment autocomplete
    el.memberNamesDatalist.innerHTML = members
      .map((m) => `<option value="${escapeHtml(m.memberName)}"></option>`)
      .join("");

    // Collapsible Allot Panel visibility
    el.allotPanel.classList.toggle("hidden", !state.allotPanelOpen);
    el.toggleAllotBtn.textContent = state.allotPanelOpen
      ? "Close Allotment Form"
      : "+ Allot Cards to Member";

    // Check if active member still exists
    if (state.activeMemberKey) {
      const activeMember = members.find((m) => m.key === state.activeMemberKey);
      if (!activeMember) {
        state.activeMemberKey = null;
        state.memberHandSelected.clear();
        state.memberSellOpen = false;
      } else {
        el.membersDirectoryView.classList.add("hidden");
        el.memberDetailView.classList.remove("hidden");
        renderMemberDetail(activeMember);
        return;
      }
    }

    el.memberDetailView.classList.add("hidden");
    el.membersDirectoryView.classList.remove("hidden");
    renderMemberDirectory(members);
  }

  function renderMemberDirectory(members) {
    const q = state.memberSearch.trim().toLowerCase();
    const filtered = q
      ? members.filter((m) => m.memberName.toLowerCase().includes(q))
      : members;

    if (filtered.length === 0) {
      el.membersListContainer.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">${q ? "No matching members" : "No cards allotted to members yet"}</p>
          <p class="empty-state-sub">${q ? "Try another name." : "Click \"+ Allot Cards to Member\" above to hand cards to a club member."}</p>
        </div>
      `;
      return;
    }

    el.membersListContainer.innerHTML = filtered
      .map((m) => {
        const initial = String(m.memberName || "M").trim().charAt(0).toUpperCase() || "M";
        return `
          <button type="button" class="member-card" data-member-key="${escapeHtml(m.key)}">
            <div class="member-card-head">
              <div class="member-identity-wrap">
                <span class="member-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
                <span class="member-card-name">${escapeHtml(m.memberName)}</span>
              </div>
              <span class="pill pill-allotted tabular">${m.inHandCards.length} In Hand</span>
            </div>
            <div class="member-metrics tabular">
              <div class="member-metric">
                <span class="member-metric-label">In Hand</span>
                <span class="member-metric-val">${m.inHandCards.length}</span>
              </div>
              <div class="member-metric">
                <span class="member-metric-label">Sold</span>
                <span class="member-metric-val">${m.soldCards.length}</span>
              </div>
              <div class="member-metric">
                <span class="member-metric-label">Collected</span>
                <span class="member-metric-val text-emerald">${formatCurrency(m.collected)}</span>
              </div>
              <div class="member-metric">
                <span class="member-metric-label">Donor Due</span>
                <span class="member-metric-val ${m.donorDue > 0 ? "text-rose" : ""}">${formatCurrency(m.donorDue)}</span>
              </div>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function renderMemberDetail(member) {
    el.memberDetailName.textContent = member.memberName;
    el.memberSoldHeadingName.textContent = member.memberName;
    el.memberInhandBadge.textContent = String(member.inHandCards.length);

    el.memberDetailStats.innerHTML = `
      <span class="pill pill-allotted">${member.inHandCards.length} In Hand</span>
      <span class="pill pill-general">${member.soldCards.length} Sold</span>
      <span class="pill pill-gate-allowed">Collected ${formatCurrency(member.collected)}</span>
      <span class="pill ${member.donorDue > 0 ? "pill-status-due" : "pill-general"}">Due ${formatCurrency(member.donorDue)}</span>
    `;

    // Section A: Cards In Hand
    if (member.inHandCards.length === 0) {
      el.memberHandGrid.innerHTML = `
        <div class="grid-empty-msg">All allotted cards for this member have been sold or returned.</div>
      `;
      el.memberSelectAllBtn.disabled = true;
      el.memberClearSelBtn.disabled = true;
    } else {
      el.memberSelectAllBtn.disabled = false;
      el.memberClearSelBtn.disabled = state.memberHandSelected.size === 0;
      el.memberHandGrid.innerHTML = member.inHandCards
        .map((c) => {
          const selected = state.memberHandSelected.has(c.serialNo);
          const isDia = normalizeCategory(c.category) === "Diamond";
          const cls = `serial-tile tabular${isDia ? " serial-tile-diamond" : ""}${selected ? " selected" : ""}`;
          const catLabel = isDia ? "💎 Diamond" : c.category;
          return `
            <button
              type="button"
              class="${cls}"
              data-serial="${escapeHtml(c.serialNo)}"
              aria-pressed="${String(selected)}"
            >
              ${selected ? CHECKMARK_SVG : ""}
              <span>#${escapeHtml(c.serialNo)}</span>
              <span class="tile-cat-mini">${escapeHtml(catLabel)}</span>
            </button>
          `;
        })
        .join("");
    }

    const selCount = state.memberHandSelected.size;
    el.memberHandActions.classList.toggle("hidden", selCount === 0);
    el.memberSelCountPill.textContent = `${selCount} selected`;

    // Inline Sell Selected Form
    if (state.memberSellOpen && selCount > 0) {
      el.memberSellForm.classList.remove("hidden");
      el.memberSellFromName.textContent = member.memberName;
      updateMemberSellCalculations(member);
    } else {
      el.memberSellForm.classList.add("hidden");
    }

    // Section B: Cards Sold by Member
    if (member.soldCards.length === 0) {
      el.memberSoldList.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">No donor sales recorded yet</p>
          <p class="empty-state-sub">Select cards in hand above and click "Sell Selected to Donor".</p>
        </div>
      `;
    } else {
      el.memberSoldList.innerHTML = member.soldCards
        .map((c) => buildMemberSoldCardHtml(c))
        .join("");
    }
  }

  function buildMemberSoldCardHtml(card) {
    const isDue = isCardDue(card);
    const gateDone = isGateEntered(card.gateEntry);
    const normCat = normalizeCategory(card.category);
    const catPillClass =
      normCat === "Diamond" ? "pill-diamond" : normCat === "VIP" ? "pill-vip" : "pill-general";
    const statusPill = isDue
      ? `<span class="pill chip-mini-due">Due</span>`
      : `<span class="pill chip-mini-paid">Paid</span>`;
    const gatePill = `<span class="pill ${gateDone ? "pill-gate-allowed" : "pill-gate-pending"}">${escapeHtml(gateDone ? card.gateEntry : "Gate Pending")}</span>`;

    const cleanTel = card.phone.replace(/[^\d+]/g, "");
    const phonePart = card.phone
      ? `<a class="donor-phone tabular" href="tel:${escapeHtml(cleanTel)}">${escapeHtml(card.phone)}</a>`
      : "";
    const payDateBadge =
      isDue && card.expectedPayDate ? buildPayDateBadgeHtml(card.expectedPayDate) : "";
    const remarksStripHtml = card.remarks
      ? `<div class="ticket-remarks-strip">${ICONS.note}<span>${escapeHtml(card.remarks)}</span></div>`
      : "";

    const isSettling =
      isDue &&
      state.settlingTarget &&
      state.settlingTarget.type === "serial" &&
      state.settlingTarget.key === card.serialNo;

    const isTbd = isDue && card.agreedAmount === 0 && card.dueAmount === 0;
    let settleDrawerHtml = "";
    if (isSettling) {
      settleDrawerHtml = `
        <div class="settle-drawer">
          <div class="settle-drawer-row">
            <label class="settle-drawer-label" for="active-settle-input">Received for #${escapeHtml(card.serialNo)} (₹)</label>
            <input
              type="number"
              id="active-settle-input"
              class="settle-input tabular"
              min="0"
              step="1"
              placeholder="Enter final amount (₹)"
              value="${isTbd ? "" : escapeHtml(card.dueAmount)}"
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

    const settleBtn =
      isDue && !isSettling
        ? `<button type="button" class="btn btn-emerald btn-sm action-open-serial-settle" data-serial="${escapeHtml(card.serialNo)}" data-due="${escapeHtml(card.dueAmount)}" data-tbd="${isTbd ? "1" : "0"}">
             ${ICONS.settle}<span>Settle / Paid</span>
           </button>`
        : "";
    const gateBtn =
      !gateDone && !isSettling
        ? `<button type="button" class="btn btn-outline-accent btn-sm action-gate-entry" data-serial="${escapeHtml(card.serialNo)}">
             ${ICONS.gate}<span class="btn-label">Gate Entry</span>
             <span class="spinner spinner-dark hidden" aria-hidden="true"></span>
           </button>`
        : "";
    const editBtn = !isSettling
      ? `<button type="button" class="btn btn-outline-slate btn-sm action-open-edit" data-serial="${escapeHtml(card.serialNo)}">${ICONS.edit}<span>Edit</span></button>`
      : "";
    const returnBtn =
      isDue && !isSettling
        ? `<button type="button" class="btn btn-outline-rose btn-sm action-open-return" data-serial="${escapeHtml(card.serialNo)}">${ICONS.returnCard}<span>Return</span></button>`
        : "";

    return `
      <article class="donor-card" data-serial="${escapeHtml(card.serialNo)}">
        <div class="card-row-head">
          <div class="card-identity">
            <div class="card-badges">
              <span class="serial-badge tabular">#${escapeHtml(card.serialNo)}</span>
              <span class="pill ${catPillClass}">${escapeHtml(card.category)}</span>
              ${statusPill}
              ${gatePill}
            </div>
            <h3 class="donor-name">${escapeHtml(card.donorName)}</h3>
            <div class="donor-subline">
              ${phonePart}
              ${payDateBadge}
              ${card.issuedBy ? `<span>By ${escapeHtml(card.issuedBy)}</span>` : ""}
            </div>
          </div>
          <div class="card-amount-col tabular">
            <span class="amount-main ${isTbd ? "text-amber ticket-amount-tbd" : isDue ? "text-rose" : "text-emerald"}">${isTbd ? "Amount TBD" : formatCurrency(isDue ? card.dueAmount : card.paidAmount)}</span>
            <span class="amount-sub">${isTbd ? "Unfinalized" : isDue ? `Due of ${formatCurrency(card.agreedAmount)}` : "Paid"}</span>
          </div>
        </div>
        ${remarksStripHtml}
        ${settleDrawerHtml}
        <div class="card-actions">${settleBtn}${gateBtn}${editBtn}${returnBtn}</div>
      </article>
    `;
  }

  function updateMemberSellCalculations(member) {
    const selectedList = Array.from(state.memberHandSelected).sort(compareSerials);
    const selectedCards = selectedList
      .map((s) => member.inHandCards.find((c) => c.serialNo === s))
      .filter(Boolean);

    renderChipList(el.memberSellChips, selectedList, "");

    const hasDiamond = selectedCards.some((c) => normalizeCategory(c.category) === "Diamond");

    if (hasDiamond) {
      el.memberSellAgreed.placeholder = "Optional — leave blank if not finalized";
      if (!state.isMemberSellAgreedManual) {
        el.memberSellAgreed.value = "";
        el.memberSellResetAgreed.classList.add("hidden");
      } else {
        el.memberSellResetAgreed.classList.remove("hidden");
      }
      updateMemberSellDuePreview();
      return;
    }

    el.memberSellAgreed.placeholder = "0";
    const autoTotal = selectedCards.reduce((sum, c) => {
      return sum + (normalizeCategory(c.category) === "VIP" ? 1000 : 500);
    }, 0);

    if (!state.isMemberSellAgreedManual) {
      el.memberSellAgreed.value = String(autoTotal);
      el.memberSellResetAgreed.classList.add("hidden");
    } else {
      el.memberSellResetAgreed.classList.remove("hidden");
    }

    updateMemberSellDuePreview();
  }

  function updateMemberSellDuePreview() {
    const isDueMode = state.memberSellPayStatus === "due";
    el.memberSellPartialGroup.classList.toggle("hidden", !isDueMode);
    if (!isDueMode) return;

    const agreed = Math.max(0, Number(el.memberSellAgreed.value) || 0);
    const paidNow = Math.max(0, Number(el.memberSellPaidNow.value) || 0);
    const due = Math.max(0, agreed - paidNow);
    el.memberSellDuePreview.textContent = `Donor due remaining: ${formatCurrency(due)}`;
  }

  async function handleAllotSubmit(event) {
    event.preventDefault();
    if (!state.session) return;

    const serialNos = Array.from(state.allotSelected).sort(compareSerials);
    const memberName = el.allotMemberName.value.trim();

    if (serialNos.length === 0) {
      showToast("Select at least one available serial tile to allot.", "error");
      return;
    }
    if (!memberName) {
      showToast("Please enter Club Member Name.", "error");
      el.allotMemberName.focus();
      return;
    }

    setButtonLoading(el.allotSubmitBtn, true, "Allotting...");
    el.cancelAllotBtn.disabled = true;

    try {
      const res = await postApi({
        action: "allotToMember",
        serialNos,
        memberName,
        category: state.allotCategory,
        operator: state.session.operator,
      });
      showToast(res.message || `Allotted ${serialNos.length} card(s) to ${memberName}.`, "success");
      el.allotPanel.reset();
      state.allotSelected.clear();
      state.allotPanelOpen = false;
      await loadCards();
    } catch (err) {
      showToast(err.message || "Failed to allot cards.", "error");
    } finally {
      setButtonLoading(el.allotSubmitBtn, false);
      el.cancelAllotBtn.disabled = false;
    }
  }

  async function handleMemberSellSubmit(event) {
    event.preventDefault();
    if (!state.session || !state.activeMemberKey) return;

    const members = getMemberGroups();
    const member = members.find((m) => m.key === state.activeMemberKey);
    if (!member) return;

    const serialNos = Array.from(state.memberHandSelected).sort(compareSerials);
    if (serialNos.length === 0) {
      showToast("Select at least one card in hand.", "error");
      return;
    }

    const selectedCards = serialNos
      .map((s) => member.inHandCards.find((c) => c.serialNo === s))
      .filter(Boolean);
    const hasDiamond = selectedCards.some((c) => normalizeCategory(c.category) === "Diamond");

    const donorName = el.memberSellDonor.value.trim();
    const phone = el.memberSellPhone.value.trim();
    const rawAgreed = el.memberSellAgreed.value.trim();
    const isBlankAgreed = rawAgreed === "";
    const parsedAgreed = isBlankAgreed ? 0 : Number(rawAgreed);
    const isPaid = state.memberSellPayStatus === "paid";
    const paidAmount = isPaid
      ? parsedAgreed
      : Math.max(0, Number(el.memberSellPaidNow.value) || 0);
    const agreedAmountPayload = isBlankAgreed && hasDiamond ? "" : parsedAgreed;
    const expectedPayDate = !isPaid ? el.memberSellExpectedDate.value.trim() : "";
    const remarks = el.memberSellRemarks.value.trim();
    const allowGateEntry = el.memberSellGate.checked;

    if (!donorName) {
      showToast("Please enter Donor Name.", "error");
      el.memberSellDonor.focus();
      return;
    }
    if (!isBlankAgreed && (Number.isNaN(parsedAgreed) || parsedAgreed < 0)) {
      showToast("Please enter a valid Agreed Amount.", "error");
      el.memberSellAgreed.focus();
      return;
    }

    const cats = new Set(selectedCards.map((c) => c.category));
    const category =
      cats.size === 1
        ? Array.from(cats)[0]
        : selectedCards[0]
          ? selectedCards[0].category
          : "General";

    setButtonLoading(el.memberSellSubmitBtn, true, "Saving...");
    try {
      const res = await postApi({
        action: "sellFromMember",
        serialNos,
        memberName: member.memberName,
        category,
        donorName,
        phone,
        agreedAmount: agreedAmountPayload,
        paidAmount,
        isPaid,
        allowGateEntry,
        expectedPayDate,
        remarks,
        operator: state.session.operator,
      });

      showToast(
        res.message || `Recorded sale of ${serialNos.length} card(s) from ${member.memberName}.`,
        "success"
      );

      el.memberSellForm.reset();
      state.memberHandSelected.clear();
      state.memberSellOpen = false;
      state.isMemberSellAgreedManual = false;
      state.memberSellPayStatus = "paid";
      document
        .querySelectorAll('.pay-status-btn[data-picker="member"]')
        .forEach((b) => b.classList.toggle("active", b.dataset.status === "paid"));

      await loadCards();
    } catch (err) {
      showToast(err.message || "Failed to record donor sale.", "error");
    } finally {
      setButtonLoading(el.memberSellSubmitBtn, false);
    }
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
      const isAllTbd = groupDueCards.every((c) => c.agreedAmount === 0 && c.dueAmount === 0);
      state.settlingTarget = {
        type: "group",
        key: groupKey,
        serialNos: groupDueCards.map((c) => c.serialNo),
        defaultAmount: isAllTbd ? "" : totalDue,
      };
      renderDashboard();
      const input = document.getElementById("active-settle-input");
      if (input) {
        input.focus();
        if (!isAllTbd) input.select();
      }
      return;
    }

    const openSerialSettleBtn = event.target.closest(".action-open-serial-settle");
    if (openSerialSettleBtn) {
      const serialNo = openSerialSettleBtn.dataset.serial;
      const isTbd = openSerialSettleBtn.dataset.tbd === "1";
      const due = Number(openSerialSettleBtn.dataset.due) || 0;
      state.settlingTarget = {
        type: "serial",
        key: serialNo,
        serialNos: [serialNo],
        defaultAmount: isTbd ? "" : due,
      };
      renderDashboard();
      renderMembersModule();
      const input = document.getElementById("active-settle-input");
      if (input) {
        input.focus();
        if (!isTbd) input.select();
      }
      return;
    }

    const cancelSettleBtn = event.target.closest(".action-cancel-settle");
    if (cancelSettleBtn) {
      state.settlingTarget = null;
      renderDashboard();
      renderMembersModule();
      return;
    }

    const confirmSettleBtn = event.target.closest(".action-confirm-settle");
    if (confirmSettleBtn && !confirmSettleBtn.disabled) {
      const target = state.settlingTarget;
      if (!target || !target.serialNos.length || !state.session) return;

      const drawer = confirmSettleBtn.closest(".settle-drawer");
      const input = drawer ? drawer.querySelector(".settle-input") : null;
      const rawVal = input ? input.value.trim() : "";
      const receivedAmount = Number(rawVal);

      if (rawVal === "" || Number.isNaN(receivedAmount) || receivedAmount < 0) {
        showToast("Please enter the received amount.", "error");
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
      openReturnModal("single", [returnBtn.dataset.serial]);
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
      renderMembersModule();
    }
  }

  // ================================
  // Return Card Modal (Single & Member Return)
  // ================================
  function openReturnModal(mode, serialNos) {
    if (!serialNos || serialNos.length === 0) return;
    state.pendingReturn = { mode, serialNos };

    if (mode === "memberReturn") {
      el.returnModalTitle.textContent = `Return ${serialNos.length} Unsold Card${serialNos.length === 1 ? "" : "s"} to Stock?`;
      const preview = serialNos.slice(0, 6).map((s) => `#${s}`).join(", ");
      const extra = serialNos.length > 6 ? ` +${serialNos.length - 6} more` : "";
      el.returnModalDesc.textContent = `Release ${preview}${extra} back to main Available desk stock?`;
    } else {
      el.returnModalTitle.textContent = "Return Unsold Card?";
      el.returnModalDesc.textContent = `Mark card #${serialNos[0]} as returned unsold from the market?`;
    }

    el.returnModal.classList.remove("hidden");
    el.confirmReturnBtn.focus();
  }

  function closeReturnModal() {
    state.pendingReturn = null;
    el.returnModal.classList.add("hidden");
  }

  async function handleConfirmReturn() {
    const pending = state.pendingReturn;
    if (!pending || !state.session) return;

    setButtonLoading(el.confirmReturnBtn, true, "Returning...");
    el.cancelReturnBtn.disabled = true;

    try {
      if (pending.mode === "memberReturn") {
        const res = await postApi({
          action: "returnFromMember",
          serialNos: pending.serialNos,
          operator: state.session.operator,
        });
        showToast(
          res.message || `Returned ${pending.serialNos.length} card(s) to Available stock.`,
          "success"
        );
        state.memberHandSelected.clear();
        state.memberSellOpen = false;
      } else {
        const serialNo = pending.serialNos[0];
        const res = await postApi({
          action: "returnCard",
          serialNo,
          operator: state.session.operator,
        });
        showToast(res.message || `Card #${serialNo} marked as returned.`, "success");
      }

      closeReturnModal();
      await loadCards();
    } catch (err) {
      showToast(err.message || "Failed to return card(s).", "error");
    } finally {
      setButtonLoading(el.confirmReturnBtn, false);
      el.cancelReturnBtn.disabled = false;
    }
  }

  // ================================
  // Edit Sold Card Modal
  // ================================
  function updateEditBalancePreview() {
    const rawAgreed = el.editAgreed.value.trim();
    const agreed = Math.max(0, Number(rawAgreed) || 0);
    const paid = Math.max(0, Number(el.editPaid.value) || 0);
    const due = Math.max(0, agreed - paid);
    const isUnfinalized = (rawAgreed === "" || agreed === 0) && paid === 0;

    el.editExpectedDateGroup.classList.toggle("hidden", due === 0 && !isUnfinalized);

    if (isUnfinalized) {
      el.editBalancePreview.textContent = "Status after save: Due / Amount TBD (Unfinalized)";
      el.editBalancePreview.className = "edit-preview preview-due tabular";
    } else if (due === 0) {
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

    const normCat = normalizeCategory(card.category);
    el.editSerial.value = card.serialNo;
    el.editCategory.value = normCat;
    el.editDonorName.value = card.donorName;
    el.editPhone.value = card.phone;
    el.editAgreed.value =
      normCat === "Diamond" && card.agreedAmount === 0 ? "" : String(card.agreedAmount);
    el.editPaid.value = String(card.paidAmount);
    el.editExpectedDate.value = card.expectedPayDate || "";
    el.editRemarks.value = card.remarks || "";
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
    const rawAgreed = el.editAgreed.value.trim();
    const isBlankAgreed = rawAgreed === "";
    const parsedAgreed = isBlankAgreed ? 0 : Number(rawAgreed);
    const rawPaid = el.editPaid.value.trim();
    const paidAmount = rawPaid === "" ? 0 : Number(rawPaid);
    const agreedAmountPayload = isBlankAgreed && category === "Diamond" ? "" : parsedAgreed;
    const isUnfinalized = parsedAgreed === 0 && paidAmount === 0;
    const expectedPayDate =
      paidAmount < parsedAgreed || isUnfinalized ? el.editExpectedDate.value.trim() : "";
    const remarks = el.editRemarks.value.trim();

    if (!donorName) {
      showToast("Please enter Donor Name.", "error");
      el.editDonorName.focus();
      return;
    }
    if (!isBlankAgreed && (Number.isNaN(parsedAgreed) || parsedAgreed < 0)) {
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
        agreedAmount: agreedAmountPayload,
        paidAmount,
        expectedPayDate,
        remarks,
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
    const available = state.cards.filter(isCardAvailable);
    const genCount = available.filter((c) => normalizeCategory(c.category) === "General").length;
    const vipCount = available.filter((c) => normalizeCategory(c.category) === "VIP").length;
    const diaCount = available.filter((c) => normalizeCategory(c.category) === "Diamond").length;
    if (available.length > 0) {
      el.stockAvailableSummary.textContent = `Available desk stock: ${genCount} General, ${vipCount} VIP, ${diaCount} Diamond`;
    } else {
      el.stockAvailableSummary.textContent = "Add sequential serial numbers to card inventory.";
    }
  }

  function updateStockPreview() {
    const start = Number(el.stockStart.value);
    const end = Number(el.stockEnd.value);
    const category = el.stockCategory.value;
    const prefix = el.stockPrefix.value.trim();
    const padZeros = Boolean(el.stockPadZeros.checked);

    if (Number.isInteger(start) && Number.isInteger(end) && start > 0 && end >= start) {
      const total = end - start + 1;
      const padWidth = padZeros ? Math.max(3, String(end).length) : 0;
      const firstSerial = formatStockSerialSample(prefix, start, padWidth, padZeros);
      const secondSerial = formatStockSerialSample(prefix, start + 1, padWidth, padZeros);
      const lastSerial = formatStockSerialSample(prefix, end, padWidth, padZeros);

      let rangeStr = firstSerial;
      if (total === 2) {
        rangeStr = `${firstSerial}, ${lastSerial}`;
      } else if (total > 2) {
        rangeStr = `${firstSerial}, ${secondSerial} ... ${lastSerial}`;
      }

      el.stockPreview.textContent = `Preview: ${rangeStr} (${total} ${category} card${total === 1 ? "" : "s"})`;
      el.stockPreview.classList.remove("hidden");
    } else {
      el.stockPreview.classList.add("hidden");
    }
  }

  function handleStockCategoryChange() {
    const cat = el.stockCategory.value;
    const currentPrefix = el.stockPrefix.value.trim();
    if (cat === "Diamond" && currentPrefix === "") {
      el.stockPrefix.value = "D-";
      state.isStockPrefixAuto = true;
    } else if (cat !== "Diamond" && state.isStockPrefixAuto && currentPrefix === "D-") {
      el.stockPrefix.value = "";
      state.isStockPrefixAuto = false;
    }
    updateStockPreview();
  }

  function openStockModal() {
    if (!state.session || !isAdminRole(state.session.role)) return;
    el.stockForm.reset();
    state.isStockPrefixAuto = false;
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
    const prefix = el.stockPrefix.value.trim();
    const padZeros = Boolean(el.stockPadZeros.checked);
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
        prefix,
        padZeros,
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

    const isDiamond = state.sellCategory === "Diamond";
    const serialNos = Array.from(state.sellSelected).sort(compareSerials);
    const donorName = el.sellDonorName.value.trim();
    const phone = el.sellPhone.value.trim();
    const rawAgreed = el.sellAgreed.value.trim();
    const isBlankAgreed = rawAgreed === "";
    const parsedAgreed = isBlankAgreed ? 0 : Number(rawAgreed);
    const isPaid = state.sellPaymentStatus === "paid";
    const paidAmount = isPaid ? parsedAgreed : 0;
    const agreedAmountPayload = isBlankAgreed && isDiamond ? "" : parsedAgreed;
    const expectedPayDate = !isPaid ? el.sellExpectedDate.value.trim() : "";
    const remarks = el.sellRemarks.value.trim();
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
    if (!isBlankAgreed && (Number.isNaN(parsedAgreed) || parsedAgreed < 0)) {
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
        agreedAmount: agreedAmountPayload,
        paidAmount,
        gateEntry,
        expectedPayDate,
        remarks,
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

    el.filterDueUrgentBtn.addEventListener("click", () => {
      state.filterDueUrgent = !state.filterDueUrgent;
      renderDashboard();
    });

    // Due & Paid Card Actions
    el.dueListContainer.addEventListener("click", handleCardListClick);
    el.dueListContainer.addEventListener("keydown", handleDueListKeydown);
    el.paidListContainer.addEventListener("click", handleCardListClick);

    // Category Toggle Buttons (+ Sell Card & Allot Panel)
    el.catButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const picker = btn.dataset.picker;
        const cat = btn.dataset.category;
        document
          .querySelectorAll(`.cat-btn[data-picker="${picker}"]`)
          .forEach((b) => b.classList.toggle("active", b === btn));

        if (picker === "allot") {
          state.allotCategory = cat;
          state.allotSelected.clear();
          renderStockGrid("allot");
        } else {
          state.sellCategory = cat;
          state.sellSelected.clear();
          state.isSellAgreedManual = false;
          renderStockGrid("sell");
        }
      });
    });

    // Payment Status Toggles (+ Sell Card & Member Sell Form)
    el.payStatusButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const picker = btn.dataset.picker;
        const status = btn.dataset.status;
        document
          .querySelectorAll(`.pay-status-btn[data-picker="${picker}"]`)
          .forEach((b) => b.classList.toggle("active", b === btn));

        if (picker === "member") {
          state.memberSellPayStatus = status;
          updateMemberSellDuePreview();
        } else {
          state.sellPaymentStatus = status;
          updateSellStatusHint();
        }
      });
    });

    // Sell Serial Picker Interactions
    el.sellSerialGrid.addEventListener("click", (e) => handleStockGridClick("sell", e));
    el.sellSelectedChips.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-remove");
      if (!btn) return;
      state.sellSelected.delete(btn.dataset.serial);
      renderStockGrid("sell");
    });
    el.sellRangeBtn.addEventListener("click", () => handleStockRangeSelect("sell"));
    [el.sellRangeFrom, el.sellRangeTo].forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handleStockRangeSelect("sell");
        }
      });
    });
    el.sellClearBtn.addEventListener("click", () => {
      state.sellSelected.clear();
      state.isSellAgreedManual = false;
      renderStockGrid("sell");
    });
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

    // With Members — Allotment Panel & Directory & Detail
    el.toggleAllotBtn.addEventListener("click", () => {
      state.allotPanelOpen = !state.allotPanelOpen;
      renderMembersModule();
    });
    el.cancelAllotBtn.addEventListener("click", () => {
      state.allotPanelOpen = false;
      renderMembersModule();
    });
    el.allotSerialGrid.addEventListener("click", (e) => handleStockGridClick("allot", e));
    el.allotSelectedChips.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-remove");
      if (!btn) return;
      state.allotSelected.delete(btn.dataset.serial);
      renderStockGrid("allot");
    });
    el.allotRangeBtn.addEventListener("click", () => handleStockRangeSelect("allot"));
    [el.allotRangeFrom, el.allotRangeTo].forEach((inp) => {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handleStockRangeSelect("allot");
        }
      });
    });
    el.allotClearBtn.addEventListener("click", () => {
      state.allotSelected.clear();
      renderStockGrid("allot");
    });
    el.allotPanel.addEventListener("submit", handleAllotSubmit);

    el.searchMembers.addEventListener("input", (e) => {
      state.memberSearch = e.target.value;
      renderMembersModule();
    });
    el.membersListContainer.addEventListener("click", (e) => {
      const card = e.target.closest(".member-card");
      if (!card) return;
      state.activeMemberKey = card.dataset.memberKey;
      state.memberHandSelected.clear();
      state.memberSellOpen = false;
      state.isMemberSellAgreedManual = false;
      renderMembersModule();
    });
    el.backToMembersBtn.addEventListener("click", () => {
      state.activeMemberKey = null;
      state.memberHandSelected.clear();
      state.memberSellOpen = false;
      renderMembersModule();
    });

    el.memberHandGrid.addEventListener("click", (e) => {
      const tile = e.target.closest(".serial-tile");
      if (!tile) return;
      const serialNo = tile.dataset.serial;
      if (state.memberHandSelected.has(serialNo)) state.memberHandSelected.delete(serialNo);
      else state.memberHandSelected.add(serialNo);
      renderMembersModule();
    });
    el.memberSelectAllBtn.addEventListener("click", () => {
      const member = getMemberGroups().find((m) => m.key === state.activeMemberKey);
      if (!member) return;
      member.inHandCards.forEach((c) => state.memberHandSelected.add(c.serialNo));
      renderMembersModule();
    });
    el.memberClearSelBtn.addEventListener("click", () => {
      state.memberHandSelected.clear();
      state.memberSellOpen = false;
      renderMembersModule();
    });

    el.openMemberSellBtn.addEventListener("click", () => {
      if (state.memberHandSelected.size === 0) return;
      state.memberSellOpen = true;
      state.isMemberSellAgreedManual = false;
      renderMembersModule();
      el.memberSellDonor.focus();
    });
    el.closeMemberSellBtn.addEventListener("click", () => {
      state.memberSellOpen = false;
      renderMembersModule();
    });
    el.memberSellChips.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-remove");
      if (!btn) return;
      state.memberHandSelected.delete(btn.dataset.serial);
      if (state.memberHandSelected.size === 0) state.memberSellOpen = false;
      renderMembersModule();
    });
    el.memberSellAgreed.addEventListener("input", () => {
      state.isMemberSellAgreedManual = true;
      el.memberSellResetAgreed.classList.remove("hidden");
      updateMemberSellDuePreview();
    });
    el.memberSellResetAgreed.addEventListener("click", () => {
      state.isMemberSellAgreedManual = false;
      const member = getMemberGroups().find((m) => m.key === state.activeMemberKey);
      if (member) updateMemberSellCalculations(member);
    });
    el.memberSellPaidNow.addEventListener("input", updateMemberSellDuePreview);
    el.memberSellForm.addEventListener("submit", handleMemberSellSubmit);

    el.memberReturnStockBtn.addEventListener("click", () => {
      const serialNos = Array.from(state.memberHandSelected).sort(compareSerials);
      if (serialNos.length === 0) return;
      openReturnModal("memberReturn", serialNos);
    });

    el.memberSoldList.addEventListener("click", handleCardListClick);
    el.memberSoldList.addEventListener("keydown", handleDueListKeydown);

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
    el.stockCategory.addEventListener("change", handleStockCategoryChange);
    el.stockPrefix.addEventListener("input", () => {
      state.isStockPrefixAuto = false;
      updateStockPreview();
    });
    el.stockStart.addEventListener("input", updateStockPreview);
    el.stockEnd.addEventListener("input", updateStockPreview);
    el.stockPadZeros.addEventListener("change", updateStockPreview);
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
