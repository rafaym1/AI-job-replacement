import { userProfileSchema, type UserProfile } from "@/lib/schemas";

const skillDictionary = [
  "javascript",
  "typescript",
  "python",
  "java",
  "c#",
  "react",
  "next.js",
  "node.js",
  "sql",
  "postgresql",
  "mysql",
  "mongodb",
  "aws",
  "azure",
  "gcp",
  "docker",
  "kubernetes",
  "figma",
  "photoshop",
  "excel",
  "power bi",
  "tableau",
  "machine learning",
  "deep learning",
  "nlp",
  "data analysis",
  "product management",
  "project management",
  "sales",
  "copywriting",
  "seo",
  "content strategy",
  "ui design",
  "ux design",
  "testing",
  "automation",
  "devops",
  "agile",
  "scrum",
  "communication",
  "leadership",
  "stakeholder management",
  "critical thinking",
  "problem solving",
];

const toolDictionary = [
  "jira",
  "notion",
  "slack",
  "github",
  "gitlab",
  "bitbucket",
  "chatgpt",
  "copilot",
  "langchain",
  "tensorflow",
  "pytorch",
  "powerpoint",
  "excel",
  "tableau",
  "power bi",
  "salesforce",
  "hubspot",
  "figma",
  "adobe xd",
];

const rolePatterns: Record<string, RegExp[]> = {
  "Software Engineer": [/software engineer/i, /full[-\s]?stack/i, /frontend/i, /backend/i],
  "Data Analyst": [/data analyst/i, /business analyst/i, /analytics/i],
  "Product Manager": [/product manager/i, /product owner/i],
  "UI/UX Designer": [/ui\/ux/i, /product designer/i, /ux designer/i],
  "Digital Marketer": [/digital marketing/i, /seo/i, /growth/i],
  "Sales Professional": [/sales/i, /account executive/i, /bdm/i],
};

const detectRole = (text: string): string => {
  for (const [role, patterns] of Object.entries(rolePatterns)) {
    if (patterns.some((pattern) => pattern.test(text))) {
      return role;
    }
  }
  return "Professional";
};

const detectIndustry = (text: string): string => {
  const industries = [
    "healthcare",
    "finance",
    "education",
    "retail",
    "manufacturing",
    "saas",
    "ecommerce",
    "media",
    "consulting",
    "logistics",
  ];

  const found = industries.find((industry) => new RegExp(`\\b${industry}\\b`, "i").test(text));
  return found ? found.charAt(0).toUpperCase() + found.slice(1) : "General";
};

const detectExperienceYears = (text: string): number => {
  const exactMatch = text.match(/(\d{1,2})\+?\s+years?/i);
  if (exactMatch) {
    const years = Number(exactMatch[1]);
    return Number.isFinite(years) ? Math.min(40, years) : 2;
  }

  return 2;
};

const pickFromDictionary = (text: string, dictionary: string[]): string[] => {
  const lower = text.toLowerCase();
  return dictionary.filter((item) => lower.includes(item.toLowerCase())).slice(0, 25);
};

const extractTaskSentences = (text: string): string[] => {
  return text
    .split(/[.!?\n]/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 25)
    .slice(0, 15);
};

export const normalizeProfile = (rawText: string, sourceType: UserProfile["sourceType"]): UserProfile => {
  const text = rawText.replace(/\s+/g, " ").trim();
  const skills = pickFromDictionary(text, skillDictionary);
  const tools = pickFromDictionary(text, toolDictionary);
  const tasks = extractTaskSentences(rawText);
  const roleTitle = detectRole(text);
  const industry = detectIndustry(text);
  const experienceYears = detectExperienceYears(text);

  const summary = text.length > 500 ? `${text.slice(0, 497)}...` : text;

  return userProfileSchema.parse({
    sourceType,
    roleTitle,
    summary,
    skills,
    tools,
    tasks,
    experienceYears,
    industry,
  });
};

export const isSparseProfile = (profile: UserProfile): boolean => {
  const signalCount = profile.skills.length + profile.tools.length + profile.tasks.length;
  return signalCount < 8 || profile.summary.length < 180;
};
