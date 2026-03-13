const jdInput = document.getElementById("jd-input");
const focusToggle = document.getElementById("focus-toggle");
const generateBtn = document.getElementById("generate-btn");
const inputError = document.getElementById("input-error");
const resultsPlaceholder = document.getElementById("results-placeholder");
const resultsContainer = document.getElementById("results-container");
const copyAllBtn = document.getElementById("copy-all-btn");

let currentFocus = "balanced";
let lastParsedContext = null;
let flatQuestionList = [];

// Voice simulation elements
const simStartBtn = document.getElementById("sim-start");
const simNextBtn = document.getElementById("sim-next");
const simStopBtn = document.getElementById("sim-stop");
const simIndicator = document.getElementById("sim-indicator");
const simStatusText = document.getElementById("sim-status-text");
const simQuestionEl = document.getElementById("sim-question");
const simAnswerEl = document.getElementById("sim-answer");
const simEvalBtn = document.getElementById("sim-eval");
const simFeedbackEl = document.getElementById("sim-feedback");
const simVoiceBtn = document.getElementById("sim-voice-answer");

let simIndex = -1;
let simUtterance = null;
let availableVoices = [];
let femaleVoice = null;
let recognition = null;
let isListening = false;

if ("speechSynthesis" in window) {
  const loadVoices = () => {
    availableVoices = window.speechSynthesis.getVoices();
    femaleVoice =
      availableVoices.find((v) =>
        /(female|woman)/i.test(v.name + " " + (v.voiceURI || ""))
      ) ||
      availableVoices.find((v) =>
        /(Samantha|Karen|Victoria|Serena|Google UK English Female|Microsoft Zira)/i.test(
          v.name
        )
      ) ||
      availableVoices[0] ||
      null;
  };

  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = "en-US";
  recognition.continuous = false;
  recognition.interimResults = true;
}

focusToggle.addEventListener("click", (event) => {
  const pill = event.target.closest(".pill");
  if (!pill) return;

  const value = pill.dataset.value;
  if (!value || value === currentFocus) return;

  currentFocus = value;
  Array.from(focusToggle.querySelectorAll(".pill")).forEach((el) => {
    el.classList.toggle("active", el.dataset.value === currentFocus);
  });

  // If there is already a job description, re-generate immediately
  if (jdInput.value.trim()) {
    runGeneration();
  }
});

generateBtn.addEventListener("click", () => {
  runGeneration();
});

copyAllBtn.addEventListener("click", async () => {
  const text = collectAllQuestionsText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    const original = copyAllBtn.textContent;
    copyAllBtn.textContent = "Copied";
    setTimeout(() => {
      copyAllBtn.textContent = original;
    }, 1400);
  } catch {
    // ignore
  }
});

function runGeneration() {
  const jdText = jdInput.value.trim();
  inputError.textContent = "";

  if (!jdText) {
    inputError.textContent =
      "Paste a job description so we can build your prep plan.";
    jdInput.focus();
    return;
  }

  const parsed = parseJobDescription(jdText);
  lastParsedContext = parsed;
  const sections = buildQuestionSections(parsed, currentFocus);

  renderSections(parsed, sections);
  prepareSimulation(sections, parsed);
}

