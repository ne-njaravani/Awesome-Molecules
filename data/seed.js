// Audit.ly dummy data. Edit this file, or use "Data" in the app to add/import rows.
// Everything is fictional. No external services are used anywhere in Audit.ly.
window.AUDITLY_SEED = {
  company: "Awesome Molecules",
  today: "2026-11-24",
  tools: [
    // name, category, monthlyCost, seats, activeUsers, hoursSaved/month, renewal, owner, dataRisk (Low|Medium|High), approved
    { name: "ChatBot Plus",      category: "General drafting", monthlyCost: 120, seats: 5, activeUsers: 2, hoursSaved: 4,  renewal: "2026-12-01", owner: "Operations", dataRisk: "Medium", approved: true },
    { name: "WriteWell Pro",     category: "General drafting", monthlyCost: 95,  seats: 3, activeUsers: 1, hoursSaved: 1,  renewal: "2027-01-15", owner: "Marketing",  dataRisk: "High",   approved: false },
    { name: "NoteTaker AI",      category: "Meeting notes",    monthlyCost: 80,  seats: 4, activeUsers: 3, hoursSaved: 7,  renewal: "2026-11-30", owner: "Operations", dataRisk: "Medium", approved: true },
    { name: "InsightBoard",      category: "Reporting",        monthlyCost: 75,  seats: 2, activeUsers: 1, hoursSaved: 0,  renewal: "2026-12-20", owner: "Finance",    dataRisk: "High",   approved: false },
    { name: "SnapCaption",       category: "Social media",     monthlyCost: 30,  seats: 2, activeUsers: 2, hoursSaved: 5,  renewal: "2027-02-10", owner: "Marketing",  dataRisk: "Low",    approved: true },
    { name: "MailMate AI",       category: "Customer email",   monthlyCost: 60,  seats: 3, activeUsers: 3, hoursSaved: 8,  renewal: "2027-03-01", owner: "Customer Care", dataRisk: "Medium", approved: true },
    { name: "InvoiceReader",     category: "Finance admin",    monthlyCost: 45,  seats: 1, activeUsers: 1, hoursSaved: 3,  renewal: "2026-12-05", owner: "Finance",    dataRisk: "High",   approved: true }
  ],
  usage: [
    // weekly activity across the business, newest last. kwh/waterL are illustrative estimates.
    { week: "W43", credits: 9, prompts: 112, tokensK: 310, kwh: 0.9, waterL: 2.9 },
    { week: "W44", credits: 10, prompts: 131, tokensK: 355, kwh: 1.0, waterL: 3.3 },
    { week: "W45", credits: 12, prompts: 149, tokensK: 402, kwh: 1.2, waterL: 3.9 },
    { week: "W46", credits: 13, prompts: 163, tokensK: 440, kwh: 1.2, waterL: 4.1 }
  ],
  tasks: [
    // recs: [text, benefit label, {hours, leads, revenue} gained per month once implemented (illustrative)]
    { name: "Weekly email newsletter", tool: "ChatBot Plus", spend: 60, hoursSaved: 1.5, revenue: 1000, leads: 10,
      recs: [["Save a brand-tone template so you don't retype it each week.", "about 4 hours saved a month", {hours: 4, leads: 2, revenue: 200}]] },
    { name: "Reply to customer emails", tool: "MailMate AI", spend: 60, hoursSaved: 2, revenue: 400, leads: 4,
      recs: [["Let AI draft replies to common questions, with a person checking before sending.", "about 8 hours saved a month", {hours: 8, leads: 1, revenue: 100}], ["Never paste card or address details into a chatbot.", "keeps customer data safe", {hours: 0, leads: 0, revenue: 0}]] },
    { name: "Instagram posts", tool: "SnapCaption", spend: 30, hoursSaved: 1.2, revenue: 650, leads: 7,
      recs: [["Plan a week of posts in one go instead of one a day.", "about 4 hours saved a month", {hours: 4, leads: 3, revenue: 250}]] },
    { name: "Supplier invoice summary", tool: "InvoiceReader", spend: 45, hoursSaved: 0.8, revenue: 0, leads: 0,
      recs: [["Flag unpaid invoices three days before their due date.", "fewer missed payments", {hours: 1, leads: 0, revenue: 0}], ["Keep a human approval step before sending reminders.", "safer automation", {hours: 0, leads: 0, revenue: 0}]] },
    { name: "Meeting notes", tool: "NoteTaker AI", spend: 80, hoursSaved: 1.6, revenue: 0, leads: 0,
      recs: [["Use one approved template and mark decisions separately from ideas.", "clearer follow-up", {hours: 2, leads: 0, revenue: 0}]] }
  ],
  invoices: [
    { supplier: "Flour Mill", ref: "INV-1042", due: "2026-11-21", amount: 420.00, status: "To pay" },
    { supplier: "Local Dairy", ref: "INV-883",  due: "2026-11-24", amount: 185.50, status: "To pay" },
    { supplier: "Packaging Co", ref: "INV-771", due: "2026-11-30", amount: 96.00,  status: "Paid" }
  ],
  campaigns: [
    { channel: "Search", spend: 1200, clicks: 800, leads: 40, revenue: 4500 },
    { channel: "Social", spend: 900,  clicks: 1200, leads: 18, revenue: 1900 },
    { channel: "Email", spend: 200,  clicks: 400, leads: 32, revenue: 2800 },
    { channel: "Referrals", spend: 100, clicks: 180, leads: 24, revenue: 3600 }
  ],
  chats: [
    { title: "Is a second chatbot worth it?", q: "Do we need two general chatbots?", a: "Not usually. Overlapping drafting tools are the most common waste in small teams. Keep the one with higher active use and cancel the other before renewal." },
    { title: "Safe use rules", q: "What should staff never paste into AI?", a: "Customer card or address details, passwords, unpublished financials and anything covered by a contract confidentiality clause. Use an approved-tool list." }
  ],
  connections: [
    // tools: names from the "tools" list above that this connection would supply usage data for.
    // provides: the evidence the connection gives an audit. on: connected in the demo.
    { id: "openai",    name: "OpenAI",                  type: "AI provider",   on: true,  model: "GPT",      provides: "Prompts, tokens and API credits", tools: ["ChatBot Plus", "MailMate AI"] },
    { id: "anthropic", name: "Anthropic",               type: "AI provider",   on: true,  model: "Claude",   provides: "Prompts, tokens and API credits", tools: ["WriteWell Pro"] },
    { id: "gemini",    name: "Google Gemini",           type: "AI provider",   on: false, model: "Gemini",   provides: "Prompts, tokens and API credits", tools: ["NoteTaker AI", "SnapCaption"] },
    { id: "deepseek",  name: "DeepSeek",                type: "AI provider",   on: false, model: "DeepSeek", provides: "Prompts, tokens and API credits", tools: ["InsightBoard"] },
    { id: "m365",      name: "Microsoft 365 / Copilot", type: "Work platform", on: true,  provides: "Seats, sign-ins and meeting activity", tools: ["NoteTaker AI"] },
    { id: "slack",     name: "Slack",                   type: "Work platform", on: false, provides: "Which teams use AI tools, and how often", tools: ["SnapCaption", "MailMate AI"] },
    { id: "notion",    name: "Notion",                  type: "Work platform", on: false, provides: "Reports and documents made with AI", tools: ["InsightBoard"] },
    { id: "xero",      name: "Xero",                    type: "Work platform", on: true,  provides: "Invoices, supplier payments and subscription charges", tools: ["InvoiceReader"] }
  ]
};
