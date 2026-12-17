import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { CandidateAnalysis } from "@/types/landing";

/** Simple per-IP sliding window — enough to blunt Gemini abuse on this route. */
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 10;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

function allowRequest(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_MAX) return false;
  bucket.count += 1;
  return true;
}

function hasAuthSession(request: NextRequest): boolean {
  const bearer = request.headers.get("authorization");
  if (bearer?.startsWith("Bearer ") && bearer.length > 16) return true;
  const access = request.cookies.get("hr_access_token")?.value;
  return Boolean(access && access.length > 0);
}

export async function POST(request: NextRequest) {
  try {
    if (!hasAuthSession(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ip = clientIp(request);
    if (!allowRequest(ip)) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json();
    const { role, stack, seniority, context } = body as {
      role: string;
      stack: string;
      seniority: string;
      context: string;
    };

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Service unavailable" },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Analyze a hypothetical candidate for a ${seniority} ${role} role with a ${stack} tech stack in a ${context} environment.
    Explain how they are scored based on "Evidence" rather than "Resume".`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            role: { type: Type.STRING },
            score: { type: Type.NUMBER },
            fit: { type: Type.STRING, description: "One of: High Fit, Moderate Fit, Low Fit" },
            risk: { type: Type.STRING, description: "One of: Faible, Modéré, Élevé" },
            explanation: { type: Type.STRING },
            proofs: { type: Type.ARRAY, items: { type: Type.STRING } },
            softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["role", "score", "fit", "risk", "explanation", "proofs", "softSkills"],
        },
      },
    });

    const jsonStr = (response.text || "{}").trim();
    const analysis = JSON.parse(jsonStr) as CandidateAnalysis;
    return NextResponse.json(analysis);
  } catch {
    return NextResponse.json(
      { error: "Analysis failed" },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}
