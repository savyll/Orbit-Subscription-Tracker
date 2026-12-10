/* ============================================================
   script.js  →  what the page DOES (the brain)
   ============================================================
   JavaScript (JS) runs inside the browser.
   Comparing with C:
     - `let x = 5;`         is like  `int x = 5;`   (JS doesn't need the type)
     - `const x = 5;`       is a variable that never gets reassigned
     - `function f(a) {}`   is like  `void f(int a) {}`
     - `if / else`, `for`   work the same as in C
     - `console.log(x)`     is like  `printf` (prints to the browser console, F12)

   HOW THE APP WORKS (the big picture):
     1. All subscriptions are kept in ONE array called `subscriptions`.
     2. Each subscription is an "object" (like a struct in C):
          { id, name, cost, cycle, nextDate, category, active }
     3. Whenever something changes (add / edit / delete), we:
          a) save the change in the Supabase database (functions in db.js)
          b) update the array
          c) call render() which redraws everything on screen
     4. The login screen is handled by auth.js. This file starts loading
        the data straight away, even behind the login screen, so the
        dashboard is ready the moment you sign in.

   "async" / "await": saving to the database goes over the internet and takes
   a moment. A function marked "async" is allowed to "await" (wait for) that.
   ============================================================ */


/* ============================================================
   SECTION 1: DATA
   ============================================================ */

// All subscriptions. Starts empty; filled from the database when the page opens (startApp).
let subscriptions = [];

// true while we are still downloading from the database (the table shows "Loading…")
let isLoading = true;

// The monthly budget is just one number, so it stays in the browser (localStorage).
const BUDGET_KEY = "orbit-budget";

// If the database can't be reached (e.g. no internet), tell the user
function showError(error) {
  console.error(error);   // full details in the browser console (F12)
  alert("Couldn't reach the database. Check your internet connection and try again.");
}


/* ============================================================
   SECTION 2: HELPER FUNCTIONS (small tools used everywhere)
   ============================================================ */

// Turns a number into Indian rupee format: 123456.7 → "₹1,23,457"
// Math.round rounds to the nearest whole rupee (no paise, keeps it clean).
// toLocaleString("en-IN") adds commas the Indian way (1,23,457).
function formatMoney(amount) {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
}

// Each category gets its own planet colour (used in the orbit map, list and bars).
// This is an "object": like a small dictionary → CATEGORY_COLORS["Music"] gives "#30b04e".
const CATEGORY_COLORS = {
  "Entertainment":   "#ff375f",  // pink
  "Music":           "#30b04e",  // green
  "Productivity":    "#5856d6",  // indigo
  "Education":       "#ff9500",  // orange
  "Cloud & Storage": "#32ade6",  // light blue
  "Fitness":         "#ff3b30",  // red
  "Other":           "#af52de",  // purple
};

// Returns the colour for a category (grey if the category isn't in the list)
function colorFor(category) {
  return CATEGORY_COLORS[category] || "#8e8e93";
}

// Converts any subscription's cost into a PER-MONTH cost,
// so weekly, monthly and yearly plans can be added together fairly.
function toMonthly(sub) {
  if (sub.cycle === "weekly") {
    return (sub.cost * 52) / 12;   // 52 weeks in a year, divided by 12 months
  } else if (sub.cycle === "yearly") {
    return sub.cost / 12;          // yearly price spread over 12 months
  } else {
    return sub.cost;               // already monthly
  }
}

// Today's date with the time set to 00:00, so comparing dates is fair
function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Turns the text "2026-12-25" into a real Date object (in local time)
function parseDate(text) {
  const parts = text.split("-");                         // ["2026", "12", "25"]
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  // NOTE: months in JS start from 0 (January = 0), so we do "- 1"
}

// Turns a Date object back into text "2026-12-25" (the format <input type="date"> uses)
function dateToText(d) {
  const month = String(d.getMonth() + 1).padStart(2, "0");  // padStart: 5 → "05"
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + month + "-" + day;
}

// If the saved billing date is already in the PAST, keep moving it forward
// by one cycle until it is today or in the future.
// Example: monthly, saved date 5 Oct, today 10 Dec → 5 Nov → 5 Dec → 5 Jan ✔
function getNextBillingDate(sub) {
  const date = parseDate(sub.nextDate);
  while (date < today()) {
    if (sub.cycle === "weekly") date.setDate(date.getDate() + 7);
    else if (sub.cycle === "yearly") date.setFullYear(date.getFullYear() + 1);
    else date.setMonth(date.getMonth() + 1);
  }
  return date;
}

