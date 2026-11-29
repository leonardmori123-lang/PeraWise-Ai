// dev/ledger-live-test.js: a test you paste into the browser console while logged in. It checks the
// Firestore security rules by trying valid and invalid writes straight to the database, and prints
// PASS or FAIL for each one. Not part of the deployed site.

(async () => {
  // Loads the app's own modules inside the console. If nobody is logged in, the script stops.
  const { auth, db } = await import("./js/firebase-config.js");
  const ledger = await import("./js/ledger.js");
  const firestore = await import("https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js");

  const currentUser = auth.currentUser;
  if (!currentUser) {
    console.log("Please log in first, then run this again.");
    return;
  }
  const uid = currentUser.uid;
  // The logged-in user's ledger folder. Every test document goes here.
  const ledgerCollection = firestore.collection(db, "users", uid, "ledger");
  // createdIds keeps every test document so it can be deleted at the end. testResults keeps each
  // PASS or FAIL for the final count.
  const createdIds = [];
  const testResults = [];

  // True when Firestore answered permission-denied, which means the rules refused the write.
  function isDenied(error) {
    return !!error && error.code === "permission-denied";
  }

  // Prints PASS or FAIL and records the result.
  function check(label, passed, extra) {
    testResults.push(passed);
    console.log((passed ? "PASS  " : "FAIL  ") + label + (extra ? "  (" + extra + ")" : ""));
  }

  try {
    // Test 1: save a batch of 2 through ledger.js and read it back (expects 200 and 33.33).
    const savedEntries = await ledger.addLedgerEntries(uid, [
      { friendName: "ZZ Test Ana", type: "lent", amountCents: 20000, note: "Lunch" },
      { friendName: "ZZ Test Ben", type: "lent", amountCents: 3333 },
    ]);
    savedEntries.forEach((row) => createdIds.push(row.id));
    const rows = (await ledger.getLedgerFresh(uid)).filter((row) => row.friendName.startsWith("ZZ Test"));
    const passed = rows.length === 2 && rows.some((row) => row.amount === 200) && rows.some((row) => row.amount === 33.33);
    check("ledger.js saves a batch of 2 and reads it back (200 and 33.33)", passed);
  } catch (error) {
    check("ledger.js saves a batch of 2 and reads it back", false, error.code || error.message);
  }

  // goodDoc is a valid record. tryCreate writes a document straight to Firestore, skipping the
  // app's own checks, and expects it to be allowed or denied. Each test below changes one thing and
  // expects the rules to say no.
  const goodDoc = { friendName: "ZZ Test Raw", friendKey: "zz test raw", type: "lent", amount: 5, note: "", date: "2026-11-20" };

  async function tryCreate(label, data, shouldWork, createdAtVal) {
    try {
      const newDocRef = await firestore.addDoc(ledgerCollection, { ...data, createdAt: createdAtVal || firestore.serverTimestamp() });
      createdIds.push(newDocRef.id);
      check(label, shouldWork, shouldWork ? "allowed" : "ALLOWED but it should be denied");
    } catch (error) {
      check(label, !shouldWork && isDenied(error), error.code || error.message);
    }
  }

  // One valid document must be allowed. Then one broken document each: wrong type, amount 0, amount
  // at the limit, amount as text, extra field, empty name, 41-character name, empty key, bad date
  // format, 201-character note, missing note, and a createdAt taken from the browser's clock.
  await tryCreate("valid document is ALLOWED", goodDoc, true);
  await tryCreate("type 'gift' is denied", { ...goodDoc, type: "gift" }, false);
  await tryCreate("amount 0 is denied", { ...goodDoc, amount: 0 }, false);
  await tryCreate("amount 10,000,000 is denied", { ...goodDoc, amount: 10000000 }, false);
  await tryCreate("amount as text is denied", { ...goodDoc, amount: "5" }, false);
  await tryCreate("extra field is denied", { ...goodDoc, extra: 1 }, false);
  await tryCreate("empty name is denied", { ...goodDoc, friendName: "" }, false);
  await tryCreate("41-character name is denied", { ...goodDoc, friendName: "a".repeat(41) }, false);
  await tryCreate("empty key is denied", { ...goodDoc, friendKey: "" }, false);
  await tryCreate("bad date format is denied", { ...goodDoc, date: "20-11-2026" }, false);
  await tryCreate("201-character note is denied", { ...goodDoc, note: "n".repeat(201) }, false);
  const withoutNote = { ...goodDoc };
  delete withoutNote.note;
  await tryCreate("missing note is denied", withoutNote, false);
  await tryCreate("a createdAt made by the browser clock is denied", goodDoc, false, new Date());

  // Editing an existing entry must be denied (there is no update rule).
  if (createdIds.length > 0) {
    try {
      await firestore.updateDoc(firestore.doc(db, "users", uid, "ledger", createdIds[0]), { amount: 1 });
      check("editing an entry is denied", false, "UPDATE WAS ALLOWED");
    } catch (error) {
      check("editing an entry is denied", isDenied(error), error.code || error.message);
    }
  }
  // Reading or writing another user's ledger must be denied.
  try {
    await firestore.getDocs(firestore.collection(db, "users", "someone-elses-uid", "ledger"));
    check("reading another user's ledger is denied", false, "READ WAS ALLOWED");
  } catch (error) {
    check("reading another user's ledger is denied", isDenied(error), error.code || error.message);
  }
  try {
    await firestore.addDoc(firestore.collection(db, "users", "someone-elses-uid", "ledger"), { ...goodDoc, createdAt: firestore.serverTimestamp() });
    check("writing to another user's ledger is denied", false, "WRITE WAS ALLOWED");
  } catch (error) {
    check("writing to another user's ledger is denied", isDenied(error), error.code || error.message);
  }

  // Cleanup: delete every test document, then confirm none are left.
  let deletedCount = 0;
  for (const docId of createdIds) {
    try {
      await ledger.deleteLedgerEntry(uid, docId);
      deletedCount++;
    } catch (error) {
      console.log("Could not delete " + docId + ": " + error.code);
    }
  }
  check("test entries deleted", deletedCount === createdIds.length, deletedCount + " of " + createdIds.length);
  const remainingCount = (await ledger.getLedgerFresh(uid)).filter((row) => row.friendName.startsWith("ZZ Test")).length;
  check("no test entries left behind", remainingCount === 0);

  // Summary: how many checks passed.
  console.log("\n" + testResults.filter(Boolean).length + " of " + testResults.length + " checks passed.");
})();
