// dev/ledger-sample-data.js: paste into the browser console while logged in to add six sample utang
// entries (Ana, Cris, Ben and Dan, including one settled friend). Handy for testing or demoing the
// panel. Not part of the deployed site.

(async () => {
  const { auth } = await import("./js/firebase-config.js");
  const ledger = await import("./js/ledger.js");
  if (!auth.currentUser) {
    console.log("Please log in first, then run this again.");
    return;
  }
  // Saves all six entries in one batch. amountCents is in centavos: 20000 = ₱200.00.
  await ledger.addLedgerEntries(auth.currentUser.uid, [
    { friendName: "Ana", type: "lent", amountCents: 20000, note: "Lunch", date: "2026-11-18" },
    { friendName: "Ana", type: "they_paid", amountCents: 10000, date: "2026-11-20" },
    { friendName: "Cris", type: "lent", amountCents: 20000, note: "Dinner split", date: "2026-11-19" },
    { friendName: "Ben", type: "borrowed", amountCents: 15000, note: "Jeepney fare and snacks", date: "2026-11-17" },
    { friendName: "Dan", type: "lent", amountCents: 5000, note: "Load", date: "2026-11-10" },
    { friendName: "Dan", type: "they_paid", amountCents: 5000, date: "2026-11-12" },
  ]);
  console.log("Sample ledger entries added.");
})();