// How many days from today until a given date
function daysUntil(date) {
  const oneDay = 1000 * 60 * 60 * 24;   // milliseconds in one day
  return Math.round((date - today()) / oneDay);
}

// Pretty date for display: "25 Dec 2026"
function prettyDate(date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Safety: if someone types HTML like <b> into the name box, show it as plain text
// instead of letting the browser run it as real HTML.
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}


/* ============================================================
   SECTION 3: ADD / EDIT FORM  (inside the pop-up window)
   ============================================================ */

// document.getElementById("x") = find the HTML element with id="x"
// (this is how JS "grabs" things from the HTML page)
const formDialog = document.getElementById("formDialog");   // the pop-up window

// "Add subscription" button → empty form + open the pop-up
function openForm() {
  resetForm();
  formDialog.showModal();   // showModal() = open the pop-up and dim the page behind it
}

// "Cancel" button → close the pop-up
function closeForm() {
  formDialog.close();
}

// Runs when the form's "Add/Save" button is pressed
async function handleSubmit(event) {
  event.preventDefault();   // stop the browser's default action (reloading the page)

  // Read every value the user typed (like scanf in C)
  const editId = document.getElementById("editId").value;
  const sub = {
    id: editId ? Number(editId) : null,              // new items get their id from the database
    name: document.getElementById("name").value.trim(),
    cost: Number(document.getElementById("cost").value),
    cycle: document.getElementById("cycle").value,
    nextDate: document.getElementById("nextDate").value,
    category: document.getElementById("category").value,
    active: document.getElementById("active").checked, // true if ticked, false if not
  };

  const submitBtn = document.getElementById("submitBtn");
  submitBtn.disabled = true;   // stop double-clicks while saving

  // try { ... } catch { ... } = "try this; if anything goes wrong, run the catch part"
  try {
    if (editId) {
      // EDIT MODE: update the row in the database, then replace it in the array
      await dbUpdate(sub);
      const index = subscriptions.findIndex(s => s.id === sub.id);
      subscriptions[index] = sub;
    } else {
      // ADD MODE: insert into the database (it gives back the row with its new id),
      // then put it at the end of the array
      const saved = await dbAdd(sub);
      subscriptions.push(saved);
    }
    closeForm();
    render();
  } catch (error) {
    showError(error);
  }

  submitBtn.disabled = false;
}

// "Edit" button → fill the form with that subscription and open the pop-up
function editSub(id) {
  const sub = subscriptions.find(s => s.id === id);   // find the one with this id

  document.getElementById("editId").value = sub.id;
  document.getElementById("name").value = sub.name;
  document.getElementById("cost").value = sub.cost;
  document.getElementById("cycle").value = sub.cycle;
  document.getElementById("nextDate").value = sub.nextDate;
  document.getElementById("category").value = sub.category;
  document.getElementById("active").checked = sub.active;

  // Change the pop-up's text to "edit mode"
  document.getElementById("formTitle").textContent = "Edit subscription";
  document.getElementById("submitBtn").textContent = "Save changes";

  formDialog.showModal();
}

// Deletes one subscription (after asking "are you sure?")
async function deleteSub(id) {
  const sub = subscriptions.find(s => s.id === id);
  if (!confirm("Delete " + sub.name + "?")) return;   // user pressed Cancel → stop

  try {
    await dbDelete(id);                                       // delete from the database
    subscriptions = subscriptions.filter(s => s.id !== id);   // .filter keeps every item EXCEPT this one
    render();
  } catch (error) {
    showError(error);
  }
}

// Quick pause/resume without opening the form
async function toggleActive(id) {
  const sub = subscriptions.find(s => s.id === id);
  const updated = { ...sub, active: !sub.active };   // a copy with active flipped (! = true ↔ false)

  try {
    await dbUpdate(updated);
    sub.active = updated.active;
    render();
  } catch (error) {
    showError(error);
  }
}

