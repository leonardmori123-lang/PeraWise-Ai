// main.js: the controller, and the only file index.html loads (script type=module). Every other
// file is imported from here. It connects the login screen, expense form, expense list, Who owes
// whom panel and chat to Firebase.

import { initChat } from "./chat.js";
import { watchLedger } from "./ledger.js";
import { initLedgerPanel } from "./ledger-ui.js";
import { signUp, logIn, logOut, watchAuth, friendlyError } from "./auth.js";
import {
  CATEGORIES, addExpense, deleteExpense, watchExpenses, todayString, formatPeso,
} from "./expenses.js";

// Page elements: the login / sign-up screen, the app screen, and the login form's fields and
// messages.
const authView = document.getElementById("auth-view");
const appView = document.getElementById("app-view");
const authForm = document.getElementById("auth-form");
const nameField = document.getElementById("name-field");
const nameInput = document.getElementById("name");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit-btn");
const toggleModeLink = document.getElementById("toggle-mode");
const toggleModeText = document.getElementById("toggle-text");
const authTitle = document.getElementById("auth-title");
const authMessage = document.getElementById("auth-message");
const welcomeMessage = document.getElementById("welcome");
const logoutBtn = document.getElementById("logout-btn");

// Page elements for the expense form, the expense list and the running total.
const expenseForm = document.getElementById("expense-form");
const amountInput = document.getElementById("amount");
const categorySelect = document.getElementById("category");
const dateInput = document.getElementById("date");
const noteInput = document.getElementById("note");
const addExpenseBtn = document.getElementById("add-btn");
const expenseMessage = document.getElementById("expense-message");
const expenseList = document.getElementById("expense-list");
const emptyExpenseMsg = document.getElementById("empty-msg");
const totalSpentDisplay = document.getElementById("total");

// State. isSignUpMode = which login form is showing. currentUser = who is logged in (null when
// logged out). The two unsubscribe variables hold the functions that stop the live Firestore
// listeners.
let isSignUpMode = false;
let currentUser = null;
let unsubscribeExpenses = null;
let unsubscribeLedger = null;
// Create the Who owes whom panel and the chat. They receive functions such as () => currentUser, so
// they always see the current user, even after a login or logout.
const ledgerPanel = initLedgerPanel(() => currentUser);
const chat = initChat(() => currentUser, () => ledgerPanel.getFriendNames());

// Switches the form between Log in and Sign up: title, button text, the name field, the link text
// and the browser's password autofill hint.
function toggleAuthMode(isSignUp) {
  isSignUpMode = isSignUp;
  authTitle.textContent = isSignUpMode ? "Create your account" : "Welcome back";
  submitBtn.textContent = isSignUpMode ? "Sign up" : "Log in";
  nameField.hidden = !isSignUpMode;
  toggleModeText.textContent = isSignUpMode ? "Already have an account?" : "New to PeraWise?";
  toggleModeLink.textContent = isSignUpMode ? "Log in" : "Sign up";
  passwordInput.autocomplete = isSignUpMode ? "new-password" : "current-password";
  authMessage.textContent = "";
}

// Shows 'Hello, <name>!' using the display name, or the email when there is no name.
function greetUser(user) {
  welcomeMessage.textContent = "Hello, " + (user.displayName || user.email) + "!";
}

// The 'Sign up / Log in' link under the form. preventDefault stops the page from jumping.
toggleModeLink.addEventListener("click", (event) => {
  event.preventDefault();
  toggleAuthMode(!isSignUpMode);
});

// Login or sign-up submit. The button is disabled while waiting. On failure the error shows as
// friendlyError text. The screen is not switched here: watchAuth at the bottom does that once
// Firebase confirms the login.
authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authMessage.textContent = "";
  submitBtn.disabled = true;
  try {
    const email = emailInput.value.trim();
    if (isSignUpMode) {
      const newUser = await signUp(nameInput.value.trim(), email, passwordInput.value);
      greetUser(newUser);
    } else {
      await logIn(email, passwordInput.value);
    }
    authForm.reset();
  } catch (error) {
    authMessage.textContent = friendlyError(error);
  } finally {
    submitBtn.disabled = false;
  }
});

