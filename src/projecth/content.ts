export type ProjectHPhase = "observation" | "awakening" | "seven-lights" | "convergence" | "passage" | "intelligence";

export const PROJECT_H_COPY = {
  en: {
    visit: "Visit Project H × Monday Story", title: "The Constellation of Intelligence",
    invitation: "Observe the structure. Discover the meaning.", connect: "Touch to connect",
    sevenLights: "The Seven Lights", convergence: "The seven lights converge. The choice remains human.",
    return: "Return to Living Ecosystem", landing: "Return to Story World", observation: "Return to Observation",
    proposal: "Proposed Automation Philosophy", philosophy: "Agency-Preserving Automation",
    principles: ["Automate the complexity.", "Delegate the reasoning.", "Preserve the meaning.", "Retain human agency."],
  },
  th: {
    visit: "เยี่ยมชมเรื่องราว Project H × Monday", title: "กลุ่มดาวแห่งปัญญา",
    invitation: "สังเกตโครงสร้าง ค้นพบความหมาย", connect: "แตะเพื่อเชื่อมโยง",
    sevenLights: "มณีเจ็ดแสง", convergence: "แสงทั้งเจ็ดหลอมรวมกัน แต่การเลือกยังเป็นของมนุษย์",
    return: "กลับสู่ระบบนิเวศ", landing: "กลับสู่โลกเรื่องเล่า", observation: "กลับสู่สนามแห่งการสังเกต",
    proposal: "แนวคิดการทำงานอัตโนมัติที่เสนอ",
    philosophy: "การทำงานอัตโนมัติที่รักษาอำนาจในการตัดสินใจของมนุษย์",
    principles: ["ให้ระบบจัดการความซับซ้อน", "ให้ AI ช่วยคิดและวิเคราะห์", "รักษาความหมายให้คงอยู่", "ให้อำนาจในการตัดสินใจยังเป็นของมนุษย์"],
  },
} as const;

export type WavePoint = readonly [number, number, number, string?];

// Authored, fictional wave figures, with independent depths and distinct silhouettes.
const shapes: readonly { points: readonly WavePoint[]; mobile: readonly [number, number]; desktop: readonly [number, number]; color: string }[] = [
  { desktop: [.27,.33], mobile: [.24,.35], color: "#a5d8ff", points: [[-.13,.09,-2],[-.07,-.01,-1,"1"],[-.02,.04,0,"2"],[.05,-.13,1,"3"],[.09,-.05,0,"4"],[.16,-.19,-1,"5"]] },
  { desktop: [.77,.31], mobile: [.77,.34], color: "#b6b0f4", points: [[-.14,-.08,-2],[-.06,.05,1,"A"],[.01,-.02,0,"B"],[.13,.13,-1,"C"]] },
  { desktop: [.79,.70], mobile: [.75,.72], color: "#99d6ef", points: [[-.13,.08,-1],[-.07,-.015,1],[-.02,.035,0],[.04,-.075,-1],[.11,-.02,0],[.15,-.12,-2]] },
  { desktop: [.24,.69], mobile: [.23,.73], color: "#8d9fda", points: [[-.14,-.08,-2],[-.08,-.015,-1],[-.02,-.06,1],[.035,.045,0],[.09,.005,-1],[.15,.083,-2]] },
];

export function waveFigures(aspect: number) {
  const portrait = aspect < .85;
  return shapes.map(shape => {
    const [x,y] = portrait ? shape.mobile : shape.desktop;
    const sx = portrait ? .89 : Math.min(1, 1.65/aspect);
    const sy = portrait ? .69 : 1;
    return { color: shape.color, points: shape.points.map(([dx,dy,z,label]) => [x+dx*sx,y+dy*sy,z,label] as WavePoint) };
  });
}
