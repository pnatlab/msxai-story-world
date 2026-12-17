export const LLI_COPY = {
  en: {
    visit: "Visit LLI Story", back: "Return", language: "Language", overview: "Overview",
    invitation: "Before words become meaning.", breath: "Take a gentle breath, if you wish.",
    enter: "Enter the universe of meaning", theme: "From Intention to Universe",
    narrative: "A universe of meaning begins with human intention.", domains: "Choose a domain",
    orbit: "Drag to orbit · Scroll or pinch to zoom", keys: "Use arrow keys to orbit, plus and minus to zoom, and Home to reset.",
    title: ["The Universe", "Behind Language"],
    anchor: "Beyond words. Toward intention.",
    definition: "Large Language Intention (LLI) is an intention-first alignment framework that interprets contextual meaning, calibrates responses to available evidence, and preserves meaningful human agency across domains.",
    map: "Shared meaning", hint: "Select a star to explore",
    human: "Human Intention", choice: "Intelligence may assist. The intention and the choice remain human.",
  },
  th: {
    visit: "เยี่ยมชมเรื่องราว LLI", back: "กลับ", language: "ภาษา", overview: "ภาพรวม",
    invitation: "ก่อนถ้อยคำจะก่อตัวเป็นความหมาย", breath: "ลองหายใจสบาย ๆ สักครั้ง",
    enter: "เข้าสู่จักรวาลแห่งความหมาย", theme: "จากเจตนาสู่จักรวาล",
    narrative: "จักรวาลแห่งความหมาย เริ่มต้นจากเจตนาของมนุษย์", domains: "เลือกโดเมน",
    orbit: "ลากเพื่อหมุน · เลื่อนหรือจีบนิ้วเพื่อซูม", keys: "ใช้ปุ่มลูกศรเพื่อหมุน ปุ่มบวกและลบเพื่อซูม และ Home เพื่อกลับสู่ภาพรวม",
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
