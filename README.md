# Audit.ly (prototype)

Helps a small business see what it spends on AI tools, what it gets back, and what could go wrong.
Prototype only: all data is fictional and **nothing calls an AI model or any external service**.

## Run it
- Easiest: double-click `index.html`. No install, no internet.
- Or `npm start` then open http://localhost:8080. Tests: `npm test`.

## What's in it
- **Workspace**: an AI-style chat. When you press Send, the AI coach (atom mascot) offers a better version of your prompt (*Use it* / *No thanks*). Then Audit.ly "thinks": reads the request, classifies the task, scores GPT / Claude / Gemini / DeepSeek, picks the best one (or uses the model you chose) and types out the answer. *Agent* mode adds a step list and a PDF. All simulated, no real AI.
- **Insights**: spend, saving, adoption, hours recovered, net value, activity and ESG charts, per-tool scorecard. All calculated.
- **Recommendation Log**: headline savings counter, 90-day roadmap, ranked action cards you can filter (money / time / risk / learn), and a 30/90-day scorecard.
- **Connect AI / platforms**: add or remove AI providers and work platforms, and toggle them on or off. Demo state only.

## Dummy data
Edit `data/seed.js` (see `data/README.md`). The in-app Data editor is hidden from the demo; the team can still open it at `index.html#data` (add rows, paste CSV, import/export JSON, reset).

## Branding
Colours live in one `:root` block at the top of `index.html` (marked BRAND). They follow the Awesome Molecules theme sampled from the supplied hero image: deep plum background, magenta shapes, white heavy uppercase headlines and square buttons.

## How decisions are made (engine.js)
Cancel = duplicate of a better tool in the same category, or costs more than the time it saves with half or fewer seats active. Review = renewal within 30 days, low adoption, or unapproved high-risk data. Time value uses an editable hourly rate (default £25). These are illustrative rules, not financial advice.

## Plugging in real AI later
Replace `AuditEngine.ask` and `AuditEngine.agent` with calls to your own backend; the UI does not need to change.
