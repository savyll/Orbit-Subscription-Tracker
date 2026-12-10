/* ============================================================
   auth.js  →  the DEMO LOGIN (sign in, greeting, sign out)
   ============================================================
   IMPORTANT (say this honestly in the viva):
   This is a DEMO login. It does not check the password with a server.
   It only remembers who signed in, in the browser (localStorage), so the
   app can greet them by name and show their email in the account menu.

   Your subscriptions are still protected the same way as before:
   each browser has its own secret device id (see db.js) and the database
   rules (Row Level Security) only show a browser its own rows.

   A real login would use Supabase Auth (email + password checked by
   Supabase). That is listed under "Future scope" in the README.
   ============================================================ */


// The key (name) under which we remember the signed-in user in the browser
const USER_KEY = "orbit-user";


// ---------- 1. READ THE SAVED USER ----------
// localStorage can only store TEXT, so the user object is stored as JSON text:
//   '{"name":"Alex","email":"alex@example.com"}'
// JSON.parse turns that text back into an object. If nothing is saved → null.
function getUser() {
  const text = localStorage.getItem(USER_KEY);
  return text ? JSON.parse(text) : null;
}


// ---------- 2. MAKE A NAME FROM AN EMAIL ----------
// "alex.smith@gmail.com" → "alex.smith" → "alex" → "Alex"
function nameFromEmail(email) {
  const beforeAt = email.split("@")[0];               // the part before the @
  const firstPart = beforeAt.split(/[._-]/)[0];        // cut at the first . _ or -
  return firstPart.charAt(0).toUpperCase() + firstPart.slice(1);   // capital first letter
}


// ---------- 3. SIGN IN ----------
// Runs when the login form's "Sign in" button is pressed.
// The browser has already checked: email has an @, password has 6+ characters
// (because of type="email", required and minlength="6" in index.html).
function handleLogin(event) {
  event.preventDefault();   // stop the page from reloading

  const email = document.getElementById("loginEmail").value.trim().toLowerCase();
  signIn({ name: nameFromEmail(email), email: email });
}

// "Continue with the demo account" button → sign in without typing anything
function demoLogin() {
  signIn({ name: "Demo user", email: "demo@orbit.app" });
}

// Saves the user, plays the "leaving" animation, then hides the login screen
function signIn(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));   // JSON.stringify = object → text
  document.getElementById("loginForm").reset();           // clear the boxes (password too)
  showUser();

  // 1. Add the class "leaving": CSS fades the login screen out (section 13 of style.css)
  const screen = document.getElementById("loginScreen");
  screen.classList.add("leaving");

  // 2. setTimeout(function, 450) = "run this after 450 milliseconds",
  //    which is when the fade-out has finished
  setTimeout(function () {
    screen.classList.remove("leaving");
    // "signed-in" hides the login screen, "welcome" makes the dashboard rise in
    document.documentElement.classList.add("signed-in", "welcome");

    // Remove "welcome" after the rise-in, so it can play again next time
    setTimeout(function () {
      document.documentElement.classList.remove("welcome");
    }, 1200);
  }, 450);
}


// ---------- 4. SIGN OUT ----------
// Forgets the user and shows the login screen again.
// (The subscriptions stay saved in the database for this browser.)
function signOut() {
  localStorage.removeItem(USER_KEY);
  document.getElementById("accountMenu").open = false;      // close the little menu
  document.documentElement.classList.remove("signed-in");   // CSS shows the login screen
  window.scrollTo(0, 0);                                    // back to the top of the page
}


// ---------- 5. SHOW THE USER ON THE PAGE ----------
// Fills in the greeting ("Good evening, Alex") and the account menu.
function showUser() {
  const user = getUser();
  if (!user) return;   // nobody signed in → nothing to show

  // Pick the greeting from the current hour (0–23)
  const hour = new Date().getHours();
  let greeting = "Good evening";
  if (hour < 12) greeting = "Good morning";
  else if (hour < 17) greeting = "Good afternoon";

  document.getElementById("greeting").textContent = greeting + ", " + user.name;
  document.getElementById("accountInitial").textContent = user.name.charAt(0).toUpperCase();
  document.getElementById("accountName").textContent = user.name;
  document.getElementById("accountEmail").textContent = user.email;
}


// ---------- 6. CLOSE THE ACCOUNT MENU ----------
// <details> stays open until clicked again, so we close it ourselves when
// the user clicks anywhere outside it, or clicks one of the menu's buttons.
// addEventListener("click", ...) = "run this function on EVERY click on the page"
document.addEventListener("click", function (event) {
  const menu = document.getElementById("accountMenu");
  const clickedOutside = !menu.contains(event.target);
  const clickedMenuButton = event.target.classList.contains("menu-item");
  if (menu.open && (clickedOutside || clickedMenuButton)) menu.open = false;
});


// ---------- 7. SHAKE THE CARD WHEN THE FORM IS WRONG ----------
// The browser fires an "invalid" event when a box breaks a rule
// (no @ in the email, password shorter than 6 characters, empty box).
// We then add the class "shake" for a moment: CSS wiggles the card left-right.
// "true" at the end = also listen to the boxes INSIDE the form.
document.getElementById("loginForm").addEventListener("invalid", function () {
  const card = document.querySelector(".login-card");
  card.classList.add("shake");
  setTimeout(function () {
    card.classList.remove("shake");                  // ready to shake again next time
  }, 400);
}, true);


// ---------- 8. ON PAGE LOAD ----------
// If someone signed in earlier, show their name straight away.
// (Whether the login screen shows was already decided by the small
//  script in the <head> of index.html.)
showUser();
