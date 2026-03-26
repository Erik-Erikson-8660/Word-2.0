const editor = document.getElementById("editor");
const autoDraftWordsEl = document.getElementById("autoDraftWords");
const wordBankEl = document.getElementById("wordBank");
const documentWordsEl = document.getElementById("documentWords");
const autoDocumentWordsEl = document.getElementById("autoDocumentWords");
const autoTypersEl = document.getElementById("autoTypers");
const playerWpmEl = document.getElementById("playerWpm");
const wpsEl = document.getElementById("wps");
const memoListEl = document.getElementById("memoList");
const buyAutoTyperButton = document.getElementById("buyAutoTyper");
const buyEditorBoostButton = document.getElementById("buyEditorBoost");
const autoTyperCostEl = document.getElementById("autoTyperCost");
const boostCostEl = document.getElementById("boostCost");

const state = {
  bankedWords: 0,
  playerWords: [],
  autoWords: [],
  autoTypers: 0,
  editingBoosts: 0,
  autoTyperCost: 10,
  boostCost: 25,
  autoTyperRate: 3.5,
  typedWordBonus: 1,
  autoProgress: 0,
  lastValue: "",
  memos: [],
  playerCompletionTimes: [],
};

const autoTyperVocabulary = [
  "report", "draft", "budget", "office", "summary", "meeting", "agenda", "format",
  "review", "outline", "update", "invoice", "project", "comment", "section", "revision",
  "analysis", "tracker", "memo", "status", "approval", "document", "schedule", "paragraph",
];

const wordBoundaryPattern = /(?:^|[\s.,!?;:()[\]"\-])([A-Za-z]{3,})(?=[\s.,!?;:()[\]"\-]|$)/g;

