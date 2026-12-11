const API = "http://localhost:8080/api";

let useBackend = false;
let currentUser = JSON.parse(localStorage.getItem("splittrip_user") || "null");
let isRegisterMode = false;
let activeCategoryFilter = "ALL";
let chartInstance = null;

let trips = [];
let members = [];
let bills = [];
let settlementHistory = [];
let summaryData = { totalAmount: 0, budgetLimit: 0, budgetRemaining: 0, categoryTotals: {}, balances: [], settlements: [] };

const VIEW_META = {
    dashboard: ["Dashboard", "Trip overview, budget progress & spending insights"],
    expenses: ["Expenses", "Filter, search, edit and export all shared bills"],
    members: ["Members", "Trip participants, UPI IDs & individual balances"],
    settle: ["Settle Up", "Minimum transfers to clear dues & payment history"]
};

document.addEventListener("DOMContentLoaded", async () => {
    const today = new Date().toISOString().split("T")[0];
    document.getElementById("expDate").value = today;
    document.getElementById("tripStartInput").value = today;
    document.getElementById("tripEndInput").value = today;

    if (localStorage.getItem("splittrip_theme") === "dark") {
        document.body.classList.add("dark");
        document.getElementById("themeBtn").textContent = "☀️ Light";
    }

    updateAuthButton();
    await detectBackendAndLoad();
});

function showToast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    setTimeout(() => t.classList.add("hidden"), 2800);
}

function formatINR(n) {
    return "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(s) {
    const d = document.createElement("div");
    d.textContent = String(s ?? "");
    return d.innerHTML;
}

function toggleDarkMode() {
    document.body.classList.toggle("dark");
    const dark = document.body.classList.contains("dark");
    localStorage.setItem("splittrip_theme", dark ? "dark" : "light");
    document.getElementById("themeBtn").textContent = dark ? "☀️ Light" : "🌙 Dark";
}

function switchView(viewName) {
    document.querySelectorAll(".view-section").forEach(el => el.classList.remove("active"));
    document.getElementById(`view-${viewName}`).classList.add("active");

    document.querySelectorAll(".nav-item, .mob-item").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    const [title, sub] = VIEW_META[viewName] || ["Dashboard", ""];
    document.getElementById("pageTitle").textContent = title;
    document.getElementById("pageSubtitle").textContent = sub;
}

function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

// --- BACKEND DETECTION + FALLBACK LOCAL DEMO DATA ---
async function detectBackendAndLoad() {
    const badge = document.getElementById("modeIndicator");
    try {
        const res = await fetch(`${API}/trips`);
        if (res.ok) {
            useBackend = true;
            badge.textContent = "🟢 Connected: Spring Boot + MySQL";
            await loadTrips();
            return;
        }
    } catch (_) {}

    useBackend = false;
    badge.textContent = "🟡 Offline Demo Mode (LocalStorage)";
    initLocalDemoData();
    await loadTrips();
}

function initLocalDemoData() {
    if (!localStorage.getItem("splittrip_local_db")) {
        const today = new Date().toISOString().split("T")[0];
        const seed = {
            trips: [
                { id: 1, tripName: "Goa Beach & Fort Trip", destination: "Goa", budgetLimit: 15000, startDate: today, endDate: today },
                { id: 2, tripName: "Ooty Hill Station Escape", destination: "Tamil Nadu", budgetLimit: 10000, startDate: today, endDate: today }
            ],
            members: [
                { id: 101, tripId: 1, name: "Karthik", phoneOrUpi: "karthik@okaxis" },
                { id: 102, tripId: 1, name: "Priya", phoneOrUpi: "priya@oksbi" },
                { id: 103, tripId: 1, name: "Arun", phoneOrUpi: "arun@okicici" },
                { id: 201, tripId: 2, name: "Naga Monish", phoneOrUpi: "monish@okaxis" },
                { id: 202, tripId: 2, name: "Rahul", phoneOrUpi: "rahul@oksbi" }
            ],
            bills: [
                { id: 1001, tripId: 1, paidById: 101, description: "Airport Cab & Fuel", category: "Travel", splitType: "EQUAL", amount: 2400, billDate: today, notes: "Split equally", splits: [{ memberId: 101, shareAmount: 800 }, { memberId: 102, shareAmount: 800 }, { memberId: 103, shareAmount: 800 }] },
                { id: 1002, tripId: 1, paidById: 102, description: "Baga Beach Dinner", category: "Food", splitType: "CUSTOM", amount: 1800, billDate: today, notes: "Custom shares", splits: [{ memberId: 101, shareAmount: 700 }, { memberId: 102, shareAmount: 600 }, { memberId: 103, shareAmount: 500 }] },
                { id: 2001, tripId: 2, paidById: 201, description: "Cottage Stay", category: "Stay", splitType: "EQUAL", amount: 3200, billDate: today, notes: "1 night stay", splits: [{ memberId: 201, shareAmount: 1600 }, { memberId: 202, shareAmount: 1600 }] }
            ],
            settlements: []
        };
        localStorage.setItem("splittrip_local_db", JSON.stringify(seed));
    }
}