// Empties the form and switches it back to "add mode"
function resetForm() {
  document.getElementById("subForm").reset();           // clears all inputs
  document.getElementById("editId").value = "";
  document.getElementById("nextDate").value = dateToText(today());
  document.getElementById("formTitle").textContent = "Add a subscription";
  document.getElementById("submitBtn").textContent = "Add subscription";
}


/* ============================================================
   SECTION 4: BUDGET
   ============================================================ */

function saveBudget() {
  const value = document.getElementById("budgetInput").value;
  localStorage.setItem(BUDGET_KEY, value);
  render();
}

function renderBudget(monthlyTotal) {
  const budget = Number(localStorage.getItem(BUDGET_KEY)) || 0;
  const fill = document.getElementById("budgetFill");
  const text = document.getElementById("budgetText");

  if (budget <= 0) {
    fill.style.width = "0%";
    text.textContent = "Set a budget to see how much of it your subscriptions use.";
    return;
  }

  const percent = (monthlyTotal / budget) * 100;
  fill.style.width = Math.min(percent, 100) + "%";   // bar can't go past 100%

  if (percent > 100) {
    fill.classList.add("over");    // turns the bar red (see .progress-fill.over in CSS)
    text.textContent = "Over budget by " + formatMoney(monthlyTotal - budget) + " per month (" + Math.round(percent) + "% used).";
  } else {
    fill.classList.remove("over");
    text.textContent = Math.round(percent) + "% used, " + formatMoney(budget - monthlyTotal) + " left this month.";
  }
}


/* ============================================================
   SECTION 5: RENDER  (redraws the whole screen from the array)
   ============================================================
   "Render" = turn the data into what you see.
   We never edit the screen bit by bit — we just change the data
   and call render(), which rebuilds everything. Simple and safe. */

function render() {
  renderReminder();
  renderSummary();
  renderOrbit();
  renderList();
  renderCategories();
  renderUpcoming();
}

// Adds up the per-month cost of every ACTIVE subscription
function getMonthlyTotal() {
  let total = 0;
  for (const sub of subscriptions) {
    if (sub.active) total += toMonthly(sub);
  }
  return total;
}

// --- 5a. The totals at the top + budget ---
function renderSummary() {
  const activeSubs = subscriptions.filter(s => s.active);   // only active ones count
  const monthlyTotal = getMonthlyTotal();

  // Find active subscriptions due within the next 7 days
  let dueSoonCount = 0;
  let dueSoonAmount = 0;
  for (const sub of activeSubs) {
    const days = daysUntil(getNextBillingDate(sub));
    if (days <= 7) {
      dueSoonCount++;
      dueSoonAmount += sub.cost;
    }
  }

  // .textContent = change the text shown inside an element
  document.getElementById("monthlyTotal").textContent = formatMoney(monthlyTotal);
  document.getElementById("yearlyTotal").textContent = formatMoney(monthlyTotal * 12);
  document.getElementById("activeCount").textContent = activeSubs.length;
  document.getElementById("pausedCount").textContent = (subscriptions.length - activeSubs.length) + " paused";
  document.getElementById("dueSoonCount").textContent = dueSoonCount;
  document.getElementById("dueSoonAmount").textContent = formatMoney(dueSoonAmount) + " to be charged";

  // NEXT CHARGE: the active subscription with the soonest billing date
  let next = null;
  for (const sub of activeSubs) {
    if (next === null || getNextBillingDate(sub) < getNextBillingDate(next)) next = sub;
  }

  // BIGGEST PLANET: the active subscription that costs the most per month
  let biggest = null;
  for (const sub of activeSubs) {
    if (biggest === null || toMonthly(sub) > toMonthly(biggest)) biggest = sub;
  }

  if (next) {
    const days = daysUntil(getNextBillingDate(next));
    const when = days === 0 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days";
    document.getElementById("nextChargeName").textContent = next.name;
    document.getElementById("nextChargeSub").textContent = formatMoney(next.cost) + ", " + when;
    document.getElementById("biggestName").textContent = biggest.name;
    document.getElementById("biggestSub").textContent = formatMoney(toMonthly(biggest)) + " per month";
  } else {
    // no active subscriptions → show dashes
    document.getElementById("nextChargeName").textContent = "–";
    document.getElementById("nextChargeSub").textContent = "nothing yet";
    document.getElementById("biggestName").textContent = "–";
    document.getElementById("biggestSub").textContent = "nothing yet";
  }

  renderBudget(monthlyTotal);
}

