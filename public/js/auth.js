// auth.js: login and sign-up. A thin wrapper around Firebase Authentication (email and password).
// main.js calls these functions and decides what to show on screen.

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import { auth } from "./firebase-config.js";

// Creates an account with email and password. If a name was typed, it is saved as the display name
// (used in the greeting). Returns the new user.
export async function signUp(name, email, password) {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  if (name) await updateProfile(userCredential.user, { displayName: name });
  return userCredential.user;
}

// Signs in an existing user. Returns a promise, so main.js can catch a failed login.
export function logIn(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

// Signs the current user out.
export function logOut() {
  return signOut(auth);
}

// Runs the callback whenever the login state changes: on login, on logout, and on page load when a
// saved session is restored. main.js uses it to switch between the login screen and the app.
export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// Turns Firebase error codes into short messages for the user. Wrong password, unknown user and
// invalid credential all show the same text, so the message does not reveal which part was wrong.
// Unknown codes get a generic message.
export function friendlyError(error) {
  const errorCode = error.code;
  switch (errorCode) {
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/email-already-in-use":
      return "That email is already registered. Try logging in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Incorrect email or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection.";
    default:
      return "Something went wrong. Please try again.";
  }
}