function getLocalDb() { return JSON.parse(localStorage.getItem("splittrip_local_db")); }
function saveLocalDb(db) { localStorage.setItem("splittrip_local_db", JSON.stringify(db)); }

// --- LOAD WORKSPACE ---
async function loadTrips(selectId = null) {
    if (useBackend) {
        const url = currentUser ? `${API}/trips?userId=${currentUser.id}` : `${API}/trips`;
        const res = await fetch(url);
        trips = await res.json();
    } else {
        trips = getLocalDb().trips;
    }

    const select = document.getElementById("tripSelect");
    select.innerHTML = trips.length
        ? trips.map(t => `<option value="${t.id}">${escapeHtml(t.tripName)}</option>`).join("")
        : `<option value="">No trips</option>`;

    if (selectId) select.value = String(selectId);
    await onTripChange();
}

async function onTripChange() {
    const tripId = Number(document.getElementById("tripSelect").value);
    const trip = trips.find(t => t.id === tripId);
    document.getElementById("tripDatesMeta").textContent = trip
        ? [trip.destination, trip.startDate].filter(Boolean).join(" • ")
        : "";

    if (!tripId) return;

    if (useBackend) {
        const [mRes, bRes, sRes, hRes] = await Promise.all([
            fetch(`${API}/trips/${tripId}/members`),
            fetch(`${API}/trips/${tripId}/bills`),
            fetch(`${API}/trips/${tripId}/summary`),
            fetch(`${API}/trips/${tripId}/settlements`)
        ]);
        members = await mRes.json();
        bills = await bRes.json();
        summaryData = await sRes.json();
        settlementHistory = await hRes.json();
    } else {
        const db = getLocalDb();
        members = db.members.filter(m => m.tripId === tripId);
        const nameMap = Object.fromEntries(members.map(m => [m.id, m.name]));
        bills = db.bills.filter(b => b.tripId === tripId).map(b => ({ ...b, paidByName: nameMap[b.paidById] || "Member" }));
        settlementHistory = db.settlements.filter(s => s.tripId === tripId).map(s => ({
            ...s,
            fromName: nameMap[s.fromMemberId] || "Member",
            toName: nameMap[s.toMemberId] || "Member"
        }));
        summaryData = computeLocalSummary(trip, members, bills, settlementHistory);
    }

    renderAllViews();
}