// --- 5b. The orbit map (sun in the middle, planets on 3 rings) ---
// Ring 0 (inner)  = payment due within 7 days
// Ring 1 (middle) = due within 30 days
// Ring 2 (outer)  = due later
// Planet size     = how much it costs per month (bigger = costlier)
function renderOrbit() {
  const map = document.getElementById("orbitMap");
  const activeSubs = subscriptions.filter(s => s.active);

  // Step 1: put each active subscription into one of the 3 rings
  const rings = [[], [], []];                       // 3 empty lists, one per ring
  for (const sub of activeSubs) {
    const days = daysUntil(getNextBillingDate(sub));
    if (days <= 7) rings[0].push(sub);
    else if (days <= 30) rings[1].push(sub);
    else rings[2].push(sub);
  }

  // Step 2: find the most expensive one, so we can size planets compared to it
  let maxMonthly = 1;
  for (const sub of activeSubs) {
    maxMonthly = Math.max(maxMonthly, toMonthly(sub));
  }

  // Step 3: build the HTML: the sun first, then each ring with its planets.
  // Every planet gets its OWN direction around the sun (counted across ALL rings),
  // so planets on different rings don't start on top of each other and their names don't overlap.
  const totalPlanets = activeSubs.length;
  let planetNumber = 0;                              // counts planets across all 3 rings
  let html = `
    <div class="sun">
      <strong>${formatMoney(getMonthlyTotal())}</strong>
      <span>a month</span>
    </div>`;

  rings.forEach((ringSubs, ringNumber) => {
    let planetsHtml = "";

    ringSubs.forEach((sub, i) => {
      // Spread ALL planets evenly around the sun. Angle is in degrees (0 to 360).
      // Example with 8 planets: 0°, 45°, 90°, ... one every 360 ÷ 8 = 45°.
      const angle = (planetNumber / totalPlanets) * 360;
      planetNumber++;                                // next planet gets the next direction
      const radians = angle * Math.PI / 180;        // Math.cos/sin need radians

      // Position on the circle: centre (50%) + radius (50%) × cos/sin of the angle
      const left = 50 + 50 * Math.cos(radians);
      const top = 50 + 50 * Math.sin(radians);

      // Size: between 14px (cheapest) and 34px (most expensive)
      const size = 14 + 20 * (toMonthly(sub) / maxMonthly);
      const color = colorFor(sub.category);
      const days = daysUntil(getNextBillingDate(sub));

      // Yearly plans get a thin ring around the dot (class "ringed", drawn in CSS)
      const ringClass = sub.cycle === "yearly" ? "ringed" : "";

      planetsHtml += `
        <div class="planet" style="left:${left}%; top:${top}%;">
          <div class="sphere ${ringClass}"
               style="--c:${color}; width:${size}px; height:${size}px;"
               title="${escapeHtml(sub.name)}: ${formatMoney(toMonthly(sub))} a month, due in ${days} day(s)"></div>
          <div class="tag"><span class="planet-label">${escapeHtml(sub.name)}</span></div>
        </div>`;
    });

    html += `<div class="track track-${ringNumber}">${planetsHtml}</div>`;
  });

  if (activeSubs.length === 0) {
    html += '<p class="orbit-empty">Add subscriptions to see them orbit</p>';
  }

  map.innerHTML = html;
}