// Logout button. watchAuth handles the screen change.
logoutBtn.addEventListener("click", () => logOut());

// Fills the category dropdown from CATEGORIES in expenses.js.
function populateCategories() {
  CATEGORIES.forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categorySelect.appendChild(option);
  });
}

// Redraws the expense list from Firestore data: clear the list, add one row per expense, keep a
// running total, then show the total and hide the 'empty' text when there are items. Rows are built
// with textContent, not innerHTML.
function renderExpenses(items) {
  expenseList.replaceChildren();
  let total = 0;

  items.forEach((item) => {
    total += item.amount;

    const listItem = document.createElement("li");
    listItem.className = "expense";

    const infoBox = document.createElement("div");
    infoBox.className = "expense-info";
    const title = document.createElement("strong");
    title.textContent = item.note || item.category;
    const details = document.createElement("span");
    details.className = "muted";
    details.textContent = item.category + " - " + item.date;
    infoBox.append(title, details);

    const amountDisplay = document.createElement("div");
    amountDisplay.className = "expense-amount";
    amountDisplay.textContent = formatPeso(item.amount);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete";
    deleteBtn.textContent = "Delete";
    // Delete removes the record in Firestore. The live listener then redraws the list, so nothing
    // is updated by hand here.
    deleteBtn.addEventListener("click", () => deleteExpense(currentUser.uid, item.id));

    listItem.append(infoBox, amountDisplay, deleteBtn);
    expenseList.appendChild(listItem);
  });

  totalSpentDisplay.textContent = formatPeso(total);
  emptyExpenseMsg.hidden = items.length > 0;
}

// Add-expense form. The amount must be above 0 and the button is disabled while saving. On success
// the form resets and the date goes back to today. Firestore rules check the data again on the
// server.
expenseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  expenseMessage.textContent = "";
  const amount = parseFloat(amountInput.value);
  if (!(amount > 0)) {
    expenseMessage.textContent = "Enter an amount greater than 0.";
    return;
  }
  addExpenseBtn.disabled = true;
  try {
    await addExpense(currentUser.uid, {
      amount,
      category: categorySelect.value,
      note: noteInput.value.trim(),
      date: dateInput.value,
    });
    expenseForm.reset();
    dateInput.value = todayString();
  } catch (error) {
    console.error(error);
    expenseMessage.textContent = "Could not save the expense. Please try again.";
  } finally {
    addExpenseBtn.disabled = false;
  }
});

// Start-up: fill the dropdown and set today's date as the default.
populateCategories();
dateInput.value = todayString();

// The main flow. Runs on every login state change: reset the chat, store the user, show the login
// or app screen, stop the old listeners, and for a logged-in user start two live listeners
// (expenses to renderExpenses, ledger to the panel).
watchAuth((user) => {
  chat.reset();
  currentUser = user;
  authView.hidden = !!user;
  appView.hidden = !user;

  // Stop the old listeners before starting new ones, so one user's data never lands in the next
  // user's screen.
  if (unsubscribeExpenses) {
    unsubscribeExpenses();
    unsubscribeExpenses = null;
  }
  if (unsubscribeLedger) {
    unsubscribeLedger();
    unsubscribeLedger = null;
  }
  ledgerPanel.clear();
  // Logged in: greet the user and start the two live listeners. Any change in Firestore redraws the
  // page without a refresh.
  if (user) {
    greetUser(user);
    unsubscribeExpenses = watchExpenses(user.uid, renderExpenses);
    unsubscribeLedger = watchLedger(user.uid, ledgerPanel.render);
  } else {
    expenseList.replaceChildren();
  }
});