function computeLocalSummary(trip, mems, tripBills, payments) {
    const budgetLimit = Number(trip?.budgetLimit || 0);
    const totalAmount = Math.round(tripBills.reduce((a, b) => a + Number(b.amount), 0) * 100) / 100;
    const categoryTotals = {};
    tripBills.forEach(b => {
        categoryTotals[b.category] = Math.round(((categoryTotals[b.category] || 0) + Number(b.amount)) * 100) / 100;
    });

    const paidMap = Object.fromEntries(mems.map(m => [m.id, 0]));
    const shareMap = Object.fromEntries(mems.map(m => [m.id, 0]));

    tripBills.forEach(b => {
        paidMap[b.paidById] = (paidMap[b.paidById] || 0) + Number(b.amount);
        (b.splits || []).forEach(s => {
            shareMap[s.memberId] = (shareMap[s.memberId] || 0) + Number(s.shareAmount);
        });
    });

    payments.forEach(p => {
        paidMap[p.fromMemberId] = (paidMap[p.fromMemberId] || 0) + Number(p.amount);
        paidMap[p.toMemberId] = (paidMap[p.toMemberId] || 0) - Number(p.amount);
    });

    const balances = [];
    const debtors = [];
    const creditors = [];

    mems.forEach(m => {
        const paid = Math.round((paidMap[m.id] || 0) * 100) / 100;
        const share = Math.round((shareMap[m.id] || 0) * 100) / 100;
        const net = Math.round((paid - share) * 100) / 100;
        balances.push({ memberId: m.id, memberName: m.name, phoneOrUpi: m.phoneOrUpi, paid, share, netBalance: net });
        if (net < -0.01) debtors.push({ id: m.id, name: m.name, upi: m.phoneOrUpi, amt: Math.abs(net) });
        if (net > 0.01) creditors.push({ id: m.id, name: m.name, upi: m.phoneOrUpi, amt: net });
    });

    const settlements = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
        const pay = Math.round(Math.min(debtors[i].amt, creditors[j].amt) * 100) / 100;
        if (pay > 0) {
            settlements.push({
                fromMemberId: debtors[i].id,
                from: debtors[i].name,
                toMemberId: creditors[j].id,
                to: creditors[j].name,
                toUpi: creditors[j].upi,
                amount: pay
            });
        }
        debtors[i].amt = Math.round((debtors[i].amt - pay) * 100) / 100;
        creditors[j].amt = Math.round((creditors[j].amt - pay) * 100) / 100;
        if (debtors[i].amt <= 0.01) i++;
        if (creditors[j].amt <= 0.01) j++;
    }

    return {
        totalAmount,
        budgetLimit,
        budgetRemaining: Math.round((budgetLimit - totalAmount) * 100) / 100,
        categoryTotals,
        balances,
        settlements
    };
}

function renderAllViews() {
    document.getElementById("navExpenseCount").textContent = bills.length;
    document.getElementById("navMemberCount").textContent = members.length;
    document.getElementById("navSettleCount").textContent = (summaryData.settlements || []).length;

    renderDashboard();
    renderExpensesView();
    renderMembersView();
    renderSettleView();
}

function renderDashboard() {
    const total = Number(summaryData.totalAmount || 0);
    const budget = Number(summaryData.budgetLimit || 0);
    const settlements = summaryData.settlements || [];
    const pendingTotal = settlements.reduce((a, b) => a + Number(b.amount), 0);

    document.getElementById("kpiTotal").textContent = formatINR(total);
    document.getElementById("kpiBillsSub").textContent = `${bills.length} expenses recorded`;
    document.getElementById("kpiBudget").textContent = budget > 0 ? formatINR(budget) : "Not Set";
    document.getElementById("kpiBudgetSub").textContent = budget > 0
        ? (summaryData.budgetRemaining >= 0 ? `${formatINR(summaryData.budgetRemaining)} remaining` : `Over by ${formatINR(Math.abs(summaryData.budgetRemaining))}`)
        : "Set budget in trip settings";
    document.getElementById("kpiAvg").textContent = members.length ? formatINR(total / members.length) : "₹0.00";
    document.getElementById("kpiMembersSub").textContent = `${members.length} members`;
    document.getElementById("kpiPending").textContent = formatINR(pendingTotal);
    document.getElementById("kpiPendingSub").textContent = `${settlements.length} transfers needed`;

    const pct = budget > 0 ? Math.round((total / budget) * 100) : 0;
    document.getElementById("budgetPctText").textContent = budget > 0 ? `${pct}%` : "No Limit";
    const fill = document.getElementById("budgetProgressFill");
    fill.style.width = `${Math.min(100, pct)}%`;
    fill.classList.toggle("danger", budget > 0 && total > budget);

    // Chart
    const ctx = document.getElementById("categoryChart");
    const labels = Object.keys(summaryData.categoryTotals || {});
    const values = Object.values(summaryData.categoryTotals || {});
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels: labels.length ? labels : ["No Data"],
            datasets: [{
                data: values.length ? values : [1],
                backgroundColor: labels.length
                    ? ["#0f766e", "#2563eb", "#d97706", "#7c3aed", "#db2777", "#475569"]
                    : ["#cbd5e1"]
            }]
        },
        options: { plugins: { legend: { position: "bottom" } } }
    });

    // Recent expenses
    const recentEl = document.getElementById("recentExpensesList");
    const recent = bills.slice(0, 5);
    recentEl.innerHTML = recent.length
        ? recent.map(b => `
            <div class="list-row">
                <div>
                    <strong>${escapeHtml(b.description)}</strong>
                    <div class="muted">${escapeHtml(b.category)} • Paid by ${escapeHtml(b.paidByName)}</div>
                </div>
                <strong>${formatINR(b.amount)}</strong>
            </div>
        `).join("")
        : `<p class="muted">No expenses yet. Click "+ Add Expense" to start.</p>`;
}