function extractCompletedWords(text) {
  const words = [];
  const matches = text.matchAll(wordBoundaryPattern);

  for (const match of matches) {
    const fullMatch = match[0];
    const word = match[1];
    const startsWithBoundary = fullMatch.length > word.length;
    const startIndex = match.index + (startsWithBoundary ? fullMatch.length - word.length : 0);
    const nextIndex = startIndex + word.length;
    const nextChar = text[nextIndex] || "";
    const completed = nextChar !== "" && /[\s.,!?;:()[\]"\-]/.test(nextChar);

    if (completed) {
      words.push({
        word,
        start: startIndex,
        end: nextIndex,
      });
    }
  }

  return words;
}

function pushTypedMemo(message, type = "player") {
  state.memos.unshift({
    message,
    type,
  });
  if (state.memos.length > 18) {
    state.memos.length = 18;
  }
}

function renderMemos() {
  memoListEl.innerHTML = "";

  if (state.memos.length === 0) {
    const empty = document.createElement("p");
    empty.className = "memo-list__empty";
    empty.textContent = "The document is empty. Start writing to build your word budget.";
    memoListEl.appendChild(empty);
    return;
  }

  for (const memo of state.memos) {
    const entry = document.createElement("p");
    entry.className = `memo-entry memo-entry--${memo.type}`;
    entry.textContent = memo.message;
    memoListEl.appendChild(entry);
  }
}

function renderAutoDraft() {
  autoDraftWordsEl.textContent = state.autoWords.length
    ? state.autoWords.join(" ")
    : "No auto-typed words yet.";
}

function syncPlayerWordsFromEditor() {
  state.playerWords = extractCompletedWords(editor.value).map(({ word }) => word);
}

function rebuildEditorWithoutSpentWords(wordsToSpend) {
  if (wordsToSpend <= 0) {
    return 0;
  }

  const text = editor.value;
  const completedWords = extractCompletedWords(text);
  if (completedWords.length < wordsToSpend) {
    return 0;
  }

  const spentRanges = completedWords
    .slice(-wordsToSpend)
    .map(({ start, end }) => {
      let rangeStart = start;
      let rangeEnd = end;

      while (rangeStart > 0 && /\s/.test(text[rangeStart - 1])) {
        rangeStart -= 1;
      }

      while (rangeEnd < text.length && /\s/.test(text[rangeEnd])) {
        rangeEnd += 1;
      }

      return { start: rangeStart, end: rangeEnd };
    })
    .sort((a, b) => b.start - a.start);

  let updatedText = text;
  for (const range of spentRanges) {
    updatedText = `${updatedText.slice(0, range.start)}${updatedText.slice(range.end)}`;
  }

  editor.value = updatedText.replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trimStart();
  state.lastValue = editor.value;
  syncPlayerWordsFromEditor();
  return wordsToSpend;
}

function spendDocumentWords(cost) {
  const availableAutoWords = state.autoWords.length;
  const availablePlayerWords = state.playerWords.length;
  const autoSpent = Math.min(cost, availableAutoWords);
  const remainingCost = cost - autoSpent;

  if (remainingCost > availablePlayerWords) {
    return 0;
  }

  if (autoSpent > 0) {
    state.autoWords.splice(state.autoWords.length - autoSpent, autoSpent);
  }

  const playerSpent = remainingCost > 0 ? rebuildEditorWithoutSpentWords(remainingCost) : 0;
  return autoSpent + playerSpent;
}

function render() {
  const playerWordCount = state.playerWords.length;
  const autoWordCount = state.autoWords.length;
  const effectivePlayerWordCount = playerWordCount * (1 + state.editingBoosts * state.typedWordBonus);
  const oneMinuteAgo = performance.now() - 60000;
  state.playerCompletionTimes = state.playerCompletionTimes.filter((time) => time >= oneMinuteAgo);

  wordBankEl.textContent = state.bankedWords;
  documentWordsEl.textContent = `Document words: ${effectivePlayerWordCount + autoWordCount}`;
  autoDocumentWordsEl.textContent = `Auto words: ${autoWordCount}`;
  autoTypersEl.textContent = `Auto typers: ${state.autoTypers}`;
  playerWpmEl.textContent = `Player WPM: ${state.playerCompletionTimes.length}`;
  wpsEl.textContent = `Words/sec: ${(state.autoTypers * state.autoTyperRate).toFixed(1)}`;
  autoTyperCostEl.textContent = state.autoTyperCost;
  boostCostEl.textContent = state.boostCost;

  const totalDocumentWords = effectivePlayerWordCount + autoWordCount;
  buyAutoTyperButton.disabled = state.bankedWords < state.autoTyperCost || totalDocumentWords < state.autoTyperCost;
  buyEditorBoostButton.disabled = state.bankedWords < state.boostCost || totalDocumentWords < state.boostCost;

  renderAutoDraft();
  renderMemos();
}

function handleTyping() {
  const currentText = editor.value;
  const previousMatches = extractCompletedWords(state.lastValue);
  const previousCount = previousMatches.length;
  const currentMatches = extractCompletedWords(currentText);
  const gainedMatches = currentMatches.slice(previousCount);
  const newCompleted = gainedMatches.length;

  if (newCompleted > 0) {
    const gain = newCompleted * (1 + state.editingBoosts * state.typedWordBonus);
    state.bankedWords += gain;
    const stamp = performance.now();
    for (let i = 0; i < gainedMatches.length; i += 1) {
      state.playerCompletionTimes.push(stamp);
    }
    pushTypedMemo(`Completed ${newCompleted} word${newCompleted === 1 ? "" : "s"} and banked ${gain}.`, "player");
  }

  state.lastValue = currentText;
  syncPlayerWordsFromEditor();
  render();
}

function purchaseAutoTyper() {
  if (state.bankedWords < state.autoTyperCost) {
    pushTypedMemo("You need more banked words for that auto typer.", "player");
    render();
    return;
  }

  const spent = spendDocumentWords(state.autoTyperCost);
  if (spent < state.autoTyperCost) {
    pushTypedMemo("That purchase needs enough words in the document, with auto-drafted words spent first.", "player");
    render();
    return;
  }

  state.bankedWords -= state.autoTyperCost;
  state.autoTypers += 1;
  state.autoTyperCost = Math.ceil(state.autoTyperCost * 1.6);
  pushTypedMemo("An auto typer joined the office and now drafts in the lower section.", "player");
  render();
}

function purchaseBoost() {
  if (state.bankedWords < state.boostCost) {
    pushTypedMemo("You need more banked words for that editing shortcut.", "player");
    render();
    return;
  }

  const spent = spendDocumentWords(state.boostCost);
  if (spent < state.boostCost) {
    pushTypedMemo("The shortcut costs completed document words, and it spends auto-drafts before player text.", "player");
    render();
    return;
  }

  state.bankedWords -= state.boostCost;
  state.editingBoosts += 1;
  state.boostCost = Math.ceil(state.boostCost * 1.85);
  pushTypedMemo("Your shortcut improved. Every finished word now stamps extra copies into the document.", "player");
  render();
}

function randomAutoWord() {
  const index = Math.floor(Math.random() * autoTyperVocabulary.length);
  return autoTyperVocabulary[index];
}

function autoTypeTick(deltaSeconds) {
  if (state.autoTypers <= 0) {
    return;
  }

  state.autoProgress += state.autoTypers * state.autoTyperRate * deltaSeconds;
  const wholeWords = Math.floor(state.autoProgress);
  if (wholeWords <= 0) {
    return;
  }

  state.autoProgress -= wholeWords;

  for (let i = 0; i < wholeWords; i += 1) {
    state.autoWords.push(randomAutoWord());
  }

  state.bankedWords += wholeWords;
  pushTypedMemo(`Auto typers drafted ${wholeWords} word${wholeWords === 1 ? "" : "s"} into the lower section.`, "auto");
  render();
}

editor.addEventListener("input", handleTyping);
buyAutoTyperButton.addEventListener("click", purchaseAutoTyper);
buyEditorBoostButton.addEventListener("click", purchaseBoost);

let lastTick = performance.now();

function gameLoop(now) {
  const deltaSeconds = (now - lastTick) / 1000;
  lastTick = now;
  autoTypeTick(deltaSeconds);
  requestAnimationFrame(gameLoop);
}

render();
requestAnimationFrame(gameLoop);