// --- 5c. The list of subscriptions (with search, filter and sort) ---
function renderList() {
  const listBox = document.getElementById("subList");
  const searchText = document.getElementById("search").value.toLowerCase();
  const category = document.getElementById("filterCategory").value;
  const sortBy = document.getElementById("sortBy").value;

  // Step 1: FILTER — keep only items that match the search box and category
  let items = subscriptions.filter(sub => {
    const matchesSearch = sub.name.toLowerCase().includes(searchText);
    const matchesCategory = category === "All" || sub.category === category;
    return matchesSearch && matchesCategory;
  });

  // Step 2: SORT — .sort(a, b) puts a before b if the result is negative
  if (sortBy === "cost") {
    items.sort((a, b) => toMonthly(b) - toMonthly(a));                 // biggest first
  } else if (sortBy === "name") {
    items.sort((a, b) => a.name.localeCompare(b.name));                // A → Z
  } else {
    items.sort((a, b) => getNextBillingDate(a) - getNextBillingDate(b)); // soonest first
  }

  // Step 3: still downloading, or nothing to show?
  if (isLoading) {
    listBox.innerHTML = '<p class="empty">Loading your subscriptions…</p>';
    return;
  }
  if (items.length === 0) {
    listBox.innerHTML = subscriptions.length === 0
      ? '<p class="empty">No subscriptions yet. Click "Add subscription" at the top, or try some examples.<br><button class="btn btn-ghost" onclick="loadSampleData()">Load sample data</button></p>'
      : '<p class="empty">Nothing matches your search.</p>';
    return;
  }

  // Step 4: build one table row per subscription and join them together.
  // The 6 <div>s in each row match the 6 column titles: Name | Next billing | Plan | Price | Per month | buttons
  // The `backtick strings` let us put variables inside with ${variable}.
  const planNames = { monthly: "Monthly", yearly: "Yearly", weekly: "Weekly" };

  listBox.innerHTML = items.map(sub => {
    const next = getNextBillingDate(sub);
    const days = daysUntil(next);

    // Choose which small badge to show under the date
    let badge = "";
    if (!sub.active) badge = '<span class="badge paused">Paused</span>';
    else if (days === 0) badge = '<span class="badge today">Due today</span>';
    else if (days <= 7) badge = `<span class="badge soon">In ${days} day${days === 1 ? "" : "s"}</span>`;

    return `
      <div class="table-row ${sub.active ? "" : "paused"}">
        <div class="name-cell">
          <div class="avatar" style="--c:${colorFor(sub.category)};">${escapeHtml(sub.name.charAt(0).toUpperCase())}</div>
          <div style="min-width:0">
            <div class="sub-name">${escapeHtml(sub.name)}</div>
            <div class="sub-meta">${sub.category}</div>
          </div>
        </div>
        <div class="date-cell">${prettyDate(next)} ${badge}</div>
        <div>${planNames[sub.cycle]}</div>
        <div class="num">${formatMoney(sub.cost)}</div>
        <div class="num">${formatMoney(toMonthly(sub))}</div>
        <div class="sub-actions">
          <button class="icon-btn" onclick="toggleActive(${sub.id})">${sub.active ? "Pause" : "Resume"}</button>
          <button class="icon-btn" onclick="editSub(${sub.id})">Edit</button>
          <button class="icon-btn del" onclick="deleteSub(${sub.id})">Delete</button>
        </div>
      </div>`;
  }).join("");
}

// --- 5d. Spending by category (horizontal bars) ---
function renderCategories() {
  const box = document.getElementById("categoryBars");

  // Add up monthly cost per category using an object like { "Music": 119, "Education": 400 }
  const totals = {};
  for (const sub of subscriptions) {
    if (!sub.active) continue;                         // skip paused ones
    totals[sub.category] = (totals[sub.category] || 0) + toMonthly(sub);
  }

  // Turn the object into a list of [category, amount] pairs, biggest first
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    box.innerHTML = '<p class="empty">Add subscriptions to see the breakdown.</p>';
    return;
  }

  const grandTotal = entries.reduce((sum, e) => sum + e[1], 0);   // add all amounts
  const biggest = entries[0][1];                                  // largest amount = full bar

  box.innerHTML = entries.map(([cat, amount]) => {
    const share = Math.round((amount / grandTotal) * 100);        // % of total spend
    const width = (amount / biggest) * 100;                       // bar length
    return `
      <div class="bar-row">
        <div class="bar-top">
          <span class="bar-name"><i class="bar-dot" style="background:${colorFor(cat)}"></i>${cat}</span>
          <span>${formatMoney(amount)} <small>(${share}%)</small></span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${width}%; background:${colorFor(cat)};"></div></div>
      </div>`;
  }).join("");
}

