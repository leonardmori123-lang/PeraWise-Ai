// expenses.js: normal expenses in Firestore (users/{uid}/expenses) plus small date and peso helpers
// that other files reuse.

import {
  collection, addDoc, deleteDoc, doc, query, orderBy, where, getDocs, onSnapshot, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import { db } from "./firebase-config.js";

// The eight categories. This list has to match the one in firestore.rules, or saves are rejected.
export const CATEGORIES = [
  "Food", "Transport", "Bills", "Shopping", "Health", "Education", "Entertainment", "Other",
];

// Path of this user's expenses: users/{uid}/expenses. Every user has their own folder.
function getExpensesCollection(uid) {
  return collection(db, "users", uid, "expenses");
}

// Saves one expense. createdAt uses serverTimestamp(); the Firestore rule demands that createdAt
// equals the server's request time, so a time set by the browser is refused. The note defaults to
// an empty string.
export function addExpense(uid, { amount, category, note, date }) {
  return addDoc(getExpensesCollection(uid), {
    amount: Number(amount),
    category,
    note: note || "",
    date,
    createdAt: serverTimestamp(),
  });
}

// Deletes one expense by its document id.
export function deleteExpense(uid, docId) {
  return deleteDoc(doc(db, "users", uid, "expenses", docId));
}

// Live query, newest date first. onSnapshot runs again on every change, so the list updates without
// a refresh. It returns a function that stops the listener.
export function watchExpenses(uid, callback) {
  const expensesQuery = query(getExpensesCollection(uid), orderBy("date", "desc"));
  return onSnapshot(
    expensesQuery,
    (snapshot) => callback(snapshot.docs.map((docItem) => ({ id: docItem.id, ...docItem.data() }))),
    (error) => console.error("Expenses listener error:", error)
  );
}

// Today as YYYY-MM-DD from the device's local clock. toISOString() is avoided; it uses UTC and can
// give yesterday's date early in the morning in the Philippines.
export function todayString() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

// Formats a number as pesos with Intl.NumberFormat (en-PH, PHP), for example ₱1,250.00.
export function formatPeso(amount) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(amount);
}

// True only for real dates written as YYYY-MM-DD. It checks the format, then rebuilds a Date and
// compares the parts, which rejects impossible dates such as 2026-02-31.
export function isValidDate(dateString) {
  if (typeof dateString !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return false;
  const [year, month, day] = dateString.split("-").map(Number);
  const checkDate = new Date(year, month - 1, day);
  return checkDate.getFullYear() === year && checkDate.getMonth() === month - 1 && checkDate.getDate() === day;
}

// Used by the AI's spending summary. One query with date >= start and date <= end on the same
// field, so no composite index is needed (firestore.indexes.json stays empty). Sorted newest first
// in JavaScript.
export async function getExpensesInRange(uid, startDate, endDate) {
  const rangeQuery = query(
    getExpensesCollection(uid),
    where("date", ">=", startDate),
    where("date", "<=", endDate)
  );
  const snapshot = await getDocs(rangeQuery);
  return snapshot.docs
    .map((docItem) => ({ id: docItem.id, ...docItem.data() }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}