function parseJobDescription(jdText) {
  const normalized = jdText.replace(/\r\n/g, "\n");
  const lines = normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const firstLine = lines[0] || "";
  const firstSentence = firstLine.split(/[.!?]/)[0];

  const titleMatch =
    jdText.match(/(?:(?:Job|Role|Position)\s*Title|Title)\s*:\s*(.+)/i) ||
    jdText.match(/We are looking for an?\s+(.+?)\s+to/i) ||
    jdText.match(/As an?\s+(.+?),\s+you/i);

  let roleTitle =
    (titleMatch && titleMatch[1].trim()) ||
    (firstSentence.length < 80 ? firstSentence : "") ||
    "This role";

  roleTitle = roleTitle.replace(/^[\-–—]/, "").trim();

  const seniorityKeywords = [
    { key: "intern", label: "Intern / Entry" },
    { key: "junior", label: "Junior" },
    { key: "graduate", label: "Graduate" },
    { key: "mid-?level", label: "Mid‑level" },
    { key: "senior", label: "Senior" },
    { key: "lead", label: "Lead" },
    { key: "principal", label: "Principal" },
    { key: "staff", label: "Staff" },
    { key: "manager", label: "Manager" },
    { key: "director", label: "Director" },
    { key: "vp", label: "VP" },
    { key: "head of", label: "Head of" },
  ];

  const lower = jdText.toLowerCase();
  let seniority = "Not specified";
  for (const entry of seniorityKeywords) {
    const regex = new RegExp(`\\b${entry.key}\\b`, "i");
    if (regex.test(lower)) {
      seniority = entry.label;
      break;
    }
  }

  const techKeywords = [
    "javascript",
    "typescript",
    "react",
    "vue",
    "angular",
    "node",
    "python",
    "java",
    "c#",
    ".net",
    "go ",
    "golang",
    "ruby",
    "rails",
    "kotlin",
    "swift",
    "objective-c",
    "php",
    "sql",
    "nosql",
    "postgres",
    "mysql",
    "mongodb",
    "dynamodb",
    "redis",
    "graphql",
    "rest",
    "aws",
    "azure",
    "gcp",
    "docker",
    "kubernetes",
    "terraform",
    "ci/cd",
    "kafka",
    "spark",
    "hadoop",
    "ml",
    "machine learning",
    "data science",
    "data engineering",
    "microservices",
    "frontend",
    "backend",
    "full stack",
    "devops",
    "security",
  ];

  const softKeywords = [
    "communication",
    "stakeholder",
    "collaborat",
    "leadership",
    "ownership",
    "problem-?solv",
    "mentor",
    "cross-functional",
    "analytical",
    "influenc",
    "ambiguity",
    "initiative",
  ];

  const responsibilitySignals = [
    "responsibilit",
    "you will",
    "you'll",
    "you will be",
    "in this role",
    "day to day",
    "what you'll do",
  ];

  const techSkills = collectKeywords(lower, techKeywords, 10);
  const softSkills = collectKeywords(lower, softKeywords, 8);

  const responsibilities = extractResponsibilityPhrases(normalized, responsibilitySignals, 6);

  return {
    roleTitle,
    seniority,
    techSkills,
    softSkills,
    responsibilities,
  };
}

function collectKeywords(text, patterns, maxCount) {
  const found = new Set();
  for (const pattern of patterns) {
    const key = pattern.toLowerCase().trim();
    if (!key) continue;
    const regex = new RegExp(key, "i");
    if (regex.test(text)) {
      const label = key.replace(/ [^ ]*$/, "").replace(/\bml\b/i, "Machine learning");
      found.add(capitalizeKeyword(label));
      if (found.size >= maxCount) break;
    }
  }
  return Array.from(found);
}