function selectCategoryFilter(cat) {
    activeCategoryFilter = cat;
    document.querySelectorAll("#categoryPills .pill").forEach(p => {
        p.classList.toggle("active", p.dataset.cat === cat);
    });
    renderExpensesView();
}

function renderExpensesView() {
    const payerFilter = document.getElementById("payerFilter");
    const prevPayer = payerFilter.value || "ALL";
    payerFilter.innerHTML = `<option value="ALL">All Payers</option>` +
        members.map(m => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
    payerFilter.value = prevPayer;

    const q = document.getElementById("searchInput").value.trim().toLowerCase();
    const filtered = bills.filter(b => {
        const matchQ = !q || b.description.toLowerCase().includes(q) || (b.notes || "").toLowerCase().includes(q);
        const matchC = activeCategoryFilter === "ALL" || b.category === activeCategoryFilter;
        const matchP = payerFilter.value === "ALL" || String(b.paidById) === payerFilter.value;
        return matchQ && matchC && matchP;
    });

    const tbody = document.getElementById("expensesTableBody");
    tbody.innerHTML = filtered.length
        ? filtered.map(b => `
            <tr>
                <td>${escapeHtml(b.billDate)}</td>
                <td><strong>${escapeHtml(b.description)}</strong>${b.notes ? `<div class="muted">${escapeHtml(b.notes)}</div>` : ""}</td>
                <td>${escapeHtml(b.category)}</td>
                <td>${escapeHtml(b.splitType)}</td>
                <td>${escapeHtml(b.paidByName)}</td>
                <td><strong>${formatINR(b.amount)}</strong></td>
                <td>
                    <button type="button" class="btn-outline btn-sm" onclick="openEditExpenseModal(${b.id})">Edit</button>
                    <button type="button" class="btn-del" onclick="deleteExpense(${b.id})">Delete</button>
                </td>
            </tr>
        `).join("")
        : `<tr><td colspan="7" class="muted center-text">No matching expenses found.</td></tr>`;
}

function renderMembersView() {
    const grid = document.getElementById("membersCardsGrid");
    const balances = summaryData.balances || [];
    grid.innerHTML = balances.length
        ? balances.map(b => {
            const initials = b.memberName.slice(0, 2).toUpperCase();
            let badge = `<span class="badge-zero">Settled</span>`;
            if (b.netBalance > 0.01) badge = `<span class="badge-pos">Gets ${formatINR(b.netBalance)}</span>`;
            if (b.netBalance < -0.01) badge = `<span class="badge-neg">Owes ${formatINR(Math.abs(b.netBalance))}</span>`;
            return `
                <div class="member-card">
                    <div class="member-top">
                        <div class="avatar">${escapeHtml(initials)}</div>
                        <div>
                            <strong>${escapeHtml(b.memberName)}</strong>
                            <div class="muted">${escapeHtml(b.phoneOrUpi || "No UPI added")}</div>
                        </div>
                        ${badge}
                    </div>
                    <div class="member-stats">
                        <span>Paid: <strong>${formatINR(b.paid)}</strong></span>
                        <span>Share: <strong>${formatINR(b.share)}</strong></span>
                    </div>
                    <div class="footer-row">
                        ${b.phoneOrUpi ? `<button type="button" class="btn-ghost" onclick="copyUpi('${escapeHtml(b.phoneOrUpi)}')">Copy UPI</button>` : ""}
                        <button type="button" class="btn-danger-outline btn-sm" onclick="deleteMember(${b.memberId})">Remove</button>
                    </div>
                </div>
            `;
        }).join("")
        : `<p class="muted">No members in this trip yet. Click "+ Add Member".</p>`;
}

function copyUpi(upi) {
    navigator.clipboard?.writeText(upi);
    showToast(`Copied UPI: ${upi}`);
}

function renderSettleView() {
    const sugEl = document.getElementById("settlementSuggestions");
    const settlements = summaryData.settlements || [];
    sugEl.innerHTML = settlements.length
        ? settlements.map(s => `
            <div class="list-row">
                <div>
                    <strong>${escapeHtml(s.from)}</strong> pays <strong>${escapeHtml(s.to)}</strong> <strong>${formatINR(s.amount)}</strong>
                    ${s.toUpi ? `<div class="muted">UPI: ${escapeHtml(s.toUpi)}</div>` : ""}
                </div>
                <button type="button" class="btn-primary btn-sm" onclick="recordSettlement(${s.fromMemberId}, ${s.toMemberId}, ${s.amount})">Mark Paid</button>
            </div>
        `).join("")
        : `<p class="muted">All group balances are settled!</p>`;

    const histEl = document.getElementById("settlementHistory");
    histEl.innerHTML = settlementHistory.length
        ? settlementHistory.map(h => `
            <div class="list-row">
                <div>
                    <strong>${escapeHtml(h.fromName)} → ${escapeHtml(h.toName)}</strong> (${formatINR(h.amount)})
                    <div class="muted">${escapeHtml(h.paidDate)} • ${escapeHtml(h.paymentMode || "UPI")}</div>
                </div>
                <button type="button" class="btn-del" onclick="undoSettlement(${h.id})">Undo</button>
            </div>
        `).join("")
        : `<p class="muted">No completed payments yet.</p>`;
}

// --- CRUD ACTIONS ---
document.getElementById("tripForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
        ownerUserId: currentUser ? currentUser.id : null,
        tripName: document.getElementById("tripNameInput").value.trim(),
        destination: document.getElementById("tripDestInput").value.trim(),
        budgetLimit: parseFloat(document.getElementById("tripBudgetInput").value || "0"),
        startDate: document.getElementById("tripStartInput").value || null,
        endDate: document.getElementById("tripEndInput").value || null
    };

    if (useBackend) {
        const res = await fetch(`${API}/trips`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const created = await res.json();
        closeModal("tripModal");
        e.target.reset();
        showToast("Trip created!");
        await loadTrips(created.id);
    } else {
        const db = getLocalDb();
        const newId = Date.now();
        db.trips.push({ id: newId, ...payload });
        saveLocalDb(db);
        closeModal("tripModal");
        e.target.reset();
        showToast("Trip created!");
        await loadTrips(newId);
    }
});

