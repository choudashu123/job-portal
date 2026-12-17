import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth";
import { listLiveJobs, publishEmployerJob } from "@/lib/repository";

const screeningQuestionSchema = z.object({
  id: z.string().min(1).max(40),
  prompt: z.string().min(5).max(200),
  type: z.enum(["yes_no", "text", "number"]),
  required: z.boolean().default(true),
  knockout_value: z.string().max(100).optional(),
});

const createJobSchema = z
  .object({
    title: z.string().min(3).max(120),
    descriptionHtml: z.string().min(20).max(20_000),
    employmentType: z.enum(["full_time", "part_time", "internship", "contract", "apprenticeship"]),
    workMode: z.enum(["onsite", "remote", "hybrid"]),
    cities: z.array(z.string().min(2).max(60)).min(1).max(9),
    currency: z.string().length(3).default("INR"),
    salaryMin: z.number().int().nonnegative().nullable().optional(),
    salaryMax: z.number().int().nonnegative().nullable().optional(),
    salaryPeriod: z.enum(["year", "month", "hour", "stipend_month"]).default("year"),
    experienceMin: z.number().min(0).max(50).default(0),
    experienceMax: z.number().min(0).max(50).nullable().optional(),
    noticePeriodMaxDays: z.number().int().min(0).max(180).nullable().optional(),
    bondDisclosure: z.enum(["none", "disclosed", "unknown"]).default("none"),
    bondDetails: z.string().max(500).nullable().optional(),
    skills: z.array(z.string().min(1).max(40)).max(15).default([]),
    category: z.string().min(2).max(40).default("engineering"),
    isFreePost: z.boolean().default(false),
    posterEmail: z.string().email().optional(),
    screeningQuestions: z.array(screeningQuestionSchema).max(5).default([]),
  })
  .refine((d) => d.salaryMin == null || d.salaryMax == null || d.salaryMax >= d.salaryMin, {
    message: "Maximum salary must be greater than or equal to minimum salary.",
    path: ["salaryMax"],
  })
  .refine((d) => d.experienceMax == null || d.experienceMax >= d.experienceMin, {
    message: "Maximum experience must be greater than or equal to minimum experience.",
    path: ["experienceMax"],
  })
  .refine((d) => !d.isFreePost || d.cities.length <= 1, {
    message: "Free job posts allow at most 1 city.",
    path: ["cities"],
  });

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const postedWithinRaw = searchParams.get("posted_within");
  const jobs = await listLiveJobs({
    q: searchParams.get("q") || undefined,
    city: searchParams.get("city") || undefined,
    work_mode: searchParams.get("work_mode") || undefined,
    employment_type: searchParams.get("employment_type") || undefined,
    source: (searchParams.get("source") as "all" | "employer" | "imported") || "all",
    posted_within: postedWithinRaw ? Number.parseInt(postedWithinRaw, 10) : undefined,
  });
  return NextResponse.json({ count: jobs.length, jobs });
}

export async function POST(req: Request) {
  const session = await getSessionContext();
  if (!session.userId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createJobSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || "Validation failed.";
    return NextResponse.json({ error: firstMsg, issues: parsed.error.flatten() }, { status: 400 });
  }

  const result = await publishEmployerJob({
    ...parsed.data,
    actorUserId: session.userId,
    posterEmail: session.email || parsed.data.posterEmail || undefined,
    salaryMin: parsed.data.salaryMin ?? null,
    salaryMax: parsed.data.salaryMax ?? null,
    experienceMax: parsed.data.experienceMax ?? null,
    noticePeriodMaxDays: parsed.data.noticePeriodMaxDays ?? null,
    bondDetails: parsed.data.bondDetails ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ job: result.job }, { status: 201 });
}
