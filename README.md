# NailTheInterview

NailTheInterview is a lightweight, client-side web app that helps candidates turn any job description into a structured interview preparation plan.

## Running the app

From the project root:

```bash
npm install
npm run start
```

Then open the printed URL in your browser (usually `http://localhost:3000` or `http://localhost:5000` depending on the `serve` default).

## How it works

- **Paste a job description** on the left.
- The app:
  - Extracts a **probable role title and seniority**.
  - Highlights **technical skills** and **soft skills** based on common keywords.
  - Pulls out representative **responsibility snippets**.
  - Builds **role-aligned question sets** (role fit, technical deep-dive, responsibilities, behavioral, and closing questions).
- You can **copy all questions** in one click to practice or move into your own notes.

Everything runs in the browser; there is no backend or data collection. Use this as-is, or plug it into your own LLM/API backend if you want AI-generated answers and richer analysis. 