async function deleteCurrentTrip() {
    const tripId = Number(document.getElementById("tripSelect").value);
    if (!tripId) return;
    if (useBackend) {
        await fetch(`${API}/trips/${tripId}`, { method: "DELETE" });
    } else {
        const db = getLocalDb();
        db.trips = db.trips.filter(t => t.id !== tripId);
        db.members = db.members.filter(m => m.tripId !== tripId);
        db.bills = db.bills.filter(b => b.tripId !== tripId);
        saveLocalDb(db);
    }
    closeModal("tripModal");
    showToast("Trip deleted.");
    await loadTrips();
}

document.getElementById("memberForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tripId = Number(document.getElementById("tripSelect").value);
    const name = document.getElementById("memberNameInput").value.trim();
    const phoneOrUpi = document.getElementById("memberUpiInput").value.trim();
    if (!tripId || !name) return;

    if (useBackend) {
        await fetch(`${API}/members`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tripId, name, phoneOrUpi })
        });
    } else {
        const db = getLocalDb();
        db.members.push({ id: Date.now(), tripId, name, phoneOrUpi });
        saveLocalDb(db);
    }
    closeModal("memberModal");
    e.target.reset();
    showToast(`Added ${name}`);
    await onTripChange();
});

async function deleteMember(memberId) {
    if (useBackend) {
        await fetch(`${API}/members/${memberId}`, { method: "DELETE" });
    } else {
        const db = getLocalDb();
        db.members = db.members.filter(m => m.id !== memberId);
        saveLocalDb(db);
    }
    showToast("Member removed.");
    await onTripChange();
}