function capitalizeKeyword(raw) {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .map((w) => {
      if (["aws", "gcp", "sql", "api", "ml"].includes(w.toLowerCase())) {
        return w.toUpperCase();
      }
      if (["js", "ts"].includes(w.toLowerCase())) {
        return w.toUpperCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

function extractResponsibilityPhrases(text, signals, maxCount) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const snippets = [];

  for (const line of lines) {
    if (!line || line.length < 18) continue;
    if (!/[a-z]/i.test(line)) continue;
    const lower = line.toLowerCase();
    const hasSignal = signals.some((sig) => lower.includes(sig));
    const looksLikeBullet = /^[\-\*\u2022]/.test(line);
    if (hasSignal || looksLikeBullet) {
      snippets.push(line.replace(/^[\-\*\u2022]\s*/, ""));
    }
    if (snippets.length >= maxCount) break;
  }

  return snippets;
}

function buildQuestionSections(parsed, focus) {
  const sections = [];

  const techHighlight = parsed.techSkills.slice(0, 5);
  const softHighlight = parsed.softSkills.slice(0, 4);
  const respHighlight = parsed.responsibilities.slice(0, 5);

  const roleLabel =
    parsed.roleTitle.length <= 40 ? parsed.roleTitle : "this role at our company";

  sections.push({
    id: "role-context",
    title: `Role & company fit for ${roleLabel}`,
    meta: "Frame your story and motivation",
    chips: ["Why this role", "Motivation", "Value to the team"],
    questions: [
      `Walk me through your background and highlight the 2‑3 experiences that best prepare you for ${roleLabel}.`,
      "What about this team, product, or domain resonates with you enough that you chose to apply?",
      "If you joined in the next 90 days, what would success look like for you in this role?",
      "Which parts of the job description feel closest to your strengths, and which parts would be a stretch?",
    ],
  });

  if (techHighlight.length) {
    const techChips = [...techHighlight];
    sections.push({
      id: "technical-deep-dive",
      title: "Technical deep‑dive aligned to the stack",
      meta: focus === "behavioral" ? "Balanced but still technical" : "Go beyond surface‑level keywords",
      chips: techChips,
      questions: buildTechnicalQuestions(roleLabel, techHighlight, focus),
    });
  }

  if (respHighlight.length) {
    sections.push({
      id: "responsibilities",
      title: "Scenario‑based execution & ownership",
      meta: "Show how you operate day‑to‑day",
      chips: respHighlight.slice(0, 3),
      questions: buildResponsibilityQuestions(respHighlight, focus),
    });
  }

  sections.push({
    id: "behavioral",
    title: "Behavioral & collaboration signals",
    meta: focus === "technical" ? "Keep answers concise but vivid" : "Emphasize impact and relationships",
    chips: softHighlight.length ? softHighlight : ["Collaboration", "Ownership", "Communication"],
    questions: buildBehavioralQuestions(parsed),
  });

  sections.push({
    id: "closing",
    title: "High‑signal questions to ask them",
    meta: "End the interview with intent",
    chips: ["Team", "Impact", "Expectations"],
    questions: buildClosingQuestions(parsed),
  });

  return sections;
}

function buildTechnicalQuestions(roleLabel, techSkills, focus) {
  const primary = techSkills[0];
  const secondary = techSkills[1];

  const questions = [];

  if (primary) {
    questions.push(
      `For ${primary}, describe a recent project where you had to make a difficult trade‑off (for example, performance vs. simplicity, delivery speed vs. robustness). How did you evaluate options and what did you choose?`
    );
    questions.push(
      `Imagine you are asked to redesign a critical part of the system that relies on ${primary}. How would you approach understanding the current state, proposing a new design, and de‑risking the rollout?`
    );
  }

  if (secondary) {
    questions.push(
      `Tell me about a time you used ${secondary} to significantly improve performance, reliability, or developer experience. How did you verify the impact numerically?`
    );
  }

  if (techSkills.length >= 3) {
    questions.push(
      `Pick one of these from the description — ${techSkills
        .slice(0, 3)
        .join(
          ", "
        )} — and walk me through how you would design a solution end‑to‑end using it, including data flows, failure modes, and observability.`
    );
  }

  questions.push(
    `How do you stay current with changes in ${
      primary || "the core technologies mentioned in the description"
    } and decide what is worth adopting on a real team versus what to ignore?`
  );

  questions.push(
    `Imagine you join and discover that the reality of the tech stack is messier than described. How would you prioritize refactors vs. shipping value in ${roleLabel}, and how would you communicate those trade‑offs?`
  );

  questions.push(
    "Describe a complex production issue you have debugged end‑to‑end. How did you narrow down the root cause, and what guardrails did you put in place afterwards?"
  );

  questions.push(
    "When do you prefer iterative, incremental changes versus a larger, more disruptive redesign? Give an example of each from your experience."
  );

  if (focus === "technical") {
    questions.push(
      "Prepare a concise walkthrough of 1–2 code samples or architectural diagrams you could share to demonstrate depth aligned with this stack. Be ready to explain key decisions and trade‑offs."
    );
  }

  return questions;
}

function buildResponsibilityQuestions(responsibilities, focus) {
  const derived = responsibilities.map((r, index) => {
    const label = r.length > 110 ? r.slice(0, 105).trimEnd() + "…" : r;
    return { index: index + 1, label, full: r };
  });

  const strong = derived.slice(0, 3);
  const questions = [];

  for (const item of strong) {
    questions.push(
      `The description mentions: "${item.full}". Tell me about a time you owned something similar end‑to‑end. What was the context, and how did you measure success?`
    );
  }

  questions.push(
    "Pick one key responsibility from the description and outline how you would approach your first 30, 60, and 90 days executing on it."
  );

  questions.push(
    "Describe a situation where the scope of your responsibility grew unexpectedly. How did you rebalance priorities and communicate with stakeholders?"
  );

  if (focus !== "behavioral") {
    questions.push(
      "Think of a responsibility from the posting that depends on multiple teams. Prepare an example of how you align timelines, negotiate trade‑offs, and keep everyone informed."
    );
  }

  return questions;
}

function buildBehavioralQuestions(parsed) {
  const soft = parsed.softSkills;

  const leadershipKeyword = soft.find((s) =>
    /lead|ownership|mentor|influenc/i.test(s)
  );
  const commsKeyword = soft.find((s) =>
    /communicat|stakeholder|cross-?functional/i.test(s)
  );

  const questions = [
    "Tell me about a time you were working under significant ambiguity. How did you create clarity for yourself and others, and what concrete outcome did that enable?",
    "Describe a situation where you strongly disagreed with a decision but still had to move forward. What did you do, and what would you do differently next time?",
  ];

  if (leadershipKeyword) {
    questions.push(
      `The description emphasizes ${leadershipKeyword.toLowerCase()}. Share a story that best demonstrates that strength for you.`
    );
  }

  if (commsKeyword) {
    questions.push(
      `Give an example of a complex topic you had to explain to a non‑expert stakeholder. How did you check for understanding?`
    );
  } else {
    questions.push(
      "Give an example of a complex topic you had to explain to a non‑expert stakeholder. How did you check for understanding?"
    );
  }

  questions.push(
    "Walk me through a time when a project you owned went off‑track. How did you respond in the first 48 hours, and what changed as a result of your actions in the following weeks?"
  );

  questions.push(
    "Think of a time you mentored or unblocked someone more junior. How did you approach supporting them without taking over the work, and how did you know the mentorship was successful?"
  );

  questions.push(
    "Give an example of a time you had to balance speed and quality under pressure. How did you communicate risks to stakeholders and what did you learn?"
  );

  return questions;
}

function buildClosingQuestions(parsed) {
  const tech = parsed.techSkills;

  const questions = [
    "What does success look like in this role in 6–12 months, and how will it be measured?",
    "How does this team make technical and product trade‑offs when timelines are tight?",
  ];

  if (tech.length) {
    questions.push(
      `How has your use of ${tech[0]} or adjacent technologies evolved over the last couple of years, and where do you see it going next?`
    );
  }

  questions.push(
    "Can you share an example of a recent project the team is proud of and what made it successful?"
  );

  questions.push(
    "If I were to join, what would you want me to have accomplished in my first 90 days to feel confident you made the right hire?"
  );

  return questions;
}

function renderSections(parsed, sections) {
  resultsPlaceholder.hidden = true;
  resultsContainer.hidden = false;
  resultsContainer.innerHTML = "";

  sections.forEach((section) => {
    const sectionEl = document.createElement("article");
    sectionEl.className = "section";

    const headerEl = document.createElement("div");
    headerEl.className = "section-header";

    const titleEl = document.createElement("div");
    titleEl.className = "section-title";
    titleEl.textContent = section.title;

    const metaEl = document.createElement("div");
    metaEl.className = "section-meta";
    metaEl.textContent = section.meta;

    headerEl.appendChild(titleEl);
    headerEl.appendChild(metaEl);
    sectionEl.appendChild(headerEl);

    if (section.chips && section.chips.length) {
      const chipsEl = document.createElement("div");
      chipsEl.className = "chips";
      section.chips.forEach((chipText) => {
        const chipEl = document.createElement("span");
        chipEl.className = "chip";
        chipEl.textContent = chipText;
        chipsEl.appendChild(chipEl);
      });
      sectionEl.appendChild(chipsEl);
    }

    const listEl = document.createElement("ol");
    listEl.className = "questions";

    section.questions.forEach((q) => {
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.className = "question-text";
      span.textContent = q;
      li.appendChild(span);
      listEl.appendChild(li);
    });

    sectionEl.appendChild(listEl);
    resultsContainer.appendChild(sectionEl);
  });

  copyAllBtn.disabled = false;
}

function collectAllQuestionsText() {
  if (resultsContainer.hidden) return "";

  const sections = Array.from(resultsContainer.querySelectorAll(".section"));
  const lines = [];

  sections.forEach((section) => {
    const title = section.querySelector(".section-title")?.textContent ?? "";
    lines.push(`## ${title}`);
    const questions = section.querySelectorAll(".question-text");
    questions.forEach((q, index) => {
      lines.push(`${index + 1}. ${q.textContent}`);
    });
    lines.push("");
  });

  return lines.join("\n");
}

function prepareSimulation(sections, parsed) {
  flatQuestionList = [];
  sections.forEach((section) => {
    section.questions.forEach((q) => {
      flatQuestionList.push({
        sectionId: section.id,
        sectionTitle: section.title,
        text: q,
      });
    });
  });

  if (flatQuestionList.length === 0) {
    simStartBtn.disabled = true;
    simNextBtn.disabled = true;
    simStopBtn.disabled = true;
    simEvalBtn.disabled = true;
    simVoiceBtn.disabled = true;
    simStatusText.textContent =
      "Generate a prep plan to unlock voice simulation.";
    return;
  }

  simIndex = -1;
  simStartBtn.disabled = false;
  simNextBtn.disabled = true;
  simStopBtn.disabled = true;
  simEvalBtn.disabled = true;
  simVoiceBtn.disabled = !recognition;
  simIndicator.classList.remove("active");
  simStatusText.textContent =
    "Ready. Start a voice round to simulate the interviewer.";
  simQuestionEl.textContent =
    "No active question yet. Click “Start voice round” to begin.";
  simAnswerEl.value = "";
  simFeedbackEl.textContent = "";
  simFeedbackEl.classList.remove(
    "sim-feedback-positive",
    "sim-feedback-negative"
  );
}

function speakQuestion(text) {
  if (!("speechSynthesis" in window)) {
    simStatusText.textContent =
      "Voice not supported in this browser. You can still answer using the text box.";
    return;
  }

  if (simUtterance) {
    window.speechSynthesis.cancel();
  }

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.97;
  utterance.pitch = 1.05;
  utterance.volume = 0.98;
  if (femaleVoice) {
    utterance.voice = femaleVoice;
  }

  simUtterance = utterance;
  simIndicator.classList.add("active");
  simStatusText.textContent = "Listening… answer when you’re ready.";

  utterance.onend = () => {
    simIndicator.classList.remove("active");
    simStatusText.textContent =
      "Question asked. Answer out loud, then summarize your answer below.";
  };

  window.speechSynthesis.speak(utterance);
}

function moveToNextQuestion() {
  if (!flatQuestionList.length) return;
  simIndex = (simIndex + 1) % flatQuestionList.length;
  const q = flatQuestionList[simIndex];

  simQuestionEl.textContent = q.text;
  simAnswerEl.value = "";
  simFeedbackEl.textContent = "";
  simFeedbackEl.classList.remove(
    "sim-feedback-positive",
    "sim-feedback-negative"
  );

  speakQuestion(q.text);

  simNextBtn.disabled = false;
  simEvalBtn.disabled = false;
}

simStartBtn.addEventListener("click", () => {
  if (!flatQuestionList.length) return;

  simStartBtn.disabled = true;
  simNextBtn.disabled = false;
  simStopBtn.disabled = false;
  simEvalBtn.disabled = false;

  moveToNextQuestion();
});

simNextBtn.addEventListener("click", () => {
  moveToNextQuestion();
});

simStopBtn.addEventListener("click", () => {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  simIndicator.classList.remove("active");
  simStatusText.textContent =
    "Voice stopped. You can continue in text or start again.";
});

if (recognition) {
  recognition.onresult = (event) => {
    let transcript = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    simAnswerEl.value = transcript.trim();
  };

  recognition.onstart = () => {
    isListening = true;
    simIndicator.classList.add("active");
    simStatusText.textContent = "Listening to your answer…";
  };

  recognition.onend = () => {
    isListening = false;
    simIndicator.classList.remove("active");
    simStatusText.textContent =
      "Captured your answer. Refine the text if needed, then check it.";
  };

  recognition.onerror = () => {
    isListening = false;
    simIndicator.classList.remove("active");
    simStatusText.textContent =
      "Had trouble listening. You can try again or type your answer.";
  };
}

simVoiceBtn.addEventListener("click", () => {
  if (!recognition) {
    simStatusText.textContent =
      "Voice input is not supported in this browser. You can still type your answer.";
    return;
  }

  if (isListening) {
    recognition.stop();
    return;
  }

  simFeedbackEl.textContent = "";
  simFeedbackEl.classList.remove(
    "sim-feedback-positive",
    "sim-feedback-negative"
  );
  simAnswerEl.value = "";
  recognition.start();
});

simEvalBtn.addEventListener("click", () => {
  const answer = (simAnswerEl.value || "").trim().toLowerCase();
  if (!answer) {
    simFeedbackEl.textContent =
      "Add a short summary of your answer so I can give you feedback.";
    simFeedbackEl.classList.remove(
      "sim-feedback-positive",
      "sim-feedback-negative"
    );
    return;
  }

  const context = lastParsedContext || {
    techSkills: [],
    softSkills: [],
    responsibilities: [],
  };

  const keyPhrases = [
    ...context.techSkills,
    ...context.softSkills,
    ...context.responsibilities.slice(0, 3),
  ]
    .map((s) => s.toLowerCase())
    .filter(Boolean);

  let matches = 0;
  keyPhrases.forEach((phrase) => {
    if (!phrase) return;
    if (answer.includes(phrase.slice(0, 30))) {
      matches += 1;
    }
  });

  const lengthScore = answer.split(/\s+/).length >= 40;

  const isStrong = matches >= 2 && lengthScore;
  const isDecent = matches >= 1 || lengthScore;

  simFeedbackEl.classList.remove(
    "sim-feedback-positive",
    "sim-feedback-negative"
  );

  if (isStrong) {
    simFeedbackEl.classList.add("sim-feedback-positive");
    simFeedbackEl.textContent =
      "Strong answer. You are clearly tying your story to the skills and responsibilities in this job description. You can now refine structure (situation → actions → impact) and tighten wording for timing.";
  } else if (isDecent) {
    simFeedbackEl.classList.add("sim-feedback-positive");
    simFeedbackEl.textContent =
      "Decent answer. You are hitting some relevant points, but you could anchor it more explicitly in the responsibilities and tools mentioned in the posting, and close with a clear outcome or metric.";
  } else {
    simFeedbackEl.classList.add("sim-feedback-negative");
    simFeedbackEl.textContent =
      "Right now your answer feels generic or disconnected from this specific role. Try referencing one or two concrete responsibilities or technologies from the description, and end with the measurable impact you had.";
  }
}
);

