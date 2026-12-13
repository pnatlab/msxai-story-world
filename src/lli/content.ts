export const LLI_COPY = {
  en: {
    visit: "Visit LLI Story", back: "Return", language: "Language", overview: "Overview",
    title: ["The Universe", "Behind Language"],
    anchor: "Beyond words. Toward intention.",
    definition: "Large Language Intention (LLI) is an intention-first alignment framework that interprets contextual meaning, calibrates responses to available evidence, and preserves meaningful human agency across domains.",
    map: "Shared meaning", hint: "Select a star to explore",
    human: "Human Intention", choice: "Intelligence may assist. The intention and the choice remain human.",
  },
  th: {
    visit: "เยี่ยมชมเรื่องราว LLI", back: "กลับ", language: "ภาษา", overview: "ภาพรวม",
    title: ["จักรวาล", "เบื้องหลังภาษา"],
    anchor: "ก้าวพ้นถ้อยคำ สู่เจตนา",
    definition: "LLI คือกรอบการทำความเข้าใจเจตนาของมนุษย์ผ่านความหมายและบริบทที่สะสมร่วมกัน เพื่อให้ AI สามารถตอบสนองได้อย่างสอดคล้องกับหลักฐาน สถานการณ์ และอำนาจในการกำหนดชีวิตของมนุษย์",
    map: "ความหมายร่วมกัน", hint: "เลือกดวงดาวเพื่อสำรวจ",
    human: "เจตนาของมนุษย์", choice: "ปัญญาประดิษฐ์ช่วยได้ แต่เจตนาและการเลือกยังเป็นของมนุษย์",
  },
} as const;

export const DOMAINS = [
  { id: "personal", en: ["Personal", "Shared meaning grows through context."], th: ["เรื่องส่วนตัว", "ความหมายร่วมกันเติบโตผ่านบริบท"] },
  { id: "relationship", en: ["Relationship", "Respect what remains unknown."], th: ["ความสัมพันธ์", "เคารพสิ่งที่เรายังไม่รู้"] },
  { id: "investment", en: ["Investment", "Let evidence precede action."], th: ["การลงทุน", "ให้หลักฐานมาก่อนการลงมือ"] },
  { id: "health", en: ["Health", "Stay grounded in available evidence."], th: ["สุขภาพ", "อยู่กับความจริงตามหลักฐานที่มี"] },
  { id: "mindfulness", en: ["Mindfulness", "Make room for awareness."], th: ["สติ", "เปิดพื้นที่ให้การรู้ตัว"] },
  { id: "engineering", en: ["Engineering", "AI assists. Humans direct."], th: ["วิศวกรรม", "AI ช่วยคิด มนุษย์กำหนดทิศทาง"] },
  { id: "research", en: ["Research", "Distinguish evidence from interpretation."], th: ["การวิจัย", "แยกหลักฐานออกจากการตีความ"] },
  { id: "communication", en: ["Communication", "Communicate with intention."], th: ["การสื่อสาร", "สื่อสารอย่างสอดคล้องกับเจตนา"] },
] as const;
export type Star = typeof DOMAINS[number]["id"] | "human";
