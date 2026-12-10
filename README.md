# Orbit – Subscription Expense Tracker

*Everything that orbits your wallet, in one place.*

**Live demo:** https://orbit-subscription-tracker.vercel.app

## Problem
Users need to monitor recurring subscriptions and their associated costs. People pay for many weekly, monthly and yearly plans and lose track of the total.

## Solution
Orbit keeps all your subscriptions in one place and shows:
- **Orbit map**: each subscription is a dot orbiting your monthly total. Closer = due sooner, bigger = costs more, ringed = yearly plan
- **Monthly and yearly spend**, with every plan converted to a per-month cost
- **Payments due in the next 7 days**, the next charge and the costliest plan
- **Monthly budget bar** that turns red when you go over
- **Spending by category** and **upcoming renewals** (next 30 days)
- Search, filter by category and sort
- Add, edit, delete, pause and resume subscriptions
- **Demo login screen** with a greeting and an account menu (sign out)
- **Renewal reminders**: a strip at the top when a payment is due in the next 3 days
- **Dark mode** that remembers your choice
- **Export to CSV**, which opens in Excel or Google Sheets

## Tech stack
| Part | Technology |
|---|---|
| Frontend | HTML, CSS (no frameworks) |
| App logic | JavaScript |
| Backend / database | Supabase (PostgreSQL) with Row Level Security |
| Hosting | Vercel |

## Project structure
| File | What it does | Built by |
|---|---|---|
| `index.html` | Page structure: login screen, top bar, reminder strip, overview, table, insights, pop-up form | Sanjana (Frontend) |
| `style.css` | Design and layout: colours, dark theme, login screen, orbit map, table, phone layout | Sanjana (Frontend) |
| `script.js` | App logic: calculations, rendering, add / edit / delete, reminders, dark mode, CSV export | Yashwanth (App logic) |
| `db.js` | Saves and loads data from Supabase | Savyl (Backend) |
| `auth.js` | Demo login, greeting, account menu, sign out | Savyl (Backend) |
| `supabase/schema.sql` | Database table and security rules | Savyl (Backend) |

## How the data is stored
Subscriptions are saved in a Supabase (PostgreSQL) table called `subscriptions`.
Each browser gets a random secret ID, and Row Level Security rules in the database
make sure every browser can only read and change its own rows.

The login screen is a **demo**: any email and password work, and only the name and
email are remembered in the browser. It does not change who can see the data.

## How to run
Open `index.html` in a browser (needs internet to reach the database), or visit the live demo.

## Future scope
- Real email login with Supabase Auth, so data follows you to any device
- Email or phone notifications before renewals
- Import from a CSV file
- Multiple currencies

## Team
- **Savyl**: Backend (Supabase database, security rules, demo login, deployment)
- **Sanjana**: Frontend (page structure and design)
- **Yashwanth**: App logic (calculations, orbit map, add / edit / delete, reminders, dark mode, export)