function openAddExpenseModal() {
    if (!members.length) {
        showToast("Add at least 1 trip member first!");
        openModal("memberModal");
        return;
    }
    document.getElementById("expenseModalTitle").textContent = "Add Shared Expense";
    document.getElementById("editExpenseId").value = "";
    document.getElementById("expenseFormError").textContent = "";
    document.getElementById("expDesc").value = "";
    document.getElementById("expAmount").value = "";
    document.getElementById("expNotes").value = "";
    document.getElementById("expSplitType").value = "EQUAL";
    document.getElementById("expPaidBy").innerHTML = members.map(m => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
    renderSplitConfig();
    openModal("expenseModal");
}

function openEditExpenseModal(billId) {
    const b = bills.find(x => x.id === billId);
    if (!b) return;
    document.getElementById("expenseModalTitle").textContent = "Edit Expense";
    document.getElementById("editExpenseId").value = b.id;
    document.getElementById("expPaidBy").innerHTML = members.map(m => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
    document.getElementById("expPaidBy").value = b.paidById;
    document.getElementById("expCategory").value = b.category;
    document.getElementById("expDesc").value = b.description;
    document.getElementById("expAmount").value = b.amount;
    document.getElementById("expSplitType").value = b.splitType || "EQUAL";
    document.getElementById("expDate").value = b.billDate;
    document.getElementById("expNotes").value = b.notes || "";
    renderSplitConfig();
    openModal("expenseModal");
}

function renderSplitConfig() {
    const box = document.getElementById("splitConfigContainer");
    const type = document.getElementById("expSplitType").value;
    const amt = parseFloat(document.getElementById("expAmount").value || "0");

    if (type === "EQUAL") {
        const each = members.length ? amt / members.length : 0;
        box.innerHTML = members.map(m => `
            <label class="split-row">
                <span><input type="checkbox" class="eq-cb" value="${m.id}" checked onchange="recalcEqualLabels()"> ${escapeHtml(m.name)}</span>
                <strong class="eq-amt">${formatINR(each)}</strong>
            </label>
        `).join("");
    } else {
        const each = members.length ? (amt / members.length).toFixed(2) : "0.00";
        box.innerHTML = members.map(m => `
            <div class="split-row">
                <span>${escapeHtml(m.name)}</span>
                <input type="number" step="0.01" min="0" class="cust-inp" data-mid="${m.id}" value="${each}">
            </div>
        `).join("");
    }
}

function recalcEqualLabels() {
    const amt = parseFloat(document.getElementById("expAmount").value || "0");
    const checked = document.querySelectorAll(".eq-cb:checked").length;
    const each = checked ? amt / checked : 0;
    document.querySelectorAll("#splitConfigContainer .split-row").forEach(row => {
        const cb = row.querySelector(".eq-cb");
        row.querySelector(".eq-amt").textContent = cb.checked ? formatINR(each) : "₹0.00";
    });
}

document.getElementById("expenseForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tripId = Number(document.getElementById("tripSelect").value);
    const editId = document.getElementById("editExpenseId").value;
    const paidById = Number(document.getElementById("expPaidBy").value);
    const category = document.getElementById("expCategory").value;
    const description = document.getElementById("expDesc").value.trim();
    const amount = parseFloat(document.getElementById("expAmount").value);
    const splitType = document.getElementById("expSplitType").value;
    const billDate = document.getElementById("expDate").value;
    const notes = document.getElementById("expNotes").value.trim();
    const errEl = document.getElementById("expenseFormError");

    let splits = [];
    if (splitType === "EQUAL") {
        const ids = Array.from(document.querySelectorAll(".eq-cb:checked")).map(c => Number(c.value));
        if (!ids.length) { errEl.textContent = "Select at least one member."; return; }
        const share = Math.round((amount / ids.length) * 100) / 100;
        splits = ids.map(memberId => ({ memberId, shareAmount: share }));
    } else {
        let sum = 0;
        splits = Array.from(document.querySelectorAll(".cust-inp")).map(inp => {
            const v = parseFloat(inp.value || "0");
            sum += v;
            return { memberId: Number(inp.dataset.mid), shareAmount: v };
        });
        if (Math.abs(sum - amount) > 0.05) {
            errEl.textContent = `Custom split sum (${formatINR(sum)}) must equal total (${formatINR(amount)}).`;
            return;
        }
    }

    const payload = { tripId, paidById, category, description, amount, splitType, billDate, notes, splits };

    if (useBackend) {
        const url = editId ? `${API}/bills/${editId}` : `${API}/bills`;
        const method = editId ? "PUT" : "POST";
        await fetch(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
    } else {
        const db = getLocalDb();
        if (editId) {
            const idx = db.bills.findIndex(b => b.id === Number(editId));
            if (idx >= 0) db.bills[idx] = { id: Number(editId), ...payload };
        } else {
            db.bills.unshift({ id: Date.now(), ...payload });
        }
        saveLocalDb(db);
    }

    closeModal("expenseModal");
    showToast(editId ? "Expense updated!" : "Expense saved!");
    await onTripChange();
});

async function deleteExpense(billId) {
    if (useBackend) {
        await fetch(`${API}/bills/${billId}`, { method: "DELETE" });
    } else {
        const db = getLocalDb();
        db.bills = db.bills.filter(b => b.id !== billId);
        saveLocalDb(db);
    }
    showToast("Expense deleted.");
    await onTripChange();
}

// --- SETTLEMENTS ---
function openCustomSettleModal() {
    if (members.length < 2) return showToast("Need at least 2 members.");
    const opts = members.map(m => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join("");
    document.getElementById("settleFromSelect").innerHTML = opts;
    document.getElementById("settleToSelect").innerHTML = opts;
    document.getElementById("settleToSelect").selectedIndex = 1;
    document.getElementById("settleAmountInput").value = "";
    openModal("settleModal");
}

document.getElementById("settleForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fromId = Number(document.getElementById("settleFromSelect").value);
    const toId = Number(document.getElementById("settleToSelect").value);
    const amt = parseFloat(document.getElementById("settleAmountInput").value);
    const mode = document.getElementById("settleModeSelect").value;
    if (fromId === toId) return showToast("Payer and receiver cannot be the same.");
    await recordSettlement(fromId, toId, amt, mode);
    closeModal("settleModal");
});

async function recordSettlement(fromMemberId, toMemberId, amount, paymentMode = "UPI") {
    const tripId = Number(document.getElementById("tripSelect").value);
    const paidDate = new Date().toISOString().split("T")[0];

    if (useBackend) {
        await fetch(`${API}/settlements`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tripId, fromMemberId, toMemberId, amount, paymentMode, paidDate })
        });
    } else {
        const db = getLocalDb();
        db.settlements.unshift({ id: Date.now(), tripId, fromMemberId, toMemberId, amount, paymentMode, paidDate });
        saveLocalDb(db);
    }
    showToast("Settlement recorded!");
    await onTripChange();
}

