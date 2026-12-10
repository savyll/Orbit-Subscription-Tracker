/* ============================================================
   db.js  →  talks to the DATABASE (Supabase)
   ============================================================
   This is the "backend" part of Orbit. The other files never talk to
   Supabase directly: they call the functions in this file instead.

   Supabase = an online database (PostgreSQL, the same SQL you know from DBMS)
   that our website can read from and write to over the internet.

   The table is called "subscriptions" (see supabase/schema.sql).

   All the functions here are "async": talking to the internet takes time,
   so we "await" (wait for) the answer before using it.
   ============================================================ */


// ---------- 1. CONNECTION DETAILS ----------
// The address of our Supabase project, and its PUBLIC key.
// It is safe for this key to be public: the security rules in the database
// (Row Level Security) decide what anyone can actually read or change.
const SUPABASE_URL = "https://phbmhvckplmarasbejra.supabase.co";
const SUPABASE_KEY = "sb_publishable_siJNZo9dTMNAfgixeekK8g_oNz8JVP5";


// ---------- 2. DEVICE ID (who is this browser?) ----------
// We have no login. Instead, the first time someone opens Orbit, we make a
// long random ID for their browser and remember it in localStorage.
// The database only shows each browser the rows with its own ID.
let deviceId = localStorage.getItem("orbit-device-id");
if (!deviceId) {
  deviceId = crypto.randomUUID();                      // e.g. "3f2b8c1e-..." (random, impossible to guess)
  localStorage.setItem("orbit-device-id", deviceId);
}


// ---------- 3. CREATE THE CONNECTION ----------
// window.supabase comes from the Supabase library loaded in index.html.
// Every request we send carries our device ID in a header called "x-device-id",
// which the database's security rules check.
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: { headers: { "x-device-id": deviceId } },
});


// ---------- 4. CONVERTING ROWS ----------
// The database uses snake_case names (next_date), our JavaScript uses camelCase (nextDate).
// These two small functions translate between them.

// database row → JavaScript object
function fromRow(row) {
  return {
    id: row.id,
    name: row.name,
    cost: Number(row.cost),          // the database sends numbers as text, so convert
    cycle: row.cycle,
    nextDate: row.next_date,
    category: row.category,
    active: row.active,
  };
}

// JavaScript object → database row (without id: the database makes the id itself)
function toRow(sub) {
  return {
    device_id: deviceId,
    name: sub.name,
    cost: sub.cost,
    cycle: sub.cycle,
    next_date: sub.nextDate,
    category: sub.category,
    active: sub.active,
  };
}


// ---------- 5. THE DATABASE FUNCTIONS ----------
// Each one is like one SQL command. The SQL it matches is written above it.
// "error" is filled in if something went wrong (e.g. no internet); then we stop with "throw".

// SELECT * FROM subscriptions ORDER BY id;
async function dbLoadAll() {
  const { data, error } = await db.from("subscriptions").select("*").order("id");
  if (error) throw error;
  return data.map(fromRow);
}

// INSERT INTO subscriptions (...) VALUES (...);   → returns the new row (with its id)
async function dbAdd(sub) {
  const { data, error } = await db.from("subscriptions").insert(toRow(sub)).select().single();
  if (error) throw error;
  return fromRow(data);
}

// INSERT many rows at once (used by "Load sample data")
async function dbAddMany(subs) {
  const { data, error } = await db.from("subscriptions").insert(subs.map(toRow)).select().order("id");
  if (error) throw error;
  return data.map(fromRow);
}

// UPDATE subscriptions SET ... WHERE id = sub.id;
async function dbUpdate(sub) {
  const { error } = await db.from("subscriptions").update(toRow(sub)).eq("id", sub.id);
  if (error) throw error;
}

// DELETE FROM subscriptions WHERE id = id;
async function dbDelete(id) {
  const { error } = await db.from("subscriptions").delete().eq("id", id);
  if (error) throw error;
}

// DELETE FROM subscriptions WHERE device_id = (this browser);
async function dbDeleteAll() {
  const { error } = await db.from("subscriptions").delete().eq("device_id", deviceId);
  if (error) throw error;
}