// --- 5e. Upcoming renewals in the next 30 days ---
function renderUpcoming() {
  const box = document.getElementById("upcomingList");

  const upcoming = subscriptions
    .filter(s => s.active)
    .map(s => ({ sub: s, date: getNextBillingDate(s) }))   // attach the real next date
    .filter(x => daysUntil(x.date) <= 30)
    .sort((a, b) => a.date - b.date);

  if (upcoming.length === 0) {
    box.innerHTML = '<p class="empty">No renewals in the next 30 days.</p>';
    return;
  }

  box.innerHTML = upcoming.map(({ sub, date }) => {
    const days = daysUntil(date);
    const when = days === 0 ? "Today" : days === 1 ? "Tomorrow" : "In " + days + " days";
    return `
      <div class="up-item">
        <div><strong>${escapeHtml(sub.name)}</strong><div class="up-date">${prettyDate(date)}, ${when.toLowerCase()}</div></div>
        <strong>${formatMoney(sub.cost)}</strong>
      </div>`;
  }).join("");
}


// --- 5f. Reminder strip at the top: renewals in the next 3 days ---
// true once the user presses "Dismiss" (resets when the page is reloaded)
let reminderDismissed = false;

function renderReminder() {
  const box = document.getElementById("reminder");

  // Active subscriptions that renew today, tomorrow or within 3 days, soonest first
  const dueSoon = subscriptions
    .filter(s => s.active)
    .map(s => ({ sub: s, days: daysUntil(getNextBillingDate(s)) }))
    .filter(x => x.days <= 3)
    .sort((a, b) => a.days - b.days);

  // Nothing due, or the user dismissed it → hide the strip and stop
  if (dueSoon.length === 0 || reminderDismissed) {
    box.classList.add("hidden");
    return;
  }

  // Build one short piece of text per subscription: "Netflix tomorrow (₹649)"
  const parts = dueSoon.map(({ sub, days }) => {
    const when = days === 0 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days";
    return "<strong>" + escapeHtml(sub.name) + "</strong> " + when + " (" + formatMoney(sub.cost) + ")";
  });

  const title = dueSoon.length === 1 ? "1 renewal coming up: " : dueSoon.length + " renewals coming up: ";
  document.getElementById("reminderText").innerHTML = title + parts.join(", ");
  box.classList.remove("hidden");
}

// "Dismiss" button on the reminder strip
function dismissReminder() {
  reminderDismissed = true;
  renderReminder();
}


/* ============================================================
   SECTION 6: SAMPLE DATA + CLEAR ALL
   ============================================================ */

// Fills the app with example subscriptions (useful for the demo).
// It replaces everything in the database for this browser.
async function loadSampleData() {
  if (subscriptions.length > 0 && !confirm("Replace your current list with sample data?")) return;

  // Helper: a date that is `n` days from today, as text
  const inDays = n => {
    const d = today();
    d.setDate(d.getDate() + n);
    return dateToText(d);
  };

  const samples = [
    { name: "Netflix",          cost: 649,  cycle: "monthly", nextDate: inDays(2),   category: "Entertainment",   active: true },
    { name: "Spotify",          cost: 119,  cycle: "monthly", nextDate: inDays(9),   category: "Music",           active: true },
    { name: "Amazon Prime",     cost: 1499, cycle: "yearly",  nextDate: inDays(45),  category: "Entertainment",   active: true },
    { name: "Google One 100GB", cost: 130,  cycle: "monthly", nextDate: inDays(0),   category: "Cloud & Storage", active: true },
    { name: "ChatGPT Plus",     cost: 1999, cycle: "monthly", nextDate: inDays(17),  category: "Productivity",    active: true },
    { name: "Coursera Plus",    cost: 4999, cycle: "yearly",  nextDate: inDays(120), category: "Education",       active: true },
    { name: "Gym membership",   cost: 300,  cycle: "weekly",  nextDate: inDays(4),   category: "Fitness",         active: true },
    { name: "YouTube Premium",  cost: 149,  cycle: "monthly", nextDate: inDays(12),  category: "Entertainment",   active: false },
  ];

  try {
    await dbDeleteAll();                          // clear this browser's rows
    subscriptions = await dbAddMany(samples);     // insert the samples, get them back with ids
    render();
  } catch (error) {
    showError(error);
  }
}

// Deletes everything (for this browser)
async function clearAll() {
  if (!confirm("Delete all subscriptions? You can't undo this.")) return;

  try {
    await dbDeleteAll();
    subscriptions = [];
    render();
  } catch (error) {
    showError(error);
  }
}


