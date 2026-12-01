export type AIIntent =
  | "weekly_review"
  | "performance"
  | "recovery"
  | "race_readiness"
  | "training_plan"
  | "general";

export type AnalyticsToolName =
  | "get_weekly_performance"
  | "get_training_load"
  | "get_recovery_status"
  | "get_personal_baseline"
  | "get_race_prediction"
  | "get_training_plan"
  | "get_coach_recommendation"
  | "get_training_decision";

export type IntentClassification = {
  intent: AIIntent;
  confidence: "high" | "medium" | "low";
  score: number;
  matched: string[];
  tools: AnalyticsToolName[];
  sections: string[];
};

type IntentSpec = {
  intent: AIIntent;
  priority: number;
  keywords: string[];
  tools: AnalyticsToolName[];
  sections: string[];
};

const INTENT_SPECS: IntentSpec[] = [
  {
    intent: "recovery",
    priority: 5,
    keywords: [
      "recovery",
      "pemulihan",
      "istirahat",
      "rest",
      "hrv",
      "rhr",
      "resting heart rate",
      "sleep",
      "tidur",
      "body battery",
      "stress",
      "stres",
      "fatigue",
      "lelah",
      "capek",
      "sakit",
      "sore",
      "kebugaran",
    ],
    tools: [
      "get_recovery_status",
      "get_personal_baseline",
      "get_coach_recommendation",
      "get_training_decision",
    ],
    sections: ["recovery", "baselines", "wellness", "coach"],
  },
  {
    intent: "race_readiness",
    priority: 4,
    keywords: [
      "race",
      "lomba",
      "marathon",
      "maraton",
      "untuk marathon",
      "untuk half",
      "for a marathon",
      "half marathon",
      "half",
      "10k",
      "5k",
      "42k",
      "21k",
      "ready",
      "siap",
      "target time",
      "sub ",
      "peringkat",
      "finish",
      "race day",
    ],
    tools: [
      "get_race_prediction",
      "get_weekly_performance",
      "get_training_plan",
      "get_coach_recommendation",
      "get_training_decision",
    ],
    sections: ["goals", "plan", "weekly_performance", "training_load", "coach"],
  },
  {
    intent: "performance",
    priority: 3,
    keywords: [
      "pace",
      "kecepatan",
      "zone 2",
      "zona 2",
      "performance",
      "performa",
      "progress",
      "perkembangan",
      "aerobic",
      "efficiency",
      "efisiensi",
      "decoupling",
      "heart rate",
      "detak jantung",
      "cadence",
      "kadens",
      "vo2",
      "vo2max",
      "lebih lambat",
      "lebih cepat",
    ],
    tools: [
      "get_weekly_performance",
      "get_training_load",
      "get_personal_baseline",
      "get_coach_recommendation",
      "get_training_decision",
    ],
    sections: ["weekly_performance", "training_load", "baselines", "zones", "coach"],
  },
  {
    intent: "training_plan",
    priority: 2,
    keywords: [
      "plan",
      "rencana",
      "jadwal",
      "schedule",
      "workout",
      "latihan",
      "sesi",
      "session",
      "next week",
      "minggu depan",
      "tomorrow",
      "besok",
      "focus",
      "fokus",
      "apa yang harus",
      "what should i",
    ],
    tools: [
      "get_training_plan",
      "get_recovery_status",
      "get_training_load",
      "get_coach_recommendation",
      "get_training_decision",
    ],
    sections: ["plan", "goals", "recovery", "training_load", "coach"],
  },
  {
    intent: "weekly_review",
    priority: 1,
    keywords: [
      "this week",
      "minggu ini",
      "weekly",
      "review",
      "rangkuman",
      "rekap",
      "last week",
      "minggu lalu",
      "pekan ini",
      "summary",
      "ringkasan",
    ],
    tools: [
      "get_weekly_performance",
      "get_training_load",
      "get_recovery_status",
      "get_coach_recommendation",
      "get_training_decision",
    ],
    sections: ["weekly_performance", "training_load", "recovery", "wellness", "coach"],
  },
];

const GENERAL_SPEC: IntentSpec = {
  intent: "general",
  priority: 0,
  keywords: [],
  tools: [
    "get_weekly_performance",
    "get_training_load",
    "get_recovery_status",
    "get_coach_recommendation",
      "get_training_decision",
  ],
  sections: ["weekly_performance", "training_load", "recovery", "coach"],
};

export function classifyIntent(question: string): IntentClassification {
  const text = ` ${question.toLowerCase().replace(/\s+/g, " ").trim()} `;
  let best: { spec: IntentSpec; score: number; matched: string[] } | null = null;

  for (const spec of INTENT_SPECS) {
    let score = 0;
    const matched: string[] = [];
    for (const keyword of spec.keywords) {
      if (!text.includes(keyword)) continue;
      const weight = keyword.includes(" ") ? 2 : 1;
      score += weight;
      matched.push(keyword);
    }
    if (score === 0) continue;
    if (
      !best ||
      score > best.score ||
      (score === best.score && spec.priority > best.spec.priority)
    ) {
      best = { spec, score, matched };
    }
  }

  if (!best) {
    return {
      intent: "general",
      confidence: "low",
      score: 0,
      matched: [],
      tools: GENERAL_SPEC.tools,
      sections: GENERAL_SPEC.sections,
    };
  }

  const confidence =
    best.score >= 4 ? "high" : best.score >= 2 ? "medium" : "low";
  return {
    intent: best.spec.intent,
    confidence,
    score: best.score,
    matched: best.matched,
    tools: best.spec.tools,
    sections: best.spec.sections,
  };
}

export const SUGGESTED_QUESTIONS: Record<
  "id" | "en",
  Array<{ intent: AIIntent; question: string }>
> = {
  id: [
    { intent: "performance", question: "Kenapa pace saya minggu ini lebih lambat?" },
    { intent: "race_readiness", question: "Apakah saya siap mengikuti half marathon?" },
    { intent: "performance", question: "Bagaimana perkembangan Zone 2 saya?" },
    { intent: "training_plan", question: "Apa fokus latihan saya minggu depan?" },
    { intent: "recovery", question: "Mengapa HR saya lebih tinggi dari biasanya?" },
    { intent: "performance", question: "Apa yang perlu saya tingkatkan untuk 10K?" },
  ],
  en: [
    { intent: "performance", question: "Why was my pace slower this week?" },
    { intent: "race_readiness", question: "Am I ready for a half marathon?" },
    { intent: "performance", question: "How is my Zone 2 progressing?" },
    { intent: "training_plan", question: "What should I focus on next week?" },
    { intent: "recovery", question: "Why is my heart rate higher than usual?" },
    { intent: "performance", question: "What should I improve for a 10K?" },
  ],
};