async function undoSettlement(id) {
    if (useBackend) {
        await fetch(`${API}/settlements/${id}`, { method: "DELETE" });
    } else {
        const db = getLocalDb();
        db.settlements = db.settlements.filter(s => s.id !== id);
        saveLocalDb(db);
    }
    showToast("Settlement undone.");
    await onTripChange();
}

// --- AUTH & EXPORT ---
function updateAuthButton() {
    document.getElementById("authBtn").textContent = currentUser ? `👤 ${currentUser.fullName}` : "👤 Sign In";
}

function toggleAuthMode() {
    isRegisterMode = !isRegisterMode;
    document.getElementById("authModalTitle").textContent = isRegisterMode ? "Create Account" : "Sign In";
    document.getElementById("authNameWrap").classList.toggle("hidden", !isRegisterMode);
    document.getElementById("authSubmitBtn").textContent = isRegisterMode ? "Register" : "Sign In";
    document.getElementById("authToggleBtn").textContent = isRegisterMode ? "Already have an account? Sign In" : "Need an account? Register";
}

document.getElementById("authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("authEmailInput").value.trim();
    const password = document.getElementById("authPassInput").value;
    const fullName = document.getElementById("authNameInput").value.trim() || email.split("@")[0];

    if (useBackend) {
        const url = isRegisterMode ? `${API}/auth/register` : `${API}/auth/login`;
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fullName, email, password })
        });
        const data = await res.json();
        if (!res.ok) {
            document.getElementById("authErrorMsg").textContent = data.error || "Auth failed";
            return;
        }
        currentUser = data;
    } else {
        currentUser = { id: 1, fullName, email };
    }
    localStorage.setItem("splittrip_user", JSON.stringify(currentUser));
    updateAuthButton();
    closeModal("authModal");
    showToast(`Welcome, ${currentUser.fullName}!`);
    await loadTrips();
});

function exportCSV() {
    if (!bills.length) return showToast("No bills to export.");
    const rows = [
        ["Date", "Description", "Category", "Split Type", "Paid By", "Amount", "Notes"],
        ...bills.map(b => [b.billDate, `"${b.description}"`, b.category, b.splitType, `"${b.paidByName}"`, b.amount, `"${b.notes || ""}"`])
    ];
    const blob = new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "splittrip-expenses.csv";
    a.click();
}