/* ============================================================
   SECTION 7: DARK MODE (with the "orbit sweep" animation)
   ============================================================
   The theme is stored as  <html data-theme="light">  or  "dark".
   style.css has a second set of colours for [data-theme="dark"],
   so changing this ONE attribute recolours the whole site.
   The choice is remembered in localStorage ("orbit-theme").

   THE ORBIT SWEEP: the browser's "View Transitions" feature takes a
   picture of the page, we switch the theme, and the NEW colours sweep
   in around the sun of the orbit map, like the hand of a clock
   (clockwise into dark, anticlockwise back to light).
   The sweep itself is drawn in CSS (end of style.css).
   Browsers without View Transitions simply switch instantly. */

function toggleTheme() {
  const html = document.documentElement;                         // the <html> tag
  const newTheme = html.dataset.theme === "dark" ? "light" : "dark";

  // The actual switch (a small function inside a function, so the browser can run it later)
  function applyTheme() {
    html.dataset.theme = newTheme;                               // dataset.theme = the data-theme attribute
    localStorage.setItem("orbit-theme", newTheme);
  }

  // No animation if the browser can't do it, or the user asked their device for less motion
  const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || lessMotion) {
    applyTheme();
    return;
  }

  // CENTRE OF THE SWEEP: the sun of the orbit map if you can see it,
  // otherwise the middle of the screen.
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  const sun = document.querySelector(".sun");
  if (sun) {
    const box = sun.getBoundingClientRect();                     // where the sun is on screen
    if (box.top > 0 && box.bottom < window.innerHeight) {
      x = box.left + box.width / 2;
      y = box.top + box.height / 2;
    }
  }
  // Give the centre to CSS as two variables (--sweep-x, --sweep-y)
  html.style.setProperty("--sweep-x", x + "px");
  html.style.setProperty("--sweep-y", y + "px");

  // Which way round? The class tells CSS the direction.
  html.classList.add(newTheme === "dark" ? "sweep-dark" : "sweep-light");

  // Take a picture of the old page, run applyTheme, and play the sweep.
  // .finished = when the animation is over → remove the class again.
  const transition = document.startViewTransition(applyTheme);
  transition.finished.then(function () {
    html.classList.remove("sweep-dark", "sweep-light");
  });
}


/* ============================================================
   SECTION 8: EXPORT TO CSV (opens in Excel)
   ============================================================
   CSV = "comma-separated values": a plain text table.
   Each line is one row, and commas separate the columns:
       Name,Category,Plan,...
       Netflix,Entertainment,monthly,...
   Excel and Google Sheets can open it directly. */

function exportCSV() {
  if (subscriptions.length === 0) {
    alert("There's nothing to export yet. Add a subscription first.");
    return;
  }

  // Put a value in "double quotes" so commas inside a name don't break the columns.
  // (A quote inside the name is written twice: "" — that's the CSV rule.)
  const cell = value => '"' + String(value).replace(/"/g, '""') + '"';

  // First line = the column titles
  const lines = ["Name,Category,Plan,Price (INR),Per month (INR),Next billing,Status"];

  // One line per subscription
  for (const sub of subscriptions) {
    lines.push([
      cell(sub.name),
      cell(sub.category),
      sub.cycle,
      sub.cost,
      Math.round(toMonthly(sub)),
      dateToText(getNextBillingDate(sub)),
      sub.active ? "Active" : "Paused",
    ].join(","));                          // join the columns with commas
  }

  // Join the lines with "new line" characters (\n) to make the whole file's text.
  // "\uFEFF" at the start tells Excel the file uses UTF-8 (so all letters show correctly).
  const text = "\uFEFF" + lines.join("\n");

  // Turn the text into a file (a "Blob") and download it with a temporary link
  const file = new Blob([text], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);                   // a temporary address for the file
  link.download = "orbit-subscriptions-" + dateToText(today()) + ".csv";   // the file name
  link.click();                                            // "click" it → the download starts
}


/* ============================================================
   SECTION 9: START THE APP
   ============================================================
   startApp() runs once, as soon as the page opens. */

async function startApp() {
  document.getElementById("nextDate").value = dateToText(today());                // default date = today
  document.getElementById("budgetInput").value = localStorage.getItem(BUDGET_KEY) || "";
  render();                                   // draw the empty page straight away ("Loading…")

  try {
    subscriptions = await dbLoadAll();        // download this browser's subscriptions
  } catch (error) {
    showError(error);
  }
  isLoading = false;
  render();                                   // draw again, now with the data
}

startApp();
