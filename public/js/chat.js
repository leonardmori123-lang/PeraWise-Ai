// chat.js: the chat box. It shows messages, keeps a short history and sends each message to ai-
// agent.js. It does no AI work itself.

import { runAgent } from "./ai-agent.js";

// How many history entries are kept and sent to Gemini: 8 entries = 4 question-and-answer pairs.
// Older messages are dropped.
const MAX_CHAT_LINES = 8;
// Greeting shown when the chat starts or resets, with two example messages.
const INITIAL_MESSAGE =
  'Hi! Tell me what you spent, like "spent 150 on lunch". I also track who owes whom: try "Ana owes me 200" or "I paid 900, split with Ben and Cris".';

// main.js passes getUser and getFriends as functions, so the chat reads the current user and the
// current friend list at the moment of sending, not an old copy.
export function initChat(getUser, getFriends = () => []) {
  // Grab the form, the input, the send button and the message area from index.html.
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const sendBtn = document.getElementById("chat-send");
  const chatLog = document.getElementById("chat-log");

  // chatHistory is the memory of the conversation, in Gemini's format. isSubmitting blocks a second
  // send while an answer is still pending.
  let chatHistory = [];
  let isSubmitting = false;

  // Adds a message bubble. textContent (not innerHTML) keeps user text from being treated as HTML.
  // Returns the element so the 'Thinking...' bubble can be replaced later.
  function addBubble(text, className) {
    const bubbleDiv = document.createElement("div");
    bubbleDiv.className = "bubble " + className;
    bubbleDiv.textContent = text;
    chatLog.appendChild(bubbleDiv);
    chatLog.scrollTop = chatLog.scrollHeight;
    return bubbleDiv;
  }

  // Clears the history and the log and shows the greeting. main.js calls it on every login and
  // logout, so one user never sees another user's chat.
  function reset() {
    chatHistory = [];
    chatLog.replaceChildren();
    addBubble(INITIAL_MESSAGE, "bot");
  }

  // Runs when the user presses Send or Enter. Stops the page reload, trims the text, and quits if
  // the box is empty, an answer is still pending, or nobody is logged in.
  chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const userText = chatInput.value.trim();
    const user = getUser();
    if (!userText || isSubmitting || !user) return;

    // Lock the button, clear the box, then show the user's bubble and a 'Thinking...' placeholder.
    isSubmitting = true;
    sendBtn.disabled = true;
    chatInput.value = "";
    addBubble(userText, "user");
    const waitBubble = addBubble("Thinking...", "bot thinking");

    try {
      // Ask the AI. The reply replaces the 'Thinking...' bubble. Both turns are stored in Gemini's
      // format (role + parts), and only the last 8 entries are kept.
      const aiResponse = await runAgent({ uid: user.uid, text: userText, history: chatHistory, friends: getFriends() });
      waitBubble.textContent = aiResponse;
      chatHistory.push(
        { role: "user", parts: [{ text: userText }] },
        { role: "model", parts: [{ text: aiResponse }] }
      );
      chatHistory = chatHistory.slice(-MAX_CHAT_LINES);
    // If the AI call fails after every model was tried, show a friendly message instead of an
    // error.
    } catch (error) {
      console.error(error);
      waitBubble.textContent = "Sorry, I couldn't reach the AI right now. Please try again in a moment.";
    // Always runs: remove the thinking style, unlock the button and put the cursor back in the box.
    } finally {
      waitBubble.classList.remove("thinking");
      isSubmitting = false;
      sendBtn.disabled = false;
      chatInput.focus();
    }
  });

  // Show the greeting when the chat first loads, and hand reset back to main.js.
  reset();
  return { reset };
}
